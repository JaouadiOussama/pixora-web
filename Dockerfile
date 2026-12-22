# The build output is plain static files, so the build stage runs on the runner's own platform
# (no QEMU) even when the image is built for arm64 too.
FROM --platform=$BUILDPLATFORM node:26-alpine@sha256:454d0b047f8c94058fee4e5c4c05c6ff84eb61989321c334cbb6f343f295a9eb AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:mainline-alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e
# The base image is rebuilt rarely: pick up fixed Alpine packages so the Trivy scan stays clean.
USER root
# busybox, busybox-binsh and ssl_client are named for CVE-2026-124747 and CVE-2026-38754.
# CI passes today's date: a new day changes the cache key, so the upgrade runs again instead of being
# reused from the build cache (hub docs/ci.md, "Package upgrades and the build cache").
ARG PKG_REFRESH
RUN apk upgrade --no-cache && apk add --no-cache --upgrade busybox busybox-binsh ssl_client
# A numeric user, so that Kubernetes runAsNonRoot can check it. 101 is the base image's nginx user.
USER 101
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/pixora-web/browser /usr/share/nginx/html
EXPOSE 8080
