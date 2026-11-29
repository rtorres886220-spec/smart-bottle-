import { defineConfig, loadEnv } from 'vite';
import path from 'node:path';

// base './' so site/dist works from any static host path (SITE_PROMPT §13 hosting).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const endpoint = env.VITE_FORM_ENDPOINT || '';
  return {
    base: './',
    server: { fs: { allow: [path.resolve(__dirname, '..')] } },
    // artifact mode inlines the woff2 faces (≤ 28 KB each): that host may refuse font files that are not data: URIs
    build: { target: 'es2022', assetsInlineLimit: mode === 'artifact' ? 28000 : 0, chunkSizeWarningLimit: 900, reportCompressedSize: true },
    plugins: [{
      name: 'pair-endpoint',
      // No endpoint configured = demo form: nothing is sent; the no-JS form is disabled instead of posting nowhere.
      transformIndexHtml(html: string) {
        return html
          .replace('__FORM_ACTION__', endpoint ? `action="${endpoint}" method="post"` : 'data-demo="1"')
          .replace('__FORM_DISABLED__', endpoint ? '' : 'disabled');
      },
    }],
  };
});
