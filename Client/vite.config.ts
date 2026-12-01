import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig, loadEnv, type ServerOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { compression } from 'vite-plugin-compression2';

import { api } from './api';

const root = path.dirname(fileURLToPath(import.meta.url));
const envDir = path.resolve(root, '..');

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
    const proxy = {
      changeOrigin: true,
      headers: { 'x-client-key': read('KICL_CLIENT_KEY') },
      ws: true,
    };
    const service = read('KICL_MOONSHOT_URL');

    return {
      port: Number(read('PORT')),
      strictPort: true,
      proxy: {
        '/moonshot': {
          ...proxy,
          target: service,
          rewrite: (requested) => {
            return requested.replace(/^\/moonshot/, '');
          },
        },
        '/api/': { ...proxy, target: service },
        '/design': {
          ...proxy,
          target: read('KICL_DESIGN_URL'),
          rewrite: (requested) => {
            return requested.replace(/^\/design/, '');
          },
        },
        '/assets': { ...proxy, target: read('KICL_CORE_URL') },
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
        ? api({
            services: {
              identity: read('KICL_IDENTITY_URL'),
            },
            key: read('KICL_CLIENT_KEY'),
          })
        : null,
      react(),
      federation({
        name: 'moonshot',
        moduleParseIdleTimeout: 60,
        filename: 'remoteEntry.js',
        // The views' CSS ships with the remote, so Ki.CL gets it too.
        bundleAllCSS: true,
        manifest: true,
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
        // Where a consumer places them; Ki.CL points them at its own addresses.
        remotes: {
          design: {
            type: 'module',
            name: 'design',
            entry: '/design/client/mf-manifest.json',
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
