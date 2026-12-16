#!/usr/bin/env bash
# sync-ui-skills.sh
# Sincroniza skills de node_modules para os diretórios dos agentes.
# Idempotent: safe to run multiple times.

set -euo pipefail

WORKSPACE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$WORKSPACE"

echo "=== Syncing UI/UX Skills ==="

# Sync from node_modules if applicable
if [ -d "$WORKSPACE/node_modules" ]; then
    echo "→ Checking node_modules for UI skills..."
    # List any skills found in node_modules
    npx skills sync --project 2>&1 | head -20 || true
fi

# Ensure all project skills are linked
echo "→ Ensuring project skills are linked..."
npx skills install --project || true

echo "→ Verifying skill directories..."
ls -la .agents/skills/ | grep -E "^d" | head -20

echo ""
echo "=== Sync Complete ==="
echo "Run 'npx skills list --project' to verify."