package handlers

import (
	"net/http"
	"sheltify-backend/repository"
	"sheltify-backend/shtypes"
)

func SavePage(w http.ResponseWriter, r *http.Request) {
	page, err := validateRequestBody[*shtypes.Page](w, r)
	if err != nil {
		return
	}

	if err := repository.SavePage(page); err != nil {
		failedResponse(w, r, "Could not save page", err)
	} else {
		okResponse(w, page)
	}
}

func DeletePagesByIds(w http.ResponseWriter, r *http.Request) {
	DefaultDeleteByIds[*shtypes.Page](w, r, true)
}
