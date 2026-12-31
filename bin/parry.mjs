#!/usr/bin/env node
// Builds the game if needed, serves it on this computer only, and opens a browser.
import { spawn, spawnSync } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(realpathSync(fileURLToPath(import.meta.url))));
const dist = join(root, 'dist');
const args = process.argv.slice(2);
const has = (...names) => names.some((n) => args.includes(n));
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

// Browsers keep saves per address, port included. Trying the same short list
// in the same order every time means your scores are there tomorrow.
const PORTS = [27279, 27280, 27281, 27282, 27283];
const MARK = 'parry-game';

if (has('-h', '--help')) {
  console.log(`Parry ${version}

  parry              play in your browser
  parry --no-open    only print the address
  parry --port 8080  use this port (saves are kept per port)
  parry --build      rebuild the game first
  parry --version`);
  process.exit(0);
}
if (has('-v', '--version')) {
  console.log(version);
  process.exit(0);
}

function newest(path) {
  const s = statSync(path);
  if (!s.isDirectory()) return s.mtimeMs;
  return Math.max(0, ...readdirSync(path).map((f) => newest(join(path, f))));
}

function needsBuild() {
  const built = join(dist, 'index.html');
  if (!existsSync(built)) return true;
  if (has('--build')) return true;
  const at = statSync(built).mtimeMs;
  return ['src', 'public', 'index.html'].some((p) => existsSync(join(root, p)) && newest(join(root, p)) > at);
}

function build() {
  const run = (cmd, list) => {
    // npm is a .cmd file on Windows, which needs a shell.
    const r = spawnSync(cmd, list, { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });
    if (r.status !== 0) {
      console.error(`Parry could not finish "${cmd} ${list.join(' ')}". Check the message above, then try again.`);
      process.exit(1);
    }
  };
  if (!existsSync(join(root, 'node_modules', 'vite'))) {
    console.log('First run: fetching the build tools...');
    run('npm', ['install', '--include=dev', '--no-audit', '--no-fund']);
  }
  console.log('Building the game...');
  run('npm', ['run', 'build', '--silent']);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
};

const server = createServer((req, res) => {
  const head = { 'X-Game': MARK, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
  let path;
  try {
    path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname));
  } catch {
    res.writeHead(400, head).end('Bad address');
    return;
  }
  const file = join(dist, path === sep || path === '/' ? 'index.html' : path);
  if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, head).end('Not found');
    return;
  }
  res.writeHead(200, { ...head, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).pipe(res);
});

const listen = (port) => new Promise((ok, no) => {
  const fail = (e) => no(e);
  server.once('error', fail);
  server.listen(port, '127.0.0.1', () => {
    server.off('error', fail);
    ok(server.address().port);
  });
});

/** Is another copy of Parry already on this port? */
const isParry = (port) => new Promise((ok) => {
  const q = request({ host: '127.0.0.1', port, method: 'HEAD', path: '/', timeout: 700 }, (r) => {
    r.resume();
    ok(r.headers['x-game'] === MARK);
  });
  q.on('error', () => ok(false));
  q.on('timeout', () => {
    q.destroy();
    ok(false);
  });
  q.end();
});

function openBrowser(url) {
  if (has('--no-open')) return;
  const [cmd, list] = process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]]
      : ['xdg-open', [url]];
  const child = spawn(cmd, list, { stdio: 'ignore', detached: true, windowsVerbatimArguments: process.platform === 'win32' });
  child.on('error', () => console.log('Could not open a browser. Open the address above yourself.'));
  child.unref();
}

async function main() {
  if (needsBuild()) build();
  const i = args.indexOf('--port');
  const asked = i >= 0 ? Number(args[i + 1]) : null;
  if (asked !== null && !(Number.isInteger(asked) && asked >= 0 && asked < 65536)) {
    console.error('--port needs a number from 0 to 65535.');
    process.exit(1);
  }
  let port = null;
  for (const p of asked !== null ? [asked] : [...PORTS, 0]) {
    try {
      port = await listen(p);
      if (p === 0 && asked === null) console.log('The usual ports are all busy, so earlier scores will not show in this session.');
      break;
    } catch (e) {
      if (e.code !== 'EADDRINUSE' && e.code !== 'EACCES') throw e;
      if (await isParry(p)) {
        const url = `http://localhost:${p}/`;
        console.log(`Parry is already running at ${url}`);
        openBrowser(url);
        return;
      }
      if (asked !== null) {
        console.error(`Port ${asked} is in use. Pick another, or leave out --port.`);
        process.exit(1);
      }
    }
  }
  const url = `http://localhost:${port}/`;
  console.log(`Parry is running at ${url}\nPress Ctrl+C to stop.`);
  openBrowser(url);
}

for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(0));
main().catch((e) => {
  console.error(`Parry could not start: ${e.message}`);
  process.exit(1);
});
