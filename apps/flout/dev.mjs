import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const appRoot = path.dirname(fileURLToPath(import.meta.url));
// Ensure PostCSS and Tailwind resolve configs relative to apps/flout regardless of caller cwd.
process.chdir(appRoot);

const server = await createServer({
  root: appRoot,
  configFile: path.resolve(appRoot, 'vite.config.ts'),
  server: {
    host: '0.0.0.0',
    port: Number(process.env.PORT) || 3000,
    allowedHosts: true,
  },
});

await server.listen();
server.printUrls();

const shutdown = async () => {
  await server.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
