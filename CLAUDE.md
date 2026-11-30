# CLAUDE.md

A federated module of Ki.CL (`/Users/kenilam/Development/Ki.CL`), served as the remote `moonshot`, which Ki.CL places on the site. It answers at its own root (`/client`, `/api`), and Ki.CL strips its own prefix before forwarding. It also runs standalone. See README.md for commands.

Follow Ki.CL's CLAUDE.md for UI and structure: semantic markup, `design/components` over raw DOM, no custom CSS unless nothing else can do it, no extra wrappers, views as folders of small parts, named exports only, lowercase-dash file names. How code is written follows its "Code" section.

- Imports climb with an alias, never `../`; same-folder `./` is fine. The client imports itself as `moonshot/` (`Client/src`), the name Ki.CL loads it under, so the types Ki.CL downloads resolve there. The server isn't federated, so it imports itself as `@/` (`Server/`), and both import `Shared/` as `moonshot/shared/`. Each workspace's scripts run tsx with the tsconfig that holds these paths (`--tsconfig tsconfig.json`).
- The client and the server never import from each other. What both use (the error codes, the review limits and shapes, the rules) is in `Shared/` at the root: both import it as `moonshot/shared/`.
- More than one class goes through `classNames('a', 'b')`, never a space-separated string.
- No prop drilling, and one part per folder, as in "Structure" in Ki.CL's CLAUDE.md. With no Apollo here, a part reads the route, `useTranslation('moonshot')` or the context its owner provides.
- Routing comes from `design/router`, never `react-router-dom` directly. Forms (`useForm`, `useFormContext`, `useWatch`, `valibotResolver`) come from `design/components` and `useTranslation` from `design/hooks`, as in Ki.CL. Only `src/standalone/i18n.ts`, which creates the standalone i18next instance, imports `i18next` and `react-i18next` itself.
- No `api` remote and no Apollo. Sessions are the host's: the module only sends the cookie and shows a message on a 401. The standalone shell starts its session with one `fetch` to `POST /api/session` (`src/standalone/session/exchange.ts`), which the dev server's api answers (see "Standalone").
- `shared` in `Client/vite.config.ts` lists the singletons Ki.CL shares that this module uses, at Ki.CL's versions (`App/.client/index.ts`): `react`, `react-dom`, `react-router-dom`, `react-hook-form`, `i18next` and `react-i18next`.
- No user-facing string is written in a component or in `Server/`. The words are in `Client/src/locales/en-US/moonshot.json` and are read with `useTranslation('moonshot')`, following the rules in Ki.CL's CLAUDE.md ("Writing comes from the database, through i18next"). Inside Ki.CL the host's i18next loads the namespace from the database, so run `make words` after changing a key, which sends it to the local Ki.CL-i18n service at `I18N_URL`. Standalone, `src/standalone/i18n.ts` starts i18next from the bundled file.
- Copy links what it names, as "Writing" in Ki.CL's CLAUDE.md says: a page on the site by its path, and a source, spec, tool or web feature by its own page.
- This module can't read Ki.CL's `common` namespace, because standalone has none. Words `common` also has (Close, Remove, the session messages) are written again in `moonshot.json`.
- The server answers a failed request with a code from `Shared/errors.ts`, and the client shows `error_<code>`. A rule's name and guidance are `rule_<id>` and `rule_guidance_<id>`; the same text is in `Shared/rules.ts` for the prompt, and `Server/locales.test.ts` fails when the two differ.
- Keys are typed in `Client/types/i18next.d.ts`. It stays outside `src` so it isn't in the types Ki.CL downloads.
- `Client/@mf-types` is downloaded by `make types`. Don't edit it.
- Into `develop` = squash. The Release workflow fast-forwards `main` to `develop`. Never push to `develop` or `main` directly.

## Environment

Every value that changes between machines or deployments comes from `.env`, and `.env.template` lists the names, each to be filled in or, where it's optional below, left empty. The dev server (`Client/vite.config.ts`), the service (`Server/environment.ts`), `Client/scripts/types.ts` and `scripts/words.mjs` each read what they need, and stop at startup with `<NAME> is not set in .env` when one is missing. A build needs none of them. On Cloud Run the service's values are set on the service.

- `PORT` is the standalone page's port. `MOONSHOT_SERVER_PORT` is this service's, since the page holds `PORT` locally. Cloud Run sets only `PORT`, and the service takes it there.
- `REGISTRY` holds identity's record: the page's slim api composes identity from it, and the server checks each session against identity's keys from it. Locally it's a folder outside every repo (a leading `~` is your home folder); deployed, the registry bucket.
- `KICL_CLIENT_KEY` is the key every service checks first, this one included: the server refuses any request without `x-client-key` matching it (`Server/client-key.ts`). The page's proxy and its own api send it on everything they forward or call, the server sends it when it reads identity's keys, `make types` sends it with each download, and the deploy's `Words` step reads it from the secret named in the `_CLIENT_KEY_SECRET` substitution, so a browser never sees it. It is the key of the environment the URLs point at.
- `KICL_DESIGN_URL` is the design system the page places at `/design`, and where `make types` downloads its types. `KICL_CORE_URL` is core, for `/assets`. `KICL_MOONSHOT_URL` is this repo's own service, for `/moonshot` and `/api/`.
- `ANTHROPIC_API_KEY` is the key the reviews run on. `ANTHROPIC_WORKSPACE_ID` is optional, for a key that isn't scoped to a workspace. `MOONSHOT_MODEL` and `MOONSHOT_DAILY_ALLOWANCE` keep the defaults in code when they're empty.
- `MONGODB_ATLAS_URI` is optional, named as in Ki.CL-core so a deploy reuses the same secrets. Left empty, reviews are kept in memory; set, `MONGODB_DATABASE` names the database.
- `I18N_URL` is the local Ki.CL-i18n service that `make words` sends this repo's English to.

## Standalone

`Client/src/standalone` is the page this repo runs on its own, at the root of `Client/index.html`, so `yarn development` and the build both land on it. The same Vite config places the other units the way Ki.CL does (`Client/src/standalone/units.ts`): `/design` goes to the design system at `KICL_DESIGN_URL`, and `/moonshot` goes to this repo's own service, so the remote loads from `/moonshot/client`. In development `Client/src/standalone/remotes.ts` points every remote registration, the remotes' own included, at those addresses.

The page imports the remote's own source, so it updates as it's edited. `/api` is a slim api inside the dev server (`Client/src/standalone/api.ts`). It composes identity from the registry folder at `REGISTRY`, so identity runs on this machine with `make registry.local` done, and `/api/session` asks identity for an anonymous session when the access token is missing. It runs none of the site api's checks, since nothing outside this machine reaches it. In development `Client/src/api.ts` calls the review API at `/api/reviews`, so the dev server sends every path under `/api/` to this service and keeps only `/api` itself and `POST /api/session` for the api. `/assets` goes to core, at `KICL_CORE_URL`. The design system and `/assets` come from wherever `.env` points them, dev's or this machine's. `/api` stays on this machine, because this repo's server checks each session against the identity it finds in `REGISTRY`, and dev's identity is private.
