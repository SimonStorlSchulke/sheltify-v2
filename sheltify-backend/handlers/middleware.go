package handlers

import (
	"net/http"
	"os"
	"sheltify-backend/logger"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
	"slices"
	"strings"
	"time"

	"github.com/go-chi/chi/v5/middleware"
)

func AuthMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {

		// The bearer replaces the login in UI tests, so it only works with the test database.
		expectedBypassBearer := ""
		if os.Getenv("USE_TEST_DB") == "true" {
			expectedBypassBearer = os.Getenv("API_BEARER")
		}
		sentBypassBearer := r.Header.Get("Authorization")

		bypassAuthEnabled := expectedBypassBearer != ""
		tryBypassAuth := sentBypassBearer != "" && sentBypassBearer != "Bearer"

		if tryBypassAuth && bypassAuthEnabled {
			if sentBypassBearer == "Bearer "+expectedBypassBearer {
				logger.Info(r, "Bypassing authentication with valid bearer token")
				next.ServeHTTP(w, r.WithContext(shtypes.ContextWithUser(r.Context(), &shtypes.BypassAuthUser)))
				return
			} else {
				http.Error(w, "Invalid Bearer Token", http.StatusForbidden)
				return
			}
		}

		user, err := services.Authorize(r)

		if err != nil {
			http.Error(w, "Sitzung abgelaufen, bitte erneut anmelden", http.StatusUnauthorized)
			return
		}

		next.ServeHTTP(w, r.WithContext(shtypes.ContextWithUser(r.Context(), user)))
	})
}

// pathsWithoutRebuild are the admin routes that change nothing the websites show.
var pathsWithoutRebuild = []string{
	"/admin/api/trigger-build",
	"/admin/api/logs",
	"/admin/api/users",
	"/admin/api/change-password",
	"/admin/api/create-user",
	"/admin/api/create-tenant",
	"/admin/api/forms/",
}

func SetNeedsRebuild(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if slices.ContainsFunc(pathsWithoutRebuild, func(path string) bool { return strings.HasPrefix(r.URL.Path, path) }) {
			next.ServeHTTP(w, r)
			return
		}
		switch r.Method {
		case http.MethodPost, http.MethodPatch, http.MethodDelete:
		default:
			next.ServeHTTP(w, r)
			return
		}

		user := services.UserFromRequest(r)
		if user == nil || user.TenantID == "" {
			logger.Error(r, "could not execute SetNeedsRebuild. No user found in context for SetNeedsRebuild middleware")
			next.ServeHTTP(w, r)
			return
		}

		ww := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
		next.ServeHTTP(ww, r)

		// Marked after the handler: saving the configuration writes the whole row and would
		// otherwise overwrite the mark with the values the admin sent.
		if ww.Status() >= http.StatusBadRequest {
			return
		}
		if err := repository.MarkContentChanged(user.TenantID, time.Now()); err != nil {
			logger.Error(r, "could not mark tenant "+user.TenantID+" as changed: "+err.Error())
		}
	})
}
