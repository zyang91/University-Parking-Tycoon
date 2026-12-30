import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Relative base so the built site works on GitHub Pages sub-paths and Cloudflare Pages alike.
export default defineConfig({
  base: './',
  plugins: [react()],
  // Three.js loads as its own chunk after the interface; it is about 670 kB before compression.
  build: { chunkSizeWarningLimit: 800 },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
