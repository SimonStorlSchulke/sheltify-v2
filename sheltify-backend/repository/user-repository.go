package repository

import (
	"sheltify-backend/shtypes"
	"time"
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

func GetUserBySessionToken(sessionToken string) (*shtypes.User, error) {
	var user shtypes.User
	if err := db.Where("session_token = ?", sessionToken).First(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

func CreateUser(userName string, email string, hasedPassword string, tenant string, role string) (*shtypes.User, error) {
	user := shtypes.User{
		Name:           userName,
		HashedPassword: hasedPassword,
		Email:          email,
		Role:           role,
	}
	user.SetTenantId(tenant)

	if err := db.Create(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

func SetSessionExpiresAt(userID string, expiresAt time.Time) error {
	return db.Model(&shtypes.User{}).Where("id = ?", userID).UpdateColumn("session_expires_at", expiresAt).Error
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
	return nil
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
