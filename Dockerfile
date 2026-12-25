# One container that serves the storefront, admin and API.
#   docker build -t divelora .
#   docker run -p 4001:4001 --env-file server/.env -v divelora-uploads:/data/uploads divelora

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM node:24-alpine
ENV NODE_ENV=production \
    UPLOADS_DIR=/data/uploads \
    PORT=4001
WORKDIR /app
COPY server/package.json server/package-lock.json ./server/
RUN npm ci --omit=dev --prefix server
COPY server/src ./server/src
COPY --from=build /app/dist ./dist
# Seed the uploads volume with the photos that ship with the repo.
COPY public/products /data/seed/products
COPY public/banners /data/seed/banners
RUN mkdir -p /data/uploads && chown -R node:node /data /app
USER node
EXPOSE 4001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:4001/api/health || exit 1
CMD ["sh", "-c", "cp -rn /data/seed/. /data/uploads/ 2>/dev/null; node server/src/index.js"]
