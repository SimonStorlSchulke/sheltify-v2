import type { SocialLinkKey } from 'sheltify-lib/article-types';
import type { CmsTenantConfiguration } from 'sheltify-lib/cms-types';
import iconInstagram from './icons/instagram.svg?raw';
import iconFacebook from './icons/facebook.svg?raw';
import iconTiktok from './icons/tiktok.svg?raw';
import iconYoutube from './icons/youtube.svg?raw';

export type SocialLink = {
  key: SocialLinkKey,
  label: string,
  href: string,
  /** SVG markup, filled with `currentColor` */
  icon: string,
};

/** The social media links that are set in the tenant configuration. */
export function getSocialLinks(config: CmsTenantConfiguration | undefined, hiddenLinks: SocialLinkKey[] = []): SocialLink[] {
  if (!config) return [];
  const links: SocialLink[] = [
    { key: 'Instagram', label: 'Instagram', href: config.LinkInstagram, icon: iconInstagram },
    { key: 'Facebook', label: 'Facebook', href: config.LinkFacebook, icon: iconFacebook },
    { key: 'Tiktok', label: 'TikTok', href: config.LinkTiktok, icon: iconTiktok },
    { key: 'Youtube', label: 'YouTube', href: config.LinkYoutube, icon: iconYoutube },
  ];
  return links.filter(link => link.href && !hiddenLinks.includes(link.key));
}
