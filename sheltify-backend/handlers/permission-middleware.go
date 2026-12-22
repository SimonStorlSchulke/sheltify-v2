package handlers

import (
	"net/http"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
	"strings"
)

// RequirePermission answers requests of users that have none of the permissions with 403.
func RequirePermission(permissions ...string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			user := services.UserFromRequest(r)
			if user == nil || !user.HasAnyPermission(permissions...) {
				missingPermissionResponse(w, r, permissions...)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// RequireAnyPermission rejects users that may only read.
var RequireAnyPermission = RequirePermission(shtypes.AllPermissions...)

func missingPermissionResponse(w http.ResponseWriter, r *http.Request, permissions ...string) {
	forbiddenResponse(w, r, "Für diese Aktion fehlt die Berechtigung ("+strings.Join(permissions, " / ")+")")
}
