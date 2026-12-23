import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = resolve(fileURLToPath(new URL("../", import.meta.url)));
const manifestPath = join(packageRoot, "integrity.json");
const writeManifest = process.argv.includes("--write");
const requiredFiles = [
  "package.json",
  "README.md",
  "CHANGELOG.md",
  "LICENSE.md",
  "catalog.json",
  "SBOM.spdx.json",
  "THIRD_PARTY_NOTICES.md",
];

async function walkFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const entryPath = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walkFiles(entryPath)));
    else if (entry.isFile()) files.push(entryPath);
  }
  return files;
}

async function sha256(filePath) {
  const bytes = await readFile(filePath);
  return {
    path: relative(packageRoot, filePath).split(sep).join("/"),
    bytes: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

const packageJson = JSON.parse(
  await readFile(join(packageRoot, "package.json"), "utf8"),
);
const catalog = JSON.parse(
  await readFile(join(packageRoot, "catalog.json"), "utf8"),
);
const sbom = JSON.parse(
  await readFile(join(packageRoot, "SBOM.spdx.json"), "utf8"),
);

if (writeManifest && catalog.pluginVersion !== packageJson.version) {
  const previous = catalog.pluginVersion;
  for (const file of ["catalog.json", "SBOM.spdx.json"]) {
    const filePath = join(packageRoot, file);
    const text = await readFile(filePath, "utf8");
    await writeFile(
      filePath,
      text
        .replaceAll(
          `"pluginVersion": "${previous}"`,
          `"pluginVersion": "${packageJson.version}"`,
        )
        .replaceAll(
          `"versionInfo": "${previous}"`,
          `"versionInfo": "${packageJson.version}"`,
        )
        .replaceAll(
          `${packageJson.name}-${previous}"`,
          `${packageJson.name}-${packageJson.version}"`,
        )
        .replaceAll(
          `plugin-onboarding/${previous}"`,
          `plugin-onboarding/${packageJson.version}"`,
        )
        .replaceAll(
          `plugin-onboarding@${previous}"`,
          `plugin-onboarding@${packageJson.version}"`,
        ),
    );
  }
  catalog.pluginVersion = packageJson.version;
  Object.assign(
    sbom,
    JSON.parse(await readFile(join(packageRoot, "SBOM.spdx.json"), "utf8")),
  );
}

if (
  catalog.plugin !== packageJson.name ||
  catalog.pluginVersion !== packageJson.version
) {
  throw new Error(
    "catalog.json plugin identity/version must match package.json",
  );
}
if (
  sbom.packages[0]?.name !== packageJson.name ||
  sbom.packages[0]?.versionInfo !== packageJson.version
) {
  throw new Error("SBOM plugin identity/version must match package.json");
}
if (packageJson.dependencies && Object.keys(packageJson.dependencies).length) {
  throw new Error("the plugin must have no runtime dependencies");
}

for (const file of requiredFiles) {
  await readFile(join(packageRoot, file));
}

const includedPaths = [
  ...requiredFiles,
  ...(
    await Promise.all(
      ["dist", "assets"].map((directory) =>
        walkFiles(join(packageRoot, directory)),
      ),
    )
  )
    .flat()
    .map((filePath) => relative(packageRoot, filePath).split(sep).join("/"))
    // Build info is left out of the tarball (package.json#files).
    .filter((filePath) => !filePath.endsWith(".tsbuildinfo")),
].sort();

const files = await Promise.all(
  includedPaths.map((filePath) => sha256(join(packageRoot, filePath))),
);
const expected = {
  schemaVersion: "kibi.package-integrity.v1",
  package: packageJson.name,
  version: packageJson.version,
  algorithm: "sha256",
  selfHash: {
    path: "integrity.json",
    excluded: true,
    reason:
      "A manifest cannot contain its own digest; the host approval digest covers this file.",
  },
  files,
};
const serialized = `${JSON.stringify(expected, null, 2)}\n`;
if (writeManifest) {
  await writeFile(manifestPath, serialized);
  process.stdout.write(`Wrote integrity manifest for ${files.length} files.\n`);
} else {
  const actual = await readFile(manifestPath, "utf8");
  if (actual !== serialized) {
    throw new Error(
      "integrity.json is stale; rebuild and run node scripts/verify-assets.mjs --write",
    );
  }
  process.stdout.write(
    `Verified integrity manifest for ${files.length} files.\n`,
  );
}
