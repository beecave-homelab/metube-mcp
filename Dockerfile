FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN npm ci --ignore-scripts && npm test && npm prune --omit=dev --ignore-scripts
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY package.json .
USER node
ENV MCP_BIND=0.0.0.0
EXPOSE 8787
HEALTHCHECK --interval=10s --timeout=4s --start-period=5s CMD ["node","-e","fetch('http://127.0.0.1:8787/healthz').then(r=>process.exit(r.ok?0:1))"]
CMD ["node","dist/server.js","--http"]
