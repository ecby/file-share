package server

import (
	"log"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"file-share/internal/storage"
	"file-share/internal/store"
)

type fileItem struct {
	ID        string    `json:"id"`
	Filename  string    `json:"filename"`
	SizeBytes int64     `json:"size_bytes"`
	MimeType  string    `json:"mime_type"`
	URL       string    `json:"url"`
	ExpiresAt time.Time `json:"expires_at"`
	CreatedAt time.Time `json:"created_at"`
}

func (server Server) listFiles(response http.ResponseWriter, request *http.Request) {
	files, err := server.repository.ListActiveFiles(request.Context(), server.settings.Cleanup.RetentionDays)
	if err != nil {
		server.writeError(response, http.StatusInternalServerError, "list files failed")
		return
	}

	items := make([]fileItem, 0, len(files))
	for _, file := range files {
		items = append(items, server.fileItem(request, file))
	}
	server.writeJSON(response, http.StatusOK, map[string][]fileItem{"items": items})
}

func (server Server) deleteFile(response http.ResponseWriter, request *http.Request) {
	id := chi.URLParam(request, "id")
	if _, err := uuid.Parse(id); err != nil {
		server.writeError(response, http.StatusNotFound, "file not found")
		return
	}

	file, found, err := server.repository.DeleteFile(request.Context(), id)
	if err != nil {
		server.writeError(response, http.StatusInternalServerError, "delete file failed")
		return
	}
	if !found {
		server.writeError(response, http.StatusNotFound, "file not found")
		return
	}

	if err := storage.RemoveStoredFile(server.settings.StorageDir, file.StoragePath); err != nil {
		log.Printf("delete file: remove %s: %v", file.ID, err)
	}
	response.WriteHeader(http.StatusNoContent)
}

func (server Server) fileItem(request *http.Request, file store.FileRecord) fileItem {
	return fileItem{
		ID:        file.ID,
		Filename:  file.Filename,
		SizeBytes: file.SizeBytes,
		MimeType:  file.MimeType,
		URL:       server.downloadURL(request, file),
		CreatedAt: file.CreatedAt,
		ExpiresAt: file.CreatedAt.Add(time.Duration(server.settings.Cleanup.RetentionDays) * 24 * time.Hour),
	}
}
