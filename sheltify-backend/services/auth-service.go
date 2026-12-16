package services

import (
	"crypto/rand"
	"encoding/base64"
	"log"
	"net/http"
	"sheltify-backend/repository"
	"sheltify-backend/shtypes"
	"time"

	"golang.org/x/crypto/bcrypt"
)

const BCRYPT_COST = 10

// SessionIdleTimeout ends a session that is not kept logged in after this much inactivity.
const SessionIdleTimeout = 60 * time.Minute

// Extending a session writes to the database, so it is only done once this much of the timeout has passed.
const sessionExtendInterval = time.Minute

// Browsers cap the lifetime of cookies at 400 days.
const persistentCookieMaxAge = 400 * 24 * time.Hour

func RegisterUser(w http.ResponseWriter, userName string, email string, password string, tenant string, role string) *shtypes.User {
	if len(userName) < 3 || len(password) < 8 {
		err := http.StatusNotAcceptable
		http.Error(w, "username or password don't meet the requirements", err)
		return nil
	}

	alreadyExists, err := repository.UserAlreadyExistsForTenantAndEmail(email, tenant)

	if err != nil {
		http.Error(w, "failed to check for existing user", http.StatusInternalServerError)
		return nil
	}

	if alreadyExists {
		http.Error(w, "user with given email already exists for tenant", http.StatusConflict)
		return nil
	}

	hashedPassword, _ := HashPassword(password)

	user, err := repository.CreateUser(userName, email, hashedPassword, tenant, role)

	if err != nil {
		http.Error(w, "failed to create user", http.StatusBadRequest)
		return nil
	}
	return user
}

func Login(w http.ResponseWriter, userName string, password string, stayLoggedIn bool) *shtypes.User {
	user, err := repository.GetUserByName(userName)

	if err != nil || !CheckPassword(user.HashedPassword, password) {
		http.Error(w, "login credentials incorrect", http.StatusForbidden)
		return nil
	}

	sessionToken := GenerateToken(32)
	csrfToken := GenerateToken(32)

	user.SessionToken = &sessionToken
	user.CsrfToken = &csrfToken
	user.SessionExpiresAt = nil
	if !stayLoggedIn {
		expiresAt := time.Now().Add(SessionIdleTimeout)
		user.SessionExpiresAt = &expiresAt
	}

	err = repository.SaveUser(user)
	if err != nil {
		http.Error(w, "login failed", http.StatusInternalServerError)
		return nil
	}

	SetSessionCookies(w, user)
	user.SessionTimeout = SessionTimeoutSeconds(user)

	//Don't include tokens in response!
	user.SessionToken = nil
	user.CsrfToken = nil
	return user
}

// SetSessionCookies sets the cookies of the user's current session. A session that stays logged in gets
// cookies that outlast the browser, all others get cookies that end with the browser session.
func SetSessionCookies(w http.ResponseWriter, user *shtypes.User) {
	if user.SessionToken == nil || user.CsrfToken == nil {
		return
	}
	persistent := user.SessionExpiresAt == nil
	setCookie(w, "user_name", user.Name, false, persistent)
	setCookie(w, "session_token", *user.SessionToken, true, persistent)
	setCookie(w, "csrf_token", *user.CsrfToken, false, persistent)
}

func SessionTimeoutSeconds(user *shtypes.User) int {
	if user.SessionExpiresAt == nil {
		return 0
	}
	return int(SessionIdleTimeout.Seconds())
}

func Logout(w http.ResponseWriter, user *shtypes.User) error {
	ClearCookie(w, "user_name", false)
	ClearCookie(w, "session_token", true)
	ClearCookie(w, "csrf_token", false)

	if user == nil {
		return nil
	}

	user.SessionToken = nil
	user.CsrfToken = nil
	user.SessionExpiresAt = nil

	err := repository.SaveUser(user)
	if err != nil {
		http.Error(w, "logout failed", http.StatusInternalServerError)
		return err
	}
	return nil
}

func HashPassword(password string) (string, error) {
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(password), BCRYPT_COST)
	return string(hashedPassword), err
}

func CheckPassword(hashedPassword string, enteredPassword string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hashedPassword), []byte(enteredPassword)) == nil
}

func GenerateToken(length int) string {
	bytes := make([]byte, length)
	if _, err := rand.Read(bytes); err != nil {
		log.Fatalf("Failed to generate Token: %v", err)
	}
	return base64.URLEncoding.EncodeToString(bytes)
}

func setCookie(w http.ResponseWriter, name string, value string, httpOnly bool, persistent bool) {
	cookie := &http.Cookie{
		Name:     name,
		Value:    value,
		Path:     "/",
		HttpOnly: httpOnly,
	}
	if persistent {
		cookie.MaxAge = int(persistentCookieMaxAge.Seconds())
	}
	http.SetCookie(w, cookie)
}

func ClearCookie(w http.ResponseWriter, name string, httpOnly bool) {
	http.SetCookie(w, &http.Cookie{
		Name:     name,
		Value:    "",
		Path:     "/",
		Expires:  time.Now().Add(-time.Hour),
		HttpOnly: httpOnly,
	})
}

func Authorize(r *http.Request) (*shtypes.User, error) {
	userName, err := r.Cookie("user_name")
	if err != nil || userName.Value == "" {
		return nil, AuthError
	}
	sessionToken, err := r.Cookie("session_token")
	if err != nil || sessionToken.Value == "" {
		return nil, AuthError
	}

	//TODO send from frontend and get csfr token here from request header instead
	csfrToken, err := r.Cookie("csrf_token")
	if err != nil || csfrToken.Value == "" {
		return nil, AuthError
	}

	user, err := repository.GetUserBySessionToken(sessionToken.Value)

	if err != nil ||
		user.SessionToken == nil || *user.SessionToken != sessionToken.Value ||
		user.CsrfToken == nil || *user.CsrfToken != csfrToken.Value {
		return nil, AuthError
	}

	if user.SessionExpiresAt != nil {
		now := time.Now()
		if now.After(*user.SessionExpiresAt) {
			return nil, AuthError
		}
		if user.SessionExpiresAt.Sub(now) < SessionIdleTimeout-sessionExtendInterval {
			expiresAt := now.Add(SessionIdleTimeout)
			if err := repository.SetSessionExpiresAt(user.ID, expiresAt); err == nil {
				user.SessionExpiresAt = &expiresAt
			}
		}
	}
	return user, nil
}

func UserFromRequest(r *http.Request) *shtypes.User {
	userValue := r.Context().Value("user")
	if userValue == nil {
		return nil
	}

	user, ok := userValue.(*shtypes.User)
	if !ok {
		return nil
	}
	return user
}
