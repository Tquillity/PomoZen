// Prints the CHANGELOG.md section for one version (without its heading).
// Usage: node scripts/extract-changelog.mjs <version> [path/to/CHANGELOG.md]
// Exits with an error if the section is missing or empty, so a release
// cannot go out without user-facing notes.
import { readFileSync } from 'node:fs';

const [version, file = 'CHANGELOG.md'] = process.argv.slice(2);
if (!version) {
  console.error('Usage: node scripts/extract-changelog.mjs <version> [CHANGELOG.md]');
  process.exit(2);
}

const lines = readFileSync(file, 'utf8').split(/\r?\n/);
const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const heading = new RegExp(`^## \\[?v?${escaped}\\]?(\\s|$)`);
const start = lines.findIndex((line) => heading.test(line));
if (start === -1) {
  console.error(`CHANGELOG.md has no "## [${version}]" section. Add one before releasing.`);
  process.exit(1);
}

const rest = lines.slice(start + 1);
// The section ends at the next version heading or at the link references.
const end = rest.findIndex((line) => /^## /.test(line) || /^\[[^\]]+\]:\s/.test(line));
const section = (end === -1 ? rest : rest.slice(0, end)).join('\n').trim();
if (!section) {
  console.error(`The "## [${version}]" section in CHANGELOG.md is empty.`);
  process.exit(1);
}
process.stdout.write(`${section}\n`);
