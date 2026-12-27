package handlers

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sheltify-backend/logger"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sort"
	"strings"
	"sync"
	"time"
)

// Zero-downtime build of the static client sites.
//
// The site is served from <sitesRoot>/client-<tenant>. That path is a symlink pointing to the
// currently live release:
//
//	/var/www/sheltify/client-snhg -> client-snhg-releases/20261122-153000
//
// A build goes into a new release directory. Only after astro AND pagefind succeeded, the
// symlink is replaced atomically (new symlink + rename over the old one). Until then the old
// release stays online, and a failed build never touches the live site.

const (
	defaultSitesRoot = "/var/www/sheltify"
	// number of releases kept per tenant (the live one included), older ones are deleted
	keptReleases = 2
	// how many lines of the build output are sent back to the admin when a build fails
	buildErrorOutputLines = 150
	// a build step that hangs would block all further builds of the tenant
	buildStepTimeout = 30 * time.Minute
)

// BuildError is the response body of a failed build.
type BuildError struct {
	Message string
	Step    string
	Error   string
	Output  string
	Status  int `json:"-"`
}

func newBuildError(status int, step, message string, err error, output string) *BuildError {
	errText := ""
	if err != nil {
		errText = err.Error()
	}
	return &BuildError{
		Message: message,
		Step:    step,
		Error:   errText,
		Output:  lastLines(output, buildErrorOutputLines),
		Status:  status,
	}
}

func lastLines(text string, n int) string {
	lines := strings.Split(strings.TrimRight(text, "\n"), "\n")
	if len(lines) > n {
		lines = append([]string{fmt.Sprintf("... (%d Zeilen ausgelassen)", len(lines)-n)}, lines[len(lines)-n:]...)
	}
	return strings.Join(lines, "\n")
}

// runBuildStep runs a command in the clients folder and returns its combined stdout and stderr,
// which are also written to the server log.
func runBuildStep(name string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), buildStepTimeout)
	defer cancel()

	cmd := exec.CommandContext(ctx, name, args...)
	cmd.Dir = "../clients"
	// npm starts child processes that keep the output open after npm itself was killed
	cmd.WaitDelay = 10 * time.Second

	var output bytes.Buffer
	cmd.Stdout = io.MultiWriter(os.Stdout, &output)
	cmd.Stderr = io.MultiWriter(os.Stderr, &output)
	err := cmd.Run()
	return output.String(), err
}

var (
	buildLocksMu sync.Mutex
	buildLocks   = map[string]*sync.Mutex{}
)

// sitesRoot is the directory containing the served client sites. Can be overridden with the
// environment variable SITES_ROOT.
func sitesRoot() string {
	if root := os.Getenv("SITES_ROOT"); root != "" {
		return root
	}
	return defaultSitesRoot
}

func tenantBuildLock(tenantID string) *sync.Mutex {
	buildLocksMu.Lock()
	defer buildLocksMu.Unlock()
	lock, ok := buildLocks[tenantID]
	if !ok {
		lock = &sync.Mutex{}
		buildLocks[tenantID] = lock
	}
	return lock
}

func TriggerAstroSiteBuild(w http.ResponseWriter, r *http.Request) {
	user := services.UserFromRequest(r)

	if buildErr := BuildSite(user.TenantID); buildErr != nil {
		logger.Error(r, fmt.Sprintf("build failed (%s): %s %s", buildErr.Step, buildErr.Message, buildErr.Error))
		jsonResponse(w, buildErr.Status, buildErr)
		return
	}

	emptyOkResponse(w)
}

// BuildSite builds the tenant's site and puts it online. Returns nil on success.
func BuildSite(tenantID string) *BuildError {
	// Two builds of the same tenant at once would race on the symlink swap.
	lock := tenantBuildLock(tenantID)
	if !lock.TryLock() {
		return newBuildError(http.StatusConflict, "lock", "Die Seite wird gerade schon gebaut. Bitte warten, bis der laufende Build fertig ist.", nil, "")
	}
	defer lock.Unlock()

	buildStart := time.Now()
	liveLink := filepath.Join(sitesRoot(), "client-"+tenantID)
	releasesDir := liveLink + "-releases"
	releaseDir := filepath.Join(releasesDir, buildStart.Format("20060102-150405"))

	if err := os.MkdirAll(releasesDir, 0o755); err != nil {
		return newBuildError(http.StatusInternalServerError, "prepare", "Build-Verzeichnis konnte nicht angelegt werden.", err, "")
	}

	// Build into the new release directory. --outDir overrides the outDir of the site's astro config.
	if output, err := runBuildStep("npm", "run", "build:"+tenantID, "--", "--outDir", releaseDir); err != nil {
		os.RemoveAll(releaseDir)
		return newBuildError(http.StatusInternalServerError, "astro", "Seite konnte nicht gebaut werden, die bisherige Version bleibt online.", err, output)
	}

	// Build the search index for the freshly built site, before it goes live.
	if output, err := runBuildStep("npx", "pagefind", "--site", releaseDir); err != nil {
		os.RemoveAll(releaseDir)
		return newBuildError(http.StatusInternalServerError, "pagefind", "Suchindex konnte nicht erstellt werden, die bisherige Version bleibt online.", err, output)
	}

	if err := activateRelease(liveLink, releaseDir); err != nil {
		return newBuildError(http.StatusInternalServerError, "activate", "Seite wurde gebaut, konnte aber nicht veröffentlicht werden.", err, "")
	}

	if err := cleanupOldReleases(releasesDir, releaseDir); err != nil {
		// not critical, the new site is already live
		fmt.Fprintln(os.Stderr, "could not clean up old releases:", err)
	}

	if err := repository.MarkBuilt(tenantID, buildStart, time.Now()); err != nil {
		return newBuildError(http.StatusInternalServerError, "config", "Seite wurde gebaut und ist online, der Build-Zeitpunkt konnte aber nicht gespeichert werden.", err, "")
	}

	return nil
}

// activateRelease atomically points liveLink to releaseDir.
func activateRelease(liveLink, releaseDir string) error {
	// Relative target, so the link keeps working if the sites root is moved or mounted elsewhere.
	target, err := filepath.Rel(filepath.Dir(liveLink), releaseDir)
	if err != nil {
		target = releaseDir
	}

	// Migration: before the first zero-downtime build liveLink is a real directory. Move it into
	// the releases dir, so it can be replaced by the symlink (this one time with a gap of a few
	// microseconds between the two renames).
	if info, err := os.Lstat(liveLink); err == nil && info.Mode()&os.ModeSymlink == 0 {
		legacyDir := filepath.Join(filepath.Dir(releaseDir), time.Now().Add(-time.Second).Format("20060102-150405")+"-legacy")
		if err := os.Rename(liveLink, legacyDir); err != nil {
			return fmt.Errorf("move existing site directory: %w", err)
		}
	}

	// Create the new symlink next to the live one and rename it over the live one.
	// rename(2) replaces the old link atomically: every request sees either the old or the new site.
	tmpLink := liveLink + ".tmp"
	os.Remove(tmpLink)
	if err := os.Symlink(target, tmpLink); err != nil {
		return fmt.Errorf("create symlink: %w", err)
	}
	if err := os.Rename(tmpLink, liveLink); err != nil {
		os.Remove(tmpLink)
		return fmt.Errorf("swap symlink: %w", err)
	}
	return nil
}

// cleanupOldReleases deletes all but the newest keptReleases releases. The live release is never deleted.
func cleanupOldReleases(releasesDir, liveRelease string) error {
	entries, err := os.ReadDir(releasesDir)
	if err != nil {
		return err
	}

	var dirs []string
	for _, entry := range entries {
		if entry.IsDir() {
			dirs = append(dirs, entry.Name())
		}
	}
	// release names start with a timestamp, so they sort chronologically
	sort.Strings(dirs)

	for i := 0; i < len(dirs)-keptReleases; i++ {
		dir := filepath.Join(releasesDir, dirs[i])
		if dir == liveRelease {
			continue
		}
		if err := os.RemoveAll(dir); err != nil {
			return err
		}
	}
	return nil
}
