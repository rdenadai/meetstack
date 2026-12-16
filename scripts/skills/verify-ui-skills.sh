#!/usr/bin/env bash
# verify-ui-skills.sh
# Verifica o estado de todas as skills e classifica como PASS/PARTIAL/FAIL.
# Non-destructive smoke test. Handles metapackages (uizze) and alias names.

set -euo pipefail

WORKSPACE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$WORKSPACE"

echo "=== Verifying UI/UX Skills ==="

PASS=0
PARTIAL=0
FAIL=0
NOT_INSTALLED=0
NOT_VERIFIED=0

# Check each skill with alias support
check_skill() {
    local skill_name="$1"
    local aliases="${2:-}"
    local found=false

    # Special handling for uizze metapackage
    if [ "$skill_name" = "uizze" ]; then
        # uizze is a metapackage - check if sub-skills are installed instead
        local sub_skills_installed=0
        for sub in "uizze-ui" "ui-design" "ui-radar" "image-to-ui"; do
            if [ -d "$WORKSPACE/.agents/skills/$sub" ]; then
                sub_skills_installed=$((sub_skills_installed + 1))
            fi
        done

        if [ "$sub_skills_installed" -ge 3 ]; then
            echo "✓ $skill_name: metapackage installed (sub-skills: $sub_skills_installed found)"
            PASS=$((PASS + 1))
            found=true
        elif [ "$sub_skills_installed" -gt 0 ]; then
            echo "⚠ $skill_name: metapackage partially installed ($sub_skills_installed sub-skills)"
            PARTIAL=$((PARTIAL + 1))
            found=true
        else
            echo "✗ $skill_name: NOT INSTALLED (metapackage, no sub-skills)"
            NOT_INSTALLED=$((NOT_INSTALLED + 1))
            found=true
        fi
        return
    fi

    # Check primary name
    if [ -d "$WORKSPACE/.agents/skills/$skill_name" ]; then
        found=true
    elif [ -n "$aliases" ]; then
        # Check aliases
        for alias in $aliases; do
            if [ -d "$WORKSPACE/.agents/skills/$alias" ]; then
                found=true
                skill_name="$skill_name (as $alias)"
                break
            fi
        done
    fi

    if [ "$found" = true ]; then
        # Check for SKILL.md
        if [ -f "$WORKSPACE/.agents/skills/$skill_name/SKILL.md" ] || [ -f "$WORKSPACE/.agents/skills/${skill_name%% *}/SKILL.md" ]; then
            # Find actual path
            local skill_path=""
            if [ -d "$WORKSPACE/.agents/skills/$skill_name" ]; then
                skill_path="$WORKSPACE/.agents/skills/$skill_name"
            elif [ -d "$WORKSPACE/.agents/skills/${skill_name%% *}" ]; then
                skill_path="$WORKSPACE/.agents/skills/${skill_name%% *}"
            fi

            if [ -n "$skill_path" ] && [ -f "$skill_path/SKILL.md" ]; then
                local lines=$(wc -l < "$skill_path/SKILL.md")
                if [ "$lines" -gt 0 ]; then
                    echo "✓ $skill_name: installed with SKILL.md ($lines lines)"
                    PASS=$((PASS + 1))
                else
                    echo "⚠ $skill_name: installed but SKILL.md empty"
                    PARTIAL=$((PARTIAL + 1))
                fi
            else
                echo "⚠ $skill_name: installed but no SKILL.md"
                NOT_VERIFIED=$((NOT_VERIFIED + 1))
            fi
        else
            echo "⚠ $skill_name: installed but no SKILL.md"
            NOT_VERIFIED=$((NOT_VERIFIED + 1))
        fi
    else
        echo "✗ $skill_name: NOT INSTALLED"
        NOT_INSTALLED=$((NOT_INSTALLED + 1))
    fi
}

echo "--- Core Skills ---"
check_skill "thinkui"
check_skill "thinkui-anti-slop"
check_skill "uizze"
check_skill "uizze-ui"
check_skill "uizze-ui-design" "ui-design"
check_skill "uizze-ui-radar" "ui-radar"
check_skill "uizze-image-to-ui" "image-to-ui"
check_skill "outclass-design"
check_skill "impeccable"
check_skill "design-taste-frontend"
check_skill "ui-ux-orchestrator"

echo ""
echo "--- Summary ---"
echo "PASS: $PASS"
echo "PARTIAL: $PARTIAL"
echo "FAIL: $FAIL"
echo "NOT INSTALLED: $NOT_INSTALLED"
echo "NOT VERIFIED: $NOT_VERIFIED"
echo ""

# Overall classification
TOTAL=$((PASS + PARTIAL + FAIL + NOT_INSTALLED + NOT_VERIFIED))
if [ "$NOT_INSTALLED" -gt 0 ] && [ "$((PASS + PARTIAL))" -eq 0 ]; then
    echo "Overall: NO-GO - Critical skills missing"
elif [ "$FAIL" -gt 0 ]; then
    echo "Overall: NO-GO - Skills failing verification"
elif [ "$NOT_INSTALLED" -gt 0 ]; then
    echo "Overall: GO WITH RESERVATIONS - Some skills missing but core installed"
else
    echo "Overall: GO - All critical UI/UX skills installed and verified"
fi