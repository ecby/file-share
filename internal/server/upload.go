package server

import (
	"errors"
	"mime/multipart"
	"net/http"
	"path/filepath"
	"time"

	"github.com/google/uuid"

	"file-share/internal/storage"
	"file-share/internal/store"
)

func (server Server) uploadFile(response http.ResponseWriter, request *http.Request) {
	maxBytes := server.settings.MaxUploadMB * 1024 * 1024
	request.Body = http.MaxBytesReader(response, request.Body, maxBytes+(1<<20))

	reader, err := request.MultipartReader()
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "multipart form is required")
		return
	}

	filePart, originalFilename, err := nextUploadedFile(reader)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, err.Error())
		return
	}
	defer filePart.Close()

	id := uuid.NewString()
	savedFile, err := storage.SaveUploadedFile(server.settings.StorageDir, id, originalFilename, filePart, maxBytes)
	if errors.Is(err, storage.ErrFileTooLarge) {
		server.writeError(response, http.StatusRequestEntityTooLarge, "file exceeds upload limit")
		return
	}
	if err != nil {
		server.writeError(response, http.StatusInternalServerError, "save upload failed")
		return
	}

	file := store.FileRecord{
		ID:          id,
		Filename:    originalFilename,
		SizeBytes:   savedFile.SizeBytes,
		MimeType:    savedFile.MimeType,
		StoragePath: savedFile.StoragePath,
		CreatedAt:   time.Now().UTC(),
	}
	if err := server.repository.CreateFile(request.Context(), file); err != nil {
		storage.RemoveStoredFile(server.settings.StorageDir, savedFile.StoragePath)
		server.writeError(response, http.StatusInternalServerError, "record upload failed")
		return
	}

	server.writeJSON(response, http.StatusCreated, server.fileItem(request, file))
}

func nextUploadedFile(reader *multipart.Reader) (*multipart.Part, string, error) {
	for {
		part, err := reader.NextPart()
		if err != nil {
			return nil, "", errors.New("file field is required")
		}
		if part.FormName() != "file" {
			part.Close()
			continue
		}
		filename := filepath.Base(part.FileName())
		if filename == "." || filename == string(filepath.Separator) || filename == "" {
			part.Close()
			return nil, "", errors.New("filename is required")
		}
		return part, filename, nil
	}
}
