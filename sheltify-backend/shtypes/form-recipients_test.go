package shtypes

import (
	"reflect"
	"testing"
)

func TestFormRecipients(t *testing.T) {
	structure := structureFromJSON(t, `[
		{"SectionType": "form", "Content": {"ForwardToEmails": ["a@example.org", " b@example.org ", ""]}},
		{"SectionType": "text", "Content": {"Html": ""}},
		{"SectionType": "columns", "Content": {"Columns": [
			{"Sections": [{"SectionType": "form", "Content": {"ForwardToEmails": ["c@example.org"]}}]}
		]}},
		{"SectionType": "form", "Content": {}}
	]`)

	got := structure.FormRecipients()
	want := []string{"a@example.org", "b@example.org", "c@example.org"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("FormRecipients() = %v, want %v", got, want)
	}
}

func TestAllowedFormRecipients(t *testing.T) {
	config := TenantConfiguration{}
	if config.IsAllowedFormRecipient("a@example.org") {
		t.Error("empty list must not allow any address")
	}

	if !config.AddAllowedFormRecipients([]string{"a@example.org", " B@example.org", "", "a@example.org"}) {
		t.Error("adding new addresses must report a change")
	}
	if config.AllowedFormRecipients != "a@example.org,B@example.org" {
		t.Errorf("AllowedFormRecipients = %q", config.AllowedFormRecipients)
	}
	if config.AddAllowedFormRecipients([]string{"A@example.org"}) {
		t.Error("adding a known address must not report a change")
	}

	for mail, want := range map[string]bool{
		"a@example.org":   true,
		" b@EXAMPLE.org ": true,
		"c@example.org":   false,
		"":                false,
	} {
		if got := config.IsAllowedFormRecipient(mail); got != want {
			t.Errorf("IsAllowedFormRecipient(%q) = %v, want %v", mail, got, want)
		}
	}
}
