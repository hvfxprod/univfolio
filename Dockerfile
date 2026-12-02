FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run lint && npm run build

FROM node:24-alpine AS api
WORKDIR /app
ENV NODE_ENV=production API_PORT=3001
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY src/utils/media.mjs ./src/utils/media.mjs
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s --start-period=15s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:3001/api/health || exit 1
CMD ["node", "server/index.mjs"]

FROM nginx:stable-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/api/health || exit 1
CMD ["nginx", "-g", "daemon off;"]
