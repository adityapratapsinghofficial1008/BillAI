import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyTarget = (env.VITE_DEV_PROXY_TARGET || '').trim();
  const devPort = Number.parseInt(env.VITE_DEV_PORT || '', 10);

  if (command === 'serve' && !proxyTarget) {
    console.warn(
      '[vite] VITE_DEV_PROXY_TARGET is not set; /api and /v1 will not be proxied.'
    );
  }

  const proxy = proxyTarget
    ? {
        '/api': { target: proxyTarget, changeOrigin: true },
        '/v1': { target: proxyTarget, changeOrigin: true },
      }
    : undefined;

  return {
    plugins: [react()],
    server: {
      ...(Number.isFinite(devPort) ? { port: devPort } : {}),
      ...(proxy ? { proxy } : {}),
    },
  };
});
