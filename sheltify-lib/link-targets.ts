/**
 * External links (absolute http(s) URLs) open in a new tab, internal links (paths like "/hunde",
 * anchors, mailto:) in the current tab.
 */
export function isExternalLink(href: string | null | undefined): boolean {
  return !!href && /^(https?:)?\/\//i.test(href.trim());
}

export type LinkTargetAttributes = { target?: '_blank', rel?: 'noopener' };

export function linkTargetAttributes(href: string | null | undefined): LinkTargetAttributes {
  return isExternalLink(href) ? { target: '_blank', rel: 'noopener' } : {};
}

/** Sets target and rel of every link in the html according to linkTargetAttributes. */
export function resolveLinkTargets(html: string): string {
  if (!html?.includes('<a')) return html;

  return html.replace(/<a\b[^>]*>/gi, tag => {
    const href = tag.match(/\shref="([^"]*)"/i)?.[1];
    const withoutTarget = tag.replace(/\s(target|rel)="[^"]*"/gi, '');
    return isExternalLink(href)
      ? withoutTarget.replace(/^<a\b/i, '<a target="_blank" rel="noopener"')
      : withoutTarget;
  });
}
