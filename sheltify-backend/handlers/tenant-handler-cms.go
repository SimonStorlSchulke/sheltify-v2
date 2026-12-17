package handlers

import (
	"net/http"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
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

	err = repository.SaveTenantConfiguration(tenantConfig)

	if err != nil {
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
		http.NotFound(w, r)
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
		http.NotFound(w, r)
		return
	}
	okResponse(w, config)
}

func SaveTenantConfiguration(w http.ResponseWriter, r *http.Request) {
	config, err := validateRequestBody[*shtypes.TenantConfiguration](w, r)
	if err != nil {
		return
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

	if repository.SaveTenantConfiguration(config) != nil {
		internalServerErrorResponse(w, r, "Could not save tenant configuration")
	} else {
		okResponse(w, config)
	}
}
