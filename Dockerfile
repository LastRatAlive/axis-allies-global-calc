FROM node:24-alpine
# poppler reads the rulebook PDFs; the fonts cover PDFs that don't embed their own.
RUN apk add --no-cache poppler-utils ttf-dejavu
WORKDIR /app
COPY package.json server.js rules.js guides.js store.js ./
COPY public ./public
COPY guides ./guides
# The shared game is saved here. The volume in compose.yaml keeps it when the container is replaced.
RUN mkdir /data && chown node:node /data
ENV NODE_ENV=production PORT=8080 RULES_DIR=/rules DATA_DIR=/data
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server.js"]
