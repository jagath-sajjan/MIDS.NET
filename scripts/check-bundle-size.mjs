/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const maxGzipBytes = 150 * 1024;
const assetsDirectory = join('dist', 'assets');
const jsFiles = readdirSync(assetsDirectory).filter((name) => name.endsWith('.js'));

if (jsFiles.length === 0) {
  console.error('no javascript bundles found in dist/assets');
  process.exit(1);
}

let totalGzipBytes = 0;
for (const file of jsFiles) {
  const gzipped = gzipSync(readFileSync(join(assetsDirectory, file)));
  totalGzipBytes += gzipped.length;
}

if (totalGzipBytes > maxGzipBytes) {
  console.error(
    `javascript bundle gzip size ${String(totalGzipBytes)} bytes exceeds limit of ${String(maxGzipBytes)} bytes`,
  );
  process.exitCode = 1;
} else {
  console.log(
    `verified javascript bundle gzip size: ${String(totalGzipBytes)} bytes (limit ${String(maxGzipBytes)})`,
  );
}
