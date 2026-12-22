package main

import (
	"sheltify-backend/handlers"
	"sheltify-backend/shtypes"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/httprate"
)

func initRoutes(r *chi.Mux) {
	r.Post("/admin/api/login", handlers.Login)
	r.Get("/admin/api/logout", handlers.Logout)

	rPublicApi := chi.NewRouter()
	rPublicApi.Use(handlers.StripInternalNotes)
	publicRoutes(rPublicApi)
	r.Mount("/api/{tenant}", rPublicApi)

	rAdminApi := chi.NewRouter()
	rAdminApi.Use(handlers.AuthMiddleware)
	rAdminApi.Use(handlers.SetNeedsRebuild)
	adminRoutes(rAdminApi)
	r.Mount("/admin/api", rAdminApi)

	rFormApi := chi.NewRouter()
	rFormApi.Use(httprate.LimitByIP(5, time.Minute))
	rFormApi.Post("/submit", handlers.FormSubmit)
	r.Mount("/api/{tenant}/forms", rFormApi)
}

func publicRoutes(r *chi.Mux) {
	r.Get("/animals/{id}", handlers.GetAnimalById)
	r.Post("/animals/filtered", handlers.GetFilteredAnimals)
	r.Get("/animals/by-article/{id}", handlers.GetAnimalsByArticleId)
	r.Get("/animals/updates/{days}", handlers.GetAnimalUpdates)
	r.Get("/animals", handlers.GetAnimals)
	r.Get("/home-found-entries", handlers.GetHomeFoundEntries)
	r.Get("/home-found-entries/{id}", handlers.GetHomeFoundEntryById)

	r.Post("/media/by-ids", handlers.GetMediaByIds)
	r.Get("/media-by-tags", handlers.GetMediaByTags)
	r.Get("/media-by-animals", handlers.GetMediaByAnimalIDs)
	r.Get("/tags", handlers.GetAllTags)
	r.Get("/article/{id}", handlers.GetArticle)
	r.Get("/articles", handlers.GetArticles)
	r.Get("/configuration", handlers.GetTenantConfiguration)
	r.Get("/pages", handlers.GetPages)
	r.Get("/page-by-path", handlers.GetPageByPath)
	r.Get("/blogs", handlers.GetBlogEntries)
	r.Get("/blogs/{id}", handlers.GetBlogEntryById)
	r.Get("/blogs/by-title", handlers.GetBlogEntryByTitle)
	r.Get("/blogs/by-pagination", handlers.GetByPaginationBlogEntries)

	r.Get("/animals/last-modified", handlers.GetLastModifiedAnimals)
}

// adminRoutes: every route that changes data needs a permission, or its handler checks for a superadmin.
func adminRoutes(r *chi.Mux) {
	animals := r.With(handlers.RequirePermission(shtypes.PermissionAnimals))
	patrons := r.With(handlers.RequirePermission(shtypes.PermissionPatrons))
	media := r.With(handlers.RequirePermission(shtypes.PermissionMedia))
	pages := r.With(handlers.RequirePermission(shtypes.PermissionPages))
	blogs := r.With(handlers.RequirePermission(shtypes.PermissionBlogs))
	homeFound := r.With(handlers.RequirePermission(shtypes.PermissionHomeFound))
	organisation := r.With(handlers.RequirePermission(shtypes.PermissionOrganisation))
	articles := r.With(handlers.RequirePermission(shtypes.PermissionAnimals, shtypes.PermissionPages, shtypes.PermissionBlogs))
	anyPermission := r.With(handlers.RequireAnyPermission)

	r.Get("/configuration", handlers.GetTenantConfigurationCms)
	r.Get("/tenants", handlers.GetTenants)
	r.Post("/create-tenant", handlers.CreateTenant)
	r.Post("/create-user", handlers.Register)

	animals.Post("/animals", handlers.SaveAnimal)
	patrons.Patch("/animals", handlers.UpdateAnimal)
	animals.Delete("/animals", handlers.DeleteAnimalsByIds)

	homeFound.Post("/home-found-entries", handlers.SaveHomeFoundEntry)
	homeFound.Patch("/home-found-entries", handlers.SaveHomeFoundEntry)
	homeFound.Delete("/home-found-entries", handlers.DeleteHomeFoundEntriesByIds)

	blogs.Post("/blogs", handlers.SaveBlogEntry)
	blogs.Patch("/blogs", handlers.SaveBlogEntry)
	blogs.Delete("/blogs", handlers.DeleteBlogEntriesById)

	r.Get("/users", handlers.GetUsers)
	r.Patch("/users", handlers.SaveUser)
	r.Patch("/change-password", handlers.ChangePassword)
	r.Delete("/users/{id}", handlers.DeleteUserById)

	media.Post("/media/scaled", handlers.UploadScaledWebps)
	media.Post("/media/replace-scaled/{id}", handlers.ReplaceWebps)
	media.Post("/files", handlers.UploadFiles)
	media.Post("/media", handlers.SaveMedia)
	media.Patch("/media", handlers.SaveMedia)
	media.Patch("/media/tags", handlers.BulkUpdateMediaTags)
	r.Get("/media/unused", handlers.FindUnusedMediaFiles)
	media.Delete("/media", handlers.DeleteMedia)

	media.Post("/tags", handlers.CreateTag)
	media.Patch("/tags/{id}", handlers.UpdateTagColor)
	media.Delete("/tags/{id}", handlers.DeleteTag) //Todo make into DeletebyIds like DeleteAnimalsByIds

	r.Get("/relogin", handlers.Relogin)

	articles.Post("/article", handlers.SaveArticle)
	articles.Patch("/article", handlers.SaveArticle)
	articles.Delete("/article", handlers.DeleteArticles)

	pages.Post("/pages", handlers.SavePage)
	pages.Patch("/pages", handlers.SavePage)

	pages.Delete("/pages", handlers.DeletePagesByIds)

	organisation.Patch("/configuration", handlers.SaveTenantConfiguration)
	blogs.Post("/configuration/blog-categories", handlers.AddBlogCategory)
	articles.Post("/configuration/form-recipients", handlers.AddFormRecipients)

	anyPermission.Get("/trigger-build", handlers.TriggerAstroSiteBuild)

	r.Get("/forms/submitted", handlers.GetSubmittedForms)
	r.Get("/forms/recent", handlers.GetRecentForms)
	r.Get("/forms/submitted/{id}", handlers.GetFormById)
	organisation.Delete("/forms/submitted", handlers.DeleteFormByIds)
	anyPermission.Post("/forms/read/{id}", handlers.FormRead)

	r.Get("/logs", handlers.GetLogs)
	r.Delete("/logs", handlers.DeleteOldLogs)
	r.Get("/storage", handlers.GetStorageUsage)
}
