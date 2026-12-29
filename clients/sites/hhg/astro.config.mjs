import baseConfig from '../../astro.config.mjs';
import { defineConfig, fontProviders } from 'astro/config';

export default defineConfig({
    ...baseConfig,
    root: './sites/hhg',
    outDir: '../../dist/hhg',
    fonts: [
        {
            provider: fontProviders.local(),
            name: 'More Sugar',
            cssVariable: '--font-more-sugar',
            fallbacks: ['system-ui'],
            options: {
                variants: [
                    { weight: 400, style: 'normal', src: ['./assets/fonts/more-sugar.regular.woff2'] },
                ],
            },
        },
    ],
});
