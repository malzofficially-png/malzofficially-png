const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext, Script } = require('node:vm');

const html = readFileSync(join(__dirname, 'BeatGrid.html'), 'utf8');
const script = id => html.split('<script id="' + id + '">')[1].split('</script>')[0];
const engine = runInNewContext(script('engine') + '\nBeatGrid');
const kit = engine.makeKit();

test('all presets produce independent editable bars', () => {
  for (const name of Object.keys(engine.presets)) {
    const a = engine.preset(name);
    const b = engine.preset(name);
    assert.ok(engine.valid(a));
    a.rows[0][1] ^= 1;
    assert.notEqual(a.rows[0][1], b.rows[0][1]);
    assert.ok(engine.render(b, kit).some(Boolean));
  }
});

test('invalid saved patterns are rejected', () => {
  const state = engine.preset('Night drive');
  for (const changes of [{ bpm: 0 }, { swing: 99 }, { muted: [] }, { rows: null }]) {
    assert.ok(!engine.valid({ ...state, ...changes }));
  }
  state.rows[2][5] = 4;
  assert.ok(!engine.valid(state));
});

test('swing delays offbeats without drifting over the bar', () => {
  const state = engine.preset('Night drive');
  for (const bpm of [60, 97, 120, 180]) {
    state.bpm = bpm;
    state.swing = 40;
    assert.equal(engine.offset(state, 16), 240 / bpm);
    assert.equal(engine.offset(state, 2), 30 / bpm);
    assert.ok(engine.offset(state, 1) > 15 / bpm);
    assert.ok(engine.offset(state, 1) < engine.offset(state, 2));
  }
});

test('each voice is audible, distinct and finite, even at full density', () => {
  assert.equal(new Set(kit.map(voice => voice[100])).size, 6);
  const state = engine.preset('After hours');
  state.rows.forEach(row => row.fill(1));
  for (const voice of kit) {
    assert.ok(voice.some(v => Math.abs(v) > .01));
    assert.ok(voice.every(Number.isFinite));
  }
  assert.ok(engine.render(state, kit).every(v => Math.abs(v) <= 1));
});

test('late hits wrap around the loop and muted voices stay silent', () => {
  const state = engine.preset('Side street');
  state.rows.forEach(row => row.fill(0));
  assert.ok(!engine.render(state, kit).some(Boolean));
  state.rows[0][15] = 1;
  const mix = engine.render(state, kit);
  assert.ok(mix.slice(0, 50).some(Boolean));
  assert.ok(!mix.slice(mix.length / 2, mix.length / 2 + 50).some(Boolean));
  state.muted[0] = true;
  assert.ok(!engine.render(state, kit).some(Boolean));
});

test('WAV encodes a four-beat, 16-bit mono PCM file with correct offsets', () => {
  const state = engine.preset('After hours');
  state.bpm = 120;
  const mix = engine.render(state, kit);
  const file = Buffer.from(engine.wav(mix));
  assert.equal(file.toString('ascii', 0, 4), 'RIFF');
  assert.equal(file.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(file.toString('ascii', 36, 40), 'data');
  assert.equal(file.readUInt32LE(4), file.length - 8);
  assert.equal(file.readUInt16LE(20), 1);
  assert.equal(file.readUInt16LE(22), 1);
  assert.equal(file.readUInt32LE(24), 44100);
  assert.equal(file.readUInt16LE(34), 16);
  assert.equal(file.readUInt32LE(40), file.length - 44);
  assert.equal(file.length, 44 + 44100 * 2 * 2);
  assert.equal(file.readInt16LE(244), Math.round(mix[100] * 32767));
});

test('the controls compile and every fixed element reference has one target', () => {
  const studio = script('studio');
  new Script(studio);
  const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of studio.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(id), id);
});

test('studio wiring supports 96 pads, mute, undo, playback and export with stubbed device APIs', async () => {
  const elements = {};
  const downloads = [];
  const starts = [];
  const stops = [];
  function element(tag) {
    return {
      tag, dataset: {}, style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {} },
      set id(key) { elements[key] = this; },
      setAttribute(k, v) { this[k] = v; },
      append() {}, add() {},
      click() { if (tag === 'a') downloads.push(this.download); else this.onclick(); }
    };
  }
  for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) elements[id] = element('control');
  class Context {
    currentTime = 0;
    resume() {}
    createBuffer(channels, frames, rate) {
      return { duration: frames / rate, copyToChannel(data) { assert.equal(data.length, frames); } };
    }
    createGain() {
      return { connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} } };
    }
    createBufferSource() {
      return { connect: gain => gain, start: (...args) => starts.push(args), stop: end => stops.push(end) };
    }
  }
  let saved;
  const app = {
    document: { getElementById: id => elements[id], createElement: element,
      addEventListener() {}, querySelectorAll: () => [] },
    window: { addEventListener() {}, AudioContext: Context },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    localStorage: { getItem: () => null, setItem(key, value) { saved = JSON.parse(value); } },
    Option: function () {}, requestAnimationFrame() {}, cancelAnimationFrame() {},
    setTimeout() {}, Blob, URL: { createObjectURL: () => 'blob:test' }
  };
  runInNewContext(script('engine') + '\n' + script('studio'), app);
  assert.equal(Object.keys(elements).filter(id => id.startsWith('pad')).length, 96);
  elements.last.click();
  assert.equal(elements.grid.dataset.bank, 1);
  elements.clear.click();
  elements.export.click();
  assert.equal(downloads.length, 0);
  elements['pad0-12'].click();
  elements.mute0.click();
  assert.equal(saved.muted[0], true);
  elements.undo.click();
  assert.equal(saved.muted[0], false);
  assert.equal(saved.rows[0][12], 1);
  await elements.transport.onclick();
  assert.equal(elements.playLabel.textContent, 'Stop');
  elements.tempo.value = '120';
  elements.tempo.onchange();
  assert.equal(starts.length, 2);
  await elements.transport.onclick();
  assert.equal(stops.length, 2);
  assert.equal(elements.playLabel.textContent, 'Play');
  elements.export.click();
  assert.deepEqual(downloads, ['MALZ-BeatGrid-120bpm.wav']);
});
