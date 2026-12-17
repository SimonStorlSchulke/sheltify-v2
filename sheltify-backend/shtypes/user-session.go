package shtypes

import "time"

// UserSession is one login of a user on one device. A user can have any number of sessions.
type UserSession struct {
	// TokenHash is the SHA-256 hash of the session token, so a leaked database contains no usable tokens.
	TokenHash    string `gorm:"primaryKey;type:char(64)"`
	UserID       string `gorm:"type:char(36);index"`
	CsrfToken    string
	StayLoggedIn bool
	ExpiresAt    time.Time `gorm:"index"`
	CreatedAt    time.Time
}
