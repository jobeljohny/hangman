#!/usr/bin/env node
/**
 * Daily Cloudflare usage against the Workers Free plan's daily limits, plus the D1 queries that read
 * the most rows. Read-only (GraphQL Analytics API).
 *
 *   node scripts/cf-usage.mjs            # the last 7 days (UTC; free limits reset at 00:00 UTC)
 *   node scripts/cf-usage.mjs --days=30
 *
 * Credentials: CLOUDFLARE_API_TOKEN (Account Analytics: Read) and CLOUDFLARE_ACCOUNT_ID, or else the
 * local `wrangler login` session (this runs `wrangler whoami`, which also refreshes it).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKER = join(dirname(fileURLToPath(import.meta.url)), '..', 'worker');
const SCRIPT = 'hangman-api';
const DAYS = Number(process.argv.find((a) => a.startsWith('--days='))?.slice(7) ?? 7);

/** Workers Free plan, per day (account-wide). */
const LIMITS = {
  workerRequests: 100_000,
  doRequests: 100_000,
  doRowsWritten: 100_000,
  doRowsRead: 5_000_000,
  d1RowsRead: 5_000_000,
  d1RowsWritten: 100_000,
};
/** Incoming WebSocket messages are billed as requests at 20:1. */
const WS_MESSAGES_PER_REQUEST = 20;

function credentials() {
  let token = process.env.CLOUDFLARE_API_TOKEN;
  let account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (token && account) return { token, account };
  const who = spawnSync('npx', ['wrangler', 'whoami'], { cwd: WORKER, encoding: 'utf8' });
  account ??= (who.stdout ?? '').match(/\b[0-9a-f]{32}\b/)?.[0];
  if (!token) {
    const config = [
      join(homedir(), 'Library/Preferences/.wrangler/config/default.toml'),
      join(homedir(), '.config/.wrangler/config/default.toml'),
      join(homedir(), '.wrangler/config/default.toml'),
    ].find(existsSync);
    token = config && readFileSync(config, 'utf8').match(/^oauth_token\s*=\s*"([^"]+)"/m)?.[1];
  }
  if (!token || !account) {
    console.error('No credentials: set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, or run `npx wrangler login`.');
    process.exit(1);
  }
  return { token, account };
}

async function graphql(token, query) {
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const body = await res.json();
  if (body.errors?.length) throw new Error(body.errors.map((e) => e.message).join('; '));
  return body.data.viewer.accounts[0];
}

const day = (offset) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
const until = day(0);
const since = day(DAYS - 1);
const range = `date_geq:"${since}", date_leq:"${until}"`;

const { token, account } = credentials();
const data = await graphql(
  token,
  `{ viewer { accounts(filter:{accountTag:"${account}"}) {
    worker: workersInvocationsAdaptive(limit:1000, filter:{${range}, scriptName:"${SCRIPT}"}, orderBy:[date_ASC]) {
      dimensions { date } sum { requests errors } quantiles { cpuTimeP50 cpuTimeP99 }
    }
    doInv: durableObjectsInvocationsAdaptiveGroups(limit:5000, filter:{${range}}, orderBy:[date_ASC]) {
      dimensions { date type } sum { requests }
    }
    doSql: durableObjectsPeriodicGroups(limit:1000, filter:{${range}}, orderBy:[date_ASC]) {
      dimensions { date } sum { rowsRead rowsWritten }
    }
    d1: d1AnalyticsAdaptiveGroups(limit:1000, filter:{${range}}, orderBy:[date_ASC]) {
      dimensions { date } sum { rowsRead rowsWritten }
    }
    topQueries: d1QueriesAdaptiveGroups(limit:10, filter:{${range}}, orderBy:[sum_rowsRead_DESC]) {
      dimensions { query } count sum { rowsRead rowsWritten }
    }
  }}}`,
);

/** date → row of daily totals. */
const days = new Map();
const row = (date) => {
  if (!days.has(date)) {
    days.set(date, { worker: 0, errors: 0, cpuP99: 0, doHttp: 0, doWs: 0, doRowsRead: 0, doRowsWritten: 0, d1Read: 0, d1Written: 0 });
  }
  return days.get(date);
};
for (const w of data.worker) {
  const r = row(w.dimensions.date);
  r.worker += w.sum.requests;
  r.errors += w.sum.errors;
  r.cpuP99 = Math.max(r.cpuP99, w.quantiles.cpuTimeP99 / 1000);
}
for (const d of data.doInv) {
  const r = row(d.dimensions.date);
  // `hibernation` invocations are incoming WebSocket messages; everything else bills 1:1.
  if (d.dimensions.type === 'hibernation') r.doWs += d.sum.requests;
  else r.doHttp += d.sum.requests;
}
for (const d of data.doSql) {
  const r = row(d.dimensions.date);
  r.doRowsRead += d.sum.rowsRead;
  r.doRowsWritten += d.sum.rowsWritten;
}
for (const d of data.d1) {
  const r = row(d.dimensions.date);
  r.d1Read += d.sum.rowsRead;
  r.d1Written += d.sum.rowsWritten;
}

const pct = (v, limit) => `${((100 * v) / limit).toFixed(v * 1000 < limit ? 2 : 1)}%`;
const n = (v) => Math.round(v).toLocaleString('en-US');

console.log(`Cloudflare usage, ${since} to ${until} (UTC), against the Workers Free daily limits\n`);
const table = [...days.keys()].sort().map((date) => {
  const r = days.get(date);
  const doBilled = r.doHttp + r.doWs / WS_MESSAGES_PER_REQUEST;
  return {
    date,
    'worker req': `${n(r.worker)} (${pct(r.worker, LIMITS.workerRequests)})`,
    'worker err': n(r.errors),
    'cpu p99 ms': r.cpuP99.toFixed(1),
    'DO req billed': `${n(doBilled)} (${pct(doBilled, LIMITS.doRequests)})`,
    'DO ws msgs': n(r.doWs),
    'DO rows written': `${n(r.doRowsWritten)} (${pct(r.doRowsWritten, LIMITS.doRowsWritten)})`,
    'D1 rows read': `${n(r.d1Read)} (${pct(r.d1Read, LIMITS.d1RowsRead)})`,
    'D1 rows written': `${n(r.d1Written)} (${pct(r.d1Written, LIMITS.d1RowsWritten)})`,
  };
});
console.table(table);
console.log('Worker requests are sampled (approximate). Static assets are not counted against the limit.\n');

console.log('D1 queries reading the most rows:');
console.table(
  data.topQueries.map((q) => ({
    runs: q.count,
    'rows read': n(q.sum.rowsRead),
    'per run': n(q.sum.rowsRead / Math.max(1, q.count)),
    'rows written': n(q.sum.rowsWritten),
    query: q.dimensions.query.replace(/\s+/g, ' ').slice(0, 90),
  })),
);
