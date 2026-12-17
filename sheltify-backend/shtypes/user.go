package shtypes

// RoleReadonly may read everything in the CMS but change nothing.
const RoleReadonly = "READONLY"

type User struct {
	CmsType
	Name           string
	Email          string
	HashedPassword string `json:"-"`
	Role           string
	// SessionTimeout is the inactivity in seconds after which the session ends, 0 if it stays logged in.
	SessionTimeout int `gorm:"-"`
	// CurrentSession is the session of the request the user was authorized for.
	CurrentSession *UserSession `gorm:"-" json:"-"`
}

var BypassAuthUser = User{
	Name: "BypassAuthUser",
	Role: "admin",
}
