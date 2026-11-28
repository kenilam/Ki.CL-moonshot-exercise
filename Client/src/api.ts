import type { Failure } from 'moonshot/shared/errors';
import {
  MAX_LENGTH,
  type Allowance,
  type Kind,
  type Review,
  type Summary,
} from 'moonshot/shared/review';

import { SESSION_ENDED } from 'moonshot/constants';

// Hooks
import type { TFunction } from 'design/hooks';

// Beside the remote's own files, two levels above its chunks; the standalone dev server proxies `/api`.
const RELATIVE = '../../api';
const BASE = import.meta.env.DEV
  ? '/api'
  : new URL(RELATIVE, import.meta.url).href;

/** A request the server refused, with what it answered: null when that wasn't JSON. */
class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly failure: Partial<Failure> | null
  ) {
    super(failure?.code);
  }
}

/** The response's body, or null when it isn't JSON. */
async function readJson(response: Response): ReturnType<Response['json']> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function request<Result>(
  path: string,
  init?: RequestInit
): Promise<Result> {
  const response = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });

  const body = await readJson(response);

  /*
   * The session is the host's: Ki.CL, or the standalone shell, starts and
   * renews it. A 401 means it ended or was revoked, so the host is told and
   * takes over: a sign-in in Ki.CL, a new session standalone.
   */
  if (response.status === 401) {
    dispatchEvent(new Event(SESSION_ENDED));

    throw new ApiError(response.status, { code: 'session_ended' });
  }

  if (!response.ok) {
    throw new ApiError(response.status, body);
  }

  return body as Result;
}

/**
 * The sentence for a failed request: the model's own when it turned the text
 * away, otherwise the one for the server's code. A code with no sentence, and
 * a request that never got an answer, read as the general one.
 */
const explain = (t: TFunction<'moonshot'>, error: unknown) => {
  if (!(error instanceof ApiError) || !error.failure) {
    return t('error');
  }

  const { code, message, values } = error.failure;

  return message ?? t('error', { context: code, max: MAX_LENGTH, ...values });
};

const createReview = (kind: Kind, text: string) => {
  return request<Review>('/reviews', {
    body: JSON.stringify({ kind, text }),
    method: 'POST',
  });
};

const getReview = (id: string) => {
  return request<Review>(`/reviews/${id}`);
};

const listReviews = () => {
  return request<Summary[]>('/reviews');
};

const getAllowance = () => {
  return request<Allowance>('/reviews/allowance');
};

export { createReview, explain, getAllowance, getReview, listReviews };
export type { Kind, Review, Summary };
