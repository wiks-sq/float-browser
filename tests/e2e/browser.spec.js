'use strict';
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { startServer, newProfile, launch, OFFLINE, webviewText, shortcut } = require('./helpers');

let server;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.close(); });

let profile, app, page;
test.beforeEach(async () => {
  profile = newProfile();
  ({ app, page } = await launch(profile, OFFLINE));
});
test.afterEach(async () => {
  if (app) await app.close().catch(() => {});
  fs.rmSync(profile, { recursive: true, force: true });
});

// Open a URL the way a user does: Ctrl+T, type, Enter.
async function openViaSpotlight(url) {
  await shortcut(app, 'Ctrl+T');
  const input = page.locator('#spot input');
  await expect(input).toBeVisible();
  await input.fill(url);
  await input.press('Enter');
  await expect(page.locator('#spot')).toBeHidden();
}

test('starts with an empty canvas', async () => {
  await expect(page).toHaveTitle('Float');
  await expect(page.locator('#hint')).toBeVisible();
  await expect(page.locator('.win')).toHaveCount(0);
});

test('opens a page from spotlight and shows its title', async () => {
  await openViaSpotlight(`${server.base}/a.html`);
  const win = page.locator('.win');
  await expect(win).toHaveCount(1);
  await expect(win.locator('.label')).toHaveText('Page A');
  await expect.poll(() => webviewText(page, 0, '#h')).toBe('Hello from A');
});

test('typing an address in the window bar navigates it', async () => {
  await openViaSpotlight(`${server.base}/a.html`);
  const win = page.locator('.win').first();
  await expect(win.locator('.label')).toHaveText('Page A');
  const url = win.locator('input.url');
  await url.click();
  await url.fill(`${server.base}/b.html`);
  await url.press('Enter');
  await expect(win.locator('.label')).toHaveText('Page B');
  // Back returns to A.
  await expect(win.locator('.b-back')).toBeEnabled();
  await win.locator('.b-back').click();
  await expect(win.locator('.label')).toHaveText('Page A');
});

test('a target=_blank link opens a second canvas window', async () => {
  await openViaSpotlight(`${server.base}/a.html`);
  await expect(page.locator('.win .label')).toHaveText('Page A');
  await page.evaluate(() => document.querySelector('.win webview').executeJavaScript("document.getElementById('newwin').click()", true));
  await expect(page.locator('.win')).toHaveCount(2);
  await expect(page.locator('.win .label').nth(1)).toHaveText('Page B');
});

test('the × button closes a window', async () => {
  await openViaSpotlight(`${server.base}/a.html`);
  await expect(page.locator('.win')).toHaveCount(1);
  await page.locator('.win .b-close').click();
  await expect(page.locator('.win')).toHaveCount(0);
});

test('visited pages show up in history (Ctrl+H)', async () => {
  await openViaSpotlight(`${server.base}/a.html`);
  await expect(page.locator('.win .label')).toHaveText('Page A');
  await shortcut(app, 'Ctrl+H');
  await expect(page.locator('#spot')).toBeVisible();
  await expect(page.locator('#spot .results')).toContainText('Page A');
});

test('settings open with Ctrl+, and close with Escape', async () => {
  await shortcut(app, 'Ctrl+,');
  const panel = page.locator('#settings');
  await expect(panel).toBeVisible();
  await expect(panel.locator('nav button').first()).toBeVisible();
  await panel.press('Escape');
  await expect(panel).toBeHidden();
});

test('the canvas and its windows survive a restart', async () => {
  await openViaSpotlight(`${server.base}/a.html`);
  await expect(page.locator('.win .label')).toHaveText('Page A');
  const sessionFile = path.join(profile, 'session.json');
  await expect.poll(() => {
    try { return JSON.parse(fs.readFileSync(sessionFile, 'utf8')).wins.map((w) => w.url); } catch { return []; }
  }).toEqual([`${server.base}/a.html`]);
  await app.close();

  ({ app, page } = await launch(profile));
  await expect(page.locator('.win')).toHaveCount(1);
  await expect(page.locator('.win .label')).toHaveText('Page A');
  // History was written to disk on quit as well.
  const history = JSON.parse(fs.readFileSync(path.join(profile, 'history.json'), 'utf8'));
  expect(history.map((h) => h.url)).toContain(`${server.base}/a.html`);
});

test('private windows are not saved to history or the session', async () => {
  await shortcut(app, 'Ctrl+Shift+N');
  const input = page.locator('#spot input');
  await expect(input).toBeVisible();
  await input.fill(`${server.base}/b.html`);
  await input.press('Enter');
  await expect(page.locator('.win .label')).toHaveText('Page B');
  await shortcut(app, 'Ctrl+H');
  await expect(page.locator('#spot')).toBeVisible();
  await expect(page.locator('#spot .results')).not.toContainText('Page B');
});
