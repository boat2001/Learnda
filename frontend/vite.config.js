import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    // Run `ANALYZE=true npm run build` to open a bundle treemap after build
    process.env.ANALYZE && visualizer({ open: true, gzipSize: true, brotliSize: true, filename: 'dist/bundle-stats.html' }),
  ].filter(Boolean),
  server: {
    port: parseInt(process.env.VITE_PORT) || 5180,
    host: true,
    strictPort: true,
  },
  preview: { port: 5180, strictPort: true, host: true },
  // Pre-bundling react-icons often triggers "504 Outdated Optimize Dep" in dev (stale
  // .vite/deps hashes). Excluding skips the optimizer for this package; dev cold load
  // is slightly slower but stable.
  optimizeDeps: {
    // Lessons are lazy loaded. Prepare their maths dependencies up front so
    // opening a lesson does not trigger a new dependency optimization pass.
    include: ['katex', 'katex/dist/contrib/auto-render.js'],
    exclude: ['react-icons'],
    esbuildOptions: {
      loader: { '.js': 'jsx' },
    },
  },
  // Strip console.* and debugger statements from production bundles only.
  // command === 'build' means `vite build`; dev server leaves them intact.
  esbuild: {
    drop: command === 'build' ? ['console', 'debugger'] : [],
  },
  build: {
    // Raise warning threshold — we track real bloat via manualChunks below
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // Do not pull shared dependencies into the admin charts chunk:
        // that made the public entry preload the entire charting library.
        manualChunks(id) {
          if (/node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
          if (/node_modules[\\/]react-icons[\\/]/.test(id)) return 'vendor-icons';
        },
      },
    },
    // Minify with esbuild (default) — fastest and produces good output
    minify: 'esbuild',
    // Inline small assets directly into JS to cut requests
    assetsInlineLimit: 4096,
    // Enable CSS code splitting so each lazy chunk only loads its own CSS
    cssCodeSplit: true,
  },
}));
