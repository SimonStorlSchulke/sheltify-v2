package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"sheltify-backend/handlers"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
	"strings"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
)

const testPassword = "Test12345678"

// The tests need a Postgres database they may write to, for example:
//
//	docker run --rm -e POSTGRES_PASSWORD=test -p 5499:5432 postgres:17
//	TEST_DATABASE_DSN="host=localhost port=5499 user=postgres password=test dbname=postgres" go test ./...
func TestMain(m *testing.M) {
	if dsn := os.Getenv("TEST_DATABASE_DSN"); dsn != "" {
		if err := repository.Open(dsn); err != nil {
			panic(err)
		}
	}
	os.Exit(m.Run())
}

type backend struct {
	t   *testing.T
	url string
}

// client sends requests with the session of a user, or anonymously.
type client struct {
	*backend
	http   *http.Client
	tenant string
	userID string
}

func startBackend(t *testing.T) *backend {
	t.Helper()
	if os.Getenv("TEST_DATABASE_DSN") == "" {
		t.Skip("TEST_DATABASE_DSN is not set")
	}
	dir := t.TempDir()
	t.Chdir(dir)
	r := chi.NewRouter()
	initRoutes(r)
	handlers.FileServer(r, "/api/uploads", http.Dir(filepath.Join(dir, "uploads")))
	server := httptest.NewServer(r)
	t.Cleanup(server.Close)
	return &backend{t: t, url: server.URL}
}

var nameCounter = time.Now().UnixNano()

// uniqueName consists of letters only, like the ids of tenants.
func uniqueName(prefix string) string {
	nameCounter++
	return prefix + strings.Map(func(digit rune) rune { return digit - '0' + 'a' }, fmt.Sprint(nameCounter))
}

func (b *backend) newTenant() string {
	b.t.Helper()
	tenant := uniqueName("tenant")
	if _, err := repository.CreateTenant(tenant); err != nil {
		b.t.Fatal(err)
	}
	if err := repository.CreateTenantConfiguration(&shtypes.TenantConfiguration{TenantID: tenant, Name: tenant}); err != nil {
		b.t.Fatal(err)
	}
	return tenant
}

func (b *backend) login(tenant string, role string) *client {
	b.t.Helper()
	hash, err := services.HashPassword(testPassword)
	if err != nil {
		b.t.Fatal(err)
	}
	name := uniqueName("user")
	user, err := repository.CreateUser(name, name+"@example.test", hash, tenant, role, shtypes.AllPermissions)
	if err != nil {
		b.t.Fatal(err)
	}

	response, err := http.PostForm(b.url+"/admin/api/login", url.Values{"username": {name}, "password": {testPassword}})
	if err != nil {
		b.t.Fatal(err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		b.t.Fatalf("login answered with %d", response.StatusCode)
	}
	return &client{backend: b, http: &http.Client{Transport: cookieTransport(response.Cookies())}, tenant: tenant, userID: user.ID}
}

func (b *backend) anonymous() *client {
	return &client{backend: b, http: http.DefaultClient}
}

type cookieTransport []*http.Cookie

func (cookies cookieTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	for _, cookie := range cookies {
		r.AddCookie(cookie)
	}
	return http.DefaultTransport.RoundTrip(r)
}

func (c *client) send(method, path, contentType string, body io.Reader, out any) (int, http.Header) {
	c.t.Helper()
	request, err := http.NewRequest(method, c.url+path, body)
	if err != nil {
		c.t.Fatal(err)
	}
	request.Header.Set("Content-Type", contentType)
	response, err := c.http.Do(request)
	if err != nil {
		c.t.Fatal(err)
	}
	defer response.Body.Close()
	content, _ := io.ReadAll(response.Body)
	if out != nil {
		if err := json.Unmarshal(content, out); err != nil {
			c.t.Fatalf("%s %s answered with %d %q: %v", method, path, response.StatusCode, content, err)
		}
	}
	return response.StatusCode, response.Header
}

func (c *client) json(method, path string, body any, out any) int {
	c.t.Helper()
	content, err := json.Marshal(body)
	if err != nil {
		c.t.Fatal(err)
	}
	status, _ := c.send(method, path, "application/json", bytes.NewReader(content), out)
	return status
}

func (c *client) get(path string, out any) int {
	c.t.Helper()
	status, _ := c.send(http.MethodGet, path, "", nil, out)
	return status
}

func (c *client) upload(path string, files map[string]string, fields map[string]string, out any) int {
	c.t.Helper()
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	for name, content := range files {
		part, _ := form.CreateFormFile(name, name)
		io.WriteString(part, content)
	}
	for name, value := range fields {
		form.WriteField(name, value)
	}
	form.Close()
	status, _ := c.send(http.MethodPost, path, form.FormDataContentType(), &body, out)
	return status
}

func (c *client) uploadImage(tags string, animalIDs string) shtypes.MediaFile {
	c.t.Helper()
	var media shtypes.MediaFile
	status := c.upload("/admin/api/media/scaled", map[string]string{"thumbnail": "small file", "medium": "bigger file"},
		map[string]string{"FileName": "dog.jpg", "FocusX": "0.5", "FocusY": "0.5", "Tags": tags, "AnimalIDs": animalIDs}, &media)
	expectStatus(c.t, status, http.StatusCreated)
	return media
}

func (c *client) media(id string) shtypes.MediaFile {
	c.t.Helper()
	var all []shtypes.MediaFile
	c.get("/api/"+c.tenant+"/media-by-tags", &all)
	for _, media := range all {
		if media.ID == id {
			return media
		}
	}
	c.t.Fatalf("media file %s not found", id)
	return shtypes.MediaFile{}
}

func expectStatus(t *testing.T, got int, want int) {
	t.Helper()
	if got != want {
		t.Fatalf("got status %d, want %d", got, want)
	}
}

func TestEntriesOfOtherTenantsCannotBeSaved(t *testing.T) {
	b := startBackend(t)
	owner, attacker := b.login(b.newTenant(), shtypes.RoleUser), b.login(b.newTenant(), shtypes.RoleUser)

	for path, entry := range map[string]map[string]any{
		"/admin/api/blogs":              {"Title": "Title"},
		"/admin/api/pages":              {"Path": "path"},
		"/admin/api/animals":            {"Name": "Rex"},
		"/admin/api/article":            {"ContentUpdateNote": "note"},
		"/admin/api/home-found-entries": {"AnimalName": "Rex"},
	} {
		var saved shtypes.CmsType
		owner.json(http.MethodPost, path, entry, &saved)
		if saved.TenantID != owner.tenant {
			t.Fatalf("%s: saved for tenant %q", path, saved.TenantID)
		}

		for _, tenant := range []string{"", owner.tenant, attacker.tenant} {
			entry["ID"], entry["TenantID"] = saved.ID, tenant
			if status := attacker.json(http.MethodPatch, path, entry, nil); status != http.StatusForbidden {
				t.Errorf("%s with TenantID %q: got status %d", path, tenant, status)
			}
		}
		entry["TenantID"] = ""
		if status := owner.json(http.MethodPatch, path, entry, nil); status != http.StatusOK {
			t.Errorf("%s: the owner got status %d", path, status)
		}
	}
}

func TestNewEntriesAlwaysBelongToTheTenantOfTheUser(t *testing.T) {
	b := startBackend(t)
	user, other := b.login(b.newTenant(), shtypes.RoleUser), b.newTenant()
	var saved shtypes.BlogEntry
	user.json(http.MethodPost, "/admin/api/blogs", map[string]any{"Title": "Title", "TenantID": other}, &saved)
	if saved.TenantID != user.tenant {
		t.Fatalf("saved for tenant %q", saved.TenantID)
	}
}

func TestDeletingMediaOnlyDeletesOwnFiles(t *testing.T) {
	b := startBackend(t)
	owner, attacker := b.login(b.newTenant(), shtypes.RoleUser), b.login(b.newTenant(), shtypes.RoleUser)
	media := owner.uploadImage("", "")
	file := "/api/uploads/" + media.ID + "_medium.webp"

	for _, ids := range []string{media.ID, media.ID[:4], "x,", ",", ""} {
		expectStatus(t, attacker.json(http.MethodDelete, "/admin/api/media?ids="+ids, nil, nil), http.StatusBadRequest)
		expectStatus(t, owner.get(file, nil), http.StatusOK)
	}
	expectStatus(t, owner.json(http.MethodDelete, "/admin/api/media?ids="+media.ID, nil, nil), http.StatusOK)
	expectStatus(t, owner.get(file, nil), http.StatusNotFound)
}

func TestUploadedImageIsStoredUnderItsSizes(t *testing.T) {
	b := startBackend(t)
	user := b.login(b.newTenant(), shtypes.RoleUser)
	media := user.uploadImage("", "")
	if media.LargestAvailableSize != "medium" {
		t.Errorf("largest size is %q", media.LargestAvailableSize)
	}
	expectStatus(t, user.get("/api/uploads/"+media.ID+"_thumbnail.webp", nil), http.StatusOK)
	expectStatus(t, user.get("/api/uploads/"+media.ID+"_medium.webp", nil), http.StatusOK)
	expectStatus(t, user.get("/api/uploads/"+media.ID+"_small.webp", nil), http.StatusNotFound)
}

func TestTagsAndAnimalsOfMedia(t *testing.T) {
	b := startBackend(t)
	user, other := b.login(b.newTenant(), shtypes.RoleUser), b.login(b.newTenant(), shtypes.RoleUser)
	var animal, foreignAnimal shtypes.Animal
	user.json(http.MethodPost, "/admin/api/animals", map[string]any{"Name": "Rex"}, &animal)
	other.json(http.MethodPost, "/admin/api/animals", map[string]any{"Name": "Foreign", "InternalNote": "secret"}, &foreignAnimal)

	id := user.uploadImage("dogs,summer", animal.ID+","+foreignAnimal.ID).ID
	expectLinks := func(tags int, animals int) {
		t.Helper()
		media := user.media(id)
		if len(media.MediaTags) != tags || len(media.TaggedAnimals) != animals {
			t.Fatalf("got %d tags and %d animals, want %d and %d", len(media.MediaTags), len(media.TaggedAnimals), tags, animals)
		}
	}
	expectLinks(2, 1)

	expectStatus(t, user.upload("/admin/api/media/replace-scaled/"+id, map[string]string{"small": "new file"}, nil, nil), http.StatusOK)
	expectLinks(2, 1)
	expectStatus(t, user.get("/api/uploads/"+id+"_small.webp", nil), http.StatusOK)
	expectStatus(t, user.get("/api/uploads/"+id+"_medium.webp", nil), http.StatusNotFound)

	media := user.media(id)
	media.MediaTags = append(media.MediaTags[:1], &shtypes.Tag{Name: "new"})
	media.TaggedAnimals = []*shtypes.Animal{{Publishable: shtypes.Publishable{CmsType: shtypes.CmsType{ID: foreignAnimal.ID}}}}
	expectStatus(t, user.json(http.MethodPatch, "/admin/api/media", media, nil), http.StatusOK)
	expectLinks(2, 0)

	var tags []shtypes.Tag
	user.get("/api/"+user.tenant+"/tags", &tags)
	if len(tags) != 3 {
		t.Errorf("got %d tags, want 3", len(tags))
	}
}

func TestMediaByIdsKeepsTheOrder(t *testing.T) {
	b := startBackend(t)
	user := b.login(b.newTenant(), shtypes.RoleUser)
	ids := []string{user.uploadImage("", "").ID, user.uploadImage("", "").ID, user.uploadImage("", "").ID}
	ids[0], ids[2] = ids[2], ids[0]

	var medias []shtypes.MediaFile
	user.json(http.MethodPost, "/api/"+user.tenant+"/media/by-ids", map[string]any{"IDs": ids}, &medias)
	if len(medias) != 3 {
		t.Fatalf("got %d media files", len(medias))
	}
	for i, media := range medias {
		if media.ID != ids[i] {
			t.Errorf("media file %d is %s, want %s", i, media.ID, ids[i])
		}
	}
}

func TestUnusedMediaExcludesPortraitsAndArticleImages(t *testing.T) {
	b := startBackend(t)
	user := b.login(b.newTenant(), shtypes.RoleUser)
	unused, portrait, inArticle := user.uploadImage("", ""), user.uploadImage("", ""), user.uploadImage("", "")
	user.json(http.MethodPost, "/admin/api/animals", map[string]any{"Name": "Rex", "PortraitID": portrait.ID, "Portrait": portrait}, nil)
	user.json(http.MethodPost, "/admin/api/article", map[string]any{"Structure": map[string]any{"Rows": []any{
		map[string]any{"SectionType": "image", "Content": map[string]any{"MediaFiles": []any{inArticle}}},
	}}}, nil)

	var found []shtypes.MediaFile
	user.json(http.MethodGet, "/admin/api/media/unused", nil, &found)
	if len(found) != 1 || found[0].ID != unused.ID {
		t.Fatalf("got %d unused files, want only %s", len(found), unused.ID)
	}
}

func TestInternalFieldsAreHiddenFromAnonymousRequests(t *testing.T) {
	b := startBackend(t)
	user := b.login(b.newTenant(), shtypes.RoleUser)
	user.json(http.MethodPost, "/admin/api/animals", map[string]any{"Name": "Rex", "InternalNote": "secret"}, nil)

	for _, test := range []struct {
		client  *client
		visible bool
	}{{user, true}, {b.anonymous(), false}, {b.login(b.newTenant(), shtypes.RoleUser), false}} {
		var animals []map[string]any
		test.client.get("/api/"+user.tenant+"/animals", &animals)
		for _, field := range []string{"InternalNote", "LastModifiedBy"} {
			if _, visible := animals[0][field]; visible != test.visible {
				t.Errorf("%s visible: %v, want %v", field, visible, test.visible)
			}
		}
	}
}

func TestSavingTheConfigurationKeepsTheBuildState(t *testing.T) {
	b := startBackend(t)
	for _, role := range []string{shtypes.RoleUser, shtypes.RoleSuperadmin} {
		user := b.login(b.newTenant(), role)
		var config shtypes.TenantConfiguration
		user.get("/admin/api/configuration", &config)

		if err := repository.MarkBuilt(user.tenant, time.Now(), time.Now()); err != nil {
			t.Fatal(err)
		}
		config.Name = "New name"
		expectStatus(t, user.json(http.MethodPatch, "/admin/api/configuration", config, nil), http.StatusOK)

		user.get("/admin/api/configuration", &config)
		if config.Name != "New name" || !config.LastBuild.Valid || !config.NeedsRebuild {
			t.Errorf("%s: name %q, built %v, needs rebuild %v", role, config.Name, config.LastBuild.Valid, config.NeedsRebuild)
		}
	}
}

func TestSuperadminMovesUserToOtherTenant(t *testing.T) {
	b := startBackend(t)
	admin, other := b.login(b.newTenant(), shtypes.RoleSuperadmin), b.newTenant()
	user := b.login(admin.tenant, shtypes.RoleUser)

	var saved shtypes.User
	expectStatus(t, admin.json(http.MethodPatch, "/admin/api/users", map[string]any{
		"ID": user.userID, "Name": uniqueName("renamed"), "Role": shtypes.RoleUser, "TenantID": other,
	}, &saved), http.StatusOK)
	if saved.TenantID != other {
		t.Errorf("user belongs to %q", saved.TenantID)
	}

	stored, err := repository.GetUserById(admin.userID)
	if err != nil {
		t.Fatal(err)
	}
	expectStatus(t, admin.json(http.MethodPatch, "/admin/api/users", map[string]any{
		"ID": user.userID, "Name": stored.Name, "Role": shtypes.RoleUser, "TenantID": other,
	}, nil), http.StatusConflict)
}

func TestUploadedHtmlCannotRunScripts(t *testing.T) {
	b := startBackend(t)
	user := b.login(b.newTenant(), shtypes.RoleUser)
	for fileName, sandboxed := range map[string]bool{"page.html": true, "page.unknown": true, "document.pdf": false} {
		var media shtypes.MediaFile
		expectStatus(t, user.upload("/admin/api/files", map[string]string{"File": "<script></script>"}, map[string]string{"FileName": fileName}, &media), http.StatusCreated)
		_, header := user.send(http.MethodGet, "/api/uploads/"+media.ID+filepath.Ext(fileName), "", nil, nil)
		if strings.Contains(header.Get("Content-Security-Policy"), "sandbox") != sandboxed {
			t.Errorf("%s: Content-Security-Policy is %q", fileName, header.Get("Content-Security-Policy"))
		}
	}
	expectStatus(t, user.get("/api/uploads/", nil), http.StatusNotFound)
}

func TestLoginsAreLimitedPerUser(t *testing.T) {
	b := startBackend(t)
	tryLogin := func(name string) int {
		response, err := http.PostForm(b.url+"/admin/api/login", url.Values{"username": {name}, "password": {"wrong password"}})
		if err != nil {
			t.Fatal(err)
		}
		response.Body.Close()
		return response.StatusCode
	}
	name := uniqueName("unknown")
	for range 10 {
		expectStatus(t, tryLogin(name), http.StatusForbidden)
	}
	expectStatus(t, tryLogin(name), http.StatusTooManyRequests)
	expectStatus(t, tryLogin(uniqueName("unknown")), http.StatusForbidden)
}
