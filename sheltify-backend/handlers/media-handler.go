package handlers

import (
	"encoding/json"
	"fmt"
	"mime/multipart"
	"net/http"
	"path/filepath"
	"sheltify-backend/logger"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
	"slices"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

func GetMediaByTags(w http.ResponseWriter, r *http.Request) {
	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		return
	}
	tagsString := r.URL.Query().Get("tags")

	var medias []shtypes.MediaFile
	if tagsString == "" {
		medias, err = repository.GetAllTenantsMedia(tenant)
	} else {
		tags := strings.Split(tagsString, ",")
		medias, err = repository.GetMediaFilesByTags(tags, tenant)
	}
	if err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, medias)
}

type mediaByIdsRequest struct {
	IDs []string
}

func GetMediaByIds(w http.ResponseWriter, r *http.Request) {
	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		return
	}

	var req mediaByIdsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		badRequestResponse(w, r, "Invalid request payload: "+err.Error())
		return
	}
	for _, id := range req.IDs {
		if _, err := uuid.Parse(id); err != nil {
			badRequestResponse(w, r, "Invalid media id: "+id)
			return
		}
	}

	var medias []shtypes.MediaFile
	if err := repository.DefaultGetByIDs(req.IDs, tenant, &medias, "MediaTags", "TaggedAnimals"); err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, medias)
}

func GetMediaByAnimalIDs(w http.ResponseWriter, r *http.Request) {
	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		return
	}
	animalIdsString := r.URL.Query().Get("animalIds")

	var medias []shtypes.MediaFile
	if animalIdsString == "" {
		medias, err = repository.GetAllTenantsMedia(tenant)
	} else {
		animalIds := strings.Split(animalIdsString, ",")
		medias, err = repository.GetMediaFilesByAnimalIds(animalIds, tenant)
	}
	if err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, medias)
}

// larger uploads are buffered on disk instead of in memory
const uploadMemoryBytes = 50 << 20

var scaledImageSizes = []string{"thumbnail", "small", "medium", "large", "xlarge"}

type storedUpload struct {
	fileName string
	header   *multipart.FileHeader
}

// parseUpload reads the multipart form of the request. Call cleanUp when the uploaded files are stored.
func parseUpload(w http.ResponseWriter, r *http.Request) (cleanUp func(), ok bool) {
	if err := r.ParseMultipartForm(uploadMemoryBytes); err != nil {
		badRequestResponse(w, r, "Der Upload konnte nicht gelesen werden: "+err.Error())
		return nil, false
	}
	return func() { r.MultipartForm.RemoveAll() }, true
}

func uploadedFile(r *http.Request, field string) *multipart.FileHeader {
	if headers := r.MultipartForm.File[field]; len(headers) > 0 {
		return headers[0]
	}
	return nil
}

// imageUploads returns the uploaded files of the image: an svg or its scaled webps.
// It also sets the largest size of the image. Answers with 400 if the files don't fit the file name.
func imageUploads(w http.ResponseWriter, r *http.Request, media *shtypes.MediaFile) (uploads []storedUpload, ok bool) {
	svg := uploadedFile(r, "svg")
	if (svg != nil) != shtypes.IsSvgFileName(media.OriginalFileName) {
		badRequestResponse(w, r, "FileName must end with .svg exactly when an svg is uploaded")
		return nil, false
	}
	if svg != nil {
		media.LargestAvailableSize = "xlarge"
		return []storedUpload{{media.ID + ".svg", svg}}, true
	}

	for _, size := range scaledImageSizes {
		if header := uploadedFile(r, size); header != nil {
			uploads = append(uploads, storedUpload{media.ID + "_" + size + ".webp", header})
			media.LargestAvailableSize = size
		}
	}
	if len(uploads) == 0 {
		badRequestResponse(w, r, "Keine Datei hochgeladen")
		return nil, false
	}
	return uploads, true
}

func storeUploads(uploads []storedUpload) error {
	for _, upload := range uploads {
		if err := services.StoreUpload(upload.header, upload.fileName); err != nil {
			return err
		}
	}
	return nil
}

// createMedia stores a new media file with the tags and animals of the request. Returns false after answering with an error.
func createMedia(w http.ResponseWriter, r *http.Request, media *shtypes.MediaFile, uploads []storedUpload) bool {
	if errMessage := media.Validate(); errMessage != "" {
		badRequestResponse(w, r, errMessage)
		return false
	}
	if err := repository.CreateMediaFileMeta(media); err != nil {
		failedResponse(w, r, "Failed to store Metadata", err)
		return false
	}

	if err := storeUploads(uploads); err != nil {
		failedResponse(w, r, "Die Datei konnte nicht gespeichert werden", err)
		services.DeleteMedia([]string{media.ID}, media.TenantID)
		return false
	}

	if err := services.AddTagsToMedia(media, splitList(r.FormValue("Tags"))); err != nil {
		logger.RequestError(r, media.ID, fmt.Errorf("could not add tags: %w", err))
	}
	if err := services.AddAnimalsToMedia(media, splitList(r.FormValue("AnimalIDs"))); err != nil {
		logger.RequestError(r, media.ID, fmt.Errorf("could not add animals: %w", err))
	}
	return true
}

func newMediaFromForm(r *http.Request) *shtypes.MediaFile {
	media := &shtypes.MediaFile{
		OriginalFileName: r.FormValue("FileName"),
		Title:            r.FormValue("Title"),
		Description:      r.FormValue("Description"),
	}
	media.ID = uuid.NewString()
	media.TenantID = services.UserFromRequest(r).TenantID
	return media
}

func UploadFiles(w http.ResponseWriter, r *http.Request) {
	cleanUp, ok := parseUpload(w, r)
	if !ok {
		return
	}
	defer cleanUp()

	file := uploadedFile(r, "File")
	if file == nil {
		badRequestResponse(w, r, "Keine Datei hochgeladen")
		return
	}

	media := newMediaFromForm(r)
	media.NonImage = true
	media.FocusX, media.FocusY = 0.5, 0.5
	media.LargestAvailableSize = "original"

	fileName := media.ID + filepath.Ext(media.OriginalFileName)
	if !createMedia(w, r, media, []storedUpload{{fileName, file}}) {
		return
	}
	logger.Created(r, media.ID)
	createdResponse(w, media)
}

func UploadScaledWebps(w http.ResponseWriter, r *http.Request) {
	cleanUp, ok := parseUpload(w, r)
	if !ok {
		return
	}
	defer cleanUp()

	focusX, errX := strconv.ParseFloat(r.FormValue("FocusX"), 32)
	focusY, errY := strconv.ParseFloat(r.FormValue("FocusY"), 32)
	if errX != nil || errY != nil {
		badRequestResponse(w, r, "FocusX and FocusY must be numbers")
		return
	}

	media := newMediaFromForm(r)
	media.FocusX, media.FocusY = float32(focusX), float32(focusY)

	uploads, ok := imageUploads(w, r, media)
	if !ok || !createMedia(w, r, media, uploads) {
		return
	}

	services.SetStoredImageSize(media)
	if err := repository.UpdateMediaFileSize(media.ID, media.Width, media.Height); err != nil {
		logger.RequestError(r, media.ID, fmt.Errorf("could not store the image size: %w", err))
	}
	logger.Created(r, media.ID)
	createdResponse(w, media)
}

// ReplaceWebps replaces the stored files of an image and keeps its tags, animals and other data.
func ReplaceWebps(w http.ResponseWriter, r *http.Request) {
	id, err := idFromParameter(w, r)
	if err != nil {
		return
	}
	cleanUp, ok := parseUpload(w, r)
	if !ok {
		return
	}
	defer cleanUp()

	media, err := repository.GetMediaFileMetaById(id, services.UserFromRequest(r).TenantID)
	if err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	if fileName := r.FormValue("FileName"); fileName != "" {
		media.OriginalFileName = fileName
	}

	uploads, ok := imageUploads(w, r, media)
	if !ok {
		return
	}
	if err := storeUploads(uploads); err != nil {
		failedResponse(w, r, "Die Datei konnte nicht gespeichert werden", err)
		return
	}

	newFileNames := make([]string, len(uploads))
	for i, upload := range uploads {
		newFileNames[i] = upload.fileName
	}
	if err := services.DeleteUploadsOfMedia(id, newFileNames...); err != nil {
		logger.RequestError(r, id, fmt.Errorf("could not delete the replaced files: %w", err))
	}

	services.SetStoredImageSize(media)
	if err := repository.SaveMediaFileMeta(media); err != nil {
		failedResponse(w, r, "Medium konnte nicht gespeichert werden", err)
		return
	}
	logger.Saved(r, id)
	okResponse(w, media)
}

func DeleteMedia(w http.ResponseWriter, r *http.Request) {
	ids := idsFromQuery(r)
	user := services.UserFromRequest(r)

	if len(ids) == 0 {
		badRequestResponse(w, r, "Nichts zu löschen")
		return
	}

	notDeletedIds := services.DeleteMedia(ids, user.TenantID)
	deletedIds := []string{}

	for _, id := range ids {
		if !slices.Contains(notDeletedIds, id) {
			deletedIds = append(deletedIds, id)
		}
	}

	if len(notDeletedIds) == len(ids) {
		badRequestResponse(w, r, "Dateien konnten nicht gelöscht werden - werden sie noch verwendet?")
	} else if len(notDeletedIds) > 0 {
		badRequestResponse(w, r, "Einige Dateien konnten nicht gelöscht werden - werden sie noch verwendet?")
	} else {
		emptyOkResponse(w)
	}
	logger.Deleted(r, deletedIds)
}

func GetAllTags(w http.ResponseWriter, r *http.Request) {
	tenant, err := tenantFromParameter(w, r)

	if err != nil {
		return
	}

	tags, err := repository.GetAllTags(tenant)
	if err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, tags)
}

func CreateTag(w http.ResponseWriter, r *http.Request) {
	tag, err := validateRequestBody[*shtypes.Tag](w, r)
	if err != nil {
		return
	}
	if err := repository.CreateTag(tag); err != nil {
		failedResponse(w, r, "Could not create mediatag", err)
	} else {
		logger.Saved(r, tag.Name)
		createdResponse(w, tag)
	}
}

func UpdateTagColor(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	user := services.UserFromRequest(r)
	if user == nil || user.TenantID == "" {
		forbiddenResponse(w, r, "users tenant could not be determined")
		return
	}
	if id == "" {
		badRequestResponse(w, r, "tag id must be provided")
		return
	}

	req, err := parseRequestBody[struct{ Color string }](w, r)
	if err != nil {
		return
	}
	if req.Color == "" {
		badRequestResponse(w, r, "Color must be provided")
		return
	}

	tag, err := repository.UpdateTagColor(id, user.TenantID, req.Color)
	if err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	logger.Saved(r, tag.Name)
	okResponse(w, tag)
}

func DeleteTag(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	user := services.UserFromRequest(r)

	if id == "" {
		badRequestResponse(w, r, "tag id must be provided")
		return
	}

	if err := repository.DeleteTag(id, user.TenantID); err != nil {
		failedResponse(w, r, "Could not delete tag", err)
	} else {
		logger.Deleted(r, id)
		emptyOkResponse(w)
	}
}

func SaveMedia(w http.ResponseWriter, r *http.Request) {
	media, err := validateRequestBody[*shtypes.MediaFile](w, r)
	if err != nil {
		return
	}

	user := services.UserFromRequest(r)

	// Only tags and animals of the tenant may be linked, whatever the client sent.
	tagNames := []string{}
	for _, tag := range media.MediaTags {
		if tag != nil && tag.Name != "" {
			tagNames = append(tagNames, tag.Name)
		}
	}
	if media.MediaTags, err = repository.FindOrCreateTags(tagNames, user.TenantID); err != nil {
		failedResponse(w, r, "Could not update media", err)
		return
	}
	animalIds := []string{}
	for _, animal := range media.TaggedAnimals {
		if animal != nil {
			animalIds = append(animalIds, animal.ID)
		}
	}
	if media.TaggedAnimals, err = services.AnimalsOfTenant(animalIds, user.TenantID); err != nil {
		failedResponse(w, r, "Could not update media", err)
		return
	}

	// the size belongs to the stored files, which are only changed by uploads
	if stored, err := repository.GetMediaFileMetaById(media.ID, user.TenantID); err == nil {
		media.Width, media.Height = stored.Width, stored.Height
	}

	if err := repository.SaveMedia(media); err != nil {
		failedResponse(w, r, "Could not update media", err)
	} else {
		logger.Saved(r, media.ID)
		okResponse(w, media)
	}
}

type bulkMediaTagsRequest struct {
	MediaIDs     []string
	AddTagIDs    []string
	RemoveTagIDs []string
}

func BulkUpdateMediaTags(w http.ResponseWriter, r *http.Request) {
	user := services.UserFromRequest(r)
	if user == nil || user.TenantID == "" {
		forbiddenResponse(w, r, "users tenant could not be determined")
		return
	}

	var req bulkMediaTagsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		badRequestResponse(w, r, "Invalid request payload: "+err.Error())
		return
	}
	if len(req.MediaIDs) == 0 || len(req.AddTagIDs)+len(req.RemoveTagIDs) == 0 {
		badRequestResponse(w, r, "Keine Medien oder Tags angegeben")
		return
	}

	media, err := repository.BulkUpdateMediaTags(req.MediaIDs, req.AddTagIDs, req.RemoveTagIDs, user.TenantID)
	if err != nil {
		failedResponse(w, r, "Could not update media tags", err)
		return
	}
	logger.Saved(r, strings.Join(req.MediaIDs, ","))
	okResponse(w, media)
}

// FindUnusedMediaFiles returns the media files of the tenant that are not used anywhere and can be deleted.
func FindUnusedMediaFiles(w http.ResponseWriter, r *http.Request) {
	user := services.UserFromRequest(r)

	mediaFiles, err := repository.FindUnusedMediaFiles(user.TenantID)
	if err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, mediaFiles)
}
