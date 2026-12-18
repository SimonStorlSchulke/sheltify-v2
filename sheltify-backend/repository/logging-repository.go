package repository

import (
	"sheltify-backend/shtypes"
	"time"
)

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

// DeleteLogsBefore removes the entries for good and lets Postgres hand the freed space back
// to the file system, which a plain DELETE does not.
func DeleteLogsBefore(cutoff time.Time) (int64, error) {
	result := db.Unscoped().Where("created_at < ?", cutoff).Delete(&shtypes.LogEntry{})
	if result.Error != nil {
		return 0, result.Error
	}
	if result.RowsAffected > 0 {
		if err := db.Exec("VACUUM FULL log_entries").Error; err != nil {
			return result.RowsAffected, err
		}
	}
	return result.RowsAffected, nil
}
