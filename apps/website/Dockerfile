# SPDX-License-Identifier: AGPL-3.0-only
# The ggraphic website: static files behind nginx on port 80.
# Build from the repository root: docker build -f apps/website/Dockerfile .
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter "@ggraphic/website..." --filter "@ggraphic/studio..."
RUN pnpm --filter @ggraphic/website build
# The Studio reads the core's dist, as in its own image.
RUN pnpm --filter @ggraphic/core build && pnpm --filter @ggraphic/studio build:demo

FROM nginx:1-alpine
COPY apps/website/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/website/dist /usr/share/nginx/html
COPY --from=build /repo/apps/studio/dist-demo /usr/share/nginx/html/demo/studio
