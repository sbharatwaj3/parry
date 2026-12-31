import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const running: ChildProcess[] = [];
afterEach(() => {
  running.splice(0).forEach((c) => c.kill());
});

/** Run the parry command from a folder that has nothing to do with the game. */
function parry(...args: string[]): Promise<{ out: string; code: number | null }> {
  const c = spawn(process.execPath, [join(root, 'bin/parry.mjs'), '--no-open', ...args], { cwd: mkdtempSync(join(tmpdir(), 'parry-test-')) });
  running.push(c);
  return new Promise((ok) => {
    let out = '';
    const take = (d: Buffer): void => {
      out += d.toString();
      if (out.includes('Ctrl+C')) ok({ out, code: null });
    };
    c.stdout.on('data', take);
    c.stderr.on('data', take);
    c.on('close', (code) => ok({ out, code }));
  });
}
const address = (out: string): string => /http:\/\/localhost:\d+\//.exec(out)![0];

describe('the parry command', () => {
  it('serves the game from any folder', async () => {
    const url = address((await parry('--port', '0')).out);
    const page = await fetch(url);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain('<title>Parry');
    const script = /src="\.?\/?([^"]+\.js)"/.exec(html)![1]!;
    const js = await fetch(url + script);
    expect(js.headers.get('content-type')).toContain('javascript');
  });
  it('gives nothing outside the game folder', async () => {
    const url = address((await parry('--port', '0')).out);
    for (const p of ['..%2fpackage.json', '%2e%2e/%2e%2e/etc/passwd', 'nope.js', '%']) expect((await fetch(url + p)).status).toBeGreaterThanOrEqual(400);
  });
  it('spots a copy that is already running', async () => {
    const url = address((await parry('--port', '0')).out);
    const again = await parry('--port', new URL(url).port);
    expect(again).toMatchObject({ code: 0 });
    expect(again.out).toContain('already running');
  });
  it('says so when something else has the port', async () => {
    const other = createServer((_, r) => r.end('hi'));
    await new Promise<void>((ok) => {
      other.listen(0, '127.0.0.1', ok);
    });
    const r = await parry('--port', String((other.address() as AddressInfo).port));
    other.close();
    expect(r.code).toBe(1);
    expect(r.out).toContain('is in use');
  });
  it('refuses a port that is not a number', async () => expect((await parry('--port', 'tea')).code).toBe(1));
  it('prints its version', async () => {
    const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
    expect((await parry('--version')).out.trim()).toBe(version);
  });
});

it('the game makes no network calls and names no outside address', () => {
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
  for (const f of files(join(root, 'src')).filter((n) => /\.(ts|css)$/.test(n))) {
    expect(readFileSync(f, 'utf8'), f).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|https?:\/\//);
  }
});
