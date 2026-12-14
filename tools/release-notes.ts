import { readFileSync } from 'node:fs';
import { checkRelease, extractReleaseNotes, tagToVersion } from './lib/release';

const tag = process.argv[2] ?? process.env.GITHUB_REF_NAME ?? '';
const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { version: string };
const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');

const problems = checkRelease(tag, packageJson.version, changelog);
const version = tagToVersion(tag);
if (problems.length > 0 || !version) {
  console.error('Cannot build release notes:');
  for (const problem of problems) console.error(`- ${problem}`);
  process.exitCode = 1;
} else {
  console.log(extractReleaseNotes(changelog, version));
}
