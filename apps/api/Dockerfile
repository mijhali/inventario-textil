# API de Telar Índigo para el hosting (Railway, Render o cualquiera con Docker).
# Se construye desde la raíz del monorepo:
#   docker build -f apps/api/Dockerfile .

FROM node:24-slim AS build
WORKDIR /app

# Primero solo los package.json: la instalación queda en caché mientras no
# cambien las dependencias. PostgreSQL embebido solo sirve en local (en el
# hosting la base es aparte), así que se borra para achicar la imagen.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace api --include-workspace-root \
  && rm -rf node_modules/embedded-postgres node_modules/@embedded-postgres

COPY apps/api apps/api
# `prisma generate` lee prisma.config.ts, que pide una URL aunque no se conecte.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npm run build -w api

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app /app
WORKDIR /app/apps/api

# Aplica las migraciones pendientes y arranca. El hosting pone PORT.
CMD ["npm", "run", "start:prod"]
