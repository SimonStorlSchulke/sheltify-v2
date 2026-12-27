package services

import (
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"os"
	"path/filepath"
	"sheltify-backend/repository"
	"sheltify-backend/shtypes"
	"slices"
	"strings"
)

const uploadsDir = "uploads"

// StoreUpload saves the uploaded file under the file name in the uploads folder.
func StoreUpload(upload *multipart.FileHeader, fileName string) (err error) {
	uploadedFile, err := upload.Open()
	if err != nil {
		return err
	}
	defer uploadedFile.Close()

	if err := os.MkdirAll(uploadsDir, os.ModePerm); err != nil {
		return err
	}

	storedFile, err := os.Create(filepath.Join(uploadsDir, fileName))
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, storedFile.Close()) }()

	_, err = io.Copy(storedFile, uploadedFile)
	return err
}

// DeleteMedia deletes the tenant's media files and returns the ids of those that could not be deleted.
func DeleteMedia(ids []string, tenant string) []string {
	notDeletedIds := []string{}
	for _, id := range ids {
		if err := repository.DeleteMediaFileMeta(id, tenant); err != nil {
			fmt.Printf("could not delete media file %q: %v\n", id, err)
			notDeletedIds = append(notDeletedIds, id)
			continue
		}
		if err := DeleteUploadsOfMedia(id); err != nil {
			fmt.Printf("could not delete the uploads of media file %q: %v\n", id, err)
		}
	}
	return notDeletedIds
}

// DeleteUploadsOfMedia deletes the stored files of the media file except those with the file names in keep.
func DeleteUploadsOfMedia(id string, keep ...string) error {
	// a shorter id would be the prefix of files of other media
	if len(id) != mediaIDLength {
		return fmt.Errorf("invalid media id %q", id)
	}

	files, err := os.ReadDir(uploadsDir)
	if err != nil {
		return fmt.Errorf("failed to read directory: %w", err)
	}

	var errs []error
	for _, file := range files {
		if strings.HasPrefix(file.Name(), id) && !slices.Contains(keep, file.Name()) {
			errs = append(errs, os.Remove(filepath.Join(uploadsDir, file.Name())))
		}
	}
	return errors.Join(errs...)
}

func AddTagsToMedia(mediaFile *shtypes.MediaFile, tagNames []string) error {
	tags, err := repository.FindOrCreateTags(tagNames, mediaFile.TenantID)
	if err != nil {
		return err
	}
	return repository.AppendMediaTags(mediaFile, tags)
}

func AddAnimalsToMedia(mediaFile *shtypes.MediaFile, animalIds []string) error {
	animals, err := AnimalsOfTenant(animalIds, mediaFile.TenantID)
	if err != nil {
		return err
	}
	return repository.AppendMediaAnimals(mediaFile, animals)
}

// AnimalsOfTenant returns the animals with these ids. Animals of other tenants are left out.
func AnimalsOfTenant(ids []string, tenant string) ([]*shtypes.Animal, error) {
	var animals []*shtypes.Animal
	err := repository.DefaultGetByIDs(ids, tenant, &animals)
	return animals, err
}
