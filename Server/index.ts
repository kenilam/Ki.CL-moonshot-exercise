import * as environment from './environment';

import path from 'node:path';
import { fileURLToPath } from 'node:url';

import express from 'express';

import * as accounts from './accounts';
import { reviews } from './api/reviews';
import * as clientKey from './client-key';
import { precompressed } from './precompressed';
import * as push from './push';
import { MAX_LENGTH } from 'moonshot/shared/review';
import { RULES } from 'moonshot/shared/rules';
import { createStore } from './store';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const DIST = path.resolve(root, 'Client/dist');

// Serves the built remote and the editor's API at the service's own root; Ki.CL strips its own prefix before forwarding.

const app = express();
const store = createStore();

app.get('/health', async (_request, response) => {
  if (await store.healthy()) {
    response.status(200).json({ status: 'ok' });

    return;
  }

  response.status(503).json({ status: 'unavailable' });
});

// Before the key check, which a Pub/Sub push can't pass: the route takes its push token instead.
app.post(
  '/internal/accounts/deleted',
  push.check,
  express.json(),
  accounts.deleted(store)
);

app.use(clientKey.check);

app.get('/api/rules', (_request, response) => {
  response.json(RULES);
});

app.use(
  '/api/reviews',
  // JSON escapes stretch the text, so the body limit leaves room above it.
  express.json({ limit: MAX_LENGTH * 4 }),
  reviews(store)
);

app.use(
  '/client',
  precompressed(DIST),
  express.static(DIST, {
    setHeaders(response, file) {
      // The entry keeps its name across releases, so it is checked every time.
      // The files under assets are content-hashed.
      response.setHeader(
        'Cache-Control',
        file.includes('/assets/')
          ? 'public, max-age=31536000, immutable'
          : 'no-cache'
      );
    },
  })
);

app.listen(environment.PORT, () => {
  console.log(`Moonshot on ${environment.PORT}`);
});
