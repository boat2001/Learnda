import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { visualizer } from 'rollup-plugin-visualizer';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// Dev only: GET /__draft-lesson/<topic_id> builds a lesson record from
// backend/content-drafts/k12 the same way the importer does, so the lesson
// player can preview a draft at /learn/lesson/draft-<topic_id> without a database.
function draftLessonPreview() {
  const draftsRoot = fileURLToPath(new URL('../backend/content-drafts/k12', import.meta.url));
  const findDraft = (dir, name) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { const hit = findDraft(full, name); if (hit) return hit; }
      else if (entry.name === name) return full;
    }
    return null;
  };
  return {
    name: 'learnda-draft-lesson-preview',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__draft-lesson/', (req, res) => {
        const topicId = decodeURIComponent(String(req.url || '').replace(/^\//, '').split('?')[0]);
        const send = (code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
        if (!/^[a-z0-9_]+$/.test(topicId)) return send(400, { error: 'Bad topic id' });
        const file = findDraft(draftsRoot, `${topicId}.json`);
        if (!file) return send(404, { error: `No draft ${topicId}` });
        try {
          const { lessonRecord } = createRequire(import.meta.url)('../backend/src/scripts/k12_content/to_records.js');
          const draft = JSON.parse(fs.readFileSync(file, 'utf8'));
          const record = lessonRecord(draft, { lessonNumber: 1, file: path.relative(draftsRoot, file) });
          return send(200, { ...record, id: `draft-${topicId}`, status: 'draft_preview' });
        } catch (error) {
          return send(500, { error: error.message });
        }
      });
    },
  };
}


export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    draftLessonPreview(),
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
    include: ['katex', 'katex/contrib/auto-render'],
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
