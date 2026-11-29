# CLAUDE.md

A federated module of Ki.CL (`/Users/kenilam/Development/Ki.CL`), served as the remote `moonshot`, which Ki.CL places on the site. It answers at its own root (`/client`, `/api`), and Ki.CL strips its own prefix before forwarding. It also runs standalone. See README.md for commands.

Follow Ki.CL's CLAUDE.md for UI and structure: semantic markup, `design/components` over raw DOM, no custom CSS unless nothing else can do it, no extra wrappers, views as folders of small parts, named exports only, lowercase-dash file names. How code is written follows its "Code" section.

- Imports climb with an alias, never `../`; same-folder `./` is fine. The client imports itself as `moonshot/` (`Client/src`), the name Ki.CL loads it under, so the types Ki.CL downloads resolve there. The server isn't federated, so it imports itself as `@/` (`Server/`), and both import `Shared/` as `moonshot/shared/`. Each workspace's scripts run tsx with the tsconfig that holds these paths (`--tsconfig tsconfig.json`).
- The client and the server never import from each other. What both use (the error codes, the review limits and shapes, the rules) is in `Shared/` at the root: both import it as `moonshot/shared/`.
- More than one class goes through `classNames('a', 'b')`, never a space-separated string.
- No prop drilling, and one part per folder, as in "Structure" in Ki.CL's CLAUDE.md. With no Apollo here, a part reads the route, `useTranslation('moonshot')` or the context its owner provides.
- Routing comes from `design/router`, never `react-router-dom` directly. Forms (`useForm`, `useFormContext`, `useWatch`, `valibotResolver`) come from `design/components` and `useTranslation` from `design/hooks`, as in Ki.CL. Only `src/standalone/i18n.ts`, which creates the standalone i18next instance, imports `i18next` and `react-i18next` itself.
- No `api` remote and no Apollo. Sessions are the host's: the module only sends the cookie and shows a message on a 401. The standalone shell starts its session with one `fetch` to `POST /api/session` (`src/standalone/session/exchange.ts`), which the dev server's gateway answers (see "Standalone").
- `shared` in `Client/vite.config.ts` lists the singletons Ki.CL shares that this module uses, at Ki.CL's versions (`App/.client/index.ts`): `react`, `react-dom`, `react-router-dom`, `react-hook-form`, `i18next` and `react-i18next`.
- No user-facing string is written in a component or in `Server/`. The words are in `Client/src/locales/en-US/moonshot.json` and are read with `useTranslation('moonshot')`, following the rules in Ki.CL's CLAUDE.md ("Writing comes from the database, through i18next"). Inside Ki.CL the host's i18next loads the namespace from the database, so run `make words` after changing a key, which sends it to the local Ki.CL-i18n service at `I18N_URL`. Standalone, `src/standalone/i18n.ts` starts i18next from the bundled file.
- Copy links what it names, as "Writing" in Ki.CL's CLAUDE.md says: a page on the site by its path, and a source, spec, tool or web feature by its own page.
- This module can't read Ki.CL's `common` namespace, because standalone has none. Words `common` also has (Close, Remove, the session messages) are written again in `moonshot.json`.
- The server answers a failed request with a code from `Shared/errors.ts`, and the client shows `error_<code>`. A rule's name and guidance are `rule_<id>` and `rule_guidance_<id>`; the same text is in `Shared/rules.ts` for the prompt, and `Server/locales.test.ts` fails when the two differ.
- Keys are typed in `Client/types/i18next.d.ts`. It stays outside `src` so it isn't in the types Ki.CL downloads.
- `Client/@mf-types` is downloaded by `make types`. Don't edit it.
- Into `develop` = squash. The Release workflow fast-forwards `main` to `develop`. Never push to `develop` or `main` directly.

## Standalone

`Client/src/standalone` is the page this repo runs on its own, at the root of `Client/index.html`, so `yarn development` and the build both land on it. The same Vite config places the other units the way Ki.CL does (`Client/src/standalone/units.ts`): `/design` goes to the design system at `KICL_DESIGN_URL`, and `/moonshot` goes to this repo's own service, so the remote loads from `/moonshot/client`. In development `Client/src/standalone/remotes.ts` points every remote registration, the remotes' own included, at those addresses.

The page imports the remote's own source, so it updates as it's edited. `/api` is a slim gateway inside the dev server (`Client/src/standalone/gateway.ts`). It composes identity from `~/.kicl/registry`, so identity runs on this machine with `make registry.local` done, and `/api/session` asks identity for an anonymous session when the access token is missing. It runs none of the site gateway's checks, since nothing outside this machine reaches it. In development `Client/src/api.ts` calls the review API at `/api/reviews`, so the dev server sends every path under `/api/` to this service and keeps only `/api` itself and `POST /api/session` for the gateway. `/assets` goes to core, at `KICL_CORE_URL`.
