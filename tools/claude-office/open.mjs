// What the desktop shortcut runs: start the office if it is closed, then open its window.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { officeKey } from './lib/key.mjs';
import { PORTS } from './lib/ports.mjs';
import { codeVersion } from './lib/version.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const launch = (command, args) =>
  spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref();

// An office started before the last code change keeps serving old rooms. Leave it: it goes home by itself a minute after its window closes.
const version = await codeVersion();
async function runningOffice() {
  const answers = await Promise.all(PORTS.map(async (port) => {
    try {
      const reply = await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: AbortSignal.timeout(800) });
      const office = await reply.json();
      return office.app === 'claude-office' && office.version === version ? port : null;
    } catch { return null; }
  }));
  return answers.find(Boolean);
}

let port = await runningOffice();
if (!port) {
  launch(process.execPath, [path.join(here, 'server.mjs')]);
  for (let tries = 0; tries < 20 && !port; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    port = await runningOffice();
  }
}

if (port) {
  // The key after # never leaves the window: browsers do not send that part of an address.
  const url = `http://127.0.0.1:${port}/#${await officeKey()}`;
  const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
    .filter(Boolean)
    .map((dir) => path.join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
    .find(existsSync);
  if (edge) launch(edge, [`--app=${url}`, '--window-size=1400,940']);
  else launch('explorer.exe', [url]);
} else {
  const text = 'Khong mo duoc Van phong Claude. Chay "node server.mjs" trong thu muc tools\\claude-office de xem loi.';
  launch('powershell.exe', ['-NoProfile', '-Command',
    `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show('${text}')`]);
}
