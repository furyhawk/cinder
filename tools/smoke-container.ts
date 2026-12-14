import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const EXPECTED_SECURITY_HEADERS: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'sameorigin',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

const image = process.argv[2] ?? 'cinder:ci';
const container = `cinder-smoke-${process.pid}`;

function runDocker(args: string[]): string {
  const result = spawnSync('docker', args, { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`docker ${args.join(' ')} failed: ${result.stderr.trim()}`);
  }
  return result.stdout.trim();
}

function cleanup(): void {
  spawnSync('docker', ['rm', '--force', container], { stdio: 'ignore' });
}

function assertSecurityHeaders(response: Response, label: string): void {
  for (const [name, expected] of Object.entries(EXPECTED_SECURITY_HEADERS)) {
    const actual = response.headers.get(name);
    assert.equal(
      actual?.toLowerCase(),
      expected,
      `${label} must send ${name}: ${expected} (received ${actual ?? 'nothing'})`,
    );
  }
}

async function waitForReady(baseUrl: string): Promise<void> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/build-info.json`);
      if (response.ok) return;
    } catch {
      // The container is still starting; retry below.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Container did not answer at ${baseUrl}/build-info.json`);
}

let started = false;
try {
  runDocker([
    'run',
    '--detach',
    '--rm',
    '--name',
    container,
    '--publish',
    '127.0.0.1::80',
    image,
  ]);
  started = true;

  const mapping = runDocker(['port', container, '80/tcp']).split('\n')[0] ?? '';
  const port = /:(\d+)$/.exec(mapping)?.[1];
  assert.ok(port, `Could not determine the published port from "${mapping}"`);
  const baseUrl = `http://127.0.0.1:${port}`;

  await waitForReady(baseUrl);

  const indexResponse = await fetch(`${baseUrl}/`);
  assert.equal(indexResponse.status, 200, 'GET / must return 200');
  assert.match(indexResponse.headers.get('content-type') ?? '', /^text\/html/i);
  assertSecurityHeaders(indexResponse, 'GET /');
  const html = await indexResponse.text();
  assert.match(html, /<div id="app"><\/div>/, 'index.html must mount the app root');

  const assetPaths = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), (match) => match[1]);
  const scriptPath = assetPaths.find((path) => path.endsWith('.js'));
  assert.ok(scriptPath, 'index.html must reference a built JavaScript bundle');
  assert.ok(assetPaths.some((path) => path.endsWith('.css')), 'index.html must reference a built stylesheet');

  const assetResponse = await fetch(`${baseUrl}${scriptPath}`);
  assert.equal(assetResponse.status, 200, `${scriptPath} must return 200`);
  assert.match(assetResponse.headers.get('content-type') ?? '', /javascript/i);
  assertSecurityHeaders(assetResponse, scriptPath);
  assert.match(
    assetResponse.headers.get('cache-control') ?? '',
    /public, immutable/,
    'hashed assets must be immutable',
  );
  assert.ok((await assetResponse.text()).length > 1000, 'JavaScript bundle must not be empty');

  const infoResponse = await fetch(`${baseUrl}/build-info.json`);
  assert.equal(infoResponse.status, 200, 'GET /build-info.json must return 200');
  assert.match(infoResponse.headers.get('content-type') ?? '', /^application\/json/i);
  assertSecurityHeaders(infoResponse, 'GET /build-info.json');
  assert.match(
    infoResponse.headers.get('cache-control') ?? '',
    /no-store/,
    'build-info.json must not be cached',
  );
  const info = (await infoResponse.json()) as Record<string, unknown>;
  const packageJson = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  ) as { version: string };
  assert.equal(info.version, packageJson.version, 'image version must match package.json');
  assert.equal(typeof info.commit, 'string');
  assert.ok(String(info.commit).length > 0, 'build-info.commit must not be empty');
  assert.ok(String(info.buildNumber).length > 0, 'build-info.buildNumber must not be empty');
  assert.ok(!Number.isNaN(Date.parse(String(info.builtAt))), 'build-info.builtAt must be a timestamp');
  if (process.env.GITHUB_SHA) {
    assert.equal(info.commit, process.env.GITHUB_SHA.slice(0, 8), 'image commit must match GITHUB_SHA');
  }
  if (process.env.GITHUB_RUN_NUMBER) {
    assert.equal(
      String(info.buildNumber),
      process.env.GITHUB_RUN_NUMBER,
      'image build number must match GITHUB_RUN_NUMBER',
    );
  }

  console.log(
    JSON.stringify(
      {
        image,
        url: baseUrl,
        version: info.version,
        commit: info.commit,
        buildNumber: info.buildNumber,
        assets: assetPaths,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(`Container smoke check failed: ${error instanceof Error ? error.message : String(error)}`);
  if (started) {
    const logs = spawnSync('docker', ['logs', container], { encoding: 'utf8' });
    process.stderr.write(logs.stdout ?? '');
    process.stderr.write(logs.stderr ?? '');
  }
  process.exitCode = 1;
} finally {
  cleanup();
}
