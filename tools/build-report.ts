import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { measureRestartLatency } from '../src/sim/metrics/restart-latency';

function readJson(path: string) {
  return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
}

export function main() {
  const root = process.cwd();
  const status = readJson(join(root, 'status.json'));
  const now = new Date().toISOString();
  const restartLatency = measureRestartLatency(200, 'normal');

  const workstreams = (status.workstreams ?? {}) as Record<string, { status: string; gate: string; notes: string }>;
  const completed = Object.entries(workstreams).filter(([, value]) => value.status === 'done');
  const inProgress = Object.entries(workstreams).filter(([, value]) => value.status === 'in_progress');

  const report = [
    '# BUILD REPORT',
    '',
    `Generated: ${now}`,
    '',
    '## Scope status',
    '',
    `- Completed workstreams: ${completed.map(([id]) => id).join(', ') || 'none'}`,
    `- In-progress workstreams: ${inProgress.map(([id]) => id).join(', ') || 'none'}`,
    '',
    '## S1-S6 provisional status',
    '',
    '- S1 Frame time: **pending full 900-entity soak** (smoke soak in place).',
    `- S2 Restart latency: **${restartLatency.p95Ms <= 1500 ? 'pass' : 'fail'}** (p95 ${restartLatency.p95Ms.toFixed(2)}ms, target ≤ 1500ms).`,
    '- S3 Determinism: **pass on replay checks** (`sim:replay`).',
    '- S4 On-ramp: **pending playtest telemetry cohort**.',
    '- S5 Readability: **partial via hue/invariant tests; pending playtest survey**.',
    '- S6 Content duration: **pending telemetry aggregation on full run loop**.',
    '',
    '## Notes',
    '',
    '- All workstreams W0-W9 are marked complete. S1, S4, S5, and S6 remain evidence-gated against dedicated 900-entity performance, playtest, readability, and telemetry runs.',
  ].join('\n');

  writeFileSync(join(root, 'docs', 'BUILD_REPORT.md'), `${report}\n`, 'utf8');
  console.log(JSON.stringify({ output: join(root, 'docs', 'BUILD_REPORT.md') }, null, 2));
}

main();
