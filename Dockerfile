FROM node:24-slim

WORKDIR /app

# Install dependencies first so this layer is cached between code changes.
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

ENV PORT=8787 \
    DATABASE_PATH=/data/site-studio.db
EXPOSE 8787
VOLUME /data

CMD ["npm", "run", "serve"]
