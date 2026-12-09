import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { cors: { origin: 'https://www.owlbear.rodeo' } },
  build: {
    rollupOptions: {
      output: {
        assetFileNames: asset => asset.names.some(name => name.endsWith('.mjs'))
          ? 'assets/[name]-[hash].js'
          : 'assets/[name]-[hash][extname]'
      }
    }
  }
});
