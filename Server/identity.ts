import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { Storage } from '@google-cloud/storage';
import { GoogleAuth } from 'google-auth-library';
import { createLocalJWKSet, errors, jwtVerify, type JSONWebKeySet } from 'jose';

import * as clientKey from '@/client-key';
import * as environment from '@/environment';
import type { ErrorCode } from 'moonshot/shared/errors';

const RECORD = 'services/identity.json';
const AUDIENCE = 'ki-cl-subgraphs';

type IdentityRecord = { url: string; jwks: string };

class IdentityError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number
  ) {
    super(code);
  }
}

let keys: Promise<ReturnType<typeof createLocalJWKSet>> | null = null;
let auth: GoogleAuth | undefined;

async function readRecord(): Promise<IdentityRecord> {
  // Locally, a folder outside every repo; deployed, the bucket.
  const text = /^[./~]/.test(environment.REGISTRY)
    ? await readFile(
        path.join(
          environment.REGISTRY.replace(/^~(?=\/)/, os.homedir()),
          RECORD
        ),
        'utf8'
      )
    : (
        await new Storage().bucket(environment.REGISTRY).file(RECORD).download()
      )[0].toString('utf8');

  return JSON.parse(text) as IdentityRecord;
}

async function fetchKeys(): Promise<ReturnType<typeof createLocalJWKSet>> {
  const { url, jwks } = await readRecord();
  const address = new URL(jwks, url);
  const headers = new Headers({
    [clientKey.HEADER]: environment.KICL_CLIENT_KEY,
  });

  if (address.protocol === 'https:') {
    auth ??= new GoogleAuth();
    const client = await auth.getIdTokenClient(AUDIENCE);

    headers.set(
      'X-Serverless-Authorization',
      `Bearer ${await client.idTokenProvider.fetchIdToken(AUDIENCE)}`
    );
  }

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
