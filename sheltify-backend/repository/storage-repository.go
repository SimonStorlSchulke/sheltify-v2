package repository

import "sheltify-backend/shtypes"

type TableSize struct {
	Name  string
	Bytes int64
}

func GetDatabaseSize() (int64, error) {
	var size int64
	err := db.Raw("SELECT pg_database_size(current_database())").Scan(&size).Error
	return size, err
}

func GetLargestTables(limit int) ([]TableSize, error) {
	var tables []TableSize
	err := db.Raw(`SELECT relname AS name, pg_total_relation_size(relid) AS bytes
		FROM pg_catalog.pg_statio_user_tables
		ORDER BY bytes DESC
		LIMIT ?`, limit).Scan(&tables).Error
	return tables, err
}

// GetMediaTenantIDs maps every media file id, including soft-deleted ones, to its tenant.
func GetMediaTenantIDs() (map[string]string, error) {
	var rows []struct {
		ID       string
		TenantID string
	}
	err := db.Unscoped().Model(&shtypes.MediaFile{}).Select("id", "tenant_id").Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	tenants := make(map[string]string, len(rows))
	for _, row := range rows {
		tenants[row.ID] = row.TenantID
	}
	return tenants, nil
}
