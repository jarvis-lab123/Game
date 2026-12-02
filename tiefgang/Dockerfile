FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=8787 DB_FILE=/data/tiefgang.db
VOLUME /data
EXPOSE 8787
# set ADMIN_TOKEN at runtime to enable /admin
CMD ["npx", "tsx", "server/index.ts"]
