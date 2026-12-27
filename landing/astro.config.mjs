// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://sheltify.de',
  // The default 'jsx' drops line breaks between inline elements, which joins words and closes gaps.
  compressHTML: true,
});
