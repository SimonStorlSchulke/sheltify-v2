package handlers

import (
	"net/http"
	"path/filepath"
	"slices"
	"strings"

	"github.com/go-chi/chi/v5"
)

// passiveFileTypes are shown by browsers without running scripts of the file.
var passiveFileTypes = []string{
	".webp", ".png", ".jpg", ".jpeg", ".gif", ".avif", ".bmp", ".ico",
	".pdf", ".mp4", ".webm", ".mov", ".mp3", ".ogg", ".wav",
}

func FileServer(r chi.Router, path string, root http.FileSystem) {
	if strings.ContainsAny(path, "{}*") {
		panic("FileServer does not permit any URL parameters.")
	}

	if path != "/" && path[len(path)-1] != '/' {
		r.Get(path, http.RedirectHandler(path+"/", http.StatusMovedPermanently).ServeHTTP)
		path += "/"
	}
	path += "*"

	r.Get(path, func(w http.ResponseWriter, r *http.Request) {
		rctx := chi.RouteContext(r.Context())
		pathPrefix := strings.TrimSuffix(rctx.RoutePattern(), "/*")
		if strings.HasSuffix(r.URL.Path, "/") {
			// http.FileServer would list all files of the directory
			http.NotFound(w, r)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if !slices.Contains(passiveFileTypes, strings.ToLower(filepath.Ext(r.URL.Path))) {
			// prevent scripts inside uploaded svgs and html files from running when the file is opened directly
			w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox")
		}
		if r.URL.Query().Has("v") {
			// versioned urls (?v=<last change>, see getImagePath in sheltify-lib) change whenever the file is replaced
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		}
		fs := http.StripPrefix(pathPrefix, http.FileServer(root))
		fs.ServeHTTP(w, r)
	})
}
