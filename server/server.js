'use strict';

const http = require('http');

const env = require('./lib/env');
const app = require('./app');
const db = require('./db');

const server = http.createServer(app);

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

server.listen(env.PORT, () => {
  console.log(
    `[billai] API listening on port ${env.PORT} (${env.NODE_ENV}). Gateway: ${env.GATEWAY_URL}`
  );

  db.query('SELECT 1')
    .then(() => console.log('[billai] Database connection verified.'))
    .catch((error) => {
      const reason = error.message || error.code || error.name || 'unknown error';
      console.error(
        `[billai] Database is not reachable yet: ${reason}. ` +
          'Check DATABASE_URL / DATABASE_SSL before using the API.'
      );
    });
});

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[billai] Received ${signal}. Shutting down gracefully...`);

  const forceExit = setTimeout(() => {
    console.error('[billai] Graceful shutdown timed out. Exiting.');
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  server.close(async (error) => {
    if (error) console.error('[billai] Error closing HTTP server:', error.message);

    try {
      await db.pool.end();
    } catch (poolError) {
      console.error('[billai] Error closing database pool:', poolError.message);
    }

    clearTimeout(forceExit);
    process.exit(error ? 1 : 0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  console.error('[billai] Unhandled promise rejection:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[billai] Uncaught exception:', error);
  shutdown('uncaughtException');
});
