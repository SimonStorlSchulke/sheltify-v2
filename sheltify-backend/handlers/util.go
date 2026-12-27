package handlers

import (
	"encoding/json"
	"errors"
	"net/http"
	"sheltify-backend/logger"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
)

func idFromParameter(w http.ResponseWriter, r *http.Request) (string, error) {
	id := chi.URLParam(r, "id")

	if id == "" {
		badRequestResponse(w, r, "id must be provided")
		return "", errors.New("id not provided")
	}
	return id, nil
}

// returns list of ids from comma separated queryparameter (?ids=1,2,3,4)
func idsFromQuery(r *http.Request) []string {
	return splitList(r.URL.Query().Get("ids"))
}

// splitList returns the non-empty entries of a comma separated list
func splitList(list string) []string {
	return strings.FieldsFunc(list, func(char rune) bool { return char == ',' })
}

func tenantFromParameter(w http.ResponseWriter, r *http.Request) (string, error) {
	tenant := chi.URLParam(r, "tenant")

	if tenant == "" {
		badRequestResponse(w, r, "tenant must be provided (api/{tenant Identifier}/...)")
		return "", errors.New("tenant not provided")
	}
	return tenant, nil
}

func okResponse(w http.ResponseWriter, content any) {
	jsonResponse(w, http.StatusOK, content)
}

func emptyOkResponse(w http.ResponseWriter) {
	w.WriteHeader(http.StatusOK)
}

func createdResponse(w http.ResponseWriter, content any) {
	jsonResponse(w, http.StatusCreated, content)
}

func badRequestResponse(w http.ResponseWriter, r *http.Request, why string) {
	logger.Warn(r, why)
	http.Error(w, why, http.StatusBadRequest)
}

func forbiddenResponse(w http.ResponseWriter, r *http.Request, why string) {
	logger.Warn(r, why)
	http.Error(w, why, http.StatusForbidden)
}

func internalServerErrorResponse(w http.ResponseWriter, r *http.Request, why string) {
	logger.Error(r, why)
	http.Error(w, why, http.StatusInternalServerError)
}

// loadErrorResponse answers with 404 if the entry does not exist, else with 500.
func loadErrorResponse(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, repository.ErrNotFound) {
		http.NotFound(w, r)
		return
	}
	failedResponse(w, r, "Daten konnten nicht geladen werden", err)
}

// failedResponse logs the error and answers with the message only, so no internals get out.
func failedResponse(w http.ResponseWriter, r *http.Request, message string, err error) {
	logger.Error(r, message+": "+err.Error())
	http.Error(w, message, http.StatusInternalServerError)
}

func jsonResponse(w http.ResponseWriter, statusCode int, content any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	json.NewEncoder(w).Encode(content)
}

func DefaultGetAll[T shtypes.Validatable](w http.ResponseWriter, r *http.Request, out *[]T, preloads ...string) {
	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		return
	}
	if err := repository.DefaultGetAll(tenant, out, preloads...); err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, out)
}

func DefaultGetById[T any](w http.ResponseWriter, r *http.Request, out *T, preloads ...string) {
	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		return
	}
	id, err := idFromParameter(w, r)
	if err != nil {
		return
	}
	if err := repository.DefaultGetByID(id, tenant, out, preloads...); err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, out)
}

func DefaultGetLastModified[T any](w http.ResponseWriter, r *http.Request, out *[]T, preloads ...string) {
	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		return
	}

	amount := r.URL.Query().Get("amount")
	if amount == "" {
		amount = "10"
	}

	amountInt, err := strconv.Atoi(amount)
	if err != nil {
		badRequestResponse(w, r, "amount must be a number")
		return
	}

	if err := repository.DefaultGetLastModified(tenant, amountInt, out, preloads...); err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, out)
}

func DefaultGetByField[T any](w http.ResponseWriter, r *http.Request, field string, value any, out *T, preloads ...string) {
	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		return
	}
	if err := repository.DefaultGetByField(field, value, tenant, out, preloads...); err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, out)
}

func DefaultDeleteByIds[T shtypes.Validatable](w http.ResponseWriter, r *http.Request, deleteOrphanedArticles bool) {
	user := services.UserFromRequest(r)
	if user.TenantID == "" {
		forbiddenResponse(w, r, "users tenant could not be determined")
		return
	}
	ids := idsFromQuery(r)
	if len(ids) == 0 {
		badRequestResponse(w, r, "Nichts zu löschen")
		return
	}

	if err := repository.DefaultDeleteByIDS[T](ids, user.TenantID); err != nil {
		failedResponse(w, r, "Löschen fehlgeschlagen", err)
		return
	}
	logger.Deleted(r, ids)

	if deleteOrphanedArticles {
		if err := repository.DeleteOrphanedArticles(user.TenantID); err != nil {
			logger.Error(r, "Could not delete orphaned articles: "+err.Error())
		}
	}
	emptyOkResponse(w)
}

func CheckSuperUserRole(w http.ResponseWriter, r *http.Request) bool {
	currentUser := services.UserFromRequest(r)
	if currentUser == nil || !currentUser.IsSuperadmin() {
		forbiddenResponse(w, r, "Only SUPERADMIN can perform this action")
		return false
	}
	return true
}
