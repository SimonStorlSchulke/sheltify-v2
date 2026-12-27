package handlers

import (
	"bytes"
	"encoding/json"
	"net/http"
	"sheltify-backend/services"
	"strings"

	"github.com/go-chi/chi/v5"
)

// internalFields are meant for CMS users only. LastModifiedBy contains names that users log in with.
var internalFields = []string{"InternalNote", "NotesIntern", "LastModifiedBy"}

// StripInternalFields removes the internalFields from JSON responses unless the request comes from
// an authenticated CMS user of the requested tenant (or a SUPERADMIN).
func StripInternalFields(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if mayReadInternalFields(r) {
			next.ServeHTTP(w, r)
			return
		}

		buffered := &bufferedResponseWriter{header: http.Header{}, status: http.StatusOK}
		next.ServeHTTP(buffered, r)

		body := buffered.body.Bytes()
		if strings.HasPrefix(buffered.header.Get("Content-Type"), "application/json") {
			stripped, err := stripInternalFieldsFromJson(body)
			if err != nil {
				internalServerErrorResponse(w, r, "Could not process the response")
				return
			}
			body = stripped
		}

		for key, values := range buffered.header {
			w.Header()[key] = values
		}
		w.Header().Del("Content-Length")
		w.WriteHeader(buffered.status)
		w.Write(body)
	})
}

func mayReadInternalFields(r *http.Request) bool {
	user, err := services.Authorize(r)
	if err != nil || user == nil {
		return false
	}
	if user.IsSuperadmin() {
		return true
	}
	tenant := chi.URLParam(r, "tenant")
	return tenant != "" && user.TenantID == tenant
}

func stripInternalFieldsFromJson(body []byte) ([]byte, error) {
	decoder := json.NewDecoder(bytes.NewReader(body))
	decoder.UseNumber()
	var data any
	if err := decoder.Decode(&data); err != nil {
		return nil, err
	}
	removeInternalFields(data)

	var out bytes.Buffer
	encoder := json.NewEncoder(&out)
	encoder.SetEscapeHTML(true)
	if err := encoder.Encode(data); err != nil {
		return nil, err
	}
	return out.Bytes(), nil
}

func removeInternalFields(value any) {
	switch v := value.(type) {
	case map[string]any:
		for _, field := range internalFields {
			delete(v, field)
		}
		for _, child := range v {
			removeInternalFields(child)
		}
	case []any:
		for _, child := range v {
			removeInternalFields(child)
		}
	}
}

type bufferedResponseWriter struct {
	header http.Header
	body   bytes.Buffer
	status int
}

func (b *bufferedResponseWriter) Header() http.Header         { return b.header }
func (b *bufferedResponseWriter) Write(p []byte) (int, error) { return b.body.Write(p) }
func (b *bufferedResponseWriter) WriteHeader(status int)      { b.status = status }
