# SPDX-License-Identifier: AGPL-3.0-only
# The ggraphic website: static files behind nginx on port 80.
# Build from the repository root: docker build -f apps/website/Dockerfile .
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter "@ggraphic/website..."
RUN pnpm --filter @ggraphic/website build

FROM nginx:1-alpine
COPY apps/website/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/website/dist /usr/share/nginx/html
