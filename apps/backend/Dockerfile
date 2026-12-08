# Build stage — npm is only required to install dependencies.
FROM node:24.23.0-trixie-slim AS builder
WORKDIR /usr/src/app
# Install dependencies first (cached unless package files change).
COPY package*.json ./
RUN npm ci
# The node slim base image does not include wget.
RUN apt-get update \
 && apt-get install -y --no-install-recommends wget ca-certificates \
 && rm -rf /var/lib/apt/lists/*
# Amazon DocumentDB CA bundle (gitignored / dockerignored). Always download so a local PEM cannot skip wget.
RUN mkdir -p resources/aws-documentdb-certificate \
 && wget -O resources/aws-documentdb-certificate/global-bundle.pem \
      https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem
# Copy application source after npm ci so the dependency layer stays cached on code changes.
COPY --chown=node:node . .

# Remove devDependencies for the production image
RUN npm prune --omit=dev

# Run stage
FROM node:24.23.0-trixie-slim AS fnl_base_image
ENV PORT=8080 \
    NODE_ENV=production
WORKDIR /usr/src/app
# Apply all available Debian security fixes at build time, then drop apt metadata to keep the layer small.
RUN DEBIAN_FRONTEND=noninteractive apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y --no-install-recommends \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/*
# Copy built application and production node_modules from the builder stage.
COPY --from=builder --chown=node:node /usr/src/app .
# Remove global npm shipped with the Node base image; only the node binary is needed at runtime.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
    && mkdir -p logs cache/email-content && chown -R node:node logs cache
USER node
EXPOSE 8080
CMD ["node", "./bin/www"]
