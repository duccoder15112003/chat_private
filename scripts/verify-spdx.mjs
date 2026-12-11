// SPDX-License-Identifier: MIT
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();

const EXPECTED_HEADER_BY_EXT = {
  ".ts": "// SPDX-License-Identifier: MIT",
  ".tsx": "// SPDX-License-Identifier: MIT",
  ".js": "// SPDX-License-Identifier: MIT",
  ".mjs": "// SPDX-License-Identifier: MIT",
  ".sql": "-- SPDX-License-Identifier: MIT",
  ".css": "/* SPDX-License-Identifier: MIT */",
};

const EXCLUDED_PREFIXES = [
  "node_modules/",
  ".next/",
  ".agents/",
  "design-system/",
  "playwright-report/",
  "test-results/",
  "coverage/",
];

const EXCLUDED_EXACT = new Set(["next-env.d.ts"]);

function normalizeRelPath(relPath) {
  return relPath.split(path.sep).join("/");
}

function shouldInspectFile(relPath) {
  const normalized = normalizeRelPath(relPath);
  if (EXCLUDED_EXACT.has(normalized)) {
    return false;
  }
  for (const prefix of EXCLUDED_PREFIXES) {
    if (normalized.startsWith(prefix)) {
      return false;
    }
  }
  const ext = path.extname(normalized).toLowerCase();
  return Object.hasOwn(EXPECTED_HEADER_BY_EXT, ext);
}

function collectCandidateFiles() {
  const output = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { cwd: ROOT_DIR, encoding: "utf8" },
  );
  return output
    .split("\0")
    .filter((entry) => entry.length > 0 && shouldInspectFile(entry))
    .sort();
}

function checkFileSpdx(relPath) {
  const absPath = path.join(ROOT_DIR, relPath);
  if (!fs.existsSync(absPath)) {
    return null;
  }
  const ext = path.extname(relPath).toLowerCase();
  const expected = EXPECTED_HEADER_BY_EXT[ext];
  const raw = fs.readFileSync(absPath, "utf8");
  const clean = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  const firstLine = (clean.split(/\r?\n/, 1)[0] ?? "").trim();

  if (firstLine !== expected) {
    return {
      file: normalizeRelPath(relPath),
      expected,
      actual: firstLine || "<empty>",
    };
  }
  return null;
}

function main() {
  const files = collectCandidateFiles();
  const failures = [];

  for (const file of files) {
    const failure = checkFileSpdx(file);
    if (failure) {
      failures.push(failure);
    }
  }

  if (failures.length > 0) {
    console.error(`SPDX check failed (${failures.length} file(s) missing header):`);
    for (const item of failures) {
      console.error(
        `  - ${item.file}: expected "${item.expected}", got "${item.actual}"`,
      );
    }
    process.exit(1);
  }

  console.log(`SPDX check passed across ${files.length} source file(s).`);
}

main();
