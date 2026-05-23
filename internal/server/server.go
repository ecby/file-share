package server

import (
	"encoding/json"
	"io/fs"
	"net/http"
	"net/url"
	"strings"

	"github.com/go-chi/chi/v5"

	"file-share/internal/config"
	"file-share/internal/store"
)

type Server struct {
	settings   config.Settings
	repository *store.Repository
	webDist    fs.FS
}

func New(settings config.Settings, repository *store.Repository, webDist fs.FS) http.Handler {
	server := Server{
		settings:   settings,
		repository: repository,
		webDist:    webDist,
	}

	router := chi.NewRouter()
	router.Post("/api/auth/verify", server.requireToken(http.HandlerFunc(server.verifyToken)).ServeHTTP)
	router.Group(func(protected chi.Router) {
		protected.Use(server.requireToken)
		protected.Post("/api/upload", server.uploadFile)
		protected.Get("/api/files", server.listFiles)
		protected.Delete("/api/files/{id}", server.deleteFile)
	})
	router.Get("/d/{id}/{filename}", server.downloadFile)
	router.Get("/*", server.serveWebAsset)
	return router
}

func (server Server) writeJSON(response http.ResponseWriter, status int, body any) {
	response.Header().Set("Content-Type", "application/json")
	response.WriteHeader(status)
	if body != nil {
		json.NewEncoder(response).Encode(body)
	}
}

func (server Server) writeError(response http.ResponseWriter, status int, message string) {
	server.writeJSON(response, status, map[string]string{"error": message})
}

func (server Server) downloadURL(request *http.Request, file store.FileRecord) string {
	baseURL := strings.TrimRight(server.baseURL(request), "/")
	return baseURL + "/d/" + file.ID + "/" + escapePathSegment(file.Filename)
}

func (server Server) baseURL(request *http.Request) string {
	if server.settings.BaseURL != "" {
		return server.settings.BaseURL
	}

	proto := firstForwardedValue(request.Header.Get("X-Forwarded-Proto"))
	host := firstForwardedValue(request.Header.Get("X-Forwarded-Host"))
	if proto == "" {
		if request.TLS != nil {
			proto = "https"
		} else {
			proto = "http"
		}
	}
	if host == "" {
		host = request.Host
	}
	return proto + "://" + host
}

func firstForwardedValue(value string) string {
	if value == "" {
		return ""
	}
	return strings.TrimSpace(strings.Split(value, ",")[0])
}

func escapePathSegment(value string) string {
	return url.PathEscape(value)
}
