# Moonshot image for Cloud Run, built the same way as the design system's.
#
# Serves the built remote at /client and the review API at /api.
# Ki.CL's server is the only caller: the service has no public invoker.

FROM node:24-slim

WORKDIR /src

RUN corepack enable

# Manifests first, so a dependency install is only redone when they change.
COPY package.json yarn.lock .yarnrc.yml ./
COPY .yarn/patches ./.yarn/patches
COPY Client/package.json ./Client/
COPY Server/package.json ./Server/

# Dev dependencies are needed: the build uses Vite and the server runs on tsx.
RUN yarn install --immutable

COPY . .

ARG KICL_HOST_URL

# The federation plugin only logs a failed type build, so a missing archive stops the image here.
RUN yarn build && test -s Client/dist/@mf-types.zip

ENV NODE_ENV=production

# Cloud Run supplies PORT; this is the fallback.
EXPOSE 8080

CMD ["yarn", "serve"]
