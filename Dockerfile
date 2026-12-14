# syntax=docker/dockerfile:1

FROM oven/bun:1.4.4 AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .

ARG GITHUB_SHA
ARG GITHUB_RUN_NUMBER
ENV GITHUB_SHA=${GITHUB_SHA} \
    GITHUB_RUN_NUMBER=${GITHUB_RUN_NUMBER}

RUN bun run build

FROM nginx:1.27-alpine AS runtime

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
