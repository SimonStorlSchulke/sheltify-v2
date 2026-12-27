package shtypes

import (
	"database/sql"
	"slices"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type TenantConfiguration struct {
	gorm.Model
	ID                        string `gorm:"primaryKey;type:char(36)"`
	TenantID                  string `gorm:"uniqueIndex"`
	Name                      string
	SiteUrl                   string
	CmsShowAnimalKindSelector bool
	Address                   string
	Chairmanship              string
	PhoneNumber               string
	Email                     string
	ArticleCss                string
	IBAN                      string
	LinkPaypal                string
	LinkFacebook              string
	LinkInstagram             string
	LinkTiktok                string
	LinkYoutube               string
	AnimalKinds               string //comma separated list
	AnimalStati               string //comma separated list
	BlogCategories            string //comma separated list
	AllowedFormRecipients     string //comma separated list; form submissions are only forwarded to these addresses
	DefaultAnimalKind         string
	LastModifiedBy            string
	LogoHeader                *MediaFile `gorm:"->"`
	LogoHeaderID              *string
	LogoSmall                 *MediaFile `gorm:"->"` // logo for the mobile header
	LogoSmallID               *string
	Favicon                   *MediaFile `gorm:"->"` // browser tab icon of the website
	FaviconID                 *string
	ShareImage                *MediaFile `gorm:"->"` // preview image of shared links to pages without an image of their own
	ShareImageID              *string
	AnimalFeatureWhere        bool
	AnimalFeaturePatrons      bool
	AnimalFeatureRace         bool
	AnimalFeatureAnimalKind   bool
	AnimalFeatureNoAdoption   bool
	AnimalShowUpdatesForDays  int
	LastBuild                 sql.NullTime
	NeedsRebuild              bool
	LastContentChange         sql.NullTime // last change of any entry; the site is built automatically once it is old enough

	SpecialArticleSections map[string][]SpecialArticleSectionField `gorm:"serializer:json"`

	AnimalFilterConfigForAnimalKind map[string]AnimalFilterConfiguration `gorm:"serializer:json"`
}

func (m *TenantConfiguration) SetTenantId(id string) {
	m.TenantID = id
}

func (m *TenantConfiguration) IsAllowedFormRecipient(mail string) bool {
	mail = strings.TrimSpace(mail)
	if mail == "" {
		return false
	}
	for _, allowed := range strings.Split(m.AllowedFormRecipients, ",") {
		if strings.EqualFold(strings.TrimSpace(allowed), mail) {
			return true
		}
	}
	return false
}

// AddAllowedFormRecipients adds the addresses that are not in the list yet and reports whether the list changed.
func (m *TenantConfiguration) AddAllowedFormRecipients(mails []string) bool {
	changed := false
	for _, mail := range mails {
		mail = strings.TrimSpace(mail)
		if mail == "" || m.IsAllowedFormRecipient(mail) {
			continue
		}
		if strings.TrimSpace(m.AllowedFormRecipients) == "" {
			m.AllowedFormRecipients = mail
		} else {
			m.AllowedFormRecipients += "," + mail
		}
		changed = true
	}
	return changed
}

// AddBlogCategory adds the category if it is not in the list yet and reports whether the list changed.
func (m *TenantConfiguration) AddBlogCategory(category string) bool {
	if m.BlogCategories == "" {
		m.BlogCategories = category
		return true
	}
	if slices.Contains(strings.Split(m.BlogCategories, ","), category) {
		return false
	}
	m.BlogCategories += "," + category
	return true
}

// KeepAdministrationOf resets everything that only superadmins may change to the values of the stored configuration.
func (m *TenantConfiguration) KeepAdministrationOf(stored *TenantConfiguration) {
	m.SiteUrl = stored.SiteUrl
	m.BlogCategories = stored.BlogCategories
	m.AnimalFeaturePatrons = stored.AnimalFeaturePatrons
	m.AnimalFeatureRace = stored.AnimalFeatureRace
	m.AnimalFeatureWhere = stored.AnimalFeatureWhere
	m.AnimalFeatureNoAdoption = stored.AnimalFeatureNoAdoption
	m.AnimalKinds = stored.AnimalKinds
	m.AnimalStati = stored.AnimalStati
}

// KeepBuildStateOf resets the columns that only the backend itself changes. The admin sends them back
// as they were when it loaded the configuration.
func (m *TenantConfiguration) KeepBuildStateOf(stored *TenantConfiguration) {
	m.LastBuild = stored.LastBuild
	m.NeedsRebuild = stored.NeedsRebuild
	m.LastContentChange = stored.LastContentChange
}

func (m *TenantConfiguration) Validate() string {
	return ""
}

func (m *TenantConfiguration) GetUUId() string {
	return m.ID
}

func (c *TenantConfiguration) BeforeCreate(tx *gorm.DB) (err error) {
	if c.ID == "" {
		c.ID = uuid.NewString()
	}
	return nil
}

func (cmsType *TenantConfiguration) SetLastModifiedBy(userId string) {
	if userId != "" {
		cmsType.LastModifiedBy = userId
	}
}

type SpecialArticleSectionField struct {
	Name string
	Type string // ts types: string, number or boolean
}

type AnimalFilterConfiguration struct {
	AgeSteps             []int // for dynamic filtering by age eg: [1,3,6] ->  < 1y Welpen, 1-3y Jungtiere, 3-6y Erwachsene, >6y Senioren
	SizeSteps            []int // for dynamic filtering by size eg: [30,50] -> <30cm Small, 30-50cm Medium, >50cm Large
	BySponsorsSearched   bool  // whether allow filtering by sponsors searched (Paten gesucht) for AnimalKind
	ByInGermanySearched  bool  // whether allow filtering by inGermany (Tier befindet sich In Deutschland) for AnimalKind
	ByFreeRoamerSearched bool  // whether allow filtering by free roamer (Freigänger) for AnimalKind
}
