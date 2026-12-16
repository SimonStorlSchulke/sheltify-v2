import { cms } from '@shared/cms/sheltify-access.ts';

export async function siteBaseUrl(): Promise<string> {
  const { SiteUrl } = await cms.tenantConfig;
  if (!SiteUrl) {
    throw new Error('SiteUrl is missing in the tenant configuration');
  }
  return SiteUrl.endsWith('/') ? SiteUrl : SiteUrl + '/';
}

/**
 * Absolute url of a page on the live domain. Every page is reachable with and without a trailing
 * slash; the variant without it is the one used in the sitemap and as canonical url.
 */
export function absolutePageUrl(baseUrl: string, path: string): string {
  return new URL(path.replace(/^\/+/, '').replace(/\/+$/, ''), baseUrl).href;
}
