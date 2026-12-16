package shtypes

import "time"

// RoleReadonly may read everything in the CMS but change nothing.
const RoleReadonly = "READONLY"

type User struct {
	CmsType
	Name           string
	Email          string
	HashedPassword string `json:"-"`
	Role           string
	SessionToken   *string `json:"-"`
	CsrfToken      *string `json:"-"`
	// SessionExpiresAt is nil for a session that stays logged in.
	SessionExpiresAt *time.Time `json:"-"`
	// SessionTimeout is the inactivity in seconds after which the session ends, 0 if it stays logged in.
	SessionTimeout int `gorm:"-"`
}

var BypassAuthUser = User{
	Name: "BypassAuthUser",
	Role: "admin",
}
