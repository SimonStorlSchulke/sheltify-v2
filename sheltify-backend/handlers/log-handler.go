package handlers

import (
	"net/http"
	"strconv"

	"sheltify-backend/repository"
)

func GetLogs(w http.ResponseWriter, r *http.Request) {
	if !CheckSuperUserRole(w, r) {
		return
	}
	limit, err := strconv.Atoi(r.URL.Query().Get("limit"))
	if err != nil || limit <= 0 || limit > 1000 {
		limit = 200
	}
	logs, err := repository.GetLogs(r.URL.Query().Get("level"), limit)
	if err != nil {
		internalServerErrorResponse(w, r, err.Error())
		return
	}
	okResponse(w, logs)
}
