package migrations

import (
	"log"
	"sheltify-backend/shtypes"

	"gorm.io/gorm"
)

func Migrate(db *gorm.DB) {
	seedFormRecipients := db.Migrator().HasTable(&shtypes.TenantConfiguration{}) &&
		!db.Migrator().HasColumn(&shtypes.TenantConfiguration{}, "allowed_form_recipients")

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
		&shtypes.UserSession{},
		&shtypes.LogEntry{},
		&shtypes.HomeFoundEntry{},
		&shtypes.FormSubmission{},
	)

	if db.Migrator().HasColumn(&shtypes.Animal{}, "patrons_needed") {
		db.Migrator().DropColumn(&shtypes.Animal{}, "patrons_needed")
	}

	if db.Migrator().HasColumn(&shtypes.MediaFile{}, "sizes_generated") {
		db.Migrator().DropColumn(&shtypes.MediaFile{}, "sizes_generated")
	}

	for _, column := range []string{"session_token", "csrf_token", "session_expires_at"} {
		if db.Migrator().HasColumn(&shtypes.User{}, column) {
			db.Migrator().DropColumn(&shtypes.User{}, column)
		}
	}

	if seedFormRecipients {
		seedAllowedFormRecipients(db)
	}
}

// seedAllowedFormRecipients allows the addresses that existing form sections already forward to.
func seedAllowedFormRecipients(db *gorm.DB) {
	var articles []shtypes.Article
	if err := db.Find(&articles).Error; err != nil {
		log.Println("Could not seed allowed form recipients: " + err.Error())
		return
	}
	recipientsByTenant := map[string][]string{}
	for _, article := range articles {
		recipientsByTenant[article.TenantID] = append(recipientsByTenant[article.TenantID], article.Structure.FormRecipients()...)
	}
	for tenantID, recipients := range recipientsByTenant {
		var config shtypes.TenantConfiguration
		if err := db.Where("tenant_id = ?", tenantID).First(&config).Error; err != nil {
			continue
		}
		if config.AddAllowedFormRecipients(recipients) {
			db.Model(&shtypes.TenantConfiguration{}).
				Where("tenant_id = ?", tenantID).
				Update("allowed_form_recipients", config.AllowedFormRecipients)
		}
	}
}
