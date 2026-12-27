package services

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"log"
	"net/http"
	"sheltify-backend/repository"
	"sheltify-backend/shtypes"
	"sync"
	"time"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"
)

const BCRYPT_COST = 10

// SessionIdleTimeout ends a session that is not kept logged in after this much inactivity.
const SessionIdleTimeout = 60 * time.Minute

// stayLoggedInIdleTimeout ends a session that is kept logged in after this much inactivity,
// so a forgotten or lost device does not stay logged in forever.
const stayLoggedInIdleTimeout = 90 * 24 * time.Hour

// Browsers cap the lifetime of cookies at 400 days.
const persistentCookieMaxAge = 400 * 24 * time.Hour

// bcrypt cannot hash more than 72 bytes
const minPasswordLength, maxPasswordBytes = 8, 72

const UserNameTakenMessage = "Der Nutzername ist bereits vergeben"

// ValidatePassword returns an empty string if the password can be used, else what is wrong with it.
func ValidatePassword(password string) string {
	if utf8.RuneCountInString(password) < minPasswordLength || len(password) > maxPasswordBytes {
		return fmt.Sprintf("Das Passwort muss %d bis %d Zeichen lang sein", minPasswordLength, maxPasswordBytes)
	}
	return ""
}

func RegisterUser(w http.ResponseWriter, userName string, email string, password string, tenant string, role string, permissions []string) *shtypes.User {
	if utf8.RuneCountInString(userName) < 3 {
		http.Error(w, "Der Nutzername muss mindestens 3 Zeichen lang sein", http.StatusNotAcceptable)
		return nil
	}
	if errMessage := ValidatePassword(password); errMessage != "" {
		http.Error(w, errMessage, http.StatusNotAcceptable)
		return nil
	}

	nameTaken, err := repository.IsUserNameTaken(userName, "")
	if err != nil {
		http.Error(w, "failed to check for existing user", http.StatusInternalServerError)
		return nil
	}
	if nameTaken {
		http.Error(w, UserNameTakenMessage, http.StatusConflict)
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

	hashedPassword, err := HashPassword(password)
	if err != nil {
		http.Error(w, "failed to create user", http.StatusInternalServerError)
		return nil
	}

	user, err := repository.CreateUser(userName, email, hashedPassword, tenant, role, permissions)

	if err != nil {
		http.Error(w, "failed to create user", http.StatusBadRequest)
		return nil
	}
	return user
}

// unknownUserPasswordHash is compared for user names that don't exist, so the response time doesn't tell them apart.
var unknownUserPasswordHash = sync.OnceValue(func() string {
	hash, _ := HashPassword(GenerateToken(16))
	return hash
})

// Login starts a new session for the user. Sessions on other devices stay valid.
func Login(w http.ResponseWriter, userName string, password string, stayLoggedIn bool) *shtypes.User {
	user, err := repository.GetUserByName(userName)
	if err != nil {
		user = &shtypes.User{HashedPassword: unknownUserPasswordHash()}
	}

	if passwordMatches := CheckPassword(user.HashedPassword, password); err != nil || !passwordMatches {
		http.Error(w, "login credentials incorrect", http.StatusForbidden)
		return nil
	}

	now := time.Now()
	if err := repository.DeleteExpiredSessions(now); err != nil {
		log.Printf("Could not delete expired sessions: %v", err)
	}

	sessionToken := GenerateToken(32)
	session := &shtypes.UserSession{
		TokenHash:    hashToken(sessionToken),
		UserID:       user.ID,
		CsrfToken:    GenerateToken(32),
		StayLoggedIn: stayLoggedIn,
	}
	session.ExpiresAt = now.Add(idleTimeout(session))

	if err := repository.CreateSession(session); err != nil {
		http.Error(w, "login failed", http.StatusInternalServerError)
		return nil
	}

	setSessionCookies(w, user.Name, sessionToken, session)
	user.SessionTimeout = sessionTimeoutSeconds(session)
	return user
}

// RenewSessionCookies sets the cookies of the request's session again, which renews the lifetime
// of the cookies of a session that stays logged in.
func RenewSessionCookies(w http.ResponseWriter, r *http.Request, user *shtypes.User) {
	sessionToken, err := r.Cookie("session_token")
	if err != nil || user.CurrentSession == nil {
		return
	}
	setSessionCookies(w, user.Name, sessionToken.Value, user.CurrentSession)
}

// A session that stays logged in gets cookies that outlast the browser, all others get cookies
// that end with the browser session.
func setSessionCookies(w http.ResponseWriter, userName string, sessionToken string, session *shtypes.UserSession) {
	persistent := session.StayLoggedIn
	setCookie(w, "user_name", userName, false, persistent)
	setCookie(w, "session_token", sessionToken, true, persistent)
	setCookie(w, "csrf_token", session.CsrfToken, false, persistent)
}

func idleTimeout(session *shtypes.UserSession) time.Duration {
	if session.StayLoggedIn {
		return stayLoggedInIdleTimeout
	}
	return SessionIdleTimeout
}

func sessionTimeoutSeconds(session *shtypes.UserSession) int {
	if session.StayLoggedIn {
		return 0
	}
	return int(SessionIdleTimeout.Seconds())
}

// Logout ends the session of the request on this device only.
func Logout(w http.ResponseWriter, r *http.Request) error {
	ClearCookie(w, "user_name", false)
	ClearCookie(w, "session_token", true)
	ClearCookie(w, "csrf_token", false)

	session, err := sessionFromRequest(r)
	if err != nil {
		return nil
	}

	if err := repository.DeleteSession(session.TokenHash); err != nil {
		http.Error(w, "logout failed", http.StatusInternalServerError)
		return err
	}
	return nil
}

// EndOtherSessions ends all sessions of the user except the session of the current request,
// if the current user is that user.
func EndOtherSessions(userID string, currentUser *shtypes.User) error {
	keepTokenHash := ""
	if currentUser != nil && currentUser.ID == userID && currentUser.CurrentSession != nil {
		keepTokenHash = currentUser.CurrentSession.TokenHash
	}
	return repository.DeleteSessionsOfUser(userID, keepTokenHash)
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

func hashToken(token string) string {
	hash := sha256.Sum256([]byte(token))
	return hex.EncodeToString(hash[:])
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

// sessionFromRequest returns the unexpired session that the request's cookies belong to.
func sessionFromRequest(r *http.Request) (*shtypes.UserSession, error) {
	userName, err := r.Cookie("user_name")
	if err != nil || userName.Value == "" {
		return nil, ErrAuth
	}
	sessionToken, err := r.Cookie("session_token")
	if err != nil || sessionToken.Value == "" {
		return nil, ErrAuth
	}

	//TODO send from frontend and get csrf token here from request header instead
	csrfToken, err := r.Cookie("csrf_token")
	if err != nil || csrfToken.Value == "" {
		return nil, ErrAuth
	}

	session, err := repository.GetSessionByTokenHash(hashToken(sessionToken.Value))
	if err != nil || subtle.ConstantTimeCompare([]byte(session.CsrfToken), []byte(csrfToken.Value)) != 1 {
		return nil, ErrAuth
	}

	if time.Now().After(session.ExpiresAt) {
		return nil, ErrAuth
	}
	return session, nil
}

func Authorize(r *http.Request) (*shtypes.User, error) {
	session, err := sessionFromRequest(r)
	if err != nil {
		return nil, err
	}

	user, err := repository.GetUserById(session.UserID)
	if err != nil {
		return nil, ErrAuth
	}

	// Extending a session writes to the database, so it is only done once a sixtieth of the timeout has passed.
	timeout := idleTimeout(session)
	now := time.Now()
	if session.ExpiresAt.Sub(now) < timeout-timeout/60 {
		expiresAt := now.Add(timeout)
		if err := repository.SetSessionExpiresAt(session.TokenHash, expiresAt); err == nil {
			session.ExpiresAt = expiresAt
		}
	}

	user.CurrentSession = session
	user.SessionTimeout = sessionTimeoutSeconds(session)
	return user, nil
}

func UserFromRequest(r *http.Request) *shtypes.User {
	return shtypes.UserFromContext(r.Context())
}
