/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const sourceExtensions = new Set([
  '.cjs',
  '.css',
  '.html',
  '.js',
  '.jsx',
  '.mjs',
  '.scss',
  '.sh',
  '.svg',
  '.ts',
  '.tsx',
  '.yaml',
  '.yml',
]);
const scanDirectories = ['.github', 'public', 'scripts', 'src', 'tests'];
const sourceFiles = [];

function collect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      collect(path);
    } else if (sourceExtensions.has(extname(entry.name))) {
      sourceFiles.push(path);
    }
  }
}

for (const directory of scanDirectories) {
  try {
    collect(directory);
  } catch (error) {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT') {
      throw error;
    }
  }
}
for (const entry of readdirSync('.')) {
  if (sourceExtensions.has(extname(entry))) {
    sourceFiles.push(entry);
  }
}

const missing = sourceFiles.filter((path) => {
  const header = readFileSync(path, 'utf8').slice(0, 500);
  return (
    !header.includes('SPDX-FileCopyrightText: 2026 MIDS contributors') ||
    !header.includes('SPDX-License-Identifier: GPL-3.0-only')
  );
});
const packageMetadata = JSON.parse(readFileSync('package.json', 'utf8'));
if (packageMetadata.license !== 'GPL-3.0-only') {
  missing.push('package.json license metadata');
}

if (missing.length > 0) {
  console.error(`missing or invalid SPDX metadata:\n${missing.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`verified GPL-3.0-only metadata in ${String(sourceFiles.length)} source files`);
}
