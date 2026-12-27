package repository

import (
	"database/sql"
	"sheltify-backend/shtypes"
	"time"
)

func CreateTenant(id string) (*shtypes.Tenant, error) {
	var tenant shtypes.Tenant
	tenant.ID = id
	if err := db.Create(&tenant).Error; err != nil {
		return nil, err
	}
	return &tenant, nil
}

func GetAllTenantConfigurations() ([]shtypes.TenantConfiguration, error) {
	configs := []shtypes.TenantConfiguration{}
	if err := db.Order("tenant_id").Find(&configs).Error; err != nil {
		return nil, err
	}
	return configs, nil
}

func GetConfigByTenantId(tenantId string) (*shtypes.TenantConfiguration, error) {
	var config shtypes.TenantConfiguration
	if err := db.Preload("LogoHeader").Preload("LogoSmall").Preload("Favicon").Preload("ShareImage").Where("tenant_id = ?", tenantId).First(&config).Error; err != nil {
		return nil, err
	}
	return &config, nil
}

// MarkContentChanged only updates the rebuild columns, so it can't overwrite a concurrently saved configuration.
func MarkContentChanged(tenantId string, at time.Time) error {
	return db.Model(&shtypes.TenantConfiguration{}).
		Where("tenant_id = ?", tenantId).
		Updates(map[string]any{
			"needs_rebuild":       true,
			"last_content_change": sql.NullTime{Time: at, Valid: true},
		}).Error
}

// MarkBuilt stores the build time. NeedsRebuild is only reset if nothing changed after the build started,
// because the build may not contain that change.
func MarkBuilt(tenantId string, buildStart, builtAt time.Time) error {
	tx := db.Begin()
	err := tx.Model(&shtypes.TenantConfiguration{}).
		Where("tenant_id = ?", tenantId).
		Update("last_build", sql.NullTime{Time: builtAt, Valid: true}).Error
	if err == nil {
		err = tx.Model(&shtypes.TenantConfiguration{}).
			Where("tenant_id = ? AND (last_content_change IS NULL OR last_content_change < ?)", tenantId, buildStart).
			Update("needs_rebuild", false).Error
	}
	if err != nil {
		tx.Rollback()
		return err
	}
	return tx.Commit().Error
}

func UpdateBlogCategories(tenantId string, categories string) error {
	return db.Model(&shtypes.TenantConfiguration{}).
		Where("tenant_id = ?", tenantId).
		Update("blog_categories", categories).Error
}

func UpdateAllowedFormRecipients(tenantId string, recipients string) error {
	return db.Model(&shtypes.TenantConfiguration{}).
		Where("tenant_id = ?", tenantId).
		Update("allowed_form_recipients", recipients).Error
}

func CreateTenantConfiguration(config *shtypes.TenantConfiguration) error {
	return db.Create(config).Error
}

// SaveTenantConfiguration leaves out the build state, which MarkContentChanged and MarkBuilt may change at the same time.
func SaveTenantConfiguration(config *shtypes.TenantConfiguration) error {
	return db.Omit("LastBuild", "NeedsRebuild", "LastContentChange").Save(config).Error
}
