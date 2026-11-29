'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { accelOf, canonical, bindings, matcher, COMMANDS } = require('../../lib/shortcuts');

const key = (code, k, mods = {}) => ({ code, key: k, control: false, meta: false, alt: false, shift: false, ...mods });

test('accelOf uses the physical key for letters and digits', () => {
  assert.equal(accelOf(key('KeyT', 't', { control: true })), 'Ctrl+T');
  assert.equal(accelOf(key('KeyT', 'T', { control: true, shift: true })), 'Ctrl+Shift+T');
  assert.equal(accelOf(key('Digit1', '!', { control: true, shift: true })), 'Ctrl+Shift+1');
  assert.equal(accelOf(key('ArrowLeft', 'ArrowLeft', { alt: true })), 'Alt+Left');
  assert.equal(accelOf(key('F5', 'F5')), 'F5');
});

test('accelOf ignores lone modifiers', () => {
  assert.equal(accelOf(key('ShiftLeft', 'Shift', { shift: true })), null);
  assert.equal(accelOf(key('ControlLeft', 'Control', { control: true })), null);
});

test('canonical normalises user-typed accelerators', () => {
  assert.equal(canonical('ctrl+shift+t'), 'Ctrl+Shift+T');
  assert.equal(canonical('CmdOrCtrl+k'), 'Ctrl+K');
  assert.equal(canonical('Ctrl++'), 'Ctrl+Plus');
  assert.equal(canonical('alt+left'), 'Alt+Left');
});

test('user bindings replace that command\'s defaults only', () => {
  const b = bindings({ close: ['ctrl+q'] });
  assert.deepEqual(b.find((x) => x.cmd === 'close').keys, ['Ctrl+Q']);
  assert.equal(b.find((x) => x.cmd === 'close').custom, true);
  assert.deepEqual(b.find((x) => x.cmd === 'new').keys, ['Ctrl+T', 'Ctrl+N']);
  assert.equal(b.length, COMMANDS.length);
});

test('matcher maps key presses to commands and args', () => {
  const m = matcher({});
  assert.deepEqual(m(key('KeyW', 'w', { control: true })), { cmd: 'close' });
  assert.deepEqual(m(key('ArrowLeft', 'ArrowLeft', { alt: true, shift: true })), { cmd: 'nav', arg: 'left' });
  assert.equal(m(key('KeyZ', 'z')), null);
});

test('no default accelerator is bound to two commands', () => {
  const seen = new Map();
  for (const [cmd, , keys] of COMMANDS) for (const k of keys) {
    assert.ok(!seen.has(k), `${k} is bound to both ${seen.get(k)} and ${cmd}`);
    seen.set(k, cmd);
  }
});
