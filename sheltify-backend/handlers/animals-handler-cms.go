package handlers

import (
	"fmt"
	"net/http"
	"sheltify-backend/logger"
	"sheltify-backend/repository"
	"sheltify-backend/services"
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

type animalPatronsRequest struct {
	ID      string
	Patrons string
}

// UpdateAnimal saves the whole animal, or only its patrons if the user may not edit more than those.
func UpdateAnimal(w http.ResponseWriter, r *http.Request) {
	user := services.UserFromRequest(r)
	if user.HasPermission(shtypes.PermissionAnimals) {
		SaveAnimal(w, r)
		return
	}

	request, err := parseRequestBody[animalPatronsRequest](w, r)
	if err != nil {
		return
	}
	keepModificationDate := r.URL.Query().Get("updateModificationDate") == "false"
	if err := repository.UpdateAnimalPatrons(request.ID, user.TenantID, request.Patrons, user.Name, keepModificationDate); err != nil {
		internalServerErrorResponse(w, r, fmt.Sprintf("Could not save patrons of animal: %v", request.ID))
		return
	}

	var animal shtypes.Animal
	if err := repository.DefaultGetByID(request.ID, user.TenantID, &animal, "Portrait"); err != nil {
		http.NotFound(w, r)
		return
	}
	logger.Saved(r, animal.ID)
	okResponse(w, animal)
}

func DeleteAnimalsByIds(w http.ResponseWriter, r *http.Request) {
	DefaultDeleteByIds[*shtypes.Animal](w, r, true)
}
