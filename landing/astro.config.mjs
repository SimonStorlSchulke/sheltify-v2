// @ts-check
import { defineConfig, fontProviders } from 'astro/config';

export default defineConfig({
  site: 'https://sheltify.de',
  // The default 'jsx' drops line breaks between inline elements, which joins words and closes gaps.
  compressHTML: true,
  fonts: [
    {
      provider: fontProviders.npm({ remote: false }),
      name: 'Fraunces Variable',
      cssVariable: '--font-display',
      weights: ['100 900'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['Georgia', 'serif'],
      options: { package: '@fontsource-variable/fraunces', file: 'soft.css' },
    },
    {
      provider: fontProviders.npm({ remote: false }),
      name: 'Figtree Variable',
      cssVariable: '--font-body',
      weights: ['300 900'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['system-ui', 'sans-serif'],
      options: { package: '@fontsource-variable/figtree' },
    },
  ],
});
