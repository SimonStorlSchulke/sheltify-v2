package migrations

import (
	"sheltify-backend/shtypes"

	"gorm.io/gorm"
)

func Migrate(db *gorm.DB) {
	db.AutoMigrate(
		&shtypes.Tenant{},
		&shtypes.TenantConfiguration{},
		&shtypes.Article{},
		&shtypes.Animal{},
		&shtypes.Page{},
		&shtypes.BlogEntry{},
		&shtypes.MediaFile{},
		&shtypes.Tag{},
		&shtypes.User{},
		&shtypes.LogEntry{},
		&shtypes.HomeFoundEntry{},
		&shtypes.FormSubmission{},
	)

	if db.Migrator().HasColumn(&shtypes.Animal{}, "patrons_needed") {
		db.Migrator().DropColumn(&shtypes.Animal{}, "patrons_needed")
	}
}
