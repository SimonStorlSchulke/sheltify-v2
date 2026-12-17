package repository

import (
	"sheltify-backend/shtypes"
	"time"
)

func CreateSession(session *shtypes.UserSession) error {
	return db.Create(session).Error
}

func GetSessionByTokenHash(tokenHash string) (*shtypes.UserSession, error) {
	var session shtypes.UserSession
	if err := db.Where("token_hash = ?", tokenHash).First(&session).Error; err != nil {
		return nil, err
	}
	return &session, nil
}

func SetSessionExpiresAt(tokenHash string, expiresAt time.Time) error {
	return db.Model(&shtypes.UserSession{}).Where("token_hash = ?", tokenHash).UpdateColumn("expires_at", expiresAt).Error
}

func DeleteSession(tokenHash string) error {
	return db.Where("token_hash = ?", tokenHash).Delete(&shtypes.UserSession{}).Error
}

// DeleteSessionsOfUser ends all sessions of the user except the one with keepTokenHash.
func DeleteSessionsOfUser(userID string, keepTokenHash string) error {
	return db.Where("user_id = ? AND token_hash <> ?", userID, keepTokenHash).Delete(&shtypes.UserSession{}).Error
}

func DeleteExpiredSessions(now time.Time) error {
	return db.Where("expires_at < ?", now).Delete(&shtypes.UserSession{}).Error
}
