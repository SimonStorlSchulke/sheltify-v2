package shtypes

import (
	"fmt"
	"slices"
	"unicode/utf8"
)

func valNotEmpty(fieldName string, fieldValue string) string {
	if len(fieldValue) < 1 {
		return fmt.Sprintf("%s kann nicht leer sein\n", fieldName)
	}
	return ""
}

func valMaxLength(fieldName string, fieldValue string, maxLength int) string {
	if utf8.RuneCountInString(fieldValue) > maxLength {
		return fmt.Sprintf("%s darf höchstens %v Zeichen lang sein\n", fieldName, maxLength)
	}
	return ""
}

func valMinMaxLength(fieldName string, fieldValue string, minLength int, maxLength int) string {
	length := utf8.RuneCountInString(fieldValue)
	if length < minLength || length > maxLength {
		return fmt.Sprintf("%s muss %v bis %v Zeichen lang sein\n", fieldName, minLength, maxLength)
	}
	return ""
}

func valIsInList(fieldName string, fieldValue string, list []string) string {
	if !slices.Contains(list, fieldValue) {
		return fmt.Sprintf("%s muss einer folgender Werte sein: %v\n", fieldName, list)
	}
	return ""
}
