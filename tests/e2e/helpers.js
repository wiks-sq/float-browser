'use strict';
// Shared setup for Float's end-to-end tests: a local web server for fixture pages
// (tests never need the internet) and a launcher that starts Float on a fresh,
// throwaway profile.
const { _electron: electron } = require('@playwright/test');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const FIXTURES = path.join(__dirname, '..', 'fixtures');

function startServer() {
  const server = http.createServer((req, res) => {
    const name = path.basename(new URL(req.url, 'http://x').pathname) || 'a.html';
    const file = path.join(FIXTURES, name);
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    resolve({ base, close: () => new Promise((r) => server.close(r)) });
  }));
}

const newProfile = () => fs.mkdtempSync(path.join(os.tmpdir(), 'float-e2e-'));

// Launch Float on `profile`. Keep Chromium's sandbox ON: with --no-sandbox, MV3
// extension service-worker preloads silently stop working, so tests would lie.
async function launch(profile, settings) {
  if (settings) fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify(settings));
  const app = await electron.launch({
    args: [ROOT],
    cwd: ROOT,
    env: { ...process.env, FLOAT_USER_DATA: profile, ELECTRON_ENABLE_LOGGING: '1' },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  // The renderer restores the session asynchronously; the camera is set once that's done.
  await page.waitForFunction(() => typeof window.drift === 'object');
  return { app, page };
}

// Defaults that keep tests offline and deterministic.
const OFFLINE = { adblock: false, updates: false };

// Read text from the page inside the n-th canvas window's <webview>.
const webviewText = (page, n, selector) => page.evaluate(([i, sel]) => {
  const wv = document.querySelectorAll('.win webview')[i];
  return wv.executeJavaScript(`document.querySelector(${JSON.stringify(sel)})?.textContent`);
}, [n, selector]);

// Press a Float shortcut, e.g. shortcut(app, 'Ctrl+Shift+N'). Float handles shortcuts in
// the main process (before-input-event), which only sees native input, not the CDP key
// events page.keyboard sends, so this goes through webContents.sendInputEvent.
const shortcut = (app, accel) => app.evaluate(({ BrowserWindow }, accel) => {
  const parts = accel.split('+'), keyCode = parts.pop();
  const modifiers = parts.map((m) => ({ Ctrl: 'control', Shift: 'shift', Alt: 'alt' })[m]);
  const wc = BrowserWindow.getAllWindows()[0].webContents;
  wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
  wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
}, accel);

module.exports = { startServer, newProfile, launch, OFFLINE, webviewText, shortcut, ROOT };
