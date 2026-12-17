#!/usr/bin/env node
// Version-sync guard for mcp-scope.
// Zero dependencies: uses Node.js built-ins only. Run from anywhere; the repo
// root is resolved relative to this script (parent of scripts/).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');

const failures = [];

function rel(file) {
  return path.relative(repoRoot, file) || file;
}

function addFailure(file, expected, found) {
  failures.push({ file: rel(file), expected, found });
}

function readText(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch (err) {
    addFailure(file, 'readable file', `read error: ${err && err.code ? err.code : String(err)}`);
    return null;
  }
}

function parseJson(file, text) {
  if (text == null) return null;
  try {
    return JSON.parse(text);
  } catch (err) {
    addFailure(file, 'valid JSON', `parse error: ${err.message}`);
    return null;
  }
}

// ---- CLI arguments -------------------------------------------------------
const args = process.argv.slice(2);
let tag = null;
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--tag') {
    if (i + 1 >= args.length || args[i + 1].startsWith('--')) {
      console.error('Error: --tag requires a value (e.g. --tag v1.2.3)');
      process.exit(2);
    }
    tag = args[++i];
  } else if (arg.startsWith('--tag=')) {
    tag = arg.slice('--tag='.length);
  } else {
    console.error(`Error: unknown argument: ${arg}`);
    console.error('Usage: node scripts/check-version-sync.mjs [--tag vX.Y.Z]');
    process.exit(2);
  }
}
if (tag !== null && tag.trim() === '') {
  console.error('Error: --tag requires a non-empty value');
  process.exit(2);
}

// ---- package.json (source of truth) -------------------------------------
const pkgFile = path.join(repoRoot, 'package.json');
const pkg = parseJson(pkgFile, readText(pkgFile));
const version = pkg && typeof pkg.version === 'string' ? pkg.version : null;
if (!version) {
  addFailure(pkgFile, 'package.json "version" (source of truth)', 'missing or not a string');
}

// ---- package-lock.json ---------------------------------------------------
const lockFile = path.join(repoRoot, 'package-lock.json');
const lock = parseJson(lockFile, readText(lockFile));
if (lock) {
  if (typeof lock.version !== 'string') {
    addFailure(lockFile, 'package-lock.json "version" string', 'missing or not a string');
  } else if (version && lock.version !== version) {
    addFailure(lockFile, `version "${version}"`, `version "${lock.version}"`);
  }

  const lockRoot = lock.packages && lock.packages[''];
  if (!lockRoot || typeof lockRoot.version !== 'string') {
    addFailure(lockFile, 'packages[""].version string', 'missing or not a string');
  } else if (version && lockRoot.version !== version) {
    addFailure(
      lockFile,
      `packages[""].version "${version}"`,
      `packages[""].version "${lockRoot.version}"`,
    );
  }
}

// ---- src/version.ts ------------------------------------------------------
const versionTsFile = path.join(repoRoot, 'src', 'version.ts');
const versionTs = readText(versionTsFile);
if (versionTs != null) {
  const match = versionTs.match(/export\s+const\s+TOOL_VERSION\s*=\s*['"]([^'"]+)['"]/);
  if (!match) {
    addFailure(versionTsFile, 'TOOL_VERSION constant', 'not found');
  } else if (version && match[1] !== version) {
    addFailure(versionTsFile, `TOOL_VERSION = '${version}'`, `TOOL_VERSION = '${match[1]}'`);
  }
}

// ---- server.json ---------------------------------------------------------
const serverFile = path.join(repoRoot, 'server.json');
const server = parseJson(serverFile, readText(serverFile));
if (server) {
  if (typeof server.version !== 'string') {
    addFailure(serverFile, 'version string', 'missing or not a string');
  } else if (version && server.version !== version) {
    addFailure(serverFile, `version "${version}"`, `version "${server.version}"`);
  }

  const pkgEntry = Array.isArray(server.packages) ? server.packages[0] : undefined;
  if (!pkgEntry || typeof pkgEntry.version !== 'string') {
    addFailure(serverFile, 'packages[0].version string', 'missing or not a string');
  } else if (version && pkgEntry.version !== version) {
    addFailure(
      serverFile,
      `packages[0].version "${version}"`,
      `packages[0].version "${pkgEntry.version}"`,
    );
  }

  if (typeof server.description !== 'string') {
    addFailure(serverFile, 'description string (<= 100 chars)', 'missing or not a string');
  } else if (server.description.length > 100) {
    addFailure(
      serverFile,
      'description length <= 100 chars',
      `description length ${server.description.length} chars`,
    );
  }
}

// ---- CHANGELOG.md --------------------------------------------------------
const changelogFile = path.join(repoRoot, 'CHANGELOG.md');
const changelog = readText(changelogFile);
if (changelog != null && version) {
  const heading = `## [${version}]`;
  const hasHeading = changelog
    .split(/\r?\n/)
    .some((line) => line.trimStart().startsWith(heading));
  if (!hasHeading) {
    addFailure(changelogFile, `heading "${heading}"`, 'not found');
  }
}

// ---- README.md pinned versions ------------------------------------------
const readmeFile = path.join(repoRoot, 'README.md');
const readme = readText(readmeFile);
if (readme != null && version) {
  // npm package pins, e.g. @ha282504/mcp-scope@1.2.3
  const npmPin = /@ha282504\/mcp-scope@([^\s"')<>\],]+)/g;
  let match;
  while ((match = npmPin.exec(readme)) !== null) {
    const found = match[1];
    if (found !== version) {
      addFailure(
        readmeFile,
        `@ha282504/mcp-scope@${version}`,
        `@ha282504/mcp-scope@${found}`,
      );
    }
  }

  // GitHub Action pins, e.g. TopiTAP/mcp-scope@v1.2.3
  const actionPin = /TopiTAP\/mcp-scope@([^\s"')<>\],]+)/g;
  while ((match = actionPin.exec(readme)) !== null) {
    const found = match[1];
    const expected = `v${version}`;
    if (found !== expected) {
      addFailure(
        readmeFile,
        `TopiTAP/mcp-scope@${expected}`,
        `TopiTAP/mcp-scope@${found}`,
      );
    }
  }
}

// ---- Optional tag check --------------------------------------------------
if (tag !== null && version) {
  const normalized = tag.replace(/^refs\/tags\//, '').replace(/^v/, '');
  if (normalized !== version) {
    addFailure('<cli --tag>', `tag v${version} (or ${version})`, `tag ${tag}`);
  }
}

// ---- Report --------------------------------------------------------------
if (failures.length > 0) {
  console.error(`Version sync check failed (${failures.length} issue${failures.length === 1 ? '' : 's'}):`);
  for (const failure of failures) {
    console.error(`  - ${failure.file}: expected ${failure.expected}, found ${failure.found}`);
  }
  process.exit(1);
}

console.log(`OK: version ${version} is in sync across package.json, package-lock.json, src/version.ts, server.json, CHANGELOG.md, and README.md pins.`);
