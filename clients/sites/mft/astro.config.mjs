import baseConfig from '../../astro.config.mjs';
import { defineConfig, fontProviders } from 'astro/config';

export default defineConfig({
    ...baseConfig,
    root: './sites/mft',
    outDir: '../../dist/mft',
    fonts: [
        {
            provider: fontProviders.local(),
            name: 'Oswald',
            cssVariable: '--font-oswald',
            fallbacks: ['Arial Narrow', 'system-ui'],
            options: {
                variants: [
                    { weight: '200 700', style: 'normal', src: ['./assets/fonts/oswald.ttf'] },
                ],
            },
        },
    ],
});
