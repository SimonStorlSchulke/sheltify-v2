package repository

import (
	"sheltify-backend/shtypes"

	"gorm.io/gorm"
)

func GetArticleById(id int) (*shtypes.Article, error) {
	var article shtypes.Article
	if err := db.Where("id = ?", id).First(&article).Error; err != nil {
		return nil, err
	}
	return &article, nil
}

func SaveArticle(article *shtypes.Article) error {
	if err := db.Save(&article).Error; err != nil {
		return err
	}
	return nil
}

// DeleteArticles unlinks the animals of the articles itself instead of relying on the
// ON DELETE SET NULL constraint, which databases created before it was introduced lack.
func DeleteArticles(ids []string, tenantId string) error {
	return db.Transaction(func(tx *gorm.DB) error {
		err := tx.Model(&shtypes.Animal{}).
			Unscoped().
			Where("tenant_id = ? AND article_id IN ?", tenantId, ids).
			UpdateColumn("article_id", nil).
			Error
		if err != nil {
			return err
		}

		return tx.Unscoped().
			Where("tenant_id = ? AND id IN ?", tenantId, ids).
			Delete(&shtypes.Article{}).
			Error
	})
}
