package repository

import (
	"fmt"
	"sheltify-backend/shtypes"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func CreateMediaFileMeta(media *shtypes.MediaFile) error {
	if err := db.Create(&media).Error; err != nil {
		return err
	}
	return nil
}

func GetMediaFileMetaById(id string) (*shtypes.MediaFile, error) {

	var mediaFile shtypes.MediaFile

	if err := db.Where("id = ?", id).First(&mediaFile).Error; err != nil {
		return nil, err
	}
	return &mediaFile, nil
}

func GetMediaFilesByTags(tags []string, tenant string) ([]shtypes.MediaFile, error) {
	var mediaFiles []shtypes.MediaFile
	var foundTags []shtypes.Tag
	if err := db.Select("id", "name").
		Where("name IN ? AND tenant_id = ?", tags, tenant).
		Find(&foundTags).Error; err != nil {
		return nil, err
	}

	foundNames := make(map[string]bool, len(foundTags))
	tagIds := make([]string, len(foundTags))
	for i, tag := range foundTags {
		foundNames[tag.Name] = true
		tagIds[i] = tag.ID
	}
	for _, name := range tags {
		if !foundNames[name] {
			return nil, fmt.Errorf("tag %q not found", name)
		}
	}

	err := db.Preload("MediaTags").
		Preload("TaggedAnimals").
		Model(&shtypes.MediaFile{}).
		Joins("JOIN media_file_tags mft ON mft.media_file_id = media_files.id").
		Where("media_files.tenant_id = ?", tenant).
		Where("mft.tag_id IN ?", tagIds).
		Group("media_files.id").
		Find(&mediaFiles).Error

	if err != nil {
		return nil, err
	}

	return mediaFiles, nil
}

func GetMediaFilesByAnimalIds(animalIds []string, tenant string) ([]shtypes.MediaFile, error) {
	var mediaFiles []shtypes.MediaFile

	err := db.Preload("MediaTags").
		Preload("TaggedAnimals").
		Model(&shtypes.MediaFile{}).
		Joins("JOIN media_file_animals mfa ON mfa.media_file_id = media_files.id").
		Where("media_files.tenant_id = ?", tenant).
		Where("mfa.animal_id IN ?", animalIds).
		Group("media_files.id").
		Find(&mediaFiles).Error

	if err != nil {
		return nil, err
	}

	return mediaFiles, nil
}

func GetAllTenantsMedia(tenant string) ([]shtypes.MediaFile, error) {
	var mediaFiles []shtypes.MediaFile

	//TODO loading the full animal here is kinda overkill, we just need the IDs
	err := db.Preload("MediaTags").Preload("TaggedAnimals").Find(&mediaFiles).
		Where("media_files.tenant_id = ?", tenant).
		Find(&mediaFiles).Error

	if err != nil {
		return nil, err
	}

	return mediaFiles, nil
}

func DeleteMediaFileMeta(id string, tenant string) error {
	if err := db.Unscoped().Where("id = ? AND tenant_id = ?", id, tenant).Delete(&shtypes.MediaFile{}).Error; err != nil {
		return err
	}
	return nil
}

func SetSizesGenerated(media *shtypes.MediaFile) error {
	media.SizesGenerated = true
	if err := db.Save(&media).Error; err != nil {
		return err
	}
	return nil
}

func CreateTag(tag *shtypes.Tag) error {
	if err := db.Create(&tag).Error; err != nil {
		return err
	}
	return nil
}

func UpdateTagColor(id string, tenant string, color string) (*shtypes.Tag, error) {
	var tag shtypes.Tag
	if err := db.Where("id = ? AND tenant_id = ?", id, tenant).First(&tag).Error; err != nil {
		return nil, err
	}
	if err := db.Model(&tag).Update("color", color).Error; err != nil {
		return nil, err
	}
	return &tag, nil
}

func DeleteTag(id string, tenant string) error {
	if err := db.Unscoped().Where("id = ? AND tenant_id = ?", id, tenant).Delete(&shtypes.Tag{}).Error; err != nil {
		return err
	}
	return nil
}

func GetAllTags(tenant string) ([]shtypes.Tag, error) {
	var tags []shtypes.Tag
	if err := db.Where("tenant_id = ?", tenant).Find(&tags).Error; err != nil {
		return nil, err
	}
	return tags, nil
}

func GetTagByName(name string, tenant string) (*shtypes.Tag, error) {
	var tag shtypes.Tag
	if err := db.Where("name = ? AND tenant_id = ?", name, tenant).First(&tag).Error; err != nil {
		return nil, err
	}
	return &tag, nil
}

func SaveMedia(media *shtypes.MediaFile) error {
	if err := db.Save(media).Error; err != nil {
		return err
	}
	if err := db.Model(media).Association("MediaTags").Replace(media.MediaTags); err != nil {
		return err
	}
	if err := db.Model(media).Association("TaggedAnimals").Replace(media.TaggedAnimals); err != nil {
		return err
	}
	return nil
}

// Adds tags to a media file and keeps its existing tags and animals
func AppendMediaTags(media *shtypes.MediaFile, tags []*shtypes.Tag) error {
	if len(tags) == 0 {
		return nil
	}
	return db.Model(media).Association("MediaTags").Append(tags)
}

// Adds animals to a media file and keeps its existing tags and animals
func AppendMediaAnimals(media *shtypes.MediaFile, animals []*shtypes.Animal) error {
	if len(animals) == 0 {
		return nil
	}
	return db.Model(media).Association("TaggedAnimals").Append(animals)
}

// Adds and removes tags on multiple media files of a tenant in a single transaction and returns the updated media files
func BulkUpdateMediaTags(mediaIds []string, addTagIds []string, removeTagIds []string, tenant string) ([]shtypes.MediaFile, error) {
	var mediaFiles []shtypes.MediaFile

	err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("id IN ? AND tenant_id = ?", mediaIds, tenant).Find(&mediaFiles).Error; err != nil {
			return err
		}
		if len(mediaFiles) != len(mediaIds) {
			return fmt.Errorf("one or more media files not found")
		}

		var addTags, removeTags []shtypes.Tag
		if len(addTagIds) > 0 {
			if err := tx.Where("id IN ? AND tenant_id = ?", addTagIds, tenant).Find(&addTags).Error; err != nil {
				return err
			}
			if len(addTags) != len(addTagIds) {
				return fmt.Errorf("one or more tags not found")
			}
		}
		if len(removeTagIds) > 0 {
			if err := tx.Where("id IN ? AND tenant_id = ?", removeTagIds, tenant).Find(&removeTags).Error; err != nil {
				return err
			}
		}

		if len(addTags) > 0 {
			rows := make([]map[string]any, 0, len(mediaFiles)*len(addTags))
			for _, m := range mediaFiles {
				for _, t := range addTags {
					rows = append(rows, map[string]any{"media_file_id": m.ID, "tag_id": t.ID})
				}
			}
			if err := tx.Table("media_file_tags").Clauses(clause.OnConflict{DoNothing: true}).Create(&rows).Error; err != nil {
				return err
			}
		}
		if len(removeTags) > 0 {
			ids := make([]string, len(removeTags))
			for i, t := range removeTags {
				ids[i] = t.ID
			}
			if err := tx.Exec("DELETE FROM media_file_tags WHERE media_file_id IN ? AND tag_id IN ?", mediaIds, ids).Error; err != nil {
				return err
			}
		}

		return tx.Preload("MediaTags").Preload("TaggedAnimals").
			Where("id IN ? AND tenant_id = ?", mediaIds, tenant).
			Find(&mediaFiles).Error
	})

	if err != nil {
		return nil, err
	}
	return mediaFiles, nil
}

// returns media files that are not hard-linked to any database entry. This does NOT yet mean they can safely be deleted,
// as they might be used in articles (stored as JSON in the Database)
func FindUnlinkedMediaFiles(tenant string) ([]shtypes.MediaFile, error) {
	var mediaFiles []shtypes.MediaFile

	// i hate this, but is there an alternativer?
	err := db.
		Joins("LEFT JOIN animals a ON a.portrait_id = media_files.id").
		Joins("LEFT JOIN team_members t ON t.portrait_id = media_files.id").
		Joins("LEFT JOIN tenant_configurations tc ON tc.logo_header_id = media_files.id OR tc.logo_small_id = media_files.id OR tc.favicon_id = media_files.id").
		Joins("LEFT JOIN blog_entries be ON be.thumbnail_id = media_files.id").
		Where("media_files.tenant_id = ?", tenant).
		Where("a.portrait_id IS NULL").
		Where("t.portrait_id IS NULL").
		Where("tc.id IS NULL").
		Where("be.thumbnail_id IS NULL").
		Where(`NOT EXISTS (
			SELECT 1 FROM home_found_entries h
			WHERE h.tenant_id = media_files.tenant_id
			AND jsonb_path_exists(h.content::jsonb, '$.MediaFiles[*].ID ? (@ == $id)', jsonb_build_object('id', media_files.id::text))
		)`).
		Find(&mediaFiles).Error

	if err != nil {
		return nil, err
	}
	return mediaFiles, nil
}
