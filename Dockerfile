# DRIFTFALL match server and web page in one small image. No packages are installed: everything it needs is in the repository.
#   docker build -t driftfall .
#   docker run -p 8080:8080 -v driftfall-data:/data driftfall
FROM node:22-alpine
WORKDIR /app
COPY index.html maker.html seasons.json login.json package.json CREDITS.md ./
COPY css ./css
COPY custom ./custom
COPY src ./src
COPY assets ./assets
COPY vendor ./vendor
COPY server ./server
ENV PORT=8080 DATA_DIR=/data NODE_ENV=production
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s CMD wget -qO- http://127.0.0.1:$PORT/health || exit 1
CMD ["node", "server/index.mjs"]
