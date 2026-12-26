import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 900,
    rolldownOptions: { input: ['index.html', 'resume.html'] },
  },
});
