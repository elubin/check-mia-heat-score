# syntax=docker/dockerfile:1
FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json ./
COPY src ./src

ENV TZ=America/New_York
ENV DATA_DIR=/app/data
ENV WEB_PORT=8892
ENV WEB_UI_ENABLED=1
ENV CHECK_START_AFTER_MIN=60
ENV CHECK_END_AFTER_MIN=90
ENV POLL_INTERVAL_MIN=10

EXPOSE 8892

CMD ["node", "src/index.js"]