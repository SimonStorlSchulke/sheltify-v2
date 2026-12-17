package shtypes

import (
	"database/sql"
	"strings"
)

type Article struct {
	CmsType
	ContentUpdateNote string
	ContentUpdateAt   sql.NullTime
	// Animals the last content update is about. Empty for updates saved before it was introduced: those are about all animals of the article.
	ContentUpdateAnimalIDs []string         `gorm:"serializer:json"`
	Structure              ArticleStructure `gorm:"serializer:json"`
}

func (a *Article) Validate() string {
	return ""
}

// IsContentUpdateAbout reports whether the last content update of the article is about the animal.
func (a *Article) IsContentUpdateAbout(animalID string) bool {
	if len(a.ContentUpdateAnimalIDs) == 0 {
		return true
	}
	for _, id := range a.ContentUpdateAnimalIDs {
		if id == animalID {
			return true
		}
	}
	return false
}

// FirstImageIDOfAnimalChapter returns the ID of the first image of the first image section in the animal chapter
// of the animal: the sections after its "animal-chapter" section up to the next one, including those in columns.
func (s ArticleStructure) FirstImageIDOfAnimalChapter(animalID string) (string, bool) {
	inChapter := false
	for _, row := range s.Rows {
		if row == nil {
			continue
		}
		if row.SectionType == "animal-chapter" {
			if inChapter {
				return "", false
			}
			inChapter = stringField(row.Content, "AnimalID") == animalID
			continue
		}
		if !inChapter {
			continue
		}
		if id, ok := firstImageID(row); ok {
			return id, true
		}
	}
	return "", false
}

// FirstImageID returns the ID of the first image of the first image section in the article, including those in columns.
func (s ArticleStructure) FirstImageID() (string, bool) {
	for _, row := range s.Rows {
		if row == nil {
			continue
		}
		if id, ok := firstImageID(row); ok {
			return id, true
		}
	}
	return "", false
}

// FormRecipients returns the ForwardToEmails of all form sections in the article, including those in columns.
func (s ArticleStructure) FormRecipients() []string {
	var recipients []string
	for _, row := range s.Rows {
		if row != nil {
			recipients = append(recipients, formRecipients(row.SectionType, row.Content)...)
		}
	}
	return recipients
}

func formRecipients(sectionType string, sectionContent interface{}) []string {
	content, ok := sectionContent.(map[string]interface{})
	if !ok {
		return nil
	}
	var recipients []string
	switch sectionType {
	case "form":
		mails, _ := content["ForwardToEmails"].([]interface{})
		for _, mail := range mails {
			if str, ok := mail.(string); ok && strings.TrimSpace(str) != "" {
				recipients = append(recipients, strings.TrimSpace(str))
			}
		}
	case "columns":
		columns, _ := content["Columns"].([]interface{})
		for _, column := range columns {
			columnMap, _ := column.(map[string]interface{})
			sections, _ := columnMap["Sections"].([]interface{})
			for _, columnSection := range sections {
				sectionMap, _ := columnSection.(map[string]interface{})
				columnSectionType, _ := sectionMap["SectionType"].(string)
				recipients = append(recipients, formRecipients(columnSectionType, sectionMap["Content"])...)
			}
		}
	}
	return recipients
}

func firstImageID(section *ArticleSection) (string, bool) {
	content, ok := section.Content.(map[string]interface{})
	if !ok {
		return "", false
	}
	switch section.SectionType {
	case "image":
		mediaFiles, _ := content["MediaFiles"].([]interface{})
		for _, mediaFile := range mediaFiles {
			if id := stringField(mediaFile, "ID"); id != "" {
				return id, true
			}
		}
	case "columns":
		columns, _ := content["Columns"].([]interface{})
		for _, column := range columns {
			columnMap, _ := column.(map[string]interface{})
			sections, _ := columnMap["Sections"].([]interface{})
			for _, columnSection := range sections {
				sectionMap, _ := columnSection.(map[string]interface{})
				sectionType, _ := sectionMap["SectionType"].(string)
				if id, ok := firstImageID(&ArticleSection{SectionType: sectionType, Content: sectionMap["Content"]}); ok {
					return id, true
				}
			}
		}
	}
	return "", false
}

func stringField(value interface{}, field string) string {
	valueMap, _ := value.(map[string]interface{})
	str, _ := valueMap[field].(string)
	return str
}

type ArticleStructure struct {
	Rows []*ArticleSection
}

type ArticleSection struct {
	BackgroundColor string
	SectionType     string
	CssClass        string `json:",omitempty"`
	Content         interface{}
}
