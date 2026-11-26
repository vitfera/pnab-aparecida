FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3021

COPY package.json ./
COPY server ./server
COPY public ./public

USER node

EXPOSE 3021

CMD ["node", "server/index.js"]
