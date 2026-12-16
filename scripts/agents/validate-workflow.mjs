#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const failures = [];
const warnings = [];
const globalWorkflowRoot =
  process.env.AGENT_WORKFLOW_ROOT?.trim() ||
  path.join(os.homedir(), "workflow");

function read(relativePath) {
  const absolutePath = path.join(root, relativePath);
  if (!fs.existsSync(absolutePath)) {
    failures.push(`${relativePath}: missing`);
    return "";
  }
  return fs.readFileSync(absolutePath, "utf8");
}

function requireText(relativePath, patterns) {
  const content = read(relativePath);
  for (const pattern of patterns) {
    if (!pattern.test(content))
      failures.push(`${relativePath}: missing ${pattern}`);
  }
}

requireText("AGENTS.md", [
  /^# MeetStack project instructions/m,
  /## Precedence/m,
  /## Project invariants/m,
  /## Local orchestration/m,
  /## Local validation/m,
  /\$AGENT_WORKFLOW_ROOT/,
  /workflow\/rules\.md/,
]);

if (fs.existsSync(globalWorkflowRoot)) {
  for (const relativePath of ["AGENTS.md", "rules.md", "skills"]) {
    const globalPath = path.join(globalWorkflowRoot, relativePath);
    if (!fs.existsSync(globalPath)) {
      failures.push(`global workflow dependency missing: ${globalPath}`);
    }
  }
} else {
  warnings.push(
    "global workflow root not found (set AGENT_WORKFLOW_ROOT or create ~/workflow); external global workflow cross-check skipped",
  );
}

for (const document of [
  "README.md",
  "project-context.md",
  "audit-and-gap-analysis.md",
  "operating-model.md",
  "compatibility-and-skills.md",
  "validation-and-maintenance.md",
]) {
  read(`docs/engineering/agentic-workflow/${document}`);
}

const configPath = path.join(root, "orchestration.config.json");
if (fs.existsSync(configPath)) {
  try {
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    if (config.provider !== "facade")
      failures.push("orchestration.config.json: provider is not facade");
    const agents = Object.keys(config.agents ?? {});
    for (const name of ["antigravity", "codex", "claude", "opencode"]) {
      if (!agents.includes(name))
        failures.push(`orchestration.config.json: missing agent ${name}`);
    }
    const openCode = config.agents?.opencode?.opencodeConfig;
    if (openCode?.provider_policy !== "FREE_ONLY")
      failures.push("orchestration.config.json: OpenCode is not FREE_ONLY");
    if (
      openCode?.billing?.allow_paid_fallback === true ||
      openCode?.models?.allow_paid_fallback === true
    ) {
      failures.push("orchestration.config.json: paid fallback is enabled");
    }
  } catch (error) {
    failures.push(`orchestration.config.json: invalid JSON (${error.message})`);
  }
} else {
  failures.push("orchestration.config.json: missing");
}

const skillsRoot = path.join(root, ".agents", "skills");
if (fs.existsSync(skillsRoot)) {
  for (const entry of fs.readdirSync(skillsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const entryPath = path.join(skillsRoot, entry.name);
    if (!fs.existsSync(entryPath) || !fs.statSync(entryPath).isDirectory()) {
      failures.push(`${path.relative(root, entryPath)}: broken skill adapter`);
      continue;
    }
    const skillPath = path.join(entryPath, "SKILL.md");
    if (!fs.existsSync(skillPath)) continue;
    const content = fs.readFileSync(skillPath, "utf8");
    if (
      !content.startsWith("---\n") ||
      !/^name:\s*\S+/m.test(content) ||
      !/^description:\s*\S+/m.test(content)
    ) {
      failures.push(
        `${path.relative(root, skillPath)}: invalid minimal frontmatter`,
      );
    }
  }
}

const claudeSkillsRoot = path.join(root, ".claude", "skills");
if (fs.existsSync(claudeSkillsRoot)) {
  for (const entry of fs.readdirSync(claudeSkillsRoot, {
    withFileTypes: true,
  })) {
    if (!entry.isSymbolicLink()) continue;
    const adapterPath = path.join(claudeSkillsRoot, entry.name);
    try {
      fs.realpathSync(adapterPath);
    } catch {
      failures.push(
        `${path.relative(root, adapterPath)}: broken skill adapter`,
      );
    }
  }
}

const githubImpeccable = path.join(root, ".github", "skills", "impeccable");
if (
  fs.existsSync(githubImpeccable) &&
  !fs.lstatSync(githubImpeccable).isSymbolicLink()
) {
  warnings.push(
    ".github/skills/impeccable is a physical adapter; review provenance and hook compatibility before replacing it",
  );
}

if (failures.length) {
  console.error("FAIL workflow validation");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log("PASS workflow validation");
  console.log("- canonical AGENTS.md sections present");
  console.log("- workflow documents present");
  console.log("- Facade roster and FREE_ONLY policy present");
  console.log("- project skill frontmatter valid");
  for (const warning of warnings) console.log(`- WARNING: ${warning}`);
}
