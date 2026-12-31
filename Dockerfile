FROM node:24-alpine AS web
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts
COPY nucleo nucleo
COPY web web
RUN npm run build:web

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 BASE_DATOS=/datos/pedidos.db
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev --ignore-scripts && mkdir /datos && chown node /datos
COPY nucleo nucleo
COPY servidor servidor
COPY --from=web /app/web/dist web/dist
USER node
VOLUME /datos
EXPOSE 3000
HEALTHCHECK CMD wget -qO- http://127.0.0.1:3000/api/salud || exit 1
CMD ["node", "servidor/index.js"]
