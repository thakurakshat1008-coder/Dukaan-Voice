# Multi-stage production build for DukaanVoice
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
# Vite 8 currently declares an optional peer range that conflicts with the
# esbuild version in this project's package.json. Use npm's legacy peer
# resolution for this container build without modifying application dependencies.
RUN npm install --legacy-peer-deps && npm install --legacy-peer-deps --no-save react-is
COPY . .
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/dist ./dist
COPY --from=build /app/server.ts ./server.ts
COPY --from=build /app/src/lib/speechUtils.ts ./src/lib/speechUtils.ts
EXPOSE 3000
CMD ["node", "--import", "tsx", "server.ts"]
