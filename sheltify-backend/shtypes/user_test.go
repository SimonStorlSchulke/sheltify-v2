package shtypes

import "testing"

func TestHasPermission(t *testing.T) {
	superadmin := User{Role: RoleSuperadmin}
	nobody := User{Role: RoleUser}
	for _, permission := range AllPermissions {
		if !superadmin.HasPermission(permission) {
			t.Errorf("superadmin should have %s", permission)
		}
		if nobody.HasPermission(permission) {
			t.Errorf("user without permissions should not have %s", permission)
		}
	}

	animals := User{Role: RoleUser, Permissions: []string{PermissionAnimals}}
	if !animals.HasPermission(PermissionPatrons) {
		t.Error("ANIMALS should include PATRONS")
	}
	if animals.HasPermission(PermissionPages) {
		t.Error("ANIMALS should not include PAGES")
	}

	patrons := User{Role: RoleUser, Permissions: []string{PermissionPatrons}}
	if patrons.HasPermission(PermissionAnimals) {
		t.Error("PATRONS should not include ANIMALS")
	}
	if !patrons.HasAnyPermission(PermissionAnimals, PermissionPatrons) {
		t.Error("one of the permissions should be enough")
	}
}

func TestUserValidate(t *testing.T) {
	valid := User{Role: RoleUser, Permissions: []string{PermissionAnimals, PermissionMedia}}
	if message := valid.Validate(); message != "" {
		t.Errorf("should be valid: %s", message)
	}
	for _, invalid := range []User{{Role: "ADMIN"}, {}, {Role: RoleUser, Permissions: []string{"EVERYTHING"}}} {
		if invalid.Validate() == "" {
			t.Errorf("should be invalid: %+v", invalid)
		}
	}
}
