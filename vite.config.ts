import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const rootDir = process.cwd();

  return {
    plugins: [
      {
        name: 'copy-unbundled-assets-and-pages',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }

          // Copy src/assets into dist/src/assets and dist/assets for backwards & forwards compatibility
          const srcAssets = path.resolve(rootDir, 'src/assets');
          if (fs.existsSync(srcAssets)) {
            const distSrcAssets = path.resolve(distDir, 'src/assets');
            const distRootAssets = path.resolve(distDir, 'assets');
            fs.cpSync(srcAssets, distSrcAssets, {recursive: true, force: true});
            fs.cpSync(srcAssets, distRootAssets, {recursive: true, force: true});
          }

          // Copy src/pages into dist/src/pages and dist/pages for navigation compatibility
          const srcPages = path.resolve(rootDir, 'src/pages');
          if (fs.existsSync(srcPages)) {
            const distSrcPages = path.resolve(distDir, 'src/pages');
            const distRootPages = path.resolve(distDir, 'pages');
            fs.cpSync(srcPages, distSrcPages, {recursive: true, force: true});
            fs.cpSync(srcPages, distRootPages, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(rootDir, 'index.html'),
          login: path.resolve(rootDir, 'login.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
