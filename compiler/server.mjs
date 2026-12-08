// Entry point. `lib/` and `schema/` are copied next to this file by `sh compiler/build.sh`
// (Vercel runs it as the service's build command; files outside a service root are not bundled).
// Local: npm run dev:compiler, then COMPILER_URL=http://127.0.0.1:8002 for the API.
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';
import { buildPayload } from './lib/compiler/compile.mjs';

const app = createApp(buildPayload);
export default app;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT ?? 8002);
  app.listen(port, '127.0.0.1', () => console.log(`compiler listening on http://127.0.0.1:${port}`));
}
