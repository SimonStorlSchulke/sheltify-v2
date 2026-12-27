package shtypes

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type CmsType struct {
	ID             string `gorm:"primaryKey;type:char(36)"`
	CreatedAt      time.Time
	UpdatedAt      time.Time
	DeletedAt      gorm.DeletedAt `gorm:"index"`
	TenantID       string
	InternalNote   string
	Tenant         *Tenant `json:"-"`
	LastModifiedBy string
}

func (m *CmsType) SetTenantId(id string) {
	m.TenantID = id
}

func (m *CmsType) Validate() string {
	return ""
}

func (m *CmsType) GetUUId() string {
	return m.ID
}

func (cmsType *CmsType) SetLastModifiedBy(userId string) {
	if userId != "" {
		cmsType.LastModifiedBy = userId
	}
}

func (c *CmsType) BeforeCreate(tx *gorm.DB) (err error) {
	if c.ID == "" {
		c.ID = uuid.NewString()
	}
	return nil
}
