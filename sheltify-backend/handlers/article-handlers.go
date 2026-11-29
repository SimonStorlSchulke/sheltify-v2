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

	if repository.SaveArticle(article) != nil {
		internalServerErrorResponse(w, r, fmt.Sprintf("Could not save article: %v", article.ID))
	} else {
		logger.Saved(r, article.ID)
		okResponse(w, article)
	}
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

	if err := repository.DeleteArticles(ids, user.TenantID); err != nil {
		internalServerErrorResponse(w, r, fmt.Sprintf("Failed deleting articles %v: %v", ids, err))
		return
	}
	logger.Deleted(r, ids)
	emptyOkResponse(w)
}
