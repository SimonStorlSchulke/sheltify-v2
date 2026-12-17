import { Section, SectionAnimalChapter, SectionSpecial, SectionType } from 'sheltify-lib/article-types';
import { SpecialArticleSections } from 'sheltify-lib/cms-types';

export function createEmptySection(SectionType: SectionType): Section {
  switch (SectionType) {
    case 'columns':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          FullWidth: false,
          Columns: [
            {
              Sections: [],
              Grow: 1,
            },
            {
              Sections: [],
              Grow: 1,
            },
          ]
        }
      };
    case 'form':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          Name: '',
          SubmitButtonText: '',
          SubmitInfo: '',
          AfterSubmitText: '',
          Inputs: [],
          ForwardToEmails: [],
        }
      };
    case 'title':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          Text: '',
          Type: 'h1',
          Anchor: '',
          Centered: false,
        }
      };
    case 'text':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          Html: '',
        }
      };
    case 'video':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          Title: '',
          Url: '',
          Vertical: false,
        }
      };
    case 'image':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          Size: 'medium',
          Layout: 'horizontal',
          MediaFiles: [],
        }
      };
    case 'hero':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          MediaFiles: [],
          Text: '',
          DurationSeconds: 5,
          ShowFullImage: false,
          Slides: {},
        }
      };
    case 'html':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          Html: '',
        }
      };
    case 'animal-list':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          AnimalKind: undefined,
          MaxNumber: undefined,
          AgeRange: [undefined, undefined],
          SizeRange: [undefined, undefined],
          StatusInclude: [],
          StatusExclude: [],
          HomeFoundStatusExclude: [],
          Gender: 'both',
          NoAdoption: 'both',
          InGermany: undefined,
          Names: '',
          AnimalIdsFront: [],
          AnimalIdsBack: [],
        },
        TempFoundAnimals: [],
      };
    case 'animal-list-dynamic':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          AnimalKind: undefined,
          HomeFoundStatusExclude: ['yes'],
          StatusExclude: [],
          FilterStati: [],
          ShowSearch: true,
          ShowSizeFilter: true,
          SizeSmallMaxCm: 40,
          SizeMediumMaxCm: 55,
          ShowGenderFilter: true,
          ShowAgeFilter: true,
          AgeAdultFromYears: 1,
          AgeSeniorFromYears: 7,
          ShowPatronsFilter: true,
          AnimalIdsFront: [],
          AnimalIdsBack: [],
        },
        TempAnimals: [],
      };
    case 'home-found':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          From: undefined,
          To: undefined,
        },
        TempData: [],
      };
    case 'home-found-feedback':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          From: undefined,
          To: undefined,
        },
        TempData: [],
      };
    case 'separator-x':
      return {
        SectionType,
        BackgroundColor: '',
      };
    case 'spacer':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          Height: 32,
        },
      };
    case 'file':
      return {
        SectionType,
        BackgroundColor: '',
        Content: {
          File: undefined,
          Text: '',
        },
      };
    case 'animal-updates':
        return {
          SectionType,
          BackgroundColor: '',
          Content: {
            days: 7,
            layout: 'compact',
          },
          TempAnimalsByArticle: {},
        };
    case 'blogs':
        return {
          SectionType,
          BackgroundColor: '',
          Content: {
            Categories: undefined,
            PageSize: 10,
            ShowAllCategoriesButton: true,
            ShowCategorySelection: true,
            MaxEntries: 0,
          },
          TempBlogs: [],
        };
    case 'special':
        return {
          SectionType,
          BackgroundColor: '',
          Content: {
            Type: '',
            Properties: [],
            PropertyValues: [],
          },
          TempData: undefined,
        };
    case 'team-member':
        return {
          SectionType,
          BackgroundColor: '',
          Content: {
            Name: '',
            Role: '',
            EMail: '',
            Phone: '',
            Description: '',
          },
        };
    case 'tile-link':
        return {
          SectionType,
          BackgroundColor: '',
          Content: {
            Image: undefined,
            Text: '',
            Link: '',
            Large: false,
          },
        };
    case 'social-links':
        return {
          SectionType,
          BackgroundColor: '',
          Content: {
            HiddenLinks: [],
          },
        };
    case 'animal-chapter':
        return {
          SectionType,
          BackgroundColor: '',
          Content: {
            AnimalID: '',
          },
        };
    default:
      assertUnreachable(SectionType);
  }
}

export function newAnimalChapterSection(animalId: string): SectionAnimalChapter {
  const section = createEmptySection('animal-chapter') as SectionAnimalChapter;
  section.Content.AnimalID = animalId;
  return section;
}

export function newSpecialSection(Name: string, SpecialArticleSections: SpecialArticleSections): SectionSpecial {
  const section = createEmptySection('special') as SectionSpecial;
  section.Content.Type = Name;
  section.Content.Properties = SpecialArticleSections[Name].map(property => (
    [property.Name ?? '', property.Type, property.Explainer]
  ));
  section.Content.PropertyValues = section.Content.Properties.map(property => {
    const propertyType = property[1];
    switch (propertyType) {
      case 'string':
      case 'string-long':
      case 'html':
      case 'color':
        return '';
      case 'number':
        return 0;
      case 'boolean':
        return false;
      case 'image':
        return undefined;
      default:
        return undefined;
    }
  })
  return section;
}

function assertUnreachable(_: never): never {
  throw new Error("Didn't expect to get here");
}
