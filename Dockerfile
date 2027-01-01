FROM node:24-bookworm-slim AS build
WORKDIR /build
COPY package*.json ./
RUN npm ci --legacy-peer-deps --ignore-scripts --no-audit --no-fund
COPY server.ts firebase-applet-config.json ./
COPY server ./server
RUN npm run build:api
# Keep Vite because the existing server imports it at startup; omit the frontend build and other dev tools.
RUN node -e "const fs=require('fs'),pkg=require('./package.json');pkg.dependencies=Object.fromEntries(['express','dotenv','@google/genai'].map(k=>[k,pkg.dependencies[k]]));pkg.dependencies.vite=pkg.devDependencies.vite;delete pkg.devDependencies;fs.writeFileSync('package.json',JSON.stringify(pkg))" \
    && npm prune --omit=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
FROM node:24-bookworm-slim
ENV NODE_ENV=production AX_API_ONLY=true PORT=8080
WORKDIR /api
COPY --from=build --chown=node:node /build/server-build ./server-build
COPY --from=build --chown=node:node /build/node_modules ./node_modules
USER node
EXPOSE 8080
CMD ["node","server-build/server.cjs"]
