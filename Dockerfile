FROM node:24-slim
USER node
ENV HOME=/home/node PATH=/home/node/.local/bin:$PATH
WORKDIR /home/node/app
COPY --chown=node package*.json ./
RUN npm ci --no-audit --no-fund
COPY --chown=node . .
RUN npm run build
ENV NODE_ENV=production PORT=7860
EXPOSE 7860
CMD ["npm", "start"]
