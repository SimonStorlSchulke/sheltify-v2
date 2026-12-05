const escapes: Record<string, string> = {
  '~': '~t',
  '?': '~q',
  '/': '~s',
  '%': '~p',
  '-': '~d',
  '#': '~h',
};

const unescapes: Record<string, string> = Object.fromEntries(
  Object.entries(escapes).map(([char, code]) => [code[1], char]),
);

export function encodeBlogTitle(title: string): string {
  return title
    .replace(/[~?/%\-#]/g, char => escapes[char])
    .replace(/\s+/g, '-');
}

export function decodeBlogTitle(slug: string): string {
  return slug
    .replace(/-/g, ' ')
    .replace(/~(.)/g, (match, code) => unescapes[code] ?? match);
}

export function blogPathFromTitle(title: string): string {
  return '/blog/' + encodeBlogTitle(title);
}
