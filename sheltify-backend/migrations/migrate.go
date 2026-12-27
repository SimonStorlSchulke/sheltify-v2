package migrations

import (
	"log"
	"sheltify-backend/shtypes"

	"gorm.io/gorm"
)

func Migrate(db *gorm.DB) {
	seedFormRecipients := db.Migrator().HasTable(&shtypes.TenantConfiguration{}) &&
		!db.Migrator().HasColumn(&shtypes.TenantConfiguration{}, "allowed_form_recipients")

	err := db.AutoMigrate(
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
	if err != nil {
		log.Println("Could not migrate the database schema: " + err.Error())
	}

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

	replaceRolesWithPermissions(db)

	if seedFormRecipients {
		seedAllowedFormRecipients(db)
	}
}

// replaceRolesWithPermissions turns users with one of the former roles into normal users with
// permissions that match what they used to do.
func replaceRolesWithPermissions(db *gorm.DB) {
	permissionsByRole := map[string][]string{
		"ADMIN":    shtypes.AllPermissions,
		"EDITOR":   shtypes.AllPermissions,
		"UPLOADER": {shtypes.PermissionAnimals, shtypes.PermissionMedia},
	}
	var users []shtypes.User
	err := db.Unscoped().
		Where("role IS NULL OR role NOT IN ?", []string{shtypes.RoleSuperadmin, shtypes.RoleUser}).
		Find(&users).Error
	if err != nil {
		log.Println("Could not load users with former roles: " + err.Error())
		return
	}
	for _, user := range users {
		permissions := permissionsByRole[user.Role]
		if permissions == nil {
			permissions = []string{}
		}
		err := db.Unscoped().Model(&shtypes.User{}).
			Where("id = ?", user.ID).
			Select("Role", "Permissions").
			Updates(shtypes.User{Role: shtypes.RoleUser, Permissions: permissions}).Error
		if err != nil {
			log.Println("Could not replace the role of user " + user.ID + ": " + err.Error())
		}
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
