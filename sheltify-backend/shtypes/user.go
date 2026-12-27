package shtypes

import (
	"context"
	"slices"
)

const (
	// RoleSuperadmin may do everything.
	RoleSuperadmin = "SUPERADMIN"
	// RoleUser may read everything in the CMS except the administration, but only change what its permissions allow.
	RoleUser = "USER"
)

const (
	// PermissionAnimals allows editing animals and their articles. Includes PermissionPatrons.
	PermissionAnimals      = "ANIMALS"
	PermissionPatrons      = "PATRONS"
	PermissionMedia        = "MEDIA"
	PermissionPages        = "PAGES"
	PermissionBlogs        = "BLOGS"
	PermissionHomeFound    = "HOME_FOUND"
	PermissionOrganisation = "ORGANISATION"
)

var AllPermissions = []string{
	PermissionAnimals,
	PermissionPatrons,
	PermissionMedia,
	PermissionPages,
	PermissionBlogs,
	PermissionHomeFound,
	PermissionOrganisation,
}

type User struct {
	CmsType
	Name           string
	Email          string
	HashedPassword string `json:"-"`
	Role           string
	Permissions    []string `gorm:"serializer:json"`
	// SessionTimeout is the inactivity in seconds after which the session ends, 0 if it stays logged in.
	SessionTimeout int `gorm:"-"`
	// CurrentSession is the session of the request the user was authorized for.
	CurrentSession *UserSession `gorm:"-" json:"-"`
}

func (u *User) Validate() string {
	message := valIsInList("Rolle", u.Role, []string{RoleSuperadmin, RoleUser})
	for _, permission := range u.Permissions {
		message += valIsInList("Berechtigung", permission, AllPermissions)
	}
	return message
}

func (u *User) IsSuperadmin() bool {
	return u.Role == RoleSuperadmin
}

func (u *User) HasPermission(permission string) bool {
	return u.IsSuperadmin() ||
		slices.Contains(u.Permissions, permission) ||
		permission == PermissionPatrons && slices.Contains(u.Permissions, PermissionAnimals)
}

func (u *User) HasAnyPermission(permissions ...string) bool {
	return slices.ContainsFunc(permissions, u.HasPermission)
}

type userContextKey struct{}

// ContextWithUser returns a context that carries the user a request was authorized for.
func ContextWithUser(ctx context.Context, user *User) context.Context {
	return context.WithValue(ctx, userContextKey{}, user)
}

// UserFromContext returns the user of an authorized request, otherwise nil.
func UserFromContext(ctx context.Context) *User {
	user, _ := ctx.Value(userContextKey{}).(*User)
	return user
}

var BypassAuthUser = User{
	Name:        "BypassAuthUser",
	Role:        RoleUser,
	Permissions: AllPermissions,
}
