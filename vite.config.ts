import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { attachMultiplayerServer } from './server/multiplayerRelay.mjs';

function starlightMultiplayerPlugin() {
  return {
    name: 'starlight-multiplayer-ws',
    configureServer(server) {
      attachMultiplayerServer(server.httpServer, '/ws');
    },
    configurePreviewServer(server) {
      attachMultiplayerServer(server.httpServer, '/ws');
    },
  };
}

export default defineConfig({
  plugins: [react(), starlightMultiplayerPlugin()],
  base: './',
  server: {
    host: true,
    port: 5173,
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 4096,
  },
});
