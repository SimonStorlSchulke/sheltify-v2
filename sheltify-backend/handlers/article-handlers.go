package handlers

import (
	"fmt"
	"net/http"
	"sheltify-backend/logger"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
)

func GetArticle(w http.ResponseWriter, r *http.Request) {
	var article shtypes.Article
	DefaultGetById(w, r, &article)
}

func GetArticles(w http.ResponseWriter, r *http.Request) {
	var articles []*shtypes.Article
	DefaultGetAll(w, r, &articles)
}

func SaveArticle(w http.ResponseWriter, r *http.Request) {
	article, err := validateRequestBody[*shtypes.Article](w, r)
	if err != nil {
		return
	}

	if article.ID != "" && !checkMayEditArticles(w, r, []string{article.ID}) {
		return
	}

	if repository.SaveArticle(article) != nil {
		internalServerErrorResponse(w, r, fmt.Sprintf("Could not save article: %v", article.ID))
	} else {
		logger.Saved(r, article.ID)
		okResponse(w, article)
	}
}

// checkMayEditArticles requires the permission for every kind of entry the articles belong to.
// Articles that belong to nothing yet can be edited by everyone who may edit some kind of article.
func checkMayEditArticles(w http.ResponseWriter, r *http.Request, ids []string) bool {
	usage, err := repository.GetArticleUsage(ids)
	if err != nil {
		internalServerErrorResponse(w, r, "Could not determine what the article belongs to: "+err.Error())
		return false
	}
	user := services.UserFromRequest(r)
	for permission, isRequired := range map[string]bool{
		shtypes.PermissionAnimals: usage.ByAnimals,
		shtypes.PermissionPages:   usage.ByPages,
		shtypes.PermissionBlogs:   usage.ByBlogs,
	} {
		if isRequired && !user.HasPermission(permission) {
			missingPermissionResponse(w, r, permission)
			return false
		}
	}
	return true
}

func DeleteArticles(w http.ResponseWriter, r *http.Request) {
	user := services.UserFromRequest(r)
	if user.TenantID == "" {
		return
	}
	ids, err := idsFromQuery(w, r)
	if err != nil {
		return
	}

	if !checkMayEditArticles(w, r, ids) {
		return
	}

	if err := repository.DeleteArticles(ids, user.TenantID); err != nil {
		internalServerErrorResponse(w, r, fmt.Sprintf("Failed deleting articles %v: %v", ids, err))
		return
	}
	logger.Deleted(r, ids)
	emptyOkResponse(w)
}
