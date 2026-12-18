FROM node:24-bookworm-slim AS runtime

WORKDIR /usr/src/app

# Install production dependencies based on lockfile for reproducible builds
COPY package.json package-lock.json ./
RUN npm ci

# Copy application source and build the SvelteKit project
COPY . .
RUN npm run build

ENV HOST=0.0.0.0
ENV PORT=4173
# A container is behind Docker's NAT, so it needs STUN to learn an address browsers can reach
ENV STUN_URL=stun:stun.l.google.com:19302
EXPOSE 4173

# Launch the pre-built Node server
CMD ["node", "build"]
