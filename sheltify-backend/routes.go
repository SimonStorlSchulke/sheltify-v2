package main

import (
	"sheltify-backend/handlers"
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
	rAdminApi.Use(handlers.RejectReadonlyWrites)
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

func adminRoutes(r *chi.Mux) {
	r.Get("/configuration", handlers.GetTenantConfigurationCms)
	r.Get("/tenants", handlers.GetTenants)
	r.Post("/create-tenant", handlers.CreateTenant)
	r.Post("/create-user", handlers.Register)

	r.Post("/animals", handlers.SaveAnimal)
	r.Patch("/animals", handlers.SaveAnimal)
	r.Delete("/animals", handlers.DeleteAnimalsByIds)

	r.Post("/home-found-entries", handlers.SaveHomeFoundEntry)
	r.Patch("/home-found-entries", handlers.SaveHomeFoundEntry)
	r.Delete("/home-found-entries", handlers.DeleteHomeFoundEntriesByIds)

	r.Post("/blogs", handlers.SaveBlogEntry)
	r.Patch("/blogs", handlers.SaveBlogEntry)
	r.Delete("/blogs", handlers.DeleteBlogEntriesById)

	r.Get("/users", handlers.GetUsers)
	r.Patch("/users", handlers.SaveUser)
	r.Patch("/change-password", handlers.ChangePassword)
	r.Delete("/users/{id}", handlers.DeleteUserById)

	r.Post("/media/scaled", handlers.UploadScaledWebps)
	r.Post("/media/replace-scaled/{id}", handlers.ReplaceWebps)
	r.Post("/files", handlers.UploadFiles)
	r.Post("/media", handlers.SaveMedia)
	r.Patch("/media", handlers.SaveMedia)
	r.Patch("/media/tags", handlers.BulkUpdateMediaTags)
	r.Get("/media/unused", handlers.FindUnusedMediaFiles)
	r.Delete("/media", handlers.DeleteMedia)

	r.Post("/tags", handlers.CreateTag)
	r.Patch("/tags/{id}", handlers.UpdateTagColor)
	r.Delete("/tags/{id}", handlers.DeleteTag) //Todo make into DeletebyIds like DeleteAnimalsByIds

	r.Get("/relogin", handlers.Relogin)

	r.Post("/article", handlers.SaveArticle)
	r.Patch("/article", handlers.SaveArticle)
	r.Delete("/article", handlers.DeleteArticles)

	r.Post("/pages", handlers.SavePage)
	r.Patch("/pages", handlers.SavePage)

	r.Delete("/pages", handlers.DeletePagesByIds)

	r.Patch("/configuration", handlers.SaveTenantConfiguration)

	r.Get("/trigger-build", handlers.TriggerAstroSiteBuild)

	r.Get("/forms/submitted", handlers.GetSubmittedForms)
	r.Get("/forms/recent", handlers.GetRecentForms)
	r.Get("/forms/submitted/{id}", handlers.GetFormById)
	r.Delete("/forms/submitted", handlers.DeleteFormByIds)
	r.Post("/forms/read/{id}", handlers.FormRead)

	r.Get("/logs", handlers.GetLogs)
	r.Delete("/logs", handlers.DeleteOldLogs)
	r.Get("/storage", handlers.GetStorageUsage)
}
