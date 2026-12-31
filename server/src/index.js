import { loadConfig } from './config.js';
import { createRepository } from './repositories/index.js';
import { createApp } from './app.js';

const config = loadConfig();
if (config.jwtSecretIsDevDefault) {
  console.warn('[warn] JWT_SECRET is not set — using a development-only secret. Set JWT_SECRET before deploying.');
}
const repo = await createRepository(config);
const app = createApp({ repo, config });
const server = app.listen(config.port, () => {
  console.log(`quick-note-app-server listening on :${config.port} (data mode: ${repo.mode})`);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(async () => { await repo.close(); process.exit(0); }));
}
