package shtypes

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
}

var BypassAuthUser = User{
	Name: "BypassAuthUser",
	Role: "admin",
}
