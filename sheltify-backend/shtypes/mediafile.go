package shtypes

import "strings"

// svgs are stored unconverted as <ID>.svg instead of scaled webps
func IsSvgFileName(fileName string) bool {
	return strings.HasSuffix(strings.ToLower(fileName), ".svg")
}

type MediaFile struct {
	CmsType
	NonImage             bool
	OriginalFileName     string
	Title                string
	Description          string
	FocusX               float32
	FocusY               float32
	SizesGenerated       bool
	LargestAvailableSize string
	MediaTags            []*Tag    `gorm:"many2many:media_file_tags;constraint:OnDelete:CASCADE;"`
	TaggedAnimals        []*Animal `gorm:"many2many:media_file_animals;constraint:OnDelete:CASCADE;"`
	RotationSteps        int8      // 0-3, each step is 90 degrees clockwise
	KeepUnused           bool      // excluded from the search for unused media files
	Width                int       // pixel size of the largest stored file, 0 if unknown (non-images, unreadable files)
	Height               int
}

func (m *MediaFile) Validate() string {
	if (m.RotationSteps < 0) || (m.RotationSteps > 3) {
		return "RotationSteps must be between 0 and 3"
	}
	return ""
}
