import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves this project from /Numera/ rather than the domain root.
  base: '/Numera/',
  build: { outDir: 'dist', sourcemap: false },
});
