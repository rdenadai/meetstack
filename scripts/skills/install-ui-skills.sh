#!/usr/bin/env bash
# install-ui-skills.sh
# Instala todas as skills UI/UX obrigatórias pela primeira vez ou após limpeza.
# Idempotent: safe to run multiple times.

set -euo pipefail

WORKSPACE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$WORKSPACE"

echo "=== Installing UI/UX Skills ==="

# ThinkUI
echo "→ Installing thinkui..."
npx skills add https://thinkui.xyz --skill thinkui -a antigravity -a codex -a claude-code -a opencode || true

# thinkui-anti-slop
echo "→ Installing thinkui-anti-slop..."
npx skills add Dionisselami/thinkui --skill thinkui-anti-slop -a antigravity -a codex -a claude-code -a opencode || true

# Uizze
echo "→ Installing uizze..."
npx skills add uizze/uizze -a antigravity -a codex -a claude-code -a opencode || true

# Uizze sub-skills
echo "→ Installing uizze-ui..."
npx skills add uizze/uizze --skill uizze-ui -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Installing uizze-ui-design..."
npx skills add uizze/uizze --skill uizze-ui-design -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Installing uizze-ui-radar..."
npx skills add uizze/uizze --skill uizze-ui-radar -a antigravity -a codex -a claude-code -a opencode || true

echo "→ Installing uizze-image-to-ui..."
npx skills add uizze/uizze --skill uizze-image-to-ui -a antigravity -a codex -a claude-code -a opencode || true

# Outclass
echo "→ Installing outclass-design..."
npx skills add https://outclass.design --skill outclass-design -a antigravity -a codex -a claude-code -a opencode || true

# Impeccable
echo "→ Installing impeccable..."
npx impeccable install -a antigravity -a codex -a claude-code -a opencode || true

# Taste Skill
echo "→ Installing design-taste-frontend..."
npx skills add Leonxlnx/taste-skill --skill design-taste-frontend -a antigravity -a codex -a claude-code -a opencode || true

echo ""
echo "=== All UI/UX Skills Installed ==="
echo "Run 'npx skills list --project' to verify."