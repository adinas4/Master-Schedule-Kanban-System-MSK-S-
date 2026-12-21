import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  const proxy = {
    '/api': {
      target: 'http://127.0.0.1:4000',
      changeOrigin: true,
      secure: false,
    },
    '/uploads': {
      target: 'http://127.0.0.1:4000',
      changeOrigin: true,
      secure: false,
    },
  };

  return {
    plugins: [react()],
    resolve: {
      // Keep lazy-loaded tabs on the same React runtime instance.
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      include: ['react', 'react-dom'],
    },
    server: command === 'serve' ? {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
      allowedHosts: true,
      proxy,
    } : undefined,
    preview: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
      proxy,
    },
  };
});
