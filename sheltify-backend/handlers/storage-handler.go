package handlers

import (
	"net/http"
	"sheltify-backend/repository"
	"sheltify-backend/services"
)

type storageUsageResponse struct {
	Uploads       services.UploadsUsage
	DatabaseBytes int64
	// LargestTables is only filled for SUPERADMIN.
	LargestTables []repository.TableSize
}

func GetStorageUsage(w http.ResponseWriter, r *http.Request) {
	user := services.UserFromRequest(r)
	if user == nil || (user.Role != "SUPERADMIN" && user.Role != "ADMIN") {
		forbiddenResponse(w, r, "Only admins can view the storage usage")
		return
	}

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

	response := storageUsageResponse{Uploads: uploads, DatabaseBytes: databaseBytes}
	if user.Role == "SUPERADMIN" {
		response.LargestTables, err = repository.GetLargestTables(10)
		if err != nil {
			internalServerErrorResponse(w, r, "Could not read table sizes: "+err.Error())
			return
		}
	}
	okResponse(w, response)
}
