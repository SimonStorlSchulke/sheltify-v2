package handlers

import (
	"net/http"
	"sort"
	"strings"

	"sheltify-backend/logger"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
)

func FormSubmit(w http.ResponseWriter, r *http.Request) {

	tenant, err := tenantFromParameter(w, r)
	if err != nil {
		badRequestResponse(w, r, "TenantID could not be determined from path")
		return
	}

	submitted, err := parseRequestBody[*shtypes.FormSubmission](w, r)
	if err != nil {
		return
	}

	config, err := repository.GetConfigByTenantId(tenant)
	if err != nil {
		badRequestResponse(w, r, "Unknown tenant")
		return
	}

	// ID, TenantID and the other CmsType fields come from the server only, so a request can't overwrite another submission.
	formSubmission := &shtypes.FormSubmission{
		Type:       submitted.Type,
		SenderMail: submitted.SenderMail,
		Text:       submitted.Text,
	}
	formSubmission.SetTenantId(tenant)

	var recipients []string
	for _, recipient := range strings.Split(submitted.SentTo, ",") {
		recipient = strings.TrimSpace(recipient)
		if recipient == "" {
			continue
		}
		if config.IsAllowedFormRecipient(recipient) {
			recipients = append(recipients, recipient)
		} else {
			logger.Warn(r, "Form submission to recipient that is not allowed for tenant "+tenant+": "+recipient)
		}
	}
	if len(recipients) == 0 {
		badRequestResponse(w, r, "Keiner der angegebenen Empfänger ist für Formulare freigegeben.")
		return
	}
	formSubmission.SentTo = strings.Join(recipients, ",")

	err = repository.SaveFormSubmission(formSubmission)
	if err != nil {
		internalServerErrorResponse(w, r, err.Error())
		return
	}
	err = services.SendMail(r, recipients, formSubmission.SenderMail, formSubmission.Type, formSubmission.Text)
	if err != nil {
		logger.Error(r, "Failed to forward mail to "+formSubmission.SentTo+": "+err.Error())
		http.Error(w, "Failed to forward mail", http.StatusInternalServerError)
		return
	}
	emptyOkResponse(w)
}

func FormRead(w http.ResponseWriter, r *http.Request) {
	id, err := idFromParameter(w, r)
	if err != nil {
		badRequestResponse(w, r, "Invalid form ID")
		return
	}
	user := services.UserFromRequest(r)
	var form *shtypes.FormSubmission
	if err := repository.DefaultGetByID(id, user.TenantID, &form); err != nil {
		http.NotFound(w, r)
		return
	}

	form.LastModifiedBy = user.ID
	if err := repository.SaveFormSubmission(form); err != nil {
		internalServerErrorResponse(w, r, "Failed to mark form LastModifiedBy")
		return
	}

}

func GetFormById(w http.ResponseWriter, r *http.Request) {
	var form *shtypes.FormSubmission
	user := services.UserFromRequest(r)

	id, err := idFromParameter(w, r)
	if err != nil {
		return
	}
	if err := repository.DefaultGetByID(id, user.TenantID, &form); err != nil {
		http.NotFound(w, r)
		return
	}
	okResponse(w, form)
}

func GetSubmittedForms(w http.ResponseWriter, r *http.Request) {
	user := services.UserFromRequest(r)
	tenant := user.TenantID

	forms, err := repository.GetFormSubmissionsByTenant(tenant)
	if err != nil {
		internalServerErrorResponse(w, r, err.Error())
		return
	}
	sort.Slice(forms, func(i, j int) bool {
		return forms[i].CreatedAt.After(forms[j].CreatedAt)
	})
	okResponse(w, forms)
}

func GetRecentForms(w http.ResponseWriter, r *http.Request) {
	user := services.UserFromRequest(r)
	tenant := user.TenantID

	forms, err := repository.GetRecentFormSubmissionsByTenant(tenant)
	if err != nil {
		internalServerErrorResponse(w, r, err.Error())
		return
	}
	sort.Slice(forms, func(i, j int) bool {
		return forms[i].CreatedAt.After(forms[j].CreatedAt)
	})
	okResponse(w, forms)
}

func DeleteFormByIds(w http.ResponseWriter, r *http.Request) {
	DefaultDeleteByIds[*shtypes.FormSubmission](w, r, false)
}
