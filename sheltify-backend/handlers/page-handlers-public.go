package handlers

import (
	"net/http"
	"sheltify-backend/repository"
	"sheltify-backend/shtypes"
)

func GetPages(w http.ResponseWriter, r *http.Request) {
	var pages []*shtypes.Page
	DefaultGetAll(w, r, &pages)
}

func GetPageByPath(w http.ResponseWriter, r *http.Request) {
	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		return
	}
	path := r.URL.Query().Get("path")

	page, err := repository.GetPageByPath(tenant, path)

	if err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, page)
}
