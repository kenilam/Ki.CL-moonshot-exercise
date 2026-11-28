import type { ProxyOptions } from 'vite';

/**
 * Where the API, the design system and this repo's server come from, for the dev proxy and the type download. The API
 * is a Ki.CL deployment by default; the others are the roots `.env` gives, so the browser only ever talks to localhost.
 */

type Env = Record<string, string | undefined>;

/** Checked by Ki.CL's proxy. Without it the deployment asks for a password. */
const TOKEN_HEADER = 'x-kicl-client-token';

/** The dev deployment: the default host, and where files kept in the buckets come from, so a page runs locally without Google Cloud credentials. */
const DEV_URL = 'https://dev.ki-cl.com';

const getTargets = (env: Env) => {
  const host = env.KICL_HOST_URL || DEV_URL;

  return {
    backend: env.KICL_BACKEND_URL,
    design: env.KICL_DESIGN_URL,
    host,
    moonshot: env.KICL_MOONSHOT_URL,
  };
};

/**
 * Why requests to the Ki.CL deployment will be refused, or null. Without a
 * token they get its password page, which shows up in the browser as a
 * failed remote rather than as a missing token.
 */
const getTokenWarning = (env: Env) => {
  const { backend, design, host, moonshot } = getTargets(env);
  const usesHost =
    !backend || design?.startsWith(host) || moonshot?.startsWith(host);

  return usesHost && !env.KICL_CLIENT_TOKEN
    ? `No KICL_CLIENT_TOKEN in .env, so ${host} will refuse the requests sent there. Add the token you were sent, or set KICL_BACKEND_URL, KICL_DESIGN_URL and KICL_MOONSHOT_URL to services on this machine.`
    : null;
};

const getHeaders = (env: Env): Record<string, string> => {
  return env.KICL_CLIENT_TOKEN ? { [TOKEN_HEADER]: env.KICL_CLIENT_TOKEN } : {};
};

const getProxy = (env: Env): Record<string, ProxyOptions> => {
  const { backend, design, host, moonshot } = getTargets(env);
  const api = backend || host;
  const headers = getHeaders(env);

  const route = (target: string, extra?: ProxyOptions): ProxyOptions => {
    return {
      changeOrigin: true,
      headers,
      secure: true,
      target,
      ...extra,
    };
  };

  return {
    // Ki.CL-api's session endpoint, for the standalone shell, before this repo's own API takes the rest of /api.
    '/api/session': route(api),
    // This repo's own API. The model key stays on the deployed server.
    ...(moonshot ? { '/api': route(moonshot) } : {}),
    ...(design
      ? {
          '/design': route(design, {
            rewrite: (requested) => {
              return requested.replace(/^\/design/, '/client');
            },
          }),
        }
      : {}),
    '/assets/': route(DEV_URL),
  };
};

const getTypeUrls = (env: Env) => {
  const { design } = getTargets(env);

  return {
    design: {
      api: `${design}/client/types.d.ts`,
      zip: `${design}/client/types.zip`,
    },
  };
};

export { getHeaders, getProxy, getTokenWarning, getTypeUrls };
