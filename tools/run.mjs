// Aufruf: node tools/run.mjs tools/extract.js extract.json
// Lädt die ADAC-Seite in Headless-Chrome und führt den Funktionsrumpf aus page.js darin aus.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const port = 9334;
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'schilder-'))}`, '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
await sleep(2500);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable');
await send('Page.navigate', { url: 'https://www.adac.de/verkehr/recht/verkehrszeichen/' });
await sleep(9000);
const body = fs.readFileSync(process.argv[2], 'utf8');
const r = (await send('Runtime.evaluate', { expression: `(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));\n${body}\n})()`, awaitPromise: true, returnByValue: true, timeout: 600000 })).result;
if (r.exceptionDetails) console.log('EXC', JSON.stringify(r.exceptionDetails).slice(0, 1500));
else fs.writeFileSync(process.argv[3], JSON.stringify(r.result.value, null, 1));
chrome.kill(); process.exit(0);
