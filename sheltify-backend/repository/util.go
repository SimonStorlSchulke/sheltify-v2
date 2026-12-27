package repository

import (
	"github.com/lib/pq"
	"gorm.io/gorm/clause"
)

func DefaultGetAll[T any](tenant string, out *[]T, preloads ...string) error {
	q := db

	for _, p := range preloads {
		q = q.Preload(p)
	}

	if err := q.Where("tenant_id = ?", tenant).Find(out).Error; err != nil {
		return err
	}
	return nil
}

func DefaultGetByID[T any](id string, tenant string, out *T, preloads ...string) error {
	q := db
	for _, p := range preloads {
		q = q.Preload(p)
	}
	if err := q.Where("tenant_id = ? AND id = ?", tenant, id).First(out).Error; err != nil {
		return err
	}
	return nil
}

// BelongsToOtherTenant reports whether an entry of the model's type with this id is stored for another tenant.
// Saving writes the whole row by its id, so it has to be checked before saving anything a client sent.
func BelongsToOtherTenant(model any, id string, tenant string) (bool, error) {
	var count int64
	err := db.Unscoped().Model(model).Where("id = ? AND tenant_id <> ?", id, tenant).Count(&count).Error
	return count > 0, err
}

// DefaultGetByIDs returns the entries in the order of the ids.
func DefaultGetByIDs[T any](ids []string, tenant string, out *[]T, preloads ...string) error {

	if len(ids) == 0 {
		var empty []T
		*out = empty
		return nil
	}

	q := db

	for _, p := range preloads {
		q = q.Preload(p)
	}

	return q.
		Where("tenant_id = ? AND id IN ?", tenant, ids).
		Order(clause.OrderBy{Expression: clause.Expr{SQL: "array_position(?::text[], id::text)", Vars: []any{pq.Array(ids)}}}).
		Find(out).Error
}

func DefaultGetLastModified[T any](tenant string, amount int, out *T, preloads ...string) error {
	q := db
	for _, p := range preloads {
		q = q.Preload(p)
	}

	err := q.
		Where("tenant_id = ?", tenant).
		Order("updated_at DESC").
		Limit(amount).
		Find(out).Error

	if err != nil {
		return err
	}
	return nil
}

func DefaultGetByField[T any](field string, value any, tenant string, out *T, preloads ...string) error {
	q := db
	for _, p := range preloads {
		q = q.Preload(p)
	}
	if err := q.Where("tenant_id = ?", tenant).Where(field+" = ?", value).Find(out).Error; err != nil {
		return err
	}
	return nil
}

func DefaultDeleteByIDS[T any](ids []string, tenantId string) error {
	var model T

	return db.
		Unscoped().
		Where("tenant_id = ?", tenantId).
		Where("id IN ?", ids).
		Delete(&model).
		Error
}

// DeleteOrphanedArticles deletes the articles that belong to nothing. New articles are spared, because
// the admin saves an article before it links it to its animal, page or blog entry.
func DeleteOrphanedArticles(tenantId string) error {
	sql := `
      DELETE FROM articles
      WHERE tenant_id = ?
        AND created_at < now() - interval '1 hour'
        AND id NOT IN (SELECT article_id FROM animals WHERE tenant_id = ? AND article_id IS NOT NULL)
        AND id NOT IN (SELECT article_id FROM pages WHERE tenant_id = ? AND article_id IS NOT NULL)
        AND id NOT IN (SELECT article_id FROM blog_entries WHERE tenant_id = ? AND article_id IS NOT NULL)
    `
	return db.Exec(sql, tenantId, tenantId, tenantId, tenantId).Error
}
