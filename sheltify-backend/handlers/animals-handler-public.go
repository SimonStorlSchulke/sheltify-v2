package handlers

import (
	"net/http"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"
)

func GetAnimalById(w http.ResponseWriter, r *http.Request) {
	var animal shtypes.Animal
	DefaultGetById(w, r, &animal, "Portrait")
}

func GetFilteredAnimals(w http.ResponseWriter, r *http.Request) {
	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		return
	}

	animalsFilter, err := services.BuildAnimalsFilterFromBody(r.Body)
	if err != nil {
		http.Error(w, "invalid filter", http.StatusBadRequest)
		return
	}
	animals, err := repository.GetFilteredAnimals(animalsFilter, tenant)

	if err != nil {
		http.NotFound(w, r)
		return
	}
	okResponse(w, animals)
}

func GetAnimalsByArticleId(w http.ResponseWriter, r *http.Request) {
	id, err := idFromParameter(w, r)
	if err != nil {
		return
	}
	var animal shtypes.Animal
	DefaultGetByField(w, r, "article_id", id, &animal, "Portrait")
}

func GetAnimals(w http.ResponseWriter, r *http.Request) {
	var animals []*shtypes.Animal
	DefaultGetAll(w, r, &animals, "Portrait")
}

func GetAnimalUpdates(w http.ResponseWriter, r *http.Request) {
	days := chi.URLParam(r, "days")

	if days == "" {
		badRequestResponse(w, r, "days must be provided")
		return
	}

	daysInt, err := strconv.Atoi(days)
	if err != nil {
		badRequestResponse(w, r, "invalid days parameter")
		return
	}

	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		return
	}

	maxArticles := 0
	if maxParam := r.URL.Query().Get("max"); maxParam != "" {
		maxArticles, err = strconv.Atoi(maxParam)
		if err != nil || maxArticles < 0 {
			badRequestResponse(w, r, "invalid max parameter")
			return
		}
	}

	date := time.Now().AddDate(0, 0, -daysInt)

	animals, err := repository.GetAnimalsByArticleContentUpdatedAt(date, maxArticles, tenant)
	if err != nil {
		internalServerErrorResponse(w, r, "could not fetch animals")
		return
	}

	okResponse(w, animals)
}

func GetLastModifiedAnimals(w http.ResponseWriter, r *http.Request) {
	var animals []*shtypes.Animal
	DefaultGetLastModified(w, r, &animals, "Portrait")
}
