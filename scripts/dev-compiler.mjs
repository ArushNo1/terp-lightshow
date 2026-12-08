// Local compile service on the live lib/ and schema/ trees (no build.sh copy), so edits apply on
// restart. scripts/dev.sh runs it under `node --watch-path`. Deployed builds use compiler/server.mjs.
import { createApp } from '../compiler/app.mjs';
import { buildPayload } from '../lib/compiler/compile.mjs';

const port = Number(process.env.PORT ?? 8002);
createApp(buildPayload).listen(port, '127.0.0.1', () => console.log(`compiler listening on http://127.0.0.1:${port}`));
