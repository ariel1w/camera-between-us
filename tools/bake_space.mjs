// bakes the score's hall and echoes into the music files, for phones (js/audio.js plays audio/m-*.mp3 there as plain
// audio, because a phone's live audio engine may not manage the big live reverbs). Neutral between Neil's and Lumen's tone.
// usage: python3 -m http.server 8765, then: CHROME=... xvfb-run -a node tools/bake_space.mjs http://127.0.0.1:8765/ outdir
import { chromium } from 'playwright-core';
import fs from 'fs'; import { execFileSync } from 'child_process';
const [url, out] = process.argv.slice(2);
const F = { cosmic: ['c-cosmic', 0.5], deep: ['c-deep', 0.5], soar: ['c-soar', 0.5], celesta: ['c-celesta', 0.8], pianoB: ['c-piano-b', 0.9], space: ['c-space', 0.85], strings: ['c-strings', 0.9], finale: ['c-finale', 1.0] };
const b = await chromium.launch({ headless: false, executablePath: process.env.CHROME }); const p = await b.newPage(); await p.goto(url + 'notes/'); const K = {};
for (const [k, [f, gain]] of Object.entries(F)) {
  const peak = await p.evaluate(async ([url, f, gain]) => {
    const raw = await (await fetch(url + 'audio/' + f + '.mp3')).arrayBuffer(), R = 44100;
    const src0 = await new OfflineAudioContext(2, 1, R).decodeAudioData(raw);
    const c = new OfflineAudioContext(2, src0.length + 6 * R, R), G = v => { const g = c.createGain(); g.gain.value = v; return g; };
    const BQ = (t, fr, g = 0) => { const q = c.createBiquadFilter(); q.type = t; q.frequency.value = fr; q.gain.value = g; return q; };
    const IR = (secs, decay) => { const n = Math.floor(R * secs), B = c.createBuffer(2, n, R); for (let ch = 0; ch < 2; ch++) { const d = B.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < 300 ? i / 300 : 1); } return B; };
    const s = c.createBufferSource(); s.buffer = src0; const cg = G(gain), music = G(0.42); s.connect(cg); cg.connect(music);
    const mfilt = BQ('lowpass', 18000), comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.03; comp.release.value = 0.5;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.15;
    mfilt.connect(comp); comp.connect(lim); const o = G(0.9); lim.connect(o); o.connect(c.destination);
    const lo = BQ('lowshelf', 250, 0), hi = BQ('highshelf', 3500, -2), bus = G(0.42); music.connect(lo); lo.connect(hi); hi.connect(bus); bus.connect(mfilt);
    const v = c.createConvolver(); v.buffer = IR(4.8, 2.6); const mv = G(0.18), vo = G(0.26); music.connect(mv); mv.connect(v); v.connect(vo); vo.connect(mfilt);
    const cos = c.createConvolver(); cos.buffer = IR(9, 2.2); const ss = G(0.35), chp = BQ('highpass', 280), pre = c.createDelay(1), co = G(0.5); pre.delayTime.value = 0.09;
    music.connect(ss); ss.connect(chp); chp.connect(pre); pre.connect(cos); cos.connect(co); co.connect(mfilt);
    const dl = c.createDelay(2), dr = c.createDelay(2), fb = G(0.42), dF = BQ('lowpass', 3200), m = c.createChannelMerger(2), ei = G(0.14), eo = G(0.55); dl.delayTime.value = 0.43; dr.delayTime.value = 0.65;
    const lfo = c.createOscillator(), lg = G(0.004); lfo.frequency.value = 0.11; lfo.connect(lg); lg.connect(dl.delayTime); lg.connect(dr.delayTime); lfo.start();
    music.connect(ei); ei.connect(dl); dl.connect(dF); dF.connect(dr); dr.connect(fb); fb.connect(dl); dl.connect(m, 0, 0); dr.connect(m, 0, 1); m.connect(eo); eo.connect(mfilt); eo.connect(cos);
    s.start(); const r = await c.startRendering(), L = r.getChannelData(0), Q = r.getChannelData(1); let pk = 0; for (let i = 0; i < L.length; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(Q[i]));
    const k = 0.84 / pk, I = new Int16Array(L.length * 2); for (let i = 0; i < L.length; i++) { I[2 * i] = L[i] * k * 32767; I[2 * i + 1] = Q[i] * k * 32767; }
    window.__pcm = new Uint8Array(I.buffer); return { pk, n: window.__pcm.length };
  }, [url, f, gain]);
  const fd = fs.openSync(out + '/t.raw', 'w');
  for (let i = 0; i < peak.n; i += 6e6) fs.writeSync(fd, Buffer.from(await p.evaluate(i => { const a = window.__pcm.subarray(i, i + 6e6); let s = ''; for (let j = 0; j < a.length; j += 32768) s += String.fromCharCode.apply(null, a.subarray(j, j + 32768)); return btoa(s); }, i), 'base64'));
  fs.closeSync(fd); const name = 'm-' + f.slice(2) + '.mp3';
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', out + '/t.raw', '-b:a', '112k', out + '/' + name]);
  K[k] = +(0.84 / peak.pk).toFixed(3); console.log(k, peak.pk.toFixed(4), name);
}
fs.unlinkSync(out + '/t.raw'); console.log('BAKED = ' + JSON.stringify(K)); await b.close(); process.exit(0);
