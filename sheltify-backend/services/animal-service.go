package services

import (
	"encoding/json"
	"io"
	"math"
	"sheltify-backend/repository"
)

// AnimalsFilterRequest mirrors the AnimalsFilter type in sheltify-lib/article-types.ts.
type AnimalsFilterRequest struct {
	AnimalKind             *string
	MaxNumber              *float64
	AgeRange               [2]*float64
	SizeRange              [2]*float64
	StatusInclude          []string
	StatusExclude          []string
	HomeFoundStatusExclude []string
	Gender                 *string
	NoAdoption             *string // "yes", "no" or "both"
	InGermany              *bool
	Names                  *string // separated by "-"
}

func BuildAnimalsFilterFromBody(body io.Reader) (repository.AnimalsFilter, error) {
	var req AnimalsFilterRequest
	if err := json.NewDecoder(body).Decode(&req); err != nil && err != io.EOF {
		return repository.AnimalsFilter{}, err
	}

	str := func(s *string) string {
		if s == nil {
			return ""
		}
		return *s
	}
	float := func(f *float64) float64 {
		if f == nil {
			return 0
		}
		return *f
	}
	integer := func(f *float64) int {
		return int(math.Round(float(f)))
	}

	gender := str(req.Gender)
	if gender == "both" {
		gender = ""
	}

	noAdoption := str(req.NoAdoption)
	if noAdoption == "both" {
		noAdoption = ""
	}

	return repository.AnimalsFilter{
		AnimalKind:             str(req.AnimalKind),
		Names:                  str(req.Names),
		MaxNumber:              integer(req.MaxNumber),
		AgeMin:                 float(req.AgeRange[0]),
		AgeMax:                 float(req.AgeRange[1]),
		SizeMin:                integer(req.SizeRange[0]),
		SizeMax:                integer(req.SizeRange[1]),
		StatusInclude:          req.StatusInclude,
		StatusExclude:          req.StatusExclude,
		HomeFoundStatusExclude: req.HomeFoundStatusExclude,
		Gender:                 gender,
		NoAdoption:             noAdoption,
		InGermany:              req.InGermany != nil && *req.InGermany,
	}, nil
}
