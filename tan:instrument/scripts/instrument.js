#!/usr/bin/env node
// tan:instrument session CLI. Run from the project root (Node 18+).
//
//   status                              show session, server, tracked files, stray markers
//   start --mode <debug|inspect> [--host 0.0.0.0] [--allow-origin <origin,...>]
//                                       start the log server on the first free port from 7777
//   track [--new] <file>...             save originals before instrumenting (--new: a file
//                                       instrumentation creates; it is deleted at cleanup)
//   run <label>                         label the log entries that follow (e.g. post-fix)
//   mode <debug|inspect>                switch mode mid-session
//   cleanup [--include <file>...]       stop server, strip marker blocks, verify, remove session
//
// All session files live in .claude/instrument/ (self-gitignored).
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const ROOT = process.cwd();
const DIR = path.join(ROOT, '.claude', 'instrument');
const STATE = path.join(DIR, 'state.json');
const LOG = path.join(DIR, 'log.ndjson');
const ORIGINALS = path.join(DIR, 'originals');
const SERVER_OUT = path.join(DIR, 'server.out');
const SKILL_DIR = path.resolve(__dirname, '..');

// Built from pieces so this file never matches a marker search.
const MARK_START = 'tan-instrument' + ':start';
const MARK_END = 'tan-instrument' + ':end';
const SERVER_MARKER = 'tan-instrument-server';
const FIRST_PORT = 7777;
const LAST_PORT = 7799;
const MODES = ['debug', 'inspect'];
// A marker must sit alone on a comment line, so stripping it never deletes real code.
const COMMENT_PREFIXES = ['//', '#', '--', '/*', '<!--', '{/*', ';', '%', "'", 'REM ', '::'];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const rel = (f) => path.relative(ROOT, path.resolve(ROOT, f));

function fail(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE, 'utf8'));
  } catch {
    return null;
  }
}

function writeState(state) {
  const tmp = `${STATE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, STATE);
}

function mustState() {
  const s = readState();
  if (!s) fail('no session — run `start` first');
  return s;
}

function parseArgs(argv) {
  const opts = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--new') opts.new = true;
    else if (a === '--confirm') opts.confirm = true;
    else if (a === '--include') opts.include = argv.slice(i + 1).filter((x) => !x.startsWith('--')), (i = argv.length);
    else if (a.startsWith('--')) opts[a.slice(2)] = argv[++i];
    else opts._.push(a);
  }
  return opts;
}

// Asks the port who is there. Resolves to the pid of a tan-instrument server, or null.
function probe(port, host) {
  const target = !host || host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
  return new Promise((resolve) => {
    const req = http.get({ host: target, port, path: '/', timeout: 500 }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        const m = body.match(new RegExp(`^${SERVER_MARKER} pid=(\\d+)`));
        resolve(m ? Number(m[1]) : null);
      });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(null));
  });
}

// True only if THIS session's server (matching pid) answers.
async function isSessionServer(srv) {
  return srv ? (await probe(srv.port, srv.host)) === srv.pid : false;
}

// Browser requests carry an Origin; only local/private origins (plus --allow-origin) may write.
// Non-browser helpers send no Origin and are allowed.
function originAllowed(origin, extra) {
  if (!origin) return true;
  if (extra.includes(origin)) return true;
  let host;
  try {
    host = new URL(origin).hostname.replace(/^\[|\]$/g, '');
  } catch {
    return false; // includes "null" (file://, sandboxed iframes)
  }
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === '::1') return true;
  const ip = host.split('.').map(Number);
  if (ip.length !== 4 || ip.some((n) => !Number.isInteger(n))) return false;
  return ip[0] === 127 || ip[0] === 10 || (ip[0] === 192 && ip[1] === 168) || (ip[0] === 172 && ip[1] >= 16 && ip[1] <= 31);
}

function removeIfEmpty(dir) {
  try {
    if (dir !== ROOT && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
  } catch {}
}

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// ---------- server ----------

function serve(opts) {
  const host = opts.host || '127.0.0.1';
  let port = FIRST_PORT;

  const extraOrigins = opts['allow-origin'] ? opts['allow-origin'].split(',').map((o) => o.trim()) : [];

  const server = http.createServer((req, res) => {
    const origin = req.headers.origin;
    if (!originAllowed(origin, extraOrigins)) {
      console.log(`${new Date().toISOString()} rejected request from origin ${origin} (allow it with start --allow-origin)`);
      return res.writeHead(403).end();
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    if (req.method === 'GET') return res.writeHead(200, { 'Content-Type': 'text/plain' }).end(`${SERVER_MARKER} pid=${process.pid}`);
    if (req.method !== 'POST') return res.writeHead(405).end();

    let body = '';
    req.setEncoding('utf8'); // decode multi-byte characters split across chunks correctly
    req.on('data', (c) => {
      if (body.length < 1_000_000) body += c;
    });
    req.on('end', () => {
      let entry;
      try {
        entry = JSON.parse(body);
        if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) entry = { data: entry };
      } catch {
        entry = { raw: body };
      }
      const state = readState() || {};
      entry.run = state.run || 'initial';
      entry.ts = new Date().toISOString();
      try {
        fs.appendFileSync(LOG, JSON.stringify(entry) + '\n');
        res.writeHead(200).end('ok');
      } catch {
        res.writeHead(500).end();
      }
    });
  });

  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE' && port < LAST_PORT) server.listen(++port, host);
    else {
      console.error(e.message);
      process.exit(1);
    }
  });
  server.on('listening', () => {
    const state = readState() || {};
    state.server = { pid: process.pid, port, host };
    writeState(state);
    console.log(`listening on ${host}:${port}`);
  });
  process.on('SIGTERM', () => process.exit(0));
  server.listen(port, host);
}

async function start(opts) {
  const mode = opts.mode || 'inspect';
  if (!MODES.includes(mode)) fail(`--mode must be one of: ${MODES.join(', ')}`);
  if (readState()) fail('a session already exists — run `status`, then `cleanup` before starting a new one');

  fs.mkdirSync(ORIGINALS, { recursive: true });
  fs.writeFileSync(path.join(DIR, '.gitignore'), '*\n');
  writeState({ mode, debugUsed: mode === 'debug', run: 'initial', startedAt: new Date().toISOString(), files: {} });

  const out = fs.openSync(SERVER_OUT, 'a');
  const args = [__filename, 'serve'];
  if (opts.host) args.push('--host', opts.host);
  if (opts['allow-origin']) args.push('--allow-origin', opts['allow-origin']);
  const child = spawn(process.execPath, args, { cwd: ROOT, detached: true, stdio: ['ignore', out, out] });
  child.unref();

  for (let i = 0; i < 50; i++) {
    await wait(100);
    const s = readState();
    if (s && s.server && s.server.pid === child.pid && (await isSessionServer(s.server))) {
      const shown = s.server.host === '0.0.0.0' ? `0.0.0.0:${s.server.port} (reachable from your network)` : `${s.server.host}:${s.server.port}`;
      console.log(`log server running on ${shown}, pid ${child.pid}, mode ${mode}`);
      console.log(`helpers send to port ${s.server.port}; log file: ${path.relative(ROOT, LOG)}`);
      return;
    }
  }
  fail(`server did not start — see ${path.relative(ROOT, SERVER_OUT)}`);
}

// ---------- tracking ----------

function track(opts) {
  const state = mustState();
  if (!opts._.length) fail('track needs at least one file');
  for (const f of opts._) {
    const r = rel(f);
    if (r.startsWith('..') || path.isAbsolute(r)) fail(`${f} is outside the project`);
    if (state.files[r]) {
      console.log(`already tracked: ${r}`);
      continue;
    }
    if (opts.new) {
      if (fs.existsSync(r)) fail(`${r} already exists — --new is only for files instrumentation creates`);
      state.files[r] = { created: true };
    } else {
      if (!fs.existsSync(r)) fail(`${r} does not exist (use --new for a file instrumentation creates)`);
      const buf = fs.readFileSync(r);
      if (buf.includes(MARK_START) || buf.includes(MARK_END)) fail(`${r} already contains markers — track files before instrumenting them`);
      const id = sha256(r).slice(0, 16);
      fs.writeFileSync(path.join(ORIGINALS, id), buf);
      state.files[r] = { sha256: sha256(buf), original: id };
    }
    console.log(`tracked: ${r}${opts.new ? ' (new file)' : ''}`);
  }
  writeState(state);
}

// ---------- marker handling ----------

function isCommentLine(line) {
  const t = line.trim();
  return COMMENT_PREFIXES.some((p) => t.startsWith(p));
}

// Removes every start..end block (inclusive). Refuses to touch the file on any malformed marker.
function stripBlocks(text) {
  const lines = text.split(/(?<=\n)/);
  const out = [];
  let open = 0; // line number of the open start marker, 0 if none
  let removed = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const s = line.includes(MARK_START);
    const e = line.includes(MARK_END);
    const n = i + 1;
    if ((s || e) && !isCommentLine(line)) return { error: `line ${n}: marker must be alone on its own comment line` };
    if (s && e) return { error: `line ${n}: start and end markers on the same line` };
    if (s) {
      if (open) return { error: `line ${n}: start marker inside the block opened at line ${open}` };
      open = n;
    } else if (e) {
      if (!open) return { error: `line ${n}: end marker without a start marker` };
      open = 0;
      removed++;
    } else if (!open) {
      out.push(line);
    }
  }
  if (open) return { error: `line ${open}: start marker has no end marker` };
  return { text: out.join(''), removed };
}

function findMarkedFiles() {
  try {
    const outp = execFileSync('git', ['grep', '-l', '-I', '--untracked', '--no-exclude-standard', '-e', MARK_START, '-e', MARK_END], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return outp
      .split('\n')
      .filter(Boolean)
      .filter((f) => {
        const abs = path.resolve(ROOT, f);
        return !abs.startsWith(SKILL_DIR + path.sep) && !abs.startsWith(DIR + path.sep);
      });
  } catch (e) {
    if (e.status === 1) return []; // no matches
    return null; // not a git repo or git missing
  }
}

// ---------- status ----------

async function status() {
  const state = readState();
  const marked = findMarkedFiles();
  if (!state) {
    console.log('session: none');
  } else {
    const srv = state.server;
    const alive = await isSessionServer(srv);
    console.log(`session: mode ${state.mode}, run "${state.run}", started ${state.startedAt}`);
    console.log(`server: ${srv ? `${srv.host}:${srv.port}, pid ${srv.pid}, ${alive ? 'running' : 'NOT running'}` : 'none'}`);
    const files = Object.entries(state.files);
    console.log(`tracked files: ${files.length ? '' : 'none'}`);
    for (const [f, info] of files) console.log(`  ${f}${info.created ? ' (new file)' : ''}`);
  }
  if (marked === null) console.log('marker scan: skipped (not a git repo) — only tracked files are known');
  else {
    const tracked = new Set(Object.keys(state ? state.files : {}));
    const stray = marked.filter((f) => !tracked.has(f));
    if (stray.length) {
      console.log('STRAY MARKERS in files not tracked by a session:');
      for (const f of stray) console.log(`  ${f}`);
    }
    if (!state && stray.length) console.log('LEFTOVERS found — run `cleanup --include <files>` before starting.');
  }
  if (state) console.log('LEFTOVER SESSION if this is not the session you just started — run `cleanup` first.');
}

// ---------- cleanup ----------

// Our server's command line, so a reused pid is never mistaken for it.
function looksLikeOurServer(pid) {
  try {
    const cmd = execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return cmd.includes('instrument.js') && cmd.includes(' serve');
  } catch {
    return false;
  }
}

async function stopServer(srv, problems) {
  const answering = await isSessionServer(srv);
  if (!answering && !(pidAlive(srv.pid) && looksLikeOurServer(srv.pid))) {
    console.log('server not running (treated as stopped)');
    return;
  }
  try {
    process.kill(srv.pid, 'SIGTERM');
  } catch {}
  for (let i = 0; i < 20 && pidAlive(srv.pid) && looksLikeOurServer(srv.pid); i++) await wait(100);
  if (pidAlive(srv.pid) && looksLikeOurServer(srv.pid)) problems.push(`server pid ${srv.pid} did not stop — kill it by hand`);
  else console.log(`server stopped (pid ${srv.pid}, port ${srv.port})`);
}

async function cleanup(opts) {
  const state = readState();
  const problems = [];
  const changed = [];
  const debugRules = Boolean(state && (state.debugUsed || state.mode === 'debug'));

  if (state && state.server) await stopServer(state.server, problems);

  const targets = new Map(Object.entries(state ? state.files : {}));
  for (const f of opts.include || []) if (!targets.has(rel(f))) targets.set(rel(f), { included: true });

  for (const [f, info] of targets) {
    if (info.created) {
      if (fs.existsSync(f)) fs.rmSync(f);
      removeIfEmpty(path.dirname(path.resolve(ROOT, f)));
      console.log(`deleted (created by instrumentation): ${f}`);
      continue;
    }
    if (!fs.existsSync(f)) {
      problems.push(`${f}: file no longer exists`);
      continue;
    }
    // latin1 maps every byte to one char and back, so non-UTF-8 files survive untouched.
    const result = stripBlocks(fs.readFileSync(f, 'latin1'));
    if (result.error) {
      problems.push(`${f}: ${result.error} — fix by hand, then run cleanup again`);
      continue;
    }
    if (result.removed) fs.writeFileSync(f, result.text, 'latin1');

    if (info.original) {
      const now = fs.readFileSync(f);
      if (sha256(now) === info.sha256) {
        console.log(`restored exactly: ${f} (${result.removed} block${result.removed === 1 ? '' : 's'} removed)`);
      } else {
        const orig = path.relative(ROOT, path.join(ORIGINALS, info.original));
        const diffCmd = `git diff --no-index -- ${orig} ${f}`;
        if (!debugRules) problems.push(`${f}: differs from its original after cleanup — inspect mode must leave files unchanged. Review: ${diffCmd}`);
        else changed.push(`${f} — review that the diff is only the fix: ${diffCmd}`);
      }
    } else {
      console.log(`stripped: ${f} (${result.removed} block${result.removed === 1 ? '' : 's'} removed, no original to compare)`);
    }
  }

  const marked = findMarkedFiles();
  if (marked === null) problems.push('not a git repo: could not scan for stray markers — search for "tan-instrument" by hand');
  else
    for (const f of marked) {
      if (targets.has(f)) continue; // already reported above
      problems.push(`${f}: contains markers but isn't tracked — if it is instrumentation, run \`cleanup --include ${f}\``);
    }

  if (changed.length) {
    console.log('\nchanged files (debug mode):');
    for (const c of changed) console.log(`  ${c}`);
  }

  if (problems.length) {
    console.log('\nNOT CLEAN — session files kept so cleanup can be re-run:');
    for (const p of problems) console.log(`  - ${p}`);
    process.exit(1);
  }
  if (changed.length && !opts.confirm) {
    console.log('\nReview the diffs above now — the originals are deleted next. Re-run `cleanup --confirm` when they show only the fix.');
    process.exit(2);
  }
  fs.rmSync(DIR, { recursive: true, force: true });
  removeIfEmpty(path.dirname(DIR)); // .claude/, if the session created it
  console.log('\nCLEAN — no markers, server stopped, session files deleted.');
}

// ---------- main ----------

const [cmd, ...rest] = process.argv.slice(2);
const opts = parseArgs(rest);
if (rest.includes('--confirm')) opts.confirm = true; // may appear after --include's file list

(async () => {
  switch (cmd) {
    case 'serve':
      return serve(opts);
    case 'start':
      return start(opts);
    case 'track':
      return track(opts);
    case 'run': {
      const s = mustState();
      if (!opts._[0]) fail('run needs a label, e.g. `run post-fix`');
      s.run = opts._[0];
      writeState(s);
      return console.log(`log entries from now on are labeled run "${s.run}"`);
    }
    case 'mode': {
      const s = mustState();
      if (!MODES.includes(opts._[0])) fail(`mode must be one of: ${MODES.join(', ')}`);
      s.mode = opts._[0];
      if (s.mode === 'debug') s.debugUsed = true; // a fix may exist from now on; cleanup allows it
      writeState(s);
      return console.log(`mode is now ${s.mode}`);
    }
    case 'status':
      return status();
    case 'cleanup':
      return cleanup(opts);
    default:
      console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 13).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
      process.exit(cmd ? 1 : 0);
  }
})();
