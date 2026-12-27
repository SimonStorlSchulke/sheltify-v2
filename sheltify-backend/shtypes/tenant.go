package shtypes

import (
	"errors"
	"regexp"

	"gorm.io/gorm"
)

type Tenant struct {
	gorm.Model
	ID            string              `gorm:"primaryKey"`
	Configuration TenantConfiguration `gorm:"foreignKey:TenantID;constraint:OnUpdate:CASCADE,OnDelete:SET NULL;"`
}

func (t *Tenant) BeforeSave(tx *gorm.DB) error {
	match, _ := regexp.MatchString(`^[a-z]+$`, t.ID)
	if !match {
		return errors.New("tenant identifier can only consist of lowercase letters")
	}
	return nil
}
