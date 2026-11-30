import { defineConfig, loadEnv } from 'vite';
import path from 'node:path';

// base './' so site/dist works from any static host path.
// Build-time settings (site/.env or the shell): BRAND_NAME, SITE_URL (absolute, ends with '/', for og:image),
// WAITLIST_ENDPOINT (POST JSON { email, source }).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'WAITLIST_', 'BRAND_', 'SITE_']);
  const brand = env.BRAND_NAME || 'Osmolality+';
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  return {
    base: './',
    envPrefix: ['VITE_', 'WAITLIST_'],
    server: { fs: { allow: [path.resolve(__dirname, '..')] } },
    // artifact mode inlines the woff2 faces as data: URIs (that host may refuse font files)
    build: { target: 'es2022', assetsInlineLimit: mode === 'artifact' ? 40000 : 0, chunkSizeWarningLimit: 900, reportCompressedSize: true },
    plugins: [{
      name: 'launch-html',
      transformIndexHtml(html: string) {
        const ep = env.WAITLIST_ENDPOINT;
        // on-page wordmarks get a real superscript '+'; <title>/meta text can't hold HTML, so they use '⁺'
        const mark = esc(brand).replace(/\+$/, '<sup>+</sup>');
        const plain = esc(brand).replace(/\+$/, '&#8314;');
        return html
          .replaceAll('%BRAND_MARK%', mark)
          .replaceAll('%BRAND%', plain)
          .replaceAll('%SITE_URL%', esc(env.SITE_URL || ''))
          // no JS: post the form straight to the endpoint, or keep it inert when there is none
          .replace('%FORM_ATTRS%', ep ? `action="${esc(ep)}" method="post"` : 'action="#act-reserve"');
      },
    }],
  };
});
