import type { RequestHandler } from 'express';

import type { Store } from './store';

/** Sent by Ki.CL-identity once an account is deleted. */
interface Deleted {
  userGUID: string;
  email: string;
  at: string;
}

/** Pub/Sub's push body: the event base64-encoded in `data`, its kind in `attributes`. */
interface Push {
  message?: { data?: string; attributes?: Record<string, string> };
}

const EVENT = 'account-deleted';

// Pub/Sub sends the event inside `message`; locally identity posts the event itself.
const read = (body: unknown): unknown => {
  const { message } = (body ?? {}) as Push;

  if (!message) {
    return body;
  }

  if (message.attributes?.event !== EVENT) {
    return undefined;
  }

  try {
    return JSON.parse(Buffer.from(String(message.data), 'base64').toString());
  } catch {
    return undefined;
  }
};

// A userGUID that isn't a string would let the delete match every review.
const isDeleted = (value: unknown): value is Deleted => {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Deleted).userGUID === 'string' &&
    (value as Deleted).userGUID !== ''
  );
};

// An event that can't be read is acknowledged, or Pub/Sub would retry it forever. A failed delete answers 500, so it retries.
const deleted = (store: Store): RequestHandler => {
  return async (request, response) => {
    const event = read(request.body);

    if (!isDeleted(event)) {
      console.warn('[Accounts] dropped an event it could not read');
      response.status(204).end();

      return;
    }

    await store.forget(event.userGUID);
    response.status(204).end();
  };
};

export { deleted };
