package repository

import (
	"math"
	"sheltify-backend/shtypes"
	"strings"
	"time"

	"github.com/lib/pq"
)

type AnimalsFilter struct {
	AnimalKind             string
	MaxNumber              int
	AgeMin                 float64
	AgeMax                 float64
	SizeMin                int
	SizeMax                int
	StatusInclude          []string
	StatusExclude          []string
	HomeFoundStatusExclude []string
	Gender                 string
	NoAdoption             string // "yes", "no" or "" for both
	InGermany              bool
	Names                  string //separated by "-"
}

func GetFilteredAnimals(filter AnimalsFilter, tenant string) (*[]shtypes.Animal, error) {
	var animals []shtypes.Animal

	query := db.Model(&shtypes.Animal{})

	query = query.Where("tenant_id = ?", tenant)

	if filter.Names != "" {
		names := strings.Split(filter.Names, "-")
		query = query.Where("name IN ?", names)
	}

	if filter.AnimalKind != "" {
		query = query.Where("animal_kind = ?", filter.AnimalKind)
	}

	if filter.Gender != "" {
		query = query.Where("gender = ?", filter.Gender)
	}

	if filter.NoAdoption == "yes" || filter.NoAdoption == "no" {
		query = query.Where("no_adoption = ?", filter.NoAdoption == "yes")
	}

	if filter.SizeMin > 0 {
		query = query.Where("shoulder_height_cm >= ?", filter.SizeMin)
	}

	if filter.SizeMax > 0 {
		query = query.Where("shoulder_height_cm <= ?", filter.SizeMax)
	}

	if len(filter.StatusInclude) > 0 {
		query = query.Where(
			"string_to_array(status, ',') && ?::text[]",
			pq.Array(filter.StatusInclude),
		)
	}

	if len(filter.StatusExclude) > 0 {
		query = query.Where(
			"NOT (string_to_array(status, ',') && ?::text[])",
			pq.Array(filter.StatusExclude),
		)
	}

	if len(filter.HomeFoundStatusExclude) > 0 {
		query = query.Where("home_found_status NOT IN ?", filter.HomeFoundStatusExclude)
	}

	now := time.Now()

	if filter.AgeMin > 0 {
		years := int(math.Floor(filter.AgeMin))
		months := int(math.Round((filter.AgeMin - float64(years)) * 12))
		minBirthdate := now.AddDate(-years, -months, 0)
		query = query.Where("birthday <= ?", minBirthdate)
	}

	if filter.AgeMax > 0 {
		years := int(math.Floor(filter.AgeMax))
		months := int(math.Round((filter.AgeMax - float64(years)) * 12))
		maxBirthdate := now.AddDate(-years, -months, 0)
		query = query.Where("birthday >= ?", maxBirthdate)
	}

	if filter.InGermany {
		query = query.Where("status = ?", "germany")
	}

	if filter.MaxNumber > 0 {
		query = query.Limit(filter.MaxNumber)
	}

	query = query.Preload("Portrait")

	if err := query.Find(&animals).Error; err != nil {
		return nil, err
	}

	return &animals, nil
}

func SaveAnimal(animal *shtypes.Animal, skipUpdateModicationDate bool) error {
	tx := db
	if skipUpdateModicationDate {
		tx = tx.Omit("UpdatedAt")
	}
	return tx.Save(animal).Error
}

func UpdateAnimalPatrons(id string, tenant string, patrons string, modifiedBy string, keepModificationDate bool) error {
	query := db.Model(&shtypes.Animal{}).Where("tenant_id = ? AND id = ?", tenant, id)
	values := map[string]any{"patrons": patrons, "last_modified_by": modifiedBy}
	if keepModificationDate {
		return query.UpdateColumns(values).Error
	}
	return query.Updates(values).Error
}

func SaveHomeFoundEntry(entry *shtypes.HomeFoundEntry) error {
	if err := db.Save(&entry).Error; err != nil {
		return err
	}
	return nil
}

func CreateAnimal(animal *shtypes.Animal) (string, error) {
	if err := db.Create(&animal).Error; err != nil {
		return "", err
	}
	return animal.ID, nil
}

func DeleteAnimalsByIds(ids []int) error {
	return db.Unscoped().Delete(&shtypes.Animal{}, ids).Error
}

// Returns the published animals of articles with a content update since updatedAt.
// Sorted by the article's update, most recent first, and within an article by priority and modification date.
// maxArticles > 0 limits the result to the animals of that many most recently updated articles.
func GetAnimalsByArticleContentUpdatedAt(updatedAt time.Time, maxArticles int, tenant string) (*[]shtypes.Animal, error) {
	var animals []shtypes.Animal
	if err := db.Where("animals.tenant_id = ?", tenant).Joins("JOIN articles ON articles.id = animals.article_id").
		Where("articles.content_update_at >= ?", updatedAt).
		Where(`articles.content_update_note ~ '\S'`).
		Order("articles.content_update_at DESC, articles.id, animals.priority DESC, animals.updated_at DESC").
		Preload("Article").
		Preload("Portrait").
		Find(&animals).Error; err != nil {
		return nil, err
	}

	animalCountByArticle := make(map[string]int)
	for _, animal := range animals {
		animalCountByArticle[*animal.ArticleID]++
	}

	updatedAnimals := make([]shtypes.Animal, 0, len(animals))
	imageIDs := make(map[string]string)
	includedArticles := make(map[string]bool)
	for _, animal := range animals {
		if !animal.PublishedAt.Valid || !animal.Article.IsContentUpdateAbout(animal.ID) {
			continue
		}
		if !includedArticles[*animal.ArticleID] {
			if maxArticles > 0 && len(includedArticles) >= maxArticles {
				continue
			}
			includedArticles[*animal.ArticleID] = true
		}
		var imageID string
		var ok bool
		if animalCountByArticle[*animal.ArticleID] == 1 {
			imageID, ok = animal.Article.Structure.FirstImageID()
		} else {
			imageID, ok = animal.Article.Structure.FirstImageIDOfAnimalChapter(animal.ID)
		}
		if ok {
			imageIDs[animal.ID] = imageID
		}
		updatedAnimals = append(updatedAnimals, animal)
	}

	if err := attachUpdateImages(updatedAnimals, imageIDs, tenant); err != nil {
		return nil, err
	}

	//avoid sending whole article
	for _, animal := range updatedAnimals {
		animal.Article.Structure = shtypes.ArticleStructure{}
	}

	return &updatedAnimals, nil
}

func attachUpdateImages(animals []shtypes.Animal, imageIDs map[string]string, tenant string) error {
	if len(imageIDs) == 0 {
		return nil
	}
	ids := make([]string, 0, len(imageIDs))
	for _, id := range imageIDs {
		ids = append(ids, id)
	}
	var mediaFiles []*shtypes.MediaFile
	if err := db.Where("tenant_id = ? AND id IN ?", tenant, ids).Find(&mediaFiles).Error; err != nil {
		return err
	}
	byID := make(map[string]*shtypes.MediaFile, len(mediaFiles))
	for _, mediaFile := range mediaFiles {
		byID[mediaFile.ID] = mediaFile
	}
	for i := range animals {
		animals[i].UpdateImage = byID[imageIDs[animals[i].ID]]
	}
	return nil
}
