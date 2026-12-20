import { CmsArticle } from './article-types';

export type SqlNullTime = {
  Time: string | null;
  Valid: boolean;
};

export type SqlNullBool = {
  Bool: boolean;
  Valid: boolean; // Valid is true if Bool is not NULL
};

export function SqlNullBoolNull(): SqlNullBool {
  return { Bool: false, Valid: false };
}

export function SqlNullBoolTrue(): SqlNullBool {
  return { Bool: true, Valid: true };
}

export function SqlNullBoolFalse(): SqlNullBool {
  return { Bool: false, Valid: true };
}

export function SqlNullTimeNull(): SqlNullTime {
  return { Time: null, Valid: false };
}

export function SqlNullTimeNow(): SqlNullTime {
  return { Valid: true, Time: new Date().toISOString() };
}

export function setPublishedAt(publishable: Publishable, published: boolean) {
  publishable.PublishedAt = published ? SqlNullTimeNow() : SqlNullTimeNull();
}

export function togglePublishedAt(publishable: Publishable) {
  setPublishedAt(publishable, !publishable.PublishedAt?.Valid);
}

export type CmsType = {
  ID: string;
  CreatedAt?: Date;
  UpdatedAt?: Date;
  DeletedAt?: Date;
  TenantID?: string;
  InternalNote: string;
  LastModifiedBy?: string;
};

export type CmsFormSubmission = CmsType & {
  Type: string;
  SenderMail: string;
  Text: string;
};

export type CmsPage = Publishable & {
  Path: string;
  Description: string;
  ArticleID?: string;
  Article?: CmsArticle;
  ShowInMenu: boolean;
  LinkInFooter: boolean;
  Priority: number;
};

export type Publishable = CmsType & {
  PublishedAt?: SqlNullTime;
};

export type CmsAnimal = Publishable & {
  Name: string;
  SubTitle: string;
  AnimalKind?: string;
  Race: string;
  Birthday: SqlNullTime;
  WeightKg: number;
  ShoulderHeightCm: number;
  Castrated: SqlNullBool;
  Gender: '' | 'male' | 'female';
  Description: string;
  Where: string;
  Patrons: string;
  Status: string;
  Health: string;
  Compatibility: string;
  SuitableFor: string;
  Priority: number;
  ArticleID?: string;
  Article?: CmsArticle;
  PortraitID?: string;
  Portrait?: CmsImage;
  /** Only sent by the animal updates endpoint: first image in the animal chapter of its article. */
  UpdateImage?: CmsImage;
  MediaFiles: CmsImage[];
  NoAdoption: boolean;
  FreeRoamer: SqlNullBool;
  HomeFoundStatus: 'no' | 'requested' | 'yes';
  HomeFoundAt: SqlNullTime;
  HomeFoundText: string;
};

export type CmsHomeFoundEntry = CmsType & {
  AnimalName: string;
  Content: {
    Html: string;
    MediaFiles: CmsImage[];
  };
};

export type CmsTeamMember = CmsType & {
  Name: string;
  Role: string;
  Description: string;
  Priority: number;
  EMail: string;
  Phone: string;
  PortraitID?: string;
  Portrait?: CmsImage;
};

export type CmsImagesSize = 'thumbnail' | 'small' | 'medium' | 'large' | 'xlarge';

export type CmsImage = CmsType & {
  NonImage?: boolean; // this is horrible but won't fix
  OriginalFileName: string;
  Title: string;
  Description: string;
  FocusX: number;
  FocusY: number;
  SizesGenerated: boolean;
  LargestAvailableSize: CmsImagesSize;
  MediaTags: CmsTag[];
  TaggedAnimals: CmsAnimal[];
  RotationSteps: 0 | 1 | 2 | 3; // each step is 90 degrees clockwise
  /** Excluded from the search for unused media files. */
  KeepUnused?: boolean;
  /** Pixel size of the largest stored file (webp, or the viewBox of an svg). Missing or 0 if unknown. */
  Width?: number;
  Height?: number;
};

export type CmsTag = CmsType & {
  Name: string;
  Color: string;
};

export type CmsTenantConfiguration = CmsType & {
  Name: string;
  SiteUrl: string;
  AnimalKinds: string; //comma separated list
  AnimalStati: string; //comma separated list
  BlogCategories: string; //comma separated list
  AllowedFormRecipients?: string; //comma separated list; form submissions are only forwarded to these addresses
  DefaultAnimalKind: string;
  CmsShowAnimalKindSelector: boolean;
  Address: string;
  Chairmanship: string;
  PhoneNumber: string;
  Email: string;
  IBAN: string;
  LinkPaypal: string;
  LinkFacebook: string;
  LinkInstagram: string;
  LinkTiktok: string;
  LinkYoutube: string;
  LogoHeaderID?: string;
  LogoHeader?: CmsImage;
  LogoSmallID?: string;
  LogoSmall?: CmsImage;
  FaviconID?: string;
  Favicon?: CmsImage;
  ShareImageID?: string;
  ShareImage?: CmsImage;
  LastBuild?: SqlNullTime;
  NeedsRebuild: boolean;
  LastContentChange?: SqlNullTime;
  AnimalFeatureWhere: boolean;
  AnimalFeaturePatrons: boolean;
  AnimalFeatureRace: boolean;
  AnimalFeatureNoAdoption: boolean;
  AnimalShowUpdatesForDays: number;
};

export type SpecialSectionPropertyType = 'string' | 'string-long' | 'number' | 'boolean' | 'image' | 'html' | 'color' | 'heading' | 'br';

export type SpecialArticleSections = Record<string, { Name?: string; Type: SpecialSectionPropertyType; Explainer?: string }[]>;

export type CmsBlogEntry = Publishable & {
  Title: string;
  Category: string;
  Description: string;
  ShowPopup: boolean;
  Priority: number;
  ThumbnailID?: string;
  Thumbnail?: CmsImage;
  ArticleID?: string;
  Article?: CmsArticle;
};
