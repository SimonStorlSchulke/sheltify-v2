package handlers

import (
	"net/http"
	"net/mail"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
	"strings"
)

func GetTenants(w http.ResponseWriter, r *http.Request) {
	if !CheckSuperUserRole(w, r) {
		return
	}

	configs, err := repository.GetAllTenantConfigurations()
	if err != nil {
		internalServerErrorResponse(w, r, "Could not retrieve tenants")
		return
	}
	okResponse(w, configs)
}

func CreateTenant(w http.ResponseWriter, r *http.Request) {
	if !CheckSuperUserRole(w, r) {
		return
	}

	ID := r.FormValue("ID")
	Name := r.FormValue("Name")
	SiteUrl := r.FormValue("SiteUrl")

	if ID == "" || Name == "" || SiteUrl == "" {
		badRequestResponse(w, r, "ID, Name and SiteUrl are required")
		return
	}

	_, err := repository.CreateTenant(ID)
	if err != nil {
		internalServerErrorResponse(w, r, "Could not create tenant: "+err.Error())
		return
	}

	tenantConfig := &shtypes.TenantConfiguration{
		TenantID: ID,
		Name:     Name,
		SiteUrl:  SiteUrl,
	}

	if err := repository.CreateTenantConfiguration(tenantConfig); err != nil {
		internalServerErrorResponse(w, r, "Could not create tenant configuration")
		return
	}

	createdResponse(w, tenantConfig)
}

func GetTenantConfiguration(w http.ResponseWriter, r *http.Request) {
	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		return
	}
	config, err := repository.GetConfigByTenantId(tenant)
	if err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	config.AllowedFormRecipients = ""
	okResponse(w, config)
}

func GetTenantConfigurationCms(w http.ResponseWriter, r *http.Request) {
	user := services.UserFromRequest(r)
	if user == nil {
		return
	}
	config, err := repository.GetConfigByTenantId(user.TenantID)
	if err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, config)
}

func SaveTenantConfiguration(w http.ResponseWriter, r *http.Request) {
	config, err := validateRequestBody[*shtypes.TenantConfiguration](w, r)
	if err != nil {
		return
	}

	user := services.UserFromRequest(r)
	stored, err := repository.GetConfigByTenantId(user.TenantID)
	if err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	config.ID = stored.ID
	config.KeepBuildStateOf(stored)
	if !user.IsSuperadmin() {
		config.KeepAdministrationOf(stored)
	}

	if config.LogoHeader != nil {
		config.LogoHeaderID = &config.LogoHeader.ID //TODO.. ugly
	} else {
		config.LogoHeaderID = nil
	}
	if config.LogoSmall != nil {
		config.LogoSmallID = &config.LogoSmall.ID
	} else {
		config.LogoSmallID = nil
	}
	if config.Favicon != nil {
		config.FaviconID = &config.Favicon.ID
	} else {
		config.FaviconID = nil
	}
	if config.ShareImage != nil {
		config.ShareImageID = &config.ShareImage.ID
	} else {
		config.ShareImageID = nil
	}

	if err := repository.SaveTenantConfiguration(config); err != nil {
		failedResponse(w, r, "Could not save tenant configuration", err)
	} else {
		okResponse(w, config)
	}
}

// AddBlogCategory lets users who may not edit the configuration create categories while writing a blog.
func AddBlogCategory(w http.ResponseWriter, r *http.Request) {
	request, err := parseRequestBody[struct{ Category string }](w, r)
	if err != nil {
		return
	}
	category := request.Category
	if strings.TrimSpace(category) == "" || strings.Contains(category, ",") {
		badRequestResponse(w, r, "Die Kategorie darf nicht leer sein und kein Komma enthalten")
		return
	}

	config, err := repository.GetConfigByTenantId(services.UserFromRequest(r).TenantID)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	if config.AddBlogCategory(category) {
		if err := repository.UpdateBlogCategories(config.TenantID, config.BlogCategories); err != nil {
			internalServerErrorResponse(w, r, "Could not save blog category")
			return
		}
	}
	okResponse(w, config)
}

// AddFormRecipients allows the addresses that a form section in an article forwards to.
func AddFormRecipients(w http.ResponseWriter, r *http.Request) {
	request, err := parseRequestBody[struct{ Mails []string }](w, r)
	if err != nil {
		return
	}
	for _, address := range request.Mails {
		if parsed, err := mail.ParseAddress(address); err != nil || parsed.Address != address || strings.Contains(address, ",") {
			badRequestResponse(w, r, "Ungültige E-Mail-Adresse: "+address)
			return
		}
	}

	config, err := repository.GetConfigByTenantId(services.UserFromRequest(r).TenantID)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	if config.AddAllowedFormRecipients(request.Mails) {
		if err := repository.UpdateAllowedFormRecipients(config.TenantID, config.AllowedFormRecipients); err != nil {
			internalServerErrorResponse(w, r, "Could not save form recipients")
			return
		}
	}
	okResponse(w, config)
}
