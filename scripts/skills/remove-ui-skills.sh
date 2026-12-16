#!/usr/bin/env bash
# remove-ui-skills.sh
# Remove todas as skills UI/UX instaladas.
# Non-destructive: only removes from agent directories, preserves originals.

set -euo pipefail

WORKSPACE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$WORKSPACE"

echo "=== Removing UI/UX Skills ==="

# List skills to remove
SKILLS=(
    "thinkui"
    "thinkui-anti-slop"
    "uizze"
    "uizze-ui"
    "uizze-ui-design"
    "uizze-ui-radar"
    "uizze-image-to-ui"
    "outclass-design"
    "impeccable"
    "design-taste-frontend"
    "ui-ux-orchestrator"
)

for skill in "${SKILLS[@]}"; do
    if [ -d "$WORKSPACE/.agents/skills/$skill" ]; then
        echo "→ Removing $skill..."
        rm -rf "$WORKSPACE/.agents/skills/$skill"
        echo "  ✓ $skill removed"
    else
        echo "~ $skill: not installed, skipping"
    fi
done

# Also remove from .claude if present
if [ -d "$WORKSPACE/.claude/skills" ]; then
    echo "→ Checking .claude/skills..."
    # Remove skill-specific directories if present
    for skill in "${SKILLS[@]}"; do
        rm -rf "$WORKSPACE/.claude/skills/$skill" 2>/dev/null || true
    done
fi

echo ""
echo "=== All UI/UX Skills Removed ==="
echo "Run 'npx skills add ...' to reinstall."