package repository

import "sheltify-backend/shtypes"

func CreateLog(log *shtypes.LogEntry) error {
	if err := db.Create(&log).Error; err != nil {
		return err
	}
	return nil
}

func GetLogs(level string, limit int) ([]shtypes.LogEntry, error) {
	var logs []shtypes.LogEntry
	query := db.Order("created_at desc").Limit(limit)
	if level != "" {
		query = query.Where("level = ?", level)
	}
	if err := query.Find(&logs).Error; err != nil {
		return nil, err
	}
	return logs, nil
}
