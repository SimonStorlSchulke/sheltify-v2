package repository

import (
	"database/sql"
	"encoding/json"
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

// UpdateMediaFileSize sets only the size, so it neither overwrites concurrent changes nor counts as an edit (UpdatedAt).
func UpdateMediaFileSize(id string, width int, height int) error {
	return db.Model(&shtypes.MediaFile{}).Where("id = ?", id).UpdateColumns(map[string]interface{}{"width": width, "height": height}).Error
}

func GetImagesWithoutSize() ([]*shtypes.MediaFile, error) {
	var media []*shtypes.MediaFile
	// non_image is NULL for media files created before the column existed
	if err := db.Where("non_image IS NOT TRUE AND (width = 0 OR width IS NULL)").Find(&media).Error; err != nil {
		return nil, err
	}
	return media, nil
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

// FindUnusedMediaFiles returns the media files of the tenant that are neither referenced by a database entry
// nor used in an article or a home found entry.
func FindUnusedMediaFiles(tenant string) ([]shtypes.MediaFile, error) {
	usedIDs, err := findUsedMediaIDs(tenant)
	if err != nil {
		return nil, err
	}

	var mediaFiles []shtypes.MediaFile
	if err := db.Where("tenant_id = ?", tenant).Find(&mediaFiles).Error; err != nil {
		return nil, err
	}

	unused := make([]shtypes.MediaFile, 0)
	for _, mediaFile := range mediaFiles {
		if _, used := usedIDs[mediaFile.ID]; !used {
			unused = append(unused, mediaFile)
		}
	}
	return unused, nil
}

func findUsedMediaIDs(tenant string) (map[string]struct{}, error) {
	used := make(map[string]struct{})

	var linkedIDs []string
	err := db.Raw(`
		SELECT id FROM (
			SELECT portrait_id::text AS id FROM animals WHERE tenant_id = @tenant
			UNION SELECT portrait_id::text FROM team_members
			UNION SELECT unnest(ARRAY[logo_header_id::text, logo_small_id::text, favicon_id::text, share_image_id::text]) FROM tenant_configurations WHERE tenant_id = @tenant
			UNION SELECT thumbnail_id::text FROM blog_entries WHERE tenant_id = @tenant
		) linked WHERE id IS NOT NULL`, sql.Named("tenant", tenant)).
		Scan(&linkedIDs).Error
	if err != nil {
		return nil, err
	}
	for _, id := range linkedIDs {
		used[id] = struct{}{}
	}

	jsonQueries := []string{
		"SELECT structure FROM articles WHERE tenant_id = ? AND deleted_at IS NULL",
		"SELECT content FROM home_found_entries WHERE tenant_id = ? AND deleted_at IS NULL",
	}
	for _, query := range jsonQueries {
		if err := collectMediaIDsFromJSONColumn(query, tenant, used); err != nil {
			return nil, err
		}
	}
	return used, nil
}

func collectMediaIDsFromJSONColumn(query string, tenant string, ids map[string]struct{}) error {
	rows, err := db.Raw(query, tenant).Rows()
	if err != nil {
		return err
	}
	defer rows.Close()

	for rows.Next() {
		var raw []byte
		if err := rows.Scan(&raw); err != nil {
			return err
		}
		if len(raw) == 0 {
			continue
		}
		var value interface{}
		if err := json.Unmarshal(raw, &value); err != nil {
			return err
		}
		collectMediaIDs(value, ids)
	}
	return rows.Err()
}

// collectMediaIDs adds the IDs of all media files nested in the value. Media files are recognized by their LargestAvailableSize field.
func collectMediaIDs(value interface{}, ids map[string]struct{}) {
	switch v := value.(type) {
	case map[string]interface{}:
		if _, isMediaFile := v["LargestAvailableSize"]; isMediaFile {
			if id, ok := v["ID"].(string); ok && id != "" {
				ids[id] = struct{}{}
			}
			return
		}
		for _, child := range v {
			collectMediaIDs(child, ids)
		}
	case []interface{}:
		for _, child := range v {
			collectMediaIDs(child, ids)
		}
	}
}
