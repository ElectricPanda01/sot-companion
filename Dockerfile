FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY . .
RUN npm run typecheck && npm test && npm run build

# The build is self-contained, so the final image holds only Node and the app.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5070 DATA_DIR=/app/data OLD_DATA_DIR=/app/data
COPY --from=build /app/dist ./dist
COPY --from=build /app/extension ./extension
COPY --from=build /app/overlay ./overlay
RUN mkdir data && chown node:node data
USER node
EXPOSE 5070
VOLUME /app/data
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD wget -qO- http://127.0.0.1:5070/api/health || exit 1
CMD ["node", "dist/server.mjs"]
