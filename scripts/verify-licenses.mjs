// SPDX-License-Identifier: MIT
import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();
const NODE_MODULES_DIR = path.join(ROOT_DIR, "node_modules");

const CORE_APPROVED_TOKENS = new Set([
  "MIT",
  "ISC",
  "BSD-2-CLAUSE",
  "BSD-3-CLAUSE",
  "APACHE-2.0",
]);

// Hard-fail on strong copyleft licenses (GPL / AGPL) anywhere in the dependency tree
const HARD_FORBIDDEN_PATTERN = /\bA?GPL([-.\d\w+]*)\b/i;

function normalizeLicenseField(rawLicense, rawLicenses) {
  if (typeof rawLicense === "string" && rawLicense.trim().length > 0) {
    return rawLicense.trim();
  }
  if (
    rawLicense &&
    typeof rawLicense === "object" &&
    typeof rawLicense.type === "string"
  ) {
    return rawLicense.type.trim();
  }
  if (Array.isArray(rawLicenses) && rawLicenses.length > 0) {
    const parts = rawLicenses
      .map((item) => (typeof item === "string" ? item : item?.type))
      .filter((item) => typeof item === "string" && item.trim().length > 0);
    if (parts.length > 0) {
      return parts.join(" OR ");
    }
  }
  return "UNKNOWN";
}

function splitLicenseExpression(expr) {
  return expr
    .replace(/[()]/g, " ")
    .split(/\s+(?:OR|AND)\s+|\s*\/\s*|\s*,\s*/i)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function isExpressionApproved(expr, allowedSet) {
  const cleaned = expr.replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned || cleaned.toUpperCase() === "UNKNOWN") {
    return false;
  }
  const normalizedUpper = cleaned.toUpperCase();
  if (allowedSet.has(normalizedUpper)) {
    return true;
  }

  if (/\s+OR\s+/i.test(cleaned)) {
    const branches = cleaned
      .split(/\s+OR\s+/i)
      .map((b) => b.trim())
      .filter(Boolean);
    if (branches.length > 1) {
      return branches.some((branch) => isExpressionApproved(branch, allowedSet));
    }
  }

  const tokens = splitLicenseExpression(cleaned);
  return (
    tokens.length > 0 && tokens.every((token) => allowedSet.has(token.toUpperCase()))
  );
}

function inspectPackageDir(pkgDir, results) {
  const pkgJsonPath = path.join(pkgDir, "package.json");
  if (fs.existsSync(pkgJsonPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
      if (pkg && typeof pkg.name === "string" && typeof pkg.version === "string") {
        const license = normalizeLicenseField(pkg.license, pkg.licenses);
        results.push({
          name: pkg.name,
          version: pkg.version,
          license,
          dir: path.relative(ROOT_DIR, pkgDir).split(path.sep).join("/"),
        });
      }
    } catch {
      // Ignore malformed non-package json
    }
  }

  const nestedNodeModules = path.join(pkgDir, "node_modules");
  if (fs.existsSync(nestedNodeModules)) {
    collectNodeModulesPackages(nestedNodeModules, results);
  }
}

function collectNodeModulesPackages(baseDir, results = []) {
  if (!fs.existsSync(baseDir)) {
    return results;
  }

  const entries = fs.readdirSync(baseDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) {
      continue;
    }
    if (entry.name === ".bin" || entry.name.startsWith(".")) {
      continue;
    }

    const fullPath = path.join(baseDir, entry.name);
    if (entry.name.startsWith("@")) {
      const scopedEntries = fs.readdirSync(fullPath, { withFileTypes: true });
      for (const scopedEntry of scopedEntries) {
        if (!scopedEntry.isDirectory() && !scopedEntry.isSymbolicLink()) {
          continue;
        }
        inspectPackageDir(path.join(fullPath, scopedEntry.name), results);
      }
    } else {
      inspectPackageDir(fullPath, results);
    }
  }

  return results;
}

function readDirectPackageInfo(name) {
  const pkgJsonPath = path.join(NODE_MODULES_DIR, ...name.split("/"), "package.json");
  if (!fs.existsSync(pkgJsonPath)) {
    return { name, version: "MISSING", license: "UNKNOWN" };
  }
  const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
  return {
    name,
    version: String(pkg.version ?? "UNKNOWN"),
    license: normalizeLicenseField(pkg.license, pkg.licenses),
  };
}

function main() {
  const rootPkgPath = path.join(ROOT_DIR, "package.json");
  const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf8"));

  if (rootPkg.license !== "MIT") {
    console.error(`Root package.json license must be "MIT", got "${rootPkg.license}"`);
    process.exit(1);
  }

  const directDeps = Object.keys(rootPkg.dependencies ?? {});
  const directDevDeps = Object.keys(rootPkg.devDependencies ?? {});
  const allDirectNames = [...directDeps, ...directDevDeps];

  const directFailures = [];
  for (const name of allDirectNames) {
    const info = readDirectPackageInfo(name);
    if (
      HARD_FORBIDDEN_PATTERN.test(info.license) ||
      !isExpressionApproved(info.license, CORE_APPROVED_TOKENS)
    ) {
      directFailures.push(info);
    }
  }

  const allPackages = collectNodeModulesPackages(NODE_MODULES_DIR);
  const gplFindings = [];
  const nonCoreTransitive = [];

  for (const pkg of allPackages) {
    if (HARD_FORBIDDEN_PATTERN.test(pkg.license)) {
      gplFindings.push(pkg);
    }
    if (!isExpressionApproved(pkg.license, CORE_APPROVED_TOKENS)) {
      nonCoreTransitive.push(pkg);
    }
  }

  console.log(
    `Direct dependencies checked: ${directDeps.length} runtime, ${directDevDeps.length} dev.`,
  );
  console.log(`Total node_modules packages scanned: ${allPackages.length}.`);

  if (directFailures.length > 0) {
    console.error("ERROR: Direct dependencies with non-approved licenses found:");
    for (const item of directFailures) {
      console.error(`  - ${item.name}@${item.version}: ${item.license}`);
    }
    process.exit(1);
  }

  console.log(
    "Confirmed ZERO direct non-approved dependencies (all MIT/ISC/BSD/Apache-2.0).",
  );

  if (nonCoreTransitive.length > 0) {
    console.log(
      `\nTransitive build/dev packages outside MIT/ISC/BSD/Apache-2.0 (${nonCoreTransitive.length} entries):`,
    );
    const seen = new Set();
    for (const item of nonCoreTransitive) {
      const key = `${item.name}@${item.version} (${item.license})`;
      if (!seen.has(key)) {
        seen.add(key);
        console.log(`  - ${key} [${item.dir}]`);
      }
    }
  }

  if (gplFindings.length > 0) {
    console.error("\nERROR: Forbidden GPL/AGPL packages detected:");
    for (const item of gplFindings) {
      console.error(`  - ${item.name}@${item.version}: ${item.license} (${item.dir})`);
    }
    process.exit(1);
  }

  console.log(
    "\nLicense audit PASSED: zero GPL/AGPL packages and zero non-approved direct dependencies.",
  );
}

main();
