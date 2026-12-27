package shtypes

import (
	"strings"
	"testing"
)

func TestLengthsAreCountedInCharacters(t *testing.T) {
	umlauts := strings.Repeat("ü", 32)
	if message := valMaxLength("Name", umlauts, 32); message != "" {
		t.Error(message)
	}
	if message := valMinMaxLength("Name", umlauts, 2, 32); message != "" {
		t.Error(message)
	}
	if valMaxLength("Name", umlauts+"ü", 32) == "" {
		t.Error("33 characters are accepted")
	}
}
