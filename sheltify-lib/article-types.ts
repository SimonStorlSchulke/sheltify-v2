import { CmsAnimal, CmsBlogEntry, CmsHomeFoundEntry, CmsImage, CmsType, SqlNullTime } from './cms-types';

export const SectionTypes = ['title', 'text', 'video', 'image', 'hero', 'animal-list', 'animal-list-dynamic', 'html', 'separator-x', 'home-found', 'home-found-feedback', 'columns', 'form', 'file', 'animal-updates', 'animal-patrons', 'special', 'blogs', 'team-member', 'spacer', 'tile-link', 'social-links', 'animal-chapter'] as const;

export type SectionType = (typeof SectionTypes)[number];

export type CmsArticle = CmsType & {
  CreatedAt?: string;
  UpdatedAt?: string;
  DeletedAt?: string | null;
  TenantID: string;
  ContentUpdateNote: string,
  ContentUpdateAt: SqlNullTime,
  /** Animals the last content update is about. Empty or missing means all animals of the article. */
  ContentUpdateAnimalIDs?: string[],
  Structure: {
    Rows: Section[];
  }
};

/** Fields every section type has. */
export type SectionCommon = {
  CssClass?: string,
};

export type Section = SectionCommon & (
  | SectionText
  | SectionImages
  | SectionTitle
  | SectionVideo
  | SectionAnimalList
  | SectionAnimalListDynamic
  | SectionHtml
  | SectionSeparatorX
  | SectionSpacer
  | SectionHero
  | SectionHomeFound
  | SectionHomeFoundFeedback
  | SectionColumns
  | SectionForm
  | SectionFile
  | SectionAnimalUpdates
  | SectionAnimalPatrons
  | SectionSpecial
  | SectionBlogs
  | SectionTeamMember
  | SectionTileLink
  | SectionSocialLinks
  | SectionAnimalChapter
);

export type SectionColumns = {
  SectionType: 'columns',
  BackgroundColor: string,
  Content: {
    FullWidth: boolean,
    Columns: {
      Sections: Section[],
      Grow: number,
    }[]
  },
};

export const FormInputTypes = ['text', 'email', 'textarea', 'checkbox', 'calendar', 'radio'];
export type SectionForm = {
  SectionType: 'form',
  BackgroundColor: string,
  Content: {
    Name: string,
    Inputs: {
      Type: (typeof FormInputTypes)[number],
      RadioOptions?: string[],
      Label: string,
      Required: boolean,
    }[],
    SubmitButtonText: string,
    SubmitInfo: string,
    AfterSubmitText: string,
    ForwardToEmails: string[],
  },
};

export type SectionText = {
  SectionType: 'text',
  BackgroundColor: string,
  Content: {
    Html: string;
  },
};

export type SectionFile = {
  SectionType: 'file',
  BackgroundColor: string,
  Content: {
    File: CmsImage | undefined;
    Text: string,
  },
};

export type SectionHtml = {
  SectionType: 'html',
  BackgroundColor: string,
  Content: {
    Html: string;
  },
};

export type SectionImages = {
  SectionType: 'image',
  BackgroundColor: string,
  Content: {
    Size: 'small' | 'medium' | 'large' | 'full',
    Layout: 'vertical' | 'horizontal' | 'grid' | 'gallery' | 'single',
    MediaFiles: CmsImage[],
    Link?: string,
    /** Shows the image descriptions as captions inside the images. */
    ShowCaptions?: boolean,
  },
};

export type SectionHero = {
  SectionType: 'hero',
  BackgroundColor: string,
  Content: {
    /** Title of every image that has no own `HeroSlide.Title` */
    Text: string;
    MediaFiles: CmsImage[];
    DurationSeconds?: number;
    ShowFullImage?: boolean;
    /** Texts shown while the image with this ID is visible, keyed by image ID */
    Slides?: Record<string, HeroSlide>;
  },
};

export type HeroSlide = {
  Title?: string;
  Subtitle: string;
  Text: string;
  CtoText: string;
  CtoLink: string;
  SecondaryCtoText?: string;
  SecondaryCtoLink?: string;
};

/**
 * Heading of the part of an animal article about one of its animals, with an anchor.
 * Every animal linked to the article has one; it is removed when the animal is unlinked.
 */
export type SectionAnimalChapter = {
  SectionType: 'animal-chapter',
  BackgroundColor: string,
  Content: {
    AnimalID: string,
  },
  /** Current name of the animal, null if it no longer exists. */
  TempAnimalName?: string | null,
};

export type SectionTitle = {
  SectionType: 'title',
  BackgroundColor: string,
  Content: {
    Text: string,
    Type: 'h1' | 'h2' | 'h3' | 'h4',
    Anchor: string,
    Underline?: boolean,
    Centered: boolean,
  },
};

export type SectionAnimalList = {
  SectionType: 'animal-list',
  BackgroundColor: string,
  Content: AnimalsFilter & AnimalCardOptions,
  TempFoundAnimals: CmsAnimal[],
};

export type AnimalCardOptions = {
  /** Stati shown as bubbles on the animal cards, see `animalBubbles`. Undefined means `defaultAnimalBubbleStati` in
   * animal lists and no bubbles in animal updates. */
  BubbleStati?: string[],
};

/** Order of explicitly placed animals in an animal list. The other animals are sorted automatically in between. */
export type AnimalListOrder = {
  AnimalIdsFront: string[],
  AnimalIdsBack: string[],
};

/** Lists the animals of one kind, which website visitors can filter themselves. */
export type SectionAnimalListDynamic = {
  SectionType: 'animal-list-dynamic',
  BackgroundColor: string,
  Content: AnimalListOrder & AnimalCardOptions & {
    /** undefined lists all animal kinds */
    AnimalKind: string | undefined,
    HomeFoundStatusExclude: CmsAnimal['HomeFoundStatus'][],
    /** Animals with any of these stati are not listed */
    StatusExclude: string[],
    /** Stati offered as filter buttons */
    FilterStati: string[],
    ShowSearch: boolean,
    ShowSizeFilter: boolean,
    /** Shoulder height up to which an animal counts as small */
    SizeSmallMaxCm: number,
    /** Shoulder height up to which an animal counts as medium, larger ones count as large */
    SizeMediumMaxCm: number,
    ShowGenderFilter: boolean,
    ShowAgeFilter: boolean,
    /** Age in years from which an animal counts as adult, younger ones count as young */
    AgeAdultFromYears: number,
    /** Age in years from which an animal counts as senior */
    AgeSeniorFromYears: number,
    /** Only shown if the tenant has AnimalFeaturePatrons */
    ShowPatronsFilter: boolean,
    /** Filters animals with `NoAdoption`. Only shown if the tenant has AnimalFeatureNoAdoption */
    ShowNoAdoptionFilter: boolean,
  },
  TempAnimals: CmsAnimal[],
};

export type SectionAnimalUpdates = {
  SectionType: 'animal-updates',
  BackgroundColor: string,
  Content: AnimalCardOptions & {
    days: number,
    layout: 'compact' | 'large',
    /** Only the n most recently updated entries are shown, 0 or undefined shows all. */
    MaxEntries?: number,
  },
  TempAnimalsByArticle: Record<string, CmsAnimal[]>,
};

export type SectionAnimalPatrons = {
  SectionType: 'animal-patrons',
  BackgroundColor: string,
  TempAnimals: CmsAnimal[],
};

/** For sections that are very specific to an organisations website */
export type SectionSpecial = {
  SectionType: 'special',
  BackgroundColor: string,
  Content: {
    Type: string,
    Properties: [string, string, string?][],
    PropertyValues: any[], //yeah, yeah I know...
  },
  TempData: any,
};

export type SectionHomeFound = {
  SectionType: 'home-found',
  BackgroundColor: string,
  Content: {
    From: string | undefined, // iso-string
    To: string |undefined, // iso-string
  }
  TempData: CmsAnimal[],
};

export type SectionHomeFoundFeedback = {
  SectionType: 'home-found-feedback',
  BackgroundColor: string,
  Content: {
    From: string | undefined, // iso-string
    To: string |undefined, // iso-string
  }
  TempData: CmsHomeFoundEntry[],
};

export type SectionBlogs = {
  SectionType: 'blogs',
  BackgroundColor: string,
  Content: {
    Categories: string[] | undefined,
    PageSize: number,
    ShowAllCategoriesButton: boolean,
    /** If false, visitors can't choose a category and see the entries of all `Categories`. Undefined means true. */
    ShowCategorySelection?: boolean,
    /** Only the newest n entries are shown, 0 or undefined shows all. */
    MaxEntries?: number,
  },
  TempBlogs: CmsBlogEntry[],
};

export type SectionTeamMember = {
  SectionType: 'team-member',
  BackgroundColor: string,
  Content: {
    Name: string;
    Role: string;
    Description: string;
    EMail: string;
    Phone: string;
    PortraitID?: string;
    Portrait?: CmsImage;
  },
};

export type SectionTileLink = {
  SectionType: 'tile-link',
  BackgroundColor: string,
  Content: {
    Image: CmsImage | undefined,
    Text: string,
    Link: string,
    Large: boolean,
  },
};

export type AnimalsFilter = {
  AnimalKind: string | undefined,
  MaxNumber: number | undefined,
  AgeRange: [number | undefined, number | undefined],
  SizeRange: [number | undefined, number | undefined],
  StatusInclude: string[],
  StatusExclude: string[],
  HomeFoundStatusExclude?: CmsAnimal['HomeFoundStatus'][],
  Gender: 'male' | 'female' | 'both',
  NoAdoption?: 'yes' | 'no' | 'both',
  InGermany: boolean | undefined,
  Names: string | undefined,
} & AnimalListOrder

export type SectionVideo = {
  SectionType: 'video',
  BackgroundColor: string,
  Content: {
    Title: string,
    Url: string,
    Vertical: boolean,
  },
};

export type SectionSeparatorX = {
  SectionType: 'separator-x',
  BackgroundColor: string,
};

export const SpacerHeights = [16, 32, 64, 128] as const;

export type SectionSpacer = {
  SectionType: 'spacer',
  BackgroundColor: string,
  Content: {
    /** in px */
    Height: (typeof SpacerHeights)[number],
  },
};

/** Suffixes of the `Link*` fields in the tenant configuration */
export const SocialLinkKeys = ['Instagram', 'Facebook', 'Tiktok', 'Youtube'] as const;

export type SocialLinkKey = (typeof SocialLinkKeys)[number];

/** Shows the social media links from the tenant configuration. */
export type SectionSocialLinks = {
  SectionType: 'social-links',
  BackgroundColor: string,
  Content: {
    /** Stored as hidden instead of shown links, so links are shown by default. */
    HiddenLinks: SocialLinkKey[],
  },
};
