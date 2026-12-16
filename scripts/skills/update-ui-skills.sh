#!/usr/bin/env bash
# update-ui-skills.sh
# Atualiza todas as skills UI/UX para as versões mais recentes.
# Idempotent: safe to run multiple times.

set -euo pipefail

WORKSPACE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$WORKSPACE"

echo "=== Updating UI/UX Skills ==="

# Update all installed skills
echo "→ Updating thinkui..."
npx skills update thinkui -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Updating thinkui-anti-slop..."
npx skills update thinkui-anti-slop -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Updating uizze..."
npx skills update uizze -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Updating uizze-ui..."
npx skills update uizze-ui -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Updating uizze-ui-design..."
npx skills update uizze-ui-design -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Updating uizze-ui-radar..."
npx skills update uizze-ui-radar -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Updating uizze-image-to-ui..."
npx skills update uizze-image-to-ui -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Updating outclass-design..."
npx skills update outclass-design -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Updating impeccable..."
npx skills update impeccable -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Updating design-taste-frontend..."
npx skills update design-taste-frontend -a antigravity -a codex -a claude-code -a opencode || true

echo ""
echo "=== All UI/UX Skills Updated ==="
echo "Run 'npx skills list --project' to verify."