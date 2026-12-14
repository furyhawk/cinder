const RELEASE_TAG = /^v(\d+\.\d+\.\d+)$/;

export function tagToVersion(tag: string): string | null {
  const match = RELEASE_TAG.exec(tag);
  return match ? match[1] : null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasChangelogSection(changelog: string, version: string): boolean {
  return new RegExp(`^## \\[${escapeRegExp(version)}\\]`, 'm').test(changelog);
}

export function checkRelease(tag: string, packageVersion: string, changelog: string): string[] {
  const version = tagToVersion(tag);
  if (!version) {
    return [`Release tag "${tag}" must look like vMAJOR.MINOR.PATCH.`];
  }

  const problems: string[] = [];
  if (version !== packageVersion) {
    problems.push(
      `Release tag ${tag} does not match package.json version ${packageVersion}.`,
    );
  }
  if (!hasChangelogSection(changelog, version)) {
    problems.push(`CHANGELOG.md has no "## [${version}]" release section.`);
  }
  return problems;
}

export function extractReleaseNotes(changelog: string, version: string): string {
  const heading = new RegExp(`^## \\[${escapeRegExp(version)}\\][^\\n]*\\n`, 'm').exec(changelog);
  if (!heading) {
    throw new Error(`CHANGELOG.md has no "## [${version}]" release section.`);
  }

  const bodyStart = heading.index + heading[0].length;
  const nextHeading = /^## \[/m.exec(changelog.slice(bodyStart));
  const body = nextHeading
    ? changelog.slice(bodyStart, bodyStart + nextHeading.index)
    : changelog.slice(bodyStart);
  return body.replace(/\n{3,}/g, '\n\n').trim();
}
