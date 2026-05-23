package server

import (
	"crypto/subtle"
	"net/http"
	"strings"
)

func (server Server) requireToken(next http.Handler) http.Handler {
	return http.HandlerFunc(func(response http.ResponseWriter, request *http.Request) {
		token := bearerToken(request.Header.Get("Authorization"))
		if !server.tokenAllowed(token) {
			server.writeError(response, http.StatusUnauthorized, "invalid token")
			return
		}
		next.ServeHTTP(response, request)
	})
}

func (server Server) verifyToken(response http.ResponseWriter, request *http.Request) {
	response.WriteHeader(http.StatusNoContent)
}

func bearerToken(authorization string) string {
	const prefix = "Bearer "
	if !strings.HasPrefix(authorization, prefix) {
		return ""
	}
	return strings.TrimSpace(strings.TrimPrefix(authorization, prefix))
}

func (server Server) tokenAllowed(candidate string) bool {
	if candidate == "" {
		return false
	}
	for _, token := range server.settings.Tokens {
		if len(candidate) == len(token) && subtle.ConstantTimeCompare([]byte(candidate), []byte(token)) == 1 {
			return true
		}
	}
	return false
}
