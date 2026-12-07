import { readFile } from 'node:fs/promises';

const gameFile = new URL('../data/game.json', import.meta.url);

function serveGameData(server) {
  server.middlewares.use(async (request, response, next) => {
    if (request.url !== '/data/game.json' || request.method !== 'GET') {
      next();
      return;
    }

    try {
      const game = await readFile(gameFile);
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(game);
    } catch {
      response.statusCode = 500;
      response.end('Game data unavailable');
    }
  });
}

export default function gameData() {
  return {
    name: 'game-data',
    configureServer: serveGameData,
    configurePreviewServer: serveGameData,
  };
}
