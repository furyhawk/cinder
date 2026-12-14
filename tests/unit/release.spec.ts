import { describe, expect, it } from 'vitest';
import { checkRelease, extractReleaseNotes, tagToVersion } from '../../tools/lib/release';

const CHANGELOG = [
  '# Changelog',
  '',
  '## [1.2.3] - 2026-12-14',
  '',
  '### Added',
  '',
  '- A new feature.',
  '',
  '## [1.2.2] - 2026-12-01',
  '',
  '### Fixed',
  '',
  '- An older fix.',
  '',
].join('\n');

describe('release metadata checks', () => {
  it('accepts a tag that matches package.json and has a changelog section', () => {
    expect(tagToVersion('v1.2.3')).toBe('1.2.3');
    expect(checkRelease('v1.2.3', '1.2.3', CHANGELOG)).toEqual([]);
  });

  it('rejects invalid, mismatched, or undocumented release tags', () => {
    expect(tagToVersion('v1.2')).toBeNull();
    expect(checkRelease('1.2.3', '1.2.3', CHANGELOG)).toHaveLength(1);
    expect(checkRelease('v1.2.2', '1.2.3', CHANGELOG)).toHaveLength(1);
    expect(checkRelease('v1.2.2', '1.2.2', '# Changelog\n\n## [1.2.1]\n')).toEqual([
      'CHANGELOG.md has no "## [1.2.2]" release section.',
    ]);
  });

  it('extracts only the requested changelog section as release notes', () => {
    const notes = extractReleaseNotes(CHANGELOG, '1.2.3');
    expect(notes).toContain('### Added');
    expect(notes).toContain('- A new feature.');
    expect(notes).not.toContain('An older fix.');
    expect(notes).not.toContain('## [1.2.2]');
  });
});
