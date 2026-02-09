#!/bin/bash
# ============================================================
# Fetch secrets from Google Secret Manager and create .env.local
# ============================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_LOCAL="$PROJECT_ROOT/.env.local"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

echo "🔐 Fetching secrets from Google Secret Manager..."

# Get project ID
PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "")
if [ -z "$PROJECT_ID" ]; then
    echo -e "${RED}Error: No gcloud project set. Run: gcloud config set-project PROJECT_ID${NC}"
    exit 1
fi

echo -e "${CYAN}Project: $PROJECT_ID${NC}"
echo ""

# Secret names (actual names in Secret Manager)
declare -A SECRETS=(
    ["OPENAI_API_KEY"]="OPENAI_API_KEY"
)

# Backup existing .env.local if it exists
if [ -f "$ENV_LOCAL" ]; then
    BACKUP="$ENV_LOCAL.backup.$(date +%Y%m%d_%H%M%S)"
    echo -e "${YELLOW}Backing up existing .env.local to $BACKUP${NC}"
    cp "$ENV_LOCAL" "$BACKUP"
fi

# Clear .env.local
> "$ENV_LOCAL"

echo -e "${CYAN}Fetching available secrets...${NC}"

# Fetch each secret
FETCHED_COUNT=0
FAILED_SECRETS=()
for env_var in "${!SECRETS[@]}"; do
    secret_name="${SECRETS[$env_var]}"

    echo -n "  • $secret_name... "

    if OUTPUT=$(gcloud secrets versions access latest --secret="$secret_name" --project="$PROJECT_ID" 2>&1); then
        # Check if output contains error (but has exit status 0)
        if [[ "$OUTPUT" == *"ERROR"* ]] || [[ "$OUTPUT" == *"NOT_FOUND"* ]]; then
            echo -e "${YELLOW}NOT FOUND${NC}"
        else
            echo -e "${GREEN}OK${NC}"
            # Escape special characters for .env file
            echo "$env_key=$OUTPUT" >> "$ENV_LOCAL"
            # Properly escape the value for .env format
            sed -i "s|^$env_key=.*|$env_var=${OUTPUT}|" "$ENV_LOCAL"
            FETCHED_COUNT=$((FETCHED_COUNT + 1))
        fi
    else
        echo -e "${RED}FAILED${NC}"
        FAILED_SECRETS+=("$secret_name")
    fi
done

echo ""
echo -e "${GREEN}✅ Fetched $FETCHED_COUNT secret(s)${NC}"
echo "Location: $ENV_LOCAL"
echo ""

# Show remaining secrets that need to be set manually
echo -e "${YELLOW}⚠️  The following secrets need to be set manually in .env.local:${NC}"
echo "  - SUPABASE_SERVICE_ROLE_KEY"
echo "  - GOOGLE_CLIENT_ID"
echo "  - GOOGLE_CLIENT_SECRET"
echo "  - GOOGLE_REFRESH_TOKEN"
echo "  - GOOGLE_MAPS_API_KEY"
echo ""
echo -e "${CYAN}To create secrets in Secret Manager, run:${NC}"
echo "  echo 'your-secret-value' | gcloud secrets versions add SUPABASE-SECRET-KEY --data-file=-"
echo ""
echo -e "${CYAN}Or add them directly to .env.local:${NC}"
cat << 'EOF'
  SUPABASE_SERVICE_ROLE_KEY=your_key_here
  GOOGLE_CLIENT_ID=your_key_here
  GOOGLE_CLIENT_SECRET=your_key_here
  GOOGLE_REFRESH_TOKEN=your_key_here
  GOOGLE_MAPS_API_KEY=your_key_here
EOF
echo ""
echo "Then run: npm run dev"
