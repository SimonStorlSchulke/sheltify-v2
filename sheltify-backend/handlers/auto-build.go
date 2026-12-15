package handlers

import (
	"fmt"
	"os"
	"sheltify-backend/repository"
	"sheltify-backend/shtypes"
	"time"
)

const (
	// a tenant's site is built automatically once nothing was saved for this long
	autoBuildQuietPeriod = 20 * time.Minute
	autoBuildCheckEvery  = time.Minute
)

// StartAutoBuild builds every site that has unbuilt changes and was not changed for autoBuildQuietPeriod.
// Builds run one after another, so several tenants never build at the same time.
func StartAutoBuild() {
	go func() {
		// last change that a failed auto build tried to publish, per tenant.
		// It is not retried until the tenant changes something again.
		failedChange := map[string]time.Time{}

		for range time.Tick(autoBuildCheckEvery) {
			runDueAutoBuilds(failedChange)
		}
	}()
}

func runDueAutoBuilds(failedChange map[string]time.Time) {
	configs, err := repository.GetAllTenantConfigurations()
	if err != nil {
		fmt.Fprintln(os.Stderr, "auto build: could not load tenant configurations:", err)
		return
	}

	for _, config := range configs {
		if !config.NeedsRebuild || !config.LastContentChange.Valid {
			continue
		}
		lastChange := config.LastContentChange.Time
		if time.Since(lastChange) < autoBuildQuietPeriod {
			continue
		}
		if failed, ok := failedChange[config.TenantID]; ok && failed.Equal(lastChange) {
			continue
		}

		buildErr := BuildSite(config.TenantID)
		if buildErr == nil {
			delete(failedChange, config.TenantID)
			logAutoBuild(config.TenantID, "INFO", "Seite wurde automatisch gebaut.")
			continue
		}
		// a manual build is running, the next check sees whether it published the change
		if buildErr.Step == "lock" {
			continue
		}
		failedChange[config.TenantID] = lastChange
		logAutoBuild(config.TenantID, "ERROR", fmt.Sprintf("automatic build failed (%s): %s %s", buildErr.Step, buildErr.Message, buildErr.Error))
	}
}

func logAutoBuild(tenantID, level, message string) {
	entry := shtypes.LogEntry{
		Level:     level,
		Operation: "AUTO-BUILD",
		Path:      "/admin/api/trigger-build",
		Message:   message,
		Tenant:    tenantID,
	}
	fmt.Println(entry.ToString())
	repository.CreateLog(&entry)
}
