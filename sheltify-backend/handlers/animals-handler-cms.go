package handlers

import (
	"fmt"
	"net/http"
	"sheltify-backend/logger"
	"sheltify-backend/repository"
	"sheltify-backend/shtypes"
)

func SaveAnimal(w http.ResponseWriter, r *http.Request) {
	skipUpdateModicationDate := r.URL.Query().Get("updateModificationDate") == "false"
	animal, err := validatePublishable[*shtypes.Animal](w, r)
	if err != nil {
		return
	}

	if animal.Portrait != nil {
		animal.PortraitID = &animal.Portrait.ID //TODO.. ugly
	} else {
		animal.PortraitID = nil
	}

	if repository.SaveAnimal(animal, skipUpdateModicationDate) != nil {
		internalServerErrorResponse(w, r, fmt.Sprintf("Could not save animal: %v", animal.ID))
	} else {
		logger.Saved(r, animal.ID)
		okResponse(w, animal)
	}
}

func DeleteAnimalsByIds(w http.ResponseWriter, r *http.Request) {
	DefaultDeleteByIds[*shtypes.Animal](w, r, true)
}
