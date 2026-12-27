package handlers

import (
	"fmt"
	"net/http"
	"sheltify-backend/logger"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"sheltify-backend/shtypes"
)

func GetUsers(w http.ResponseWriter, r *http.Request) {
	if !CheckSuperUserRole(w, r) {
		return
	}

	users := []shtypes.User{}
	if err := repository.GetUsers(&users); err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	okResponse(w, users)
}

func SaveUser(w http.ResponseWriter, r *http.Request) {
	if !CheckSuperUserRole(w, r) {
		return
	}

	// not validateRequestBody: it would move the user to the tenant of the superadmin
	user, err := parseRequestBody[shtypes.User](w, r)
	if err != nil {
		return
	}
	if errMessage := user.Validate(); errMessage != "" {
		badRequestResponse(w, r, errMessage)
		return
	}
	nameTaken, err := repository.IsUserNameTaken(user.Name, user.ID)
	if err != nil {
		loadErrorResponse(w, r, err)
		return
	}
	if nameTaken {
		http.Error(w, services.UserNameTakenMessage, http.StatusConflict)
		return
	}

	storedUser, err := repository.GetUserById(user.ID)
	if err != nil {
		internalServerErrorResponse(w, r, fmt.Sprintf("Could not retrieve user: %v", user.ID))
		return
	}

	storedUser.Name = user.Name
	storedUser.Email = user.Email
	storedUser.Role = user.Role
	storedUser.Permissions = user.Permissions
	storedUser.TenantID = user.TenantID

	if err := repository.SaveUser(storedUser); err != nil {
		failedResponse(w, r, fmt.Sprintf("Could not save user: %v", storedUser.ID), err)
	} else {
		logger.Saved(r, storedUser.ID)
		okResponse(w, storedUser)
	}
}

func ChangePassword(w http.ResponseWriter, r *http.Request) {
	if !CheckSuperUserRole(w, r) {
		return
	}

	userId := r.FormValue("userid")
	password := r.FormValue("password")
	if errMessage := services.ValidatePassword(password); errMessage != "" {
		badRequestResponse(w, r, errMessage)
		return
	}
	hashedPassword, err := services.HashPassword(password)
	if err != nil {
		failedResponse(w, r, "Could not change password", err)
		return
	}

	storedUser, err := repository.GetUserById(userId)
	if err != nil {
		internalServerErrorResponse(w, r, fmt.Sprintf("Could not retrieve user: %v", userId))
		return
	}

	storedUser.HashedPassword = hashedPassword

	if err := repository.SaveUser(storedUser); err != nil {
		failedResponse(w, r, fmt.Sprintf("Could not save user: %v", storedUser.ID), err)
		return
	}
	if err := services.EndOtherSessions(storedUser.ID, services.UserFromRequest(r)); err != nil {
		failedResponse(w, r, fmt.Sprintf("Could not end sessions of user: %v", storedUser.ID), err)
		return
	}
	logger.Saved(r, storedUser.ID)
	emptyOkResponse(w)
}

func DeleteUserById(w http.ResponseWriter, r *http.Request) {
	if !CheckSuperUserRole(w, r) {
		return
	}

	userId, err := idFromParameter(w, r)
	if err != nil {
		return
	}

	currentUser := services.UserFromRequest(r)

	if currentUser == nil || currentUser.ID == userId {
		forbiddenResponse(w, r, "Hey don't delete yourself!")
		return
	}

	if err := repository.DeleteUserById(userId); err != nil {
		failedResponse(w, r, fmt.Sprintf("Could not delete user: %v", userId), err)
		return
	}
	logger.Deleted(r, userId)
	emptyOkResponse(w)
}
