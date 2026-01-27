# ============================================================
# Voice Engine Studio - Dockerfile for Cloud Run
# OpenAI Realtime API Direct Integration
# Dotenvx Integration for Encrypted Environment Variables
# ============================================================

# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Install dotenvx globally for environment decryption
RUN npm install -g @dotenvx/dotenvx

# No native dependencies needed (Python/ONNX removed in Issue #26)

# Copy package files
COPY package*.json ./

# Install dependencies (including devDependencies for next.config.ts build)
RUN npm ci

# Copy application files
COPY . .

# Copy encrypted environment files (if they exist)
COPY .env.production* .env.keys* ./

# Build Next.js application
# If .env.production exists and is encrypted, decrypt it first
# Otherwise, build without encrypted environment (backward compatibility)
RUN --mount=type=secret,id=DOTENV_PRIVATE_KEY_PRODUCTION \
    if [ -f .env.production ]; then \
        export DOTENV_PRIVATE_KEY_PRODUCTION=$(cat /run/secrets/DOTENV_PRIVATE_KEY_PRODUCTION 2>/dev/null || echo ""); \
        if [ -n "$DOTENV_PRIVATE_KEY_PRODUCTION" ]; then \
            echo "Building with encrypted .env.production..."; \
            dotenvx run -f .env.production -- npm run build; \
        else \
            echo "No DOTENV_PRIVATE_KEY_PRODUCTION secret, building without encrypted env..."; \
            npm run build:plain; \
        fi \
    else \
        echo "No .env.production found, building without encrypted env..."; \
        npm run build:plain; \
    fi

# ============================================================
# Production stage
# ============================================================
FROM node:20-alpine AS runtime

WORKDIR /app

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nextjs -u 1001

# Copy built application from builder
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

# Set permissions
RUN chown -R nextjs:nodejs /app

USER nextjs

# Expose port (Cloud Run sets PORT env var)
ENV PORT=8080
ENV HOSTNAME="0.0.0.0"

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:$PORT/api/health || exit 1

# Start Next.js server
CMD ["node", "server.js"]
