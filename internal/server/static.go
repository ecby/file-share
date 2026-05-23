package server

import (
	"io/fs"
	"net/http"
	"path"
	"strings"
)

func (server Server) serveWebAsset(response http.ResponseWriter, request *http.Request) {
	if request.Method != http.MethodGet && request.Method != http.MethodHead {
		http.NotFound(response, request)
		return
	}

	requestPath := strings.TrimPrefix(path.Clean(request.URL.Path), "/")
	if requestPath == "." || requestPath == "" {
		requestPath = "index.html"
	}

	if fileExists(server.webDist, requestPath) {
		http.ServeFileFS(response, request, server.webDist, requestPath)
		return
	}
	http.ServeFileFS(response, request, server.webDist, "index.html")
}

func fileExists(files fs.FS, name string) bool {
	info, err := fs.Stat(files, name)
	return err == nil && !info.IsDir()
}
