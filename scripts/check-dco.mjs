/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { execFileSync } from 'node:child_process';

const [base, head] = process.argv.slice(2);
if (base === undefined || head === undefined || base.length === 0 || head.length === 0) {
  console.error('usage: node scripts/check-dco.mjs <base sha> <head sha>');
  process.exit(2);
}

const commits = execFileSync('git', ['rev-list', '--no-merges', `${base}..${head}`], {
  encoding: 'utf8',
})
  .trim()
  .split('\n')
  .filter((commit) => commit.length > 0);
const missing = [];

for (const commit of commits) {
  const record = execFileSync('git', ['show', '-s', '--format=%an%x00%ae%x00%B', commit], {
    encoding: 'utf8',
  });
  const [authorName, authorEmail, ...messageParts] = record.split('\0');
  const message = messageParts.join('\0');
  const signoffs = [...message.matchAll(/^Signed-off-by:\s*(.+?)\s*<([^<>]+)>[ \t]*$/gim)];
  const hasAuthorSignoff = signoffs.some(
    (match) =>
      match[1]?.trim() === authorName?.trim() &&
      match[2]?.trim().toLowerCase() === authorEmail?.trim().toLowerCase(),
  );
  if (!hasAuthorSignoff) {
    missing.push(commit);
  }
}

if (missing.length > 0) {
  console.error(`commits missing a matching DCO sign-off:\n${missing.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`verified DCO sign-off for ${String(commits.length)} commits`);
}
