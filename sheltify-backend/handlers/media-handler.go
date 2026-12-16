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
		internalServerErrorResponse(w, r, err.Error())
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
	if err := repository.DefaultGetByIDs(req.IDs, tenant, &medias); err != nil {
		internalServerErrorResponse(w, r, err.Error())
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
		internalServerErrorResponse(w, r, err.Error())
		return
	}
	okResponse(w, medias)
}

func AddAnimalsToMedia(w http.ResponseWriter, r *http.Request) {
	mediaId := chi.URLParam(r, "mediaId")
	animalIds := r.URL.Query().Get("animalIds")

	if mediaId == "" || animalIds == "" {
		badRequestResponse(w, r, "mediaId and animalIds must be provided")
		return
	}

	user := services.UserFromRequest(r)

	err := services.AddAnimalsToMedia(mediaId, strings.Split(animalIds, ","), user.TenantID)

	if err != nil {
		internalServerErrorResponse(w, r, fmt.Sprintf("Could not add animals to media: %v", err))
		return
	}

	emptyOkResponse(w)
}

func UploadFiles(w http.ResponseWriter, r *http.Request) {
	// upload 50 MB max
	r.ParseMultipartForm(50 << 20)

	user := services.UserFromRequest(r)

	uploadedFiles := []multipart.File{}

	uuid := uuid.NewString()

	entity := shtypes.MediaFile{
		NonImage:         true,
		OriginalFileName: r.FormValue("FileName"),
		Title:            r.FormValue("Title"),
		Description:      r.FormValue("Description"),
		FocusX:           0.5,
		FocusY:           0.5,
	}

	entity.ID = uuid
	entity.TenantID = user.TenantID

	//for _, sizeLabel := range sizeNames {
	uploadedFile, _, err := r.FormFile("File")
	if err == nil {
		uploadedFiles = append(uploadedFiles, uploadedFile)
		fmt.Println("Uploaded file")
		entity.LargestAvailableSize = "original"
		defer uploadedFile.Close()
	}
	//}

	errMessage := entity.Validate()
	if errMessage != "" {
		badRequestResponse(w, r, errMessage)
		return
	}

	err = repository.CreateMediaFileMeta(&entity)
	if err != nil {
		internalServerErrorResponse(w, r, "Failed to store Metadata")
		return
	}

	tagsStr := r.FormValue("Tags")
	fmt.Println("Tags received:", tagsStr)

	fmt.Println("Tags received:", tagsStr)
	if tagsStr != "" {
		tags := strings.Split(tagsStr, ",")
		services.AddTagToMedia(uuid, tags, user.TenantID)
	}

	animalIDsStr := r.FormValue("AnimalIDs")
	if animalIDsStr != "" {
		animalIDs := strings.Split(animalIDsStr, ",")
		services.AddAnimalsToMedia(uuid, animalIDs, user.TenantID)
	}

	for _, uploadedFile := range uploadedFiles {

		filename := uuid + filepath.Ext(entity.OriginalFileName)
		savePath := filepath.Join("uploads", filename)
		fmt.Println(savePath)

		err = services.StoreMultiPartFile(uploadedFile, savePath)
		if err != nil {
			internalServerErrorResponse(w, r, err.Error())
			repository.DeleteMediaFileMeta(uuid, user.TenantID)
			return
		}
	}
	logger.Created(r, uuid)
	createdResponse(w, entity)
}

func UploadScaledWebps(w http.ResponseWriter, r *http.Request) {

	// upload 50 MB max
	r.ParseMultipartForm(50 << 20)

	user := services.UserFromRequest(r)

	uploadedFiles := []multipart.File{}

	sizeNames := []string{"thumbnail", "small", "medium", "large", "xlarge"}

	uuid := uuid.NewString() //TODO can I avoid doing this manually here?

	focusX, err1 := strconv.ParseFloat(r.FormValue("FocusX"), 32)
	focusY, err2 := strconv.ParseFloat(r.FormValue("FocusY"), 32)

	entity := shtypes.MediaFile{
		NonImage:         false,
		OriginalFileName: r.FormValue("FileName"),
		Title:            r.FormValue("Title"),
		Description:      r.FormValue("Description"),
		FocusX:           float32(focusX),
		FocusY:           float32(focusY),
	}

	entity.ID = uuid
	entity.TenantID = user.TenantID

	for _, sizeLabel := range sizeNames {
		uploadedFile, _, err := r.FormFile(sizeLabel)
		if err == nil {
			uploadedFiles = append(uploadedFiles, uploadedFile)
			fmt.Println("Uploaded file for size:", sizeLabel)
			entity.LargestAvailableSize = sizeLabel
			defer uploadedFile.Close()
		}
	}

	svgFile, _, svgErr := r.FormFile("svg")
	if svgErr == nil {
		defer svgFile.Close()
		entity.LargestAvailableSize = "xlarge"
	}

	if (svgErr == nil) != shtypes.IsSvgFileName(entity.OriginalFileName) {
		badRequestResponse(w, r, "FileName must end with .svg exactly when an svg is uploaded")
		return
	}

	if err1 != nil || err2 != nil {
		badRequestResponse(w, r, "FocusX and FocusY must be numbers")
		return
	}

	errMessage := entity.Validate()
	if errMessage != "" {
		badRequestResponse(w, r, errMessage)
		return
	}

	err := repository.CreateMediaFileMeta(&entity)
	if err != nil {
		internalServerErrorResponse(w, r, "Failed to store Metadata")
		return
	}

	tagsStr := r.FormValue("Tags")
	fmt.Println("Tags received:", tagsStr)

	fmt.Println("Tags received:", tagsStr)
	if tagsStr != "" {
		tags := strings.Split(tagsStr, ",")
		services.AddTagToMedia(uuid, tags, user.TenantID)
	}

	animalIDsStr := r.FormValue("AnimalIDs")
	if animalIDsStr != "" {
		animalIDs := strings.Split(animalIDsStr, ",")
		services.AddAnimalsToMedia(uuid, animalIDs, user.TenantID)
	}

	for i, uploadedFile := range uploadedFiles {

		filename := uuid + "_" + sizeNames[i] + ".webp"
		savePath := filepath.Join("uploads", filename)
		fmt.Println(savePath)

		err = services.StoreMultiPartFile(uploadedFile, savePath)
		if err != nil {
			internalServerErrorResponse(w, r, err.Error())
			repository.DeleteMediaFileMeta(uuid, user.TenantID)
			return
		}
	}

	if svgErr == nil {
		if err = services.StoreMultiPartFile(svgFile, filepath.Join("uploads", uuid+".svg")); err != nil {
			internalServerErrorResponse(w, r, err.Error())
			repository.DeleteMediaFileMeta(uuid, user.TenantID)
			return
		}
	}

	services.SetStoredImageSize(&entity)
	if err = repository.UpdateMediaFileSize(uuid, entity.Width, entity.Height); err != nil {
		fmt.Println("could not store the image size:", err)
	}
	logger.Created(r, uuid)
	createdResponse(w, entity)
}

func ReplaceWebps(w http.ResponseWriter, r *http.Request) {
	id, err := idFromParameter(w, r)

	// upload 50 MB max
	r.ParseMultipartForm(50 << 20)

	user := services.UserFromRequest(r)

	uploadedFiles := []multipart.File{}

	sizeNames := []string{"thumbnail", "small", "medium", "large", "xlarge"}

	entity, err := repository.GetMediaFileMetaById(id)

	if entity.TenantID != user.TenantID {
		forbiddenResponse(w, r, "Bild gehört anderer Organisation")
		return
	}

	if fileName := r.FormValue("FileName"); fileName != "" {
		entity.OriginalFileName = fileName
	}

	svgFile, _, svgErr := r.FormFile("svg")
	if svgErr == nil {
		defer svgFile.Close()
	}
	if (svgErr == nil) != shtypes.IsSvgFileName(entity.OriginalFileName) {
		badRequestResponse(w, r, "FileName must end with .svg exactly when an svg is uploaded")
		return
	}

	services.DeleteUploadsWithPrefix(id)

	if svgErr == nil {
		entity.LargestAvailableSize = "xlarge"
		if err = services.StoreMultiPartFile(svgFile, filepath.Join("uploads", id+".svg")); err != nil {
			internalServerErrorResponse(w, r, err.Error())
			return
		}
	}

	for _, sizeLabel := range sizeNames {
		uploadedFile, _, err := r.FormFile(sizeLabel)
		if err == nil {
			uploadedFiles = append(uploadedFiles, uploadedFile)
			fmt.Println("Uploaded file for size:", sizeLabel)
			entity.LargestAvailableSize = sizeLabel
			defer uploadedFile.Close()
		}
	}

	for i, uploadedFile := range uploadedFiles {

		filename := id + "_" + sizeNames[i] + ".webp"
		savePath := filepath.Join("uploads", filename)
		fmt.Println(savePath)

		err = services.StoreMultiPartFile(uploadedFile, savePath)
		if err != nil {
			internalServerErrorResponse(w, r, err.Error())
			repository.DeleteMediaFileMeta(id, user.TenantID)
			return
		}
	}

	services.SetStoredImageSize(entity)
	err = repository.SaveMedia(entity)
	if err != nil {
		internalServerErrorResponse(w, r, "Medium konnte nicht gespoeichert werden: "+err.Error())
		return
	}
	okResponse(w, entity)
}

func DeleteMedia(w http.ResponseWriter, r *http.Request) {
	ids, err := idsFromQuery(w, r)
	if err != nil {
		return
	}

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
		internalServerErrorResponse(w, r, "Could not retrieve tags")
		return
	}
	okResponse(w, tags)
}

func CreateTag(w http.ResponseWriter, r *http.Request) {
	tag, err := validateRequestBody[*shtypes.Tag](w, r)
	if err != nil {
		return
	}
	if repository.CreateTag(tag) != nil {
		internalServerErrorResponse(w, r, "Could not create mediatag")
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
		logger.RequestError(r, id, err)
		internalServerErrorResponse(w, r, "Could not update tag")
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
		logger.RequestError(r, id, err)
		internalServerErrorResponse(w, r, "Could not delete tag")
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

	for _, tag := range media.MediaTags {
		tagEntity, _ := repository.GetTagByName(tag.Name, user.TenantID)
		if tagEntity == nil {
			tag := shtypes.Tag{Name: tag.Name}
			tag.TenantID = user.TenantID
			repository.CreateTag(&tag)
		}
	}

	// the size belongs to the stored files, which are only changed by uploads
	if stored, err := repository.GetMediaFileMetaById(media.ID); err == nil {
		media.Width, media.Height = stored.Width, stored.Height
	}

	if repository.SaveMedia(media) != nil {
		internalServerErrorResponse(w, r, "Could not update media")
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
		internalServerErrorResponse(w, r, "Could not update media tags: "+err.Error())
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
		internalServerErrorResponse(w, r, "Could not retrieve media files")
		return
	}
	okResponse(w, mediaFiles)
}
