package handlers

import (
	"context"
	"net/http"
	"os"
	"sheltify-backend/logger"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
)

func AuthMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {

		expectedBypassBearer := os.Getenv("API_BEARER")
		sentBypassBearer := r.Header.Get("Authorization")

		bypassAuthEnabled := expectedBypassBearer != ""
		tryBypassAuth := sentBypassBearer != "" && sentBypassBearer != "Bearer"

		var user *shtypes.User

		if tryBypassAuth && bypassAuthEnabled {
			if sentBypassBearer == "Bearer "+expectedBypassBearer {
				logger.Info(r, "Bypassing authentication with valid bearer token")
				ctx := context.WithValue(r.Context(), "user", &shtypes.BypassAuthUser)
				next.ServeHTTP(w, r.WithContext(ctx))
				return
			} else {
				http.Error(w, "Invalid Bearer Token", http.StatusForbidden)
				return
			}
		}

		user, err := services.Authorize(r)

		if err != nil {
			http.Error(w, "Login fehlgeschlagen", http.StatusForbidden)
			return
		}

		ctx := context.WithValue(r.Context(), "user", user)

		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// RejectReadonlyWrites answers every request of a READONLY user that would change data with 403.
func RejectReadonlyWrites(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user := services.UserFromRequest(r)
		if user != nil && user.Role == shtypes.RoleReadonly && isWriteRequest(r) {
			forbiddenResponse(w, r, "READONLY users can't change data")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func isWriteRequest(r *http.Request) bool {
	switch r.Method {
	case http.MethodGet, http.MethodHead, http.MethodOptions:
		return r.URL.Path == "/admin/api/trigger-build"
	}
	return true
}

func SetNeedsRebuild(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.RequestURI == "/admin/api/trigger-build" {
			next.ServeHTTP(w, r)
			return
		}
		switch r.Method {
		case http.MethodPost, http.MethodPatch, http.MethodDelete:
			user := services.UserFromRequest(r)

			if user == nil || user.TenantID == "" {
				logger.Error(r, "could not execute SetNeedsRebuild. No user found in context for SetNeedsRebuild middleware")
				next.ServeHTTP(w, r)
				return
			}

			config, err := repository.GetConfigByTenantId(user.TenantID)
			if err != nil {
				logger.Error(r, "Could not find tenant configuration for tenant"+user.TenantID)
				return
			}

			config.NeedsRebuild = true
			repository.SaveTenantConfiguration(config)
		}

		next.ServeHTTP(w, r)
	})
}
