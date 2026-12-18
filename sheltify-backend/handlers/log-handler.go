package handlers

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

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

const minLogRetentionDays = 30

type deleteLogsResponse struct {
	Deleted int64
}

func DeleteOldLogs(w http.ResponseWriter, r *http.Request) {
	if !CheckSuperUserRole(w, r) {
		return
	}
	days, err := strconv.Atoi(r.URL.Query().Get("olderThanDays"))
	if err != nil || days < minLogRetentionDays {
		badRequestResponse(w, r, fmt.Sprintf("olderThanDays must be a number of at least %d", minLogRetentionDays))
		return
	}
	deleted, err := repository.DeleteLogsBefore(time.Now().AddDate(0, 0, -days))
	if err != nil {
		internalServerErrorResponse(w, r, "Could not delete logs: "+err.Error())
		return
	}
	okResponse(w, deleteLogsResponse{Deleted: deleted})
}
