import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig, loadEnv, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { compression } from 'vite-plugin-compression2';

import { gateway } from './src/standalone/gateway';
import { UNITS } from './src/standalone/units';

const root = path.dirname(fileURLToPath(import.meta.url));
const envDir = path.resolve(root, '..');

const route = (
  address: string,
  target: string,
  to = ''
): Record<string, ProxyOptions> => {
  return {
    [address]: {
      changeOrigin: true,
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
  const service =
    env[UNITS.moonshot.env] ||
    `http://localhost:${env.MOONSHOT_SERVER_PORT || 3301}`;

  return {
    base: './',
    envDir,
    plugins: [
      // A .gz and a .br beside each built file, which the server sends as they are.
      compression({ algorithms: ['gzip', 'brotliCompress'] }),
      gateway(),
      react(),
      federation({
        name: 'moonshot',
        moduleParseIdleTimeout: 60,
        filename: 'remoteEntry.js',
        // The views' CSS ships with the remote, so Ki.CL gets it too.
        bundleAllCSS: true,
        runtimePlugins:
          command === 'serve'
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
          // `scripts/types.ts` downloads them.
          consumeTypes: false,
          generateTypes: { compileInChildProcess: true },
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
    server: {
      port: Number(env.PORT) || 3300,
      strictPort: true,
      proxy: {
        ...route(UNITS.moonshot.address, service),
        ...route('/api/', service, '/api/'),
        ...route(
          UNITS.design.address,
          env[UNITS.design.env] || UNITS.design.local
        ),
        ...route(
          '/assets',
          env.KICL_CORE_URL || 'http://localhost:3110',
          '/assets'
        ),
      },
    },
    build: {
      modulePreload: false,
      outDir: 'dist',
      target: 'esnext',
    },
  };
});
