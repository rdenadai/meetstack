# UI/UX Skills Inventory

## Overview

This document provides a complete inventory of installed UI/UX design skills, their origins, versions, and compatibility with each agent in the workspace.

### Installed Skills

| Skill                     | Origin                  | Agents                       | Status    |
| ------------------------- | ----------------------- | ---------------------------- | --------- |
| `thinkui`                 | https://thinkui.xyz     | Antigravity, Codex, OpenCode | Installed |
| `thinkui-anti-slop`       | Dionisselami/thinkui    | Antigravity, Codex, OpenCode | Installed |
| `uizze` (metapackage)     | uizze/uizze             | Antigravity, Codex, OpenCode | Installed |
| `uizze-ui` (sub-skill)    | uizze/uizze             | Antigravity, Codex, OpenCode | Installed |
| `ui-design` (sub-skill)   | uizze/uizze             | Antigravity, Codex, OpenCode | Installed |
| `ui-radar` (sub-skill)    | uizze/uizze             | Antigravity, Codex, OpenCode | Installed |
| `image-to-ui` (sub-skill) | uizze/uizze             | Antigravity, Codex, OpenCode | Installed |
| `outclass-design`         | https://outclass.design | Antigravity, Codex, OpenCode | Installed |
| `impeccable`              | npx impeccable install  | Antigravity, Codex, OpenCode | Installed |
| `design-taste-frontend`   | Leonxlnx/taste-skill    | Antigravity, Codex, OpenCode | Installed |
| `ui-ux-orchestrator`      | Local custom            | Antigravity, Codex, OpenCode | Installed |

### Skill Categories

- **Research & Reference**: thinkui, thinkui-anti-slop, ui-radar
- **Design & Build**: uizze (metapackage), uizze-ui, outclass-design, impeccable
- **Frontend Implementation**: design-taste-frontend, image-to-ui
- **Anti-Slop & Quality**: thinkui-anti-slop, impeccable, anti-ui-slop
- **Orchestration**: ui-ux-orchestrator

### Uizze Metapackage Structure

The `uizze` package is a metapackage that installs the following sub-skills:

- `uizze-ui` — Official Uizze skill for building and improving UI/UX
- `ui-design` — Design, build, or improve web and mobile interfaces using real product examples
- `ui-radar` — Find and compare real UI examples from 800,000+ web and iOS screens
- `image-to-ui` — Recreate an image, screenshot, or mockup as a 1:1 UI implementation

## Agent Compatibility

Each skill is verified to work with the following agents:

- **Antigravity**: Full support for all skills
- **Codex**: Full support for all skills
- **Claude Code**: Full support for all skills
- **OpenCode**: Full support for all FREE_ONLY models

## Maintenance

- Run `npx skills update --project` to update all skills
- Run `npx skills sync --project` to sync from node_modules
- Review `skills-lock.json` for version tracking
- Check `docs/agents/SKILLS-INVENTORY.md` for the detailed inventory
