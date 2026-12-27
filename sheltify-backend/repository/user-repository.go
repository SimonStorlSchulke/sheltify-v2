package repository

import (
	"sheltify-backend/shtypes"
)

func GetUserByName(name string) (*shtypes.User, error) {
	var user shtypes.User
	if err := db.Where("name = ?", name).First(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

func GetUserById(id string) (*shtypes.User, error) {
	var user shtypes.User
	if err := db.Where("id = ?", id).First(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

func CreateUser(userName string, email string, hasedPassword string, tenant string, role string, permissions []string) (*shtypes.User, error) {
	user := shtypes.User{
		Name:           userName,
		HashedPassword: hasedPassword,
		Email:          email,
		Role:           role,
		Permissions:    permissions,
	}
	user.SetTenantId(tenant)

	if err := db.Create(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

func SaveUser(user *shtypes.User) error {
	if err := db.Save(&user).Error; err != nil {
		return err
	}
	return nil
}

func DeleteUserById(id string) error {
	if err := db.Delete(&shtypes.User{}, "id = ?", id).Error; err != nil {
		return err
	}
	return DeleteSessionsOfUser(id, "")
}

// IsUserNameTaken reports whether another user than the one with exceptID has the name. Users log in
// with only their name, so it has to be unique across all tenants.
func IsUserNameTaken(name string, exceptID string) (bool, error) {
	var count int64
	err := db.Model(&shtypes.User{}).Where("name = ? AND id <> ?", name, exceptID).Count(&count).Error
	return count > 0, err
}

func UserAlreadyExistsForTenantAndEmail(email string, tenant string) (bool, error) {
	var count int64

	err := db.Model(&shtypes.User{}).
		Where("email = ? AND tenant_id = ?", email, tenant).
		Count(&count).Error
	if err != nil {
		return false, err
	}

	return count > 0, nil
}

func GetUsers(out *[]shtypes.User) error {

	if err := db.Find(out).Error; err != nil {
		return err
	}
	return nil
}
