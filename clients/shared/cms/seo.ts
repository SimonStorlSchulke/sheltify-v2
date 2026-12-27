import { cms } from '@shared/cms/sheltify-access.ts';
import { getImageSrc } from '@shared/cms/cms-image.ts';
import { absolutePageUrl, siteBaseUrl } from '@shared/cms/site-url.ts';
import type { SeoData, StructuredData } from '@shared/types/seo-data';
import { animalBirthdayText, animalGenderLabel, getMultiAnimalTitle, isLookingForPatrons } from 'sheltify-lib/animal-util.ts';
import type { CmsArticle, Section } from 'sheltify-lib/article-types.ts';
import type { CmsAnimal, CmsBlogEntry, CmsImage, CmsTenantConfiguration } from 'sheltify-lib/cms-types.ts';
import { isSvgImage } from 'sheltify-lib/image-utils.ts';
import { animalArticlePath, blogPathFromTitle } from 'sheltify-lib/url-slug.ts';

/** Search engines cut descriptions off at about this length. */
const maxDescriptionLength = 160;
const homeCrumb = { name: 'Startseite', path: '/' };

type Crumb = { name: string, path: string };

export async function pageSeo(path: string): Promise<SeoData> {
  const [page, config, baseUrl] = await Promise.all([cms.getPageByPath(path), cms.tenantConfig, siteBaseUrl()]);
  const article = page.ArticleID ? await cms.getArticle(page.ArticleID) : undefined;
  const pathParts = path.split('/').filter(Boolean);

  const structuredData = pathParts.length
    ? [breadcrumbList(baseUrl, [homeCrumb, ...await existingAncestorCrumbs(pathParts), { name: pathParts.at(-1)!, path }])]
    : [organization(config, baseUrl), website(config, baseUrl)];

  return {
    title: pathParts.join(' - '),
    description: page.Description?.trim() || (article && articleExcerpt(article)),
    path,
    image: article && await currentImage(firstArticleImage(article)),
    structuredData,
  };
}

export async function blogSeo(entry: CmsBlogEntry): Promise<SeoData> {
  const [config, baseUrl] = await Promise.all([cms.tenantConfig, siteBaseUrl()]);
  const path = blogPathFromTitle(entry.Title);
  const url = absolutePageUrl(baseUrl, path);
  const teaser = entry.Description?.replace(/\s+/g, ' ').trim();
  const description = teaser ? truncate(teaser, maxDescriptionLength) : entry.Article && articleExcerpt(entry.Article);
  const image = await currentImage(entry.Thumbnail ?? entry.ThumbnailID)
    ?? (entry.Article && await currentImage(firstArticleImage(entry.Article)));

  const blogPosting: StructuredData = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: entry.Title,
    description,
    url,
    mainEntityOfPage: url,
    image: image && [getImageSrc(image, 'large')],
    datePublished: entry.PublishedAt?.Valid ? entry.PublishedAt.Time : undefined,
    dateModified: entry.UpdatedAt,
    author: organizationReference(config, baseUrl),
    publisher: organizationReference(config, baseUrl),
  };

  return {
    title: entry.Title,
    description,
    path,
    image,
    type: 'article',
    structuredData: [blogPosting, breadcrumbList(baseUrl, [homeCrumb, { name: entry.Title, path }])],
  };
}

export async function animalSeo(animals: CmsAnimal[]): Promise<SeoData> {
  const [config, baseUrl] = await Promise.all([cms.tenantConfig, siteBaseUrl()]);
  const notHomeFound = animals.filter(animal => animal.HomeFoundStatus !== 'yes');
  const shown = notHomeFound.length ? notHomeFound : animals;
  const title = getMultiAnimalTitle(shown);
  const path = animalArticlePath(animals);

  let description = shown.map(animal => animalSentence(animal, config.DefaultAnimalKind)).join(' ');
  const subTitle = shown.length === 1 ? shown[0].SubTitle?.trim() : '';
  if (subTitle && description.length + subTitle.length < maxDescriptionLength) {
    description += ' ' + subTitle;
  }

  return {
    title,
    description: truncate(description, maxDescriptionLength),
    path,
    image: await currentImage(shown.find(animal => animal.Portrait)?.Portrait),
    structuredData: [breadcrumbList(baseUrl, [homeCrumb, { name: title, path }])],
  };
}

/** e.g. "Dara, Hündin, geb. 07/2023, 47 cm, auf Pflegestelle in Kenzingen – sucht ein Zuhause." */
function animalSentence(animal: CmsAnimal, defaultAnimalKind: string): string {
  const facts = [
    animal.Name,
    animalGenderLabel(animal, defaultAnimalKind),
    animalBirthdayText(animal),
    animal.ShoulderHeightCm ? `${animal.ShoulderHeightCm} cm` : '',
    animal.Where?.trim() ? `auf Pflegestelle in ${animal.Where.trim()}` : '',
  ].filter(Boolean).join(', ');

  const searching = animalSearchText(animal);
  return searching ? `${facts} – ${searching}.` : `${facts}.`;
}

function animalSearchText(animal: CmsAnimal): string {
  if (animal.HomeFoundStatus === 'requested') return 'angefragt';
  if (animal.NoAdoption) return isLookingForPatrons(animal) ? 'sucht Paten' : '';
  return 'sucht ein Zuhause';
}

async function existingAncestorCrumbs(pathParts: string[]): Promise<Crumb[]> {
  const publishedPaths = new Set((await cms.getStaticPathsPages()).map(({ params }) => params.path));
  return pathParts.slice(0, -1)
    .map((name, index) => ({ name, path: pathParts.slice(0, index + 1).join('/') }))
    .filter(crumb => publishedPaths.has(crumb.path));
}

function breadcrumbList(baseUrl: string, crumbs: Crumb[]): StructuredData {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: absolutePageUrl(baseUrl, crumb.path),
    })),
  };
}

function organizationReference(config: CmsTenantConfiguration, baseUrl: string): StructuredData {
  return { '@type': 'NGO', '@id': baseUrl + '#organization', name: config.Name, url: baseUrl };
}

function organization(config: CmsTenantConfiguration, baseUrl: string): StructuredData {
  const sameAs = [config.LinkFacebook, config.LinkInstagram, config.LinkTiktok, config.LinkYoutube]
    .map(link => link?.trim())
    .filter(Boolean);

  return {
    '@context': 'https://schema.org',
    ...organizationReference(config, baseUrl),
    logo: config.LogoHeader ? getImageSrc(config.LogoHeader, 'medium') : undefined,
    email: config.Email?.trim() || undefined,
    telephone: config.PhoneNumber?.trim() || undefined,
    address: postalAddress(config.Address),
    sameAs: sameAs.length ? sameAs : undefined,
  };
}

function website(config: CmsTenantConfiguration, baseUrl: string): StructuredData {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: config.Name,
    url: baseUrl,
    inLanguage: 'de',
    publisher: { '@id': baseUrl + '#organization' },
  };
}

/** The address is free text in the cms; "Street 1\n12345 City" becomes a structured German address. */
function postalAddress(address: string | undefined): StructuredData | string | undefined {
  const lines = (address ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!lines.length) return undefined;

  const cityLine = lines.at(-1)!.match(/^(\d{5})\s+(.+)$/);
  if (!cityLine) return lines.join(', ');

  return {
    '@type': 'PostalAddress',
    streetAddress: lines.slice(0, -1).join(', ') || undefined,
    postalCode: cityLine[1],
    addressLocality: cityLine[2],
    addressCountry: 'DE',
  };
}

function sectionsOf(article: CmsArticle): Section[] {
  const flatten = (sections: Section[]): Section[] => sections.flatMap(section =>
    section.SectionType === 'columns'
      ? flatten(section.Content.Columns.flatMap(column => column.Sections))
      : [section]);
  return flatten(article.Structure?.Rows ?? []);
}

function firstArticleImage(article: CmsArticle): CmsImage | undefined {
  for (const section of sectionsOf(article)) {
    if (section.SectionType === 'hero' || section.SectionType === 'image') {
      const image = section.Content.MediaFiles?.find(isShareableImage);
      if (image) return image;
    }
  }
  return undefined;
}

function articleExcerpt(article: CmsArticle): string | undefined {
  const text = sectionsOf(article)
    .filter(section => section.SectionType === 'text')
    .map(section => htmlToText(section.Content.Html))
    .filter(Boolean)
    .join(' ');
  return text ? truncate(text, maxDescriptionLength) : undefined;
}

function isShareableImage(image: CmsImage | undefined): image is CmsImage {
  return !!image && !image.NonImage && !isSvgImage(image);
}

/** Images inside articles are copies saved with the article, so their sizes may be outdated or the image deleted. */
async function currentImage(image: CmsImage | string | undefined): Promise<CmsImage | undefined> {
  const id = typeof image === 'string' ? image : image?.ID;
  if (!id) return undefined;
  const [current] = await cms.getMediaFilesByIds([id]);
  return isShareableImage(current) ? current : undefined;
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const headingEnd = '\u0001';

/** Plain text of rich text html. Headings become sentences, so they don't run into the following text. */
function htmlToText(html: string | undefined): string {
  return (html ?? '')
    .replace(/<\/h\d\s*>/gi, headingEnd)
    .replace(/<(br|\/p|\/li|\/div)\b[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
      if (entity[0] !== '#') return entities[entity.toLowerCase()] ?? match;
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return String.fromCodePoint(code);
    })
    .replace(/\s+/g, ' ')
    .replace(new RegExp(`${headingEnd}(?=\\s*\\p{Ll})`, 'gu'), ' ')
    .replace(new RegExp(`([^\\s.!?:…])\\s*${headingEnd}`, 'g'), '$1.' + headingEnd)
    .replace(new RegExp(`\\s*${headingEnd}\\s*`, 'g'), ' ')
    .trim();
}

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return cut.slice(0, lastSpace > maxLength / 2 ? lastSpace : cut.length).replace(/[\s,;:.–-]+$/, '') + '…';
}
