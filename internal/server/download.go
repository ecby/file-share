package server

import (
	"fmt"
	"net/http"
	"net/url"
	"path/filepath"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"file-share/internal/storage"
)

func (server Server) downloadFile(response http.ResponseWriter, request *http.Request) {
	id := chi.URLParam(request, "id")
	if _, err := uuid.Parse(id); err != nil {
		http.NotFound(response, request)
		return
	}

	file, found, err := server.repository.FindFile(request.Context(), id)
	if err != nil {
		http.Error(response, "download failed", http.StatusInternalServerError)
		return
	}
	if !found || fileExpired(file.CreatedAt, server.settings.Cleanup.RetentionDays) {
		http.NotFound(response, request)
		return
	}
	if chi.URLParam(request, "filename") != file.Filename {
		http.NotFound(response, request)
		return
	}

	storedFile, err := storage.OpenStoredFile(server.settings.StorageDir, file.StoragePath)
	if err != nil {
		http.NotFound(response, request)
		return
	}
	defer storedFile.Close()

	info, err := storedFile.Stat()
	if err != nil {
		http.Error(response, "download failed", http.StatusInternalServerError)
		return
	}

	response.Header().Set("Content-Type", file.MimeType)
	response.Header().Set("Content-Disposition", contentDisposition(file.Filename))
	http.ServeContent(response, request, file.Filename, info.ModTime(), storedFile)
}

func fileExpired(createdAt time.Time, retentionDays int) bool {
	expiresAt := createdAt.Add(time.Duration(retentionDays) * 24 * time.Hour)
	return !time.Now().Before(expiresAt)
}

func contentDisposition(filename string) string {
	quotedName := url.PathEscape(filepath.Base(filename))
	return fmt.Sprintf("attachment; filename*=UTF-8''%s", quotedName)
}
