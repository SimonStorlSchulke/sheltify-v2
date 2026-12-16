import type { CmsImage } from 'sheltify-lib/cms-types.ts';

/** A schema.org JSON-LD object. */
export type StructuredData = Record<string, unknown>;

export type SeoData = {
  title?: string;
  description?: string;
  /** Path the canonical url points to, if it is not the path of the rendered page. */
  path?: string;
  /** Preview image of shared links. Without one, the share image of the tenant configuration is used. */
  image?: CmsImage;
  type?: 'website' | 'article';
  structuredData?: StructuredData[];
};
