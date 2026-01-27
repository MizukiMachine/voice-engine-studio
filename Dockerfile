# ============================================================
# Voice Engine Studio - Dockerfile for Cloud Run
# REQUIREMENTS_v3: Cloud Run deployment with ONNX Runtime
# ============================================================

# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies for native modules
RUN apk add --no-cache python3 make g++

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy application files
COPY . .

# Build Next.js application
RUN npm run build

# ============================================================
# Production stage
# ============================================================
FROM node:20-alpine AS runtime

WORKDIR /app

# Install Python for ONNX Runtime (Qwen TTS)
RUN apk add --no-cache python3 py3-pip

# Install ONNX Runtime
RUN pip3 install --no-cache-dir onnxruntime>=1.16.0 numpy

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
