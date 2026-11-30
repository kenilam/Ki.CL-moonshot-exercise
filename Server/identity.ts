import { createLocalJWKSet, errors, jwtVerify, type JSONWebKeySet } from 'jose';

import * as clientKey from '@/client-key';
import * as environment from '@/environment';
import type { ErrorCode } from 'moonshot/shared/errors';

class IdentityError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number
  ) {
    super(code);
  }
}

let keys: Promise<ReturnType<typeof createLocalJWKSet>> | null = null;

async function fetchKeys(): Promise<ReturnType<typeof createLocalJWKSet>> {
  const address = new URL(
    '/.well-known/jwks.json',
    environment.KICL_IDENTITY_URL
  );
  const headers = new Headers({
    [clientKey.HEADER]: environment.KICL_CLIENT_KEY,
  });

  const response = await fetch(address, { headers });

  if (!response.ok) {
    throw new Error(`Identity's JWKS answered ${response.status}.`);
  }

  return createLocalJWKSet((await response.json()) as JSONWebKeySet);
}

function loadKeys(
  refresh: boolean
): Promise<ReturnType<typeof createLocalJWKSet>> {
  if (refresh || !keys) {
    keys = fetchKeys().catch((error: unknown) => {
      keys = null;
      throw error;
    });
  }

  return keys;
}

async function verify(token: string, refresh: boolean): Promise<string | null> {
  let jwks;

  try {
    jwks = await loadKeys(refresh);
  } catch (error) {
    console.error(`[Identity] The JWKS could not be read:`, error);
    throw new IdentityError('session_unreachable', 502);
  }

  try {
    const { payload } = await jwtVerify(token, jwks, {
      algorithms: ['EdDSA'],
      typ: 'at+jwt',
      requiredClaims: ['sub', 'iat', 'exp'],
    });

    return payload.sub ?? null;
  } catch (error) {
    if (error instanceof errors.JWKSNoMatchingKey && !refresh) {
      return verify(token, true);
    }

    return null;
  }
}

const accessToken = (cookie: string) => {
  return cookie
    .split(';')
    .map((part) => {
      return part.trim();
    })
    .find((part) => {
      return part.startsWith('access_token=');
    })
    ?.slice('access_token='.length);
};

async function identify(cookie: string | undefined): Promise<string | null> {
  const token = cookie && accessToken(cookie);

  if (!token) {
    return null;
  }

  return verify(token, false);
}

export { identify, IdentityError };
