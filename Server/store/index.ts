import * as environment from '@/environment';

import { MemoryStore } from './memory';
import { MongoStore } from './mongo';
import type { Store } from './review';

/** Mongo when a URI is set; in memory otherwise, for local development. */
const createStore = (): Store => {
  return environment.MONGODB
    ? new MongoStore(environment.MONGODB)
    : new MemoryStore();
};

export { createStore };
export type { Store } from './review';
