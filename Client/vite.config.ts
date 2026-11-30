import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  defineConfig,
  loadEnv,
  type ProxyOptions,
  type ServerOptions,
} from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { compression } from 'vite-plugin-compression2';

import { api } from './src/standalone/api';
import { UNITS } from './src/standalone/units';

const root = path.dirname(fileURLToPath(import.meta.url));
const envDir = path.resolve(root, '..');

const route = ({
  address,
  target,
  key,
  to = '',
}: {
  address: string;
  target: string;
  key: string;
  to?: string;
}): Record<string, ProxyOptions> => {
  return {
    [address]: {
      changeOrigin: true,
      headers: { 'x-client-key': key },
      target,
      ws: true,
      rewrite: (requested) => {
        return `${to}${requested.slice(address.length)}`;
      },
    },
  };
};

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, envDir, '');
  const read = (name: string) => {
    const value = env[name];

    if (!value) {
      throw new Error(`${name} is not set in .env`);
    }

    return value;
  };
  const serve = command === 'serve';
  // Through the host, which adds the client key, so a build never holds it.
  const types = () => {
    const host = read('KICL_HOST_URL');

    return {
      typesOnBuild: true,
      remoteTypeUrls: {
        design: {
          alias: 'design',
          zip: `${host}/design/client/@mf-types.zip`,
          api: `${host}/design/client/@mf-types.d.ts`,
        },
      },
    };
  };
  const server = (): ServerOptions => {
    const key = read('KICL_CLIENT_KEY');
    const service = read(UNITS.moonshot.env);

    return {
      port: Number(read('PORT')),
      strictPort: true,
      proxy: {
        ...route({ address: UNITS.moonshot.address, target: service, key }),
        ...route({ address: '/api/', target: service, key, to: '/api/' }),
        ...route({
          address: UNITS.design.address,
          target: read(UNITS.design.env),
          key,
        }),
        ...route({
          address: '/assets',
          target: read('KICL_CORE_URL'),
          key,
          to: '/assets',
        }),
      },
    };
  };

  return {
    base: './',
    envDir,
    plugins: [
      // A .gz and a .br beside each built file, which the server sends as they are.
      compression({ algorithms: ['gzip', 'brotliCompress'] }),
      serve
        ? api({ registry: read('REGISTRY'), key: read('KICL_CLIENT_KEY') })
        : null,
      react(),
      federation({
        name: 'moonshot',
        moduleParseIdleTimeout: 60,
        filename: 'remoteEntry.js',
        // The views' CSS ships with the remote, so Ki.CL gets it too.
        bundleAllCSS: true,
        runtimePlugins: serve
          ? [path.resolve(root, 'src/standalone/remotes.ts')]
          : [],
        /*
         * The parts, not a finished route: Ki.CL builds
         * `<Routes>{Introduction}{Compose}{Review}</Routes>` under its portfolio,
         * with its own sign-in gate around it.
         */
        exposes: {
          './compose': './src/compose/index.tsx',
          './introduction': './src/introduction/index.tsx',
          './review': './src/review/index.tsx',
        },
        // Where a consumer places it; Ki.CL and the standalone page point it at their own addresses.
        remotes: {
          design: {
            type: 'module',
            name: 'design',
            entry: '/design/client/remoteEntry.js',
          },
        },
        // The singletons Ki.CL shares that this module uses, at Ki.CL's versions.
        shared: {
          react: { singleton: true, requiredVersion: '^19.0.0' },
          'react-dom': { singleton: true, requiredVersion: '^19.0.0' },
          'react-router-dom': { singleton: true, requiredVersion: '^7.0.0' },
          'react-hook-form': { singleton: true, requiredVersion: '^7.0.0' },
          // Ki.CL's instance holds the translations, read from the database.
          i18next: { singleton: true, requiredVersion: '^26.0.0' },
          'react-i18next': { singleton: true, requiredVersion: '^17.0.0' },
        },
        dts: {
          // The watch build beside the dev server downloads them, and two downloads into one folder would race.
          consumeTypes: serve ? false : types(),
          generateTypes: true,
        },
        dev: {
          disableDynamicRemoteTypeHints: true,
        },
      }),
    ],
    resolve: {
      // The remote's own name, so the types Ki.CL downloads keep paths it can resolve.
      alias: [
        // Constants and types the API shares with the client.
        {
          find: /^moonshot\/shared\//,
          replacement: `${path.resolve(root, '../Shared')}/`,
        },
        { find: /^moonshot\//, replacement: `${path.resolve(root, 'src')}/` },
      ],
    },
    server: serve ? server() : {},
    build: {
      modulePreload: false,
      outDir: 'dist',
      target: 'esnext',
    },
  };
});
