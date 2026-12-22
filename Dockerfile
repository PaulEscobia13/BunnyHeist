FROM node:22-alpine
WORKDIR /app
# Only what the game needs: no specs, no tests.
COPY package.json server.js index.html manifest.webmanifest icon-192.png icon-512.png ./
COPY js ./js
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
USER node
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" || exit 1
CMD ["node", "server.js"]
