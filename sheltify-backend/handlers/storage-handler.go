package handlers

import (
	"net/http"
	"sheltify-backend/repository"
	"sheltify-backend/services"
)

type storageUsageResponse struct {
	Uploads       services.UploadsUsage
	DatabaseBytes int64
	LargestTables []repository.TableSize
}

func GetStorageUsage(w http.ResponseWriter, r *http.Request) {
	if !CheckSuperUserRole(w, r) {
		return
	}
	user := services.UserFromRequest(r)

	uploads, err := services.GetUploadsUsage(user.TenantID)
	if err != nil {
		internalServerErrorResponse(w, r, "Could not read uploads folder: "+err.Error())
		return
	}

	databaseBytes, err := repository.GetDatabaseSize()
	if err != nil {
		internalServerErrorResponse(w, r, "Could not read database size: "+err.Error())
		return
	}

	largestTables, err := repository.GetLargestTables(10)
	if err != nil {
		internalServerErrorResponse(w, r, "Could not read table sizes: "+err.Error())
		return
	}
	okResponse(w, storageUsageResponse{Uploads: uploads, DatabaseBytes: databaseBytes, LargestTables: largestTables})
}
