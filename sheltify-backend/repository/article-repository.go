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

// ArticleUsage tells which kinds of entries an article belongs to.
type ArticleUsage struct {
	ByAnimals bool
	ByPages   bool
	ByBlogs   bool
}

func GetArticleUsage(ids []string) (ArticleUsage, error) {
	var usage ArticleUsage
	if len(ids) == 0 {
		return usage, nil
	}
	for _, check := range []struct {
		model any
		used  *bool
	}{
		{&shtypes.Animal{}, &usage.ByAnimals},
		{&shtypes.Page{}, &usage.ByPages},
		{&shtypes.BlogEntry{}, &usage.ByBlogs},
	} {
		var count int64
		if err := db.Model(check.model).Where("article_id IN ?", ids).Count(&count).Error; err != nil {
			return usage, err
		}
		*check.used = count > 0
	}
	return usage, nil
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
