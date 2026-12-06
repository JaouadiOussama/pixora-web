FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine
# The base image is rebuilt rarely: pick up fixed Alpine packages so the Trivy scan stays clean.
# The base pins nginx and its modules (unused here) to one version, so drop the modules and the pin.
USER root
RUN apk del --no-cache nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt \
    && apk add --no-cache --upgrade nginx \
    && apk upgrade --no-cache
USER nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/pixora-web/browser /usr/share/nginx/html
EXPOSE 8080
