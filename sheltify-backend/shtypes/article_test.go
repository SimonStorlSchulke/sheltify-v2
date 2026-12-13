package shtypes

import (
	"encoding/json"
	"testing"
)

func structureFromJSON(t *testing.T, rows string) ArticleStructure {
	t.Helper()
	var structure ArticleStructure
	if err := json.Unmarshal([]byte(`{"Rows":`+rows+`}`), &structure); err != nil {
		t.Fatal(err)
	}
	return structure
}

func TestFirstImageIDOfAnimalChapter(t *testing.T) {
	structure := structureFromJSON(t, `[
		{"SectionType": "image", "Content": {"MediaFiles": [{"ID": "before-chapters"}]}},
		{"SectionType": "animal-chapter", "Content": {"AnimalID": "a"}},
		{"SectionType": "text", "Content": {"Html": ""}},
		{"SectionType": "image", "Content": {"MediaFiles": []}},
		{"SectionType": "image", "Content": {"MediaFiles": [{"ID": "a1"}, {"ID": "a2"}]}},
		{"SectionType": "animal-chapter", "Content": {"AnimalID": "b"}},
		{"SectionType": "columns", "Content": {"Columns": [
			{"Sections": [{"SectionType": "text", "Content": {"Html": ""}}]},
			{"Sections": [{"SectionType": "image", "Content": {"MediaFiles": [{"ID": "b1"}]}}]}
		]}},
		{"SectionType": "animal-chapter", "Content": {"AnimalID": "c"}},
		{"SectionType": "animal-chapter", "Content": {"AnimalID": "d"}},
		{"SectionType": "image", "Content": {"MediaFiles": [{"ID": "d1"}]}}
	]`)

	tests := []struct {
		animalID string
		want     string
		wantOk   bool
	}{
		{"a", "a1", true},
		{"b", "b1", true},
		{"c", "", false},
		{"d", "d1", true},
		{"missing", "", false},
	}
	for _, test := range tests {
		got, ok := structure.FirstImageIDOfAnimalChapter(test.animalID)
		if got != test.want || ok != test.wantOk {
			t.Errorf("animal %q: got (%q, %v), want (%q, %v)", test.animalID, got, ok, test.want, test.wantOk)
		}
	}
}

func TestFirstImageID(t *testing.T) {
	structure := structureFromJSON(t, `[
		{"SectionType": "text", "Content": {"Html": ""}},
		{"SectionType": "columns", "Content": {"Columns": [
			{"Sections": [{"SectionType": "image", "Content": {"MediaFiles": [{"ID": "first"}]}}]}
		]}},
		{"SectionType": "image", "Content": {"MediaFiles": [{"ID": "second"}]}}
	]`)
	if got, ok := structure.FirstImageID(); got != "first" || !ok {
		t.Errorf("got (%q, %v), want (%q, true)", got, ok, "first")
	}
	if _, ok := structureFromJSON(t, `[]`).FirstImageID(); ok {
		t.Error("an article without images should have no first image")
	}
}

func TestIsContentUpdateAbout(t *testing.T) {
	if !(&Article{}).IsContentUpdateAbout("a") {
		t.Error("an update without animals should be about every animal")
	}
	article := &Article{ContentUpdateAnimalIDs: []string{"a"}}
	if !article.IsContentUpdateAbout("a") || article.IsContentUpdateAbout("b") {
		t.Error("an update with animals should only be about those")
	}
}
