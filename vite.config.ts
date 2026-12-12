/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Configured for GitHub Pages deployment at https://profjoelnewman.github.io/monopoly-bank-deeds/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/monopoly-bank-deeds/' : '/',
  plugins: [react(), tailwindcss()],
  build: {
    chunkSizeWarningLimit: 750,
  },
  test: {
    globals: true,
    environment: 'jsdom',
  },
}));
