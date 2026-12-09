import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import type { PluginCreator } from 'postcss';

const HOVER_MEDIA = '(hover: hover)';

// Touch screens keep :hover after a tap, so only mouse/trackpad devices get hover styles.
const hoverOnlyOnMouse: PluginCreator<void> = () => ({
  postcssPlugin: 'hover-only-on-mouse',
  Once(root, { AtRule }) {
    root.walkRules((rule) => {
      if (!rule.selector.includes(':hover')) return;
      if (rule.parent?.type === 'atrule' && (rule.parent as import('postcss').AtRule).params === HOVER_MEDIA) return;
      const hover = rule.selectors.filter((s) => s.includes(':hover'));
      const rest = rule.selectors.filter((s) => !s.includes(':hover'));
      rule.after(new AtRule({ name: 'media', params: HOVER_MEDIA }).append(rule.clone({ selectors: hover })));
      if (rest.length) rule.selectors = rest;
      else rule.remove();
    });
  },
});
hoverOnlyOnMouse.postcss = true;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react()],
    css: { postcss: { plugins: [hoverOnlyOnMouse()] } },
    // ApexCharts alone is ~500 kB and only loads with the Dashboard chunk.
    build: { chunkSizeWarningLimit: 700 },
    // src/api/index.ts awaits the mock module; live builds fold that branch away, so only mock builds keep it.
    esbuild: { supported: { 'top-level-await': true } },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      // Own prefix so API paths like /login don't clash with app routes on reload.
      proxy: {
        '/backend': {
          target: env.VITE_API_TARGET || 'http://localhost:3000',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/backend/, ''),
        },
      },
    },
  };
});
