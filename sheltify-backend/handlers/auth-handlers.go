package handlers

import (
	"net/http"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
	"strings"
)

func Register(w http.ResponseWriter, r *http.Request) {
	userName := r.FormValue("username")
	email := r.FormValue("email")
	password := r.FormValue("password")
	tenant := r.FormValue("tenant")
	access := &shtypes.User{Role: r.FormValue("role"), Permissions: []string{}}
	if permissions := r.FormValue("permissions"); permissions != "" {
		access.Permissions = strings.Split(permissions, ",")
	}

	currentUser := services.UserFromRequest(r)

	if currentUser == nil || !currentUser.IsSuperadmin() {
		forbiddenResponse(w, r, "Only SUPERADMIN can register new users")
		return
	}

	if errMessage := access.Validate(); errMessage != "" {
		badRequestResponse(w, r, errMessage)
		return
	}

	user := services.RegisterUser(w, userName, email, password, tenant, access.Role, access.Permissions)
	if user == nil {
		return
	}

	createdResponse(w, user)
}

func Login(w http.ResponseWriter, r *http.Request) {
	userName := r.FormValue("username")
	password := r.FormValue("password")
	stayLoggedIn := r.FormValue("stayLoggedIn") == "true"

	user := services.Login(w, userName, password, stayLoggedIn)

	if user == nil {
		return
	}
	okResponse(w, user)
}

// Logout also works without a valid session, so it always removes the session cookies.
func Logout(w http.ResponseWriter, r *http.Request) {
	if services.Logout(w, r) != nil {
		return
	}

	emptyOkResponse(w)
}

func Relogin(w http.ResponseWriter, r *http.Request) {
	user := services.UserFromRequest(r)

	if user == nil {
		http.Error(w, "no logged in user found", http.StatusUnauthorized)
		return
	}

	services.RenewSessionCookies(w, r, user)

	okResponse(w, user)
}
