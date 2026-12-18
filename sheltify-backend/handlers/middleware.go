package handlers

import (
	"context"
	"net/http"
	"os"
	"sheltify-backend/logger"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
	"time"

	"github.com/go-chi/chi/v5/middleware"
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
			http.Error(w, "Sitzung abgelaufen, bitte erneut anmelden", http.StatusUnauthorized)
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
		if r.URL.Path == "/admin/api/trigger-build" || r.URL.Path == "/admin/api/logs" {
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
