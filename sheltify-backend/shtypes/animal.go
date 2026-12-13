package shtypes

import (
	"database/sql"
)

type Animal struct {
	Publishable
	Name             string
	SubTitle         string
	Birthday         sql.NullTime
	WeightKg         float64
	ShoulderHeightCm uint
	Castrated        sql.NullBool
	Gender           string
	Where            string
	Description      string
	NotesIntern      string //TODO
	Patrons          string
	Status           string
	Health           string
	Compatibility    string
	SuitableFor      string
	Priority         int
	ArticleID        *string
	Article          *Article `gorm:"foreignKey:ArticleID;references:ID;constraint:OnDelete:SET NULL;"`
	PortraitID       *string
	Portrait         *MediaFile `gorm:"->"`
	AnimalKind       string
	FreeRoamer       sql.NullBool
	PatronsNeeded    bool
	NoAdoption       bool
	Race             string
	MediaFiles       []*MediaFile `gorm:"many2many:media_file_animals;constraint:OnDelete:CASCADE;"`
	HomeFoundStatus  string
	HomeFoundAt      sql.NullTime
	HomeFoundText    string
	// First image of the animal chapter in its article, or of the whole article if it has no other animals. Shown by "animal-updates" sections. Not stored.
	UpdateImage *MediaFile `gorm:"-"`
}

func (a *Animal) Validate() string {
	return valMinMaxLength("Name", a.Name, 2, 32)
}

func (a *Animal) ValidateForPublishing() string {
	// other fields are irrelevant once the animal has found a home, and it is shown without an article
	if a.HomeFoundStatus == "yes" {
		if !a.HomeFoundAt.Valid {
			return "Vermittlungsdatum muss angegeben werden\n"
		}
		return ""
	}

	articleIDErr := ""
	if a.ArticleID == nil || *a.ArticleID == "" {
		articleIDErr = "Artikel zum Tier " + a.Name + " muss bestehen\n"
	}

	return a.Validate() +
		valMaxLength("Beschreibung", a.Description, 500) +
		valIsInList("Geschlecht", a.Gender, []string{"male", "female"}) +
		valNotEmpty("Tierart", a.AnimalKind) +
		articleIDErr
}
