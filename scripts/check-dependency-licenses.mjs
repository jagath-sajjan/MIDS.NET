/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { readFileSync, writeFileSync } from 'node:fs';

const allowedLicenses = new Set([
  '0BSD',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'BlueOak-1.0.0',
  'CC-BY-4.0',
  'ISC',
  'MIT',
  'MPL-2.0',
  'Python-2.0',
]);
function compareText(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const projectPackage = JSON.parse(readFileSync('package.json', 'utf8'));
const projectLicenseIsValid =
  projectPackage.license === 'GPL-3.0-only' && lock.packages['']?.license === 'GPL-3.0-only';
const packages = Object.entries(lock.packages)
  .filter(([path]) => path.length > 0)
  .map(([path, value]) => ({
    name: value.name ?? path.split('node_modules/').at(-1) ?? path,
    version: value.version ?? 'unspecified',
    license: value.license,
  }))
  .sort(
    (left, right) => compareText(left.name, right.name) || compareText(left.version, right.version),
  );
const unlicensed = packages.filter(
  (dependency) =>
    typeof dependency.license !== 'string' || !allowedLicenses.has(dependency.license),
);

if (unlicensed.length > 0 || !projectLicenseIsValid) {
  console.error(
    `unapproved or missing dependency licenses:\n${[
      ...unlicensed.map(
        (dependency) => `${dependency.name}@${dependency.version}: ${String(dependency.license)}`,
      ),
      ...(!projectLicenseIsValid ? ['project license metadata must be GPL-3.0-only'] : []),
    ].join('\n')}`,
  );
  process.exitCode = 1;
} else {
  const rows = packages.map(
    (dependency) => `| ${dependency.name} | ${dependency.version} | ${dependency.license} |`,
  );
  const notices = [
    '# third party notices',
    '',
    'This inventory is generated from `package-lock.json`. It lists production and development dependencies used by the project and their declared SPDX license identifiers. Each dependency remains subject to its own license; consult the package source distribution for the complete license text and notices.',
    '',
    '| package | version | declared license |',
    '| --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
  const noticesPath = 'THIRD_PARTY_NOTICES.md';
  if (process.argv.includes('--write')) {
    writeFileSync(noticesPath, notices);
    console.log(`updated ${noticesPath} with ${String(packages.length)} dependencies`);
  } else {
    const existing = readFileSync(noticesPath, 'utf8');
    if (existing !== notices) {
      console.error(`${noticesPath} is out of date; run npm run update:third-party-notices`);
      process.exitCode = 1;
    } else {
      console.log(`verified licenses for ${String(packages.length)} dependencies`);
    }
  }
}
