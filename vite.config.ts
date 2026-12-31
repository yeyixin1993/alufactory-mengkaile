import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode, isSsrBuild }) => {
    const env = loadEnv(mode, '.', '');
    return {
      // The same build is mounted at / and at the admin's same-origin UI path.
      base: './',
      server: {
        port: 3000,
        strictPort: true,
        host: '0.0.0.0',
        fs: {
          // Never serve the Flask database or raw order PDFs as dev assets.
          deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/alufactory-backend/instance/**'],
        },
        proxy: {
          '/admin': {
            target: 'http://127.0.0.1:5001',
            changeOrigin: true,
          },
          '/api': {
            target: 'http://127.0.0.1:5001',
            changeOrigin: true,
          },
        },
      },
      plugins: [react(), {
        name: 'preload-direct-route',
        apply: 'build',
        transformIndexHtml(_html, { bundle, path: htmlPath }) {
          if (!bundle || htmlPath.endsWith('order-pdf.html')) return [];
          // Start the requested route in parallel with the app, without executing it early.
          const routes: Record<string, string[]> = {};
          for (const chunk of Object.values(bundle)) {
            if (chunk.type !== 'chunk') continue;
            const route = chunk.name === 'DIYDesigner' ? 'diy-designer'
              : chunk.name === 'PrintableCatalog' ? 'catalog' : null;
            if (route) routes[route] = [chunk.fileName, ...chunk.imports.filter(file => file.endsWith('.js'))];
          }
          return [{ tag: 'script', injectTo: 'head' as const, children: `
            (() => {
              const route = location.hash.slice(2).split(/[/?]/)[0];
              const files = ${JSON.stringify(routes)}[route];
              if (!Array.isArray(files)) return;
              for (const file of files) {
                const link = document.createElement('link');
                link.rel = 'modulepreload';
                link.crossOrigin = 'anonymous';
                link.href = '/' + file;
                document.head.appendChild(link);
              }
            })();` }];
        },
      }],
      build: {
        // Verification runs (`vite build --ssr scripts/verify-*.ts --outDir .verify-*`)
        // only need the bundled script. Vite would otherwise copy the whole
        // `public/` folder — catalog HTML, fonts, images and the 3D models,
        // roughly 210 MB — into every verification output directory. That filled
        // the disk with identical copies of the same assets and, whenever an
        // output folder was not git-ignored, showed up in GitHub Desktop as
        // hundreds of "new" images to upload. The shipped app build is a normal
        // (non-SSR) build, so it keeps copying `public/` exactly as before.
        copyPublicDir: !isSsrBuild,
        // The background PDF worker renders this local, API-free page from dist.
        rollupOptions: isSsrBuild ? undefined : {
          input: { index: path.resolve(__dirname, 'index.html'), orderPdf: path.resolve(__dirname, 'order-pdf.html') },
        },
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
