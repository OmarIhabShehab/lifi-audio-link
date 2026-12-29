// The page: the bench with its probe, the charts and the sound. All the calculations are in sim.js.
import { link, VR3, envelope, largestRC, pcm } from "./sim.js";

const $ = id => document.getElementById(id);
const press = (id, v) => { for (const b of $(id).children) b.setAttribute("aria-pressed", String(b.dataset.v === String(v))); };
const pick = (id, fn) => $(id).addEventListener("click", e => { if (e.target.dataset.v) fn(e.target.dataset.v); });
const fixed = (v, n) => v.toFixed(n).replace("-", "−");
const volts = v => (v >= 0.9995 ? `${v.toFixed(2)} V` : `${(v * 1e3).toFixed(v < 0.00995 ? 1 : 0)} mV`);

// ---------- charts

function ticks(lo, hi, want) {
  const raw = (hi - lo) / want, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find(m => m * p >= raw * 0.999) * p, out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toPrecision(6));
  return out;
}
function frame(w, h, title, [x0, x1], [y0, y1], xLabel, nx, ny) {
  const L = 46, R = 8, T = 26, B = h - (xLabel ? 40 : 24), X = v => L + (v - x0) / (x1 - x0) * (w - L - R), Y = v => B - (v - y0) / (y1 - y0) * (B - T);
  const svg = `<text class="title" x="0" y="13">${title}</text>` + ticks(y0, y1, ny).map(v => `<path class="grid" d="M${L} ${Y(v)}H${w - R}"/><text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${fixed(v, 6).replace(/\.?0+$/, "")}</text>`).join("")
    + ticks(x0, x1, nx).map(v => `<text x="${X(v)}" y="${B + 18}" text-anchor="middle">${v}</text>`).join("") + `<path class="axis" d="M${L} ${B}H${w - R}"/>` + (xLabel ? `<text x="${w - R}" y="${B + 36}" text-anchor="end">${xLabel}</text>` : "");
  return { X, Y, L, R, T, B, svg };
}
const poly = (X, Y, x, y) => x.map((v, i) => `${i ? "L" : "M"}${X(v).toFixed(1)} ${Y(y[i]).toFixed(1)}`).join("");
/** Highest and lowest value in every column, so that a fast carrier shows as a solid band, like on an oscilloscope. */
function columns(y, from, to, n) {
  const lo = [], hi = [];
  for (let c = 0; c < n; c++) {
    let a = Infinity, b = -Infinity;
    for (let i = Math.floor(from + (to - from) * c / n), e = Math.min(y.length - 1, Math.ceil(from + (to - from) * (c + 1) / n)); i <= e; i++) { if (y[i] < a) a = y[i]; if (y[i] > b) b = y[i]; }
    lo.push(a); hi.push(b);
  }
  return { lo, hi };
}
function hover(box, w, f, [x0, x1], text) {
  const svg = box.firstElementChild, cross = svg.querySelector(".cross"), tip = box.lastElementChild;
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), v = x0 + ((e.clientX - r.left) * w / r.width - f.L) / (w - f.L - f.R) * (x1 - x0);
    if (v < x0 || v > x1) return svg.onpointerleave();
    cross.setAttribute("d", `M${f.X(v)} ${f.T}V${f.B}`); cross.setAttribute("visibility", "visible"); tip.innerHTML = text(v); tip.hidden = false;
    const px = f.X(v) * r.width / w; tip.style.left = px > r.width / 2 ? "" : `${px + 12}px`; tip.style.right = px > r.width / 2 ? `${r.width - px + 12}px` : "";
  };
  svg.onpointerleave = () => { cross.setAttribute("visibility", "hidden"); tip.hidden = true; };
}
const wrap = (w, h, label, inner) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${inner}<path class="cross" visibility="hidden"/></svg><div class="tip" hidden></div>`;

/** One trace from the model. scale turns the sample into the unit shown; from and span are in seconds. */
function trace(box, y, { title, unit, scale, dt, from = 0, span, xUnit, xScale, range, h = 250 }) {
  const w = Math.max(260, box.clientWidth), n = Math.min(Math.round(w - 54), Math.round(span / dt)), to = span / dt, dense = columns(y, from / dt, from / dt + to, n);
  const x = Array.from({ length: n }, (_, i) => (i + 0.5) / n * span * xScale), xr = [0, span * xScale], f = frame(w, h, `${title} (${unit})`, xr, range, `time, ${xUnit}`, w > 420 ? 5 : 4, 5);
  const hi = dense.hi.map(v => v * scale), lo = dense.lo.map(v => v * scale);
  const shape = n >= to * 0.6 ? `<path class="line" d="${poly(f.X, f.Y, x, hi)}"/>` : `<path class="wave" d="${poly(f.X, f.Y, x, hi)}${poly(f.X, f.Y, [...x].reverse(), [...lo].reverse()).replace("M", "L")}Z"/>`;
  box.innerHTML = wrap(w, h, title, f.svg + shape);
  hover(box, w, f, xr, v => { const i = Math.min(n - 1, Math.floor(v / xr[1] * n)), d = Math.abs(range[1] - range[0]) > 50 ? 0 : 2, near = Math.abs(hi[i] - lo[i]) < (range[1] - range[0]) / 60; return `${v.toFixed(xUnit === "µs" ? 1 : 2)} ${xUnit}<br>${near ? fixed(hi[i], d) : `${fixed(lo[i], d)} to ${fixed(hi[i], d)}`} ${unit}`; });
}
function rangeOf(y, scale) {
  let a = Infinity, b = -Infinity; for (const v of y) { if (v < a) a = v; if (v > b) b = v; }
  a *= scale; b *= scale; const pad = Math.max((b - a) * 0.08, Math.abs(b) * 0.02, 1e-6), step = ticks(a - pad, b + pad, 5); const s = step[1] - step[0];
  return [Math.floor((a - pad) / s * 2) * s / 2, Math.ceil((b + pad) / s * 2) * s / 2];
}

// ---------- the link

// Positions are pixels in the two photos.
const TX = { src: "img/tx.webp", w: 792, h: 566, ox: 22, oy: 15, mm: 6.09 }, RX = { src: "img/rx.webp", w: 1324, h: 849, ox: 36, oy: 38, mm: 8.2 };
const POINTS = {
  sent: { on: TX, at: [488, 72], label: "JP1", unit: "V", scale: 1, name: "JP1, the signal from the Arduino", am: "A 100 kHz square wave, switched on and off 1000 times a second. That is the 1 kHz test tone on a carrier.", bb: "A plain 1 kHz square wave, without a carrier." },
  tp3: { on: TX, at: [584, 411], label: "TP3", under: true, unit: "mA", scale: 100, name: "TP3, the current in the LED", am: "The LED is always on, at 150 mA on average. Light cannot be negative, so the signal has to ride on a steady level.", bb: "The LED is always on, at 150 mA on average. Light cannot be negative, so the signal has to ride on a steady level." },
  ipd: { on: RX, at: [238, 100], label: "D1", unit: "µA", scale: 1e6, name: "D1, the current of the photodiode", am: "The signal is tiny here, and the slow wave of the lamp is as large as the signal.", bb: "The signal is tiny here, and the slow wave of the lamp is as large as the signal." },
  tp4: { on: RX, at: [411, 212], label: "TP4", under: true, unit: "V", scale: 1, name: "TP4, after the first amplifier", am: "The current becomes a voltage, upside down. The lamp is still in it.", bb: "The current becomes a voltage, upside down. The jumper takes the sound from here, with the lamp still in it." },
  tp5: { on: RX, at: [874, 214], label: "TP5", unit: "V", scale: 1, name: "TP5, after two filters with gain", am: "These stages pass 100 kHz and block 100 Hz. The lamp is gone and the signal is large.", bb: "These stages block slow signals, so only the edges of the tone are left. In this mode the jumper leaves this part out." },
  tp7: { on: RX, at: [1004, 236], label: "TP7", under: true, unit: "V", scale: 1, name: "TP7, after the diode", am: "The diode charges a capacitor on every peak. The voltage follows the outline of the carrier.", bb: "The jumper leaves this part out in this mode." },
  tp6: { on: RX, at: [1206, 323], label: "TP6", under: true, unit: "V", scale: 1, name: "TP6, after the low-pass filter", am: "The rest of the carrier is gone. This is the 1 kHz tone, always above zero.", bb: "The jumper leaves this part out in this mode." },
  j8: { on: RX, at: [702, 683], label: "J8", under: true, unit: "mV", scale: 1e3, name: "J8, the volume control", am: "This goes to the audio amplifier and the speaker. Only the tone is left.", bb: "This goes to the audio amplifier and the speaker. The tone sits on top of the hum of the lamp." },
};
const PATHS = {
  tx: [TX, [[488, 72], [478, 138], [548, 176], [576, 214], [545, 229], [440, 232], [412, 258], [480, 258], [552, 266], [650, 318], [766, 326]]],
  am: [RX, [[238, 100], [336, 188], [450, 238], [588, 216], [690, 134], [783, 160], [874, 214], [888, 257], [968, 290], [988, 412], [1088, 384], [1136, 284], [1206, 323], [1130, 470], [820, 496], [545, 530], [592, 585], [702, 683], [830, 640], [1088, 742], [1318, 640]]],
  bb: [RX, [[238, 100], [336, 188], [411, 212], [432, 400], [505, 530], [592, 585], [702, 683], [830, 640], [1088, 742], [1318, 640]]],
};
const l = { am: true, d: 0.3, vr3: VR3, lamp: true, at: "j8" };
let now, layout;

function place() {
  const W = $("bench").clientWidth, wide = W > 640, k = wide ? W / 1180 : W / 600, H = (wide ? 436 : 868) * k;
  layout = { W, H, k, wide, tx: wide ? { x: 14, y: 104, s: 3.04 } : { x: 14, y: 32, s: 3.44 }, rx: wide ? { x: 652, y: 72, s: 3.04 } : { x: 14, y: 458, s: 3.44 }, led: wide ? [506, 244] : [532, 278], lamp: wide ? [572, 0] : [330, 386] };
  $("bench").style.height = `${H}px`;
}
const where = (b, [x, y]) => { const q = b === TX ? layout.tx : layout.rx, s = q.s / b.mm; return [q.x + (x - b.ox) * s, q.y + (y - b.oy) * s]; };
function smooth(p) {
  let d = `M${p[0].map(v => v.toFixed(1)).join(" ")}`;
  for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c; d += `C${[b[0] + (c[0] - a[0]) / 7, b[1] + (c[1] - a[1]) / 7, c[0] - (e[0] - b[0]) / 7, c[1] - (e[1] - b[1]) / 7, ...c].map(v => v.toFixed(1)).join(" ")}`; }
  return d;
}
function drawBench() {
  place();
  const { W, H, k, wide, tx, rx, led, lamp } = layout, box = (x, y, w, h) => `left:${x * k}px;top:${y * k}px;width:${w * k}px;height:${h * k}px`;
  const board = (b, q, alt) => `<img class="board" src="${b.src}" alt="${alt}" style="${box(q.x, q.y, b.w * q.s / b.mm, b.h * q.s / b.mm)}">`;
  const d1 = where(RX, [238, 100]), j4 = [where(TX, [770, 325]), where(TX, [770, 358])], ls = 78, lx = led[0], ly = led[1], bulb = [lamp[0], lamp[1] + 62];
  const along = ([x, y], [u, v], r, side) => { const a = Math.atan2(v - y, u - x) + Math.PI / 2; return [x + Math.cos(a) * r * side, y + Math.sin(a) * r * side].map(n => n.toFixed(1)).join(" "); };
  $("bench").innerHTML = `<svg viewBox="0 0 ${W / k} ${H / k}" aria-hidden="true"><defs><radialGradient id="g-lamp"><stop offset="0" stop-color="#ffe9b8" stop-opacity=".85"/><stop offset=".25" stop-color="#ffe2a0" stop-opacity=".32"/><stop offset="1" stop-color="#ffe2a0" stop-opacity="0"/></radialGradient><linearGradient id="g-beam" gradientUnits="userSpaceOnUse" x1="${lx}" y1="${ly}" x2="${d1[0]}" y2="${d1[1]}"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff3cf" stop-opacity=".22"/></linearGradient></defs>
    <circle id="lampglow" cx="${bulb[0]}" cy="${bulb[1]}" r="${wide ? 250 : 190}" fill="url(#g-lamp)"/>
    <path class="wire" stroke="#c0392b" d="M${j4[0].join(" ")}C${j4[0][0] + 40} ${j4[0][1] - 26} ${lx - 60} ${ly - 30} ${lx + 26} ${ly - 14}"/><path class="wire" stroke="#101214" d="M${j4[1].join(" ")}C${j4[1][0] + 40} ${j4[1][1] + 26} ${lx - 70} ${ly + 40} ${lx - 26} ${ly + 8}"/></svg>`
    + board(TX, tx, "Photo of the transmitter board") + board(RX, rx, "Photo of the receiver board")
    + `<img src="img/lamp.webp" alt="" style="${box(lamp[0] - 26, lamp[1] + (wide ? -8 : 6), 52, 88)};transform:rotate(180deg)"><img src="img/led.webp" alt="" style="${box(lx - ls / 2, ly - ls * 0.58, ls, ls * 1.16)}">
    <svg viewBox="0 0 ${W / k} ${H / k}" aria-hidden="true"><path id="beam" fill="url(#g-beam)" d="M${along([lx + 4, ly], d1, 13, -1)}L${along(d1, led, -30, -1)}L${along(d1, led, -30, 1)}L${along([lx + 4, ly], d1, 13, 1)}Z" style="mix-blend-mode:screen"/>
    <path class="path" d="${smooth(PATHS.tx[1].map(p => where(TX, p)))}"/><path class="path" id="rxpath"/></svg>`
    + `<span class="cap" style="left:${(tx.x + (wide ? 200 : 84)) * k}px;top:${(wide ? tx.y - 26 : tx.y + 336) * k}px">Transmitter</span><span class="cap" style="left:${(rx.x + 270) * k}px;top:${(wide ? rx.y - 26 : rx.y + 362) * k}px">Receiver</span><span class="cap" id="gap" style="left:${(wide ? 578 : 452) * k}px;top:${(wide ? 300 : 392) * k}px"></span>`
    + Object.entries(POINTS).map(([id, p]) => { const [x, y] = where(p.on, p.at); return `<button type="button" class="probe${p.under ? " under" : ""}" data-at="${id}" style="left:${x * k}px;top:${y * k}px" aria-label="Probe on ${p.name}"><span>${p.label}</span></button>`; }).join("");
}
$("bench").addEventListener("click", e => { const b = e.target.closest("[data-at]"); if (b) { l.at = b.dataset.at; showPoint(); } });

const NGSPICE = { am: ["1.11 V", "0.1 mV", "more than 60 dB"], bb: ["63 mV", "67 mV", "−0.5 dB"] };
function showPoint() {
  const p = POINTS[l.at], y = now[l.at], range = l.at === "j8" ? (() => { const m = Math.max(...rangeOf(y, p.scale).map(Math.abs)); return [-m, m]; })() : rangeOf(y, p.scale);
  for (const b of $("bench").querySelectorAll(".probe")) b.setAttribute("aria-pressed", String(b.dataset.at === l.at));
  $("l-name").textContent = p.name; $("l-what").textContent = l.am ? p.am : p.bb;
  trace($("l-long"), y, { title: "10 milliseconds", unit: p.unit, scale: p.scale, dt: now.dt, span: 0.01, xUnit: "ms", xScale: 1e3, range });
  trace($("l-zoom"), y, { title: "Close up", unit: p.unit, scale: p.scale, dt: now.dt, from: 477e-6, span: 50e-6, xUnit: "µs", xScale: 1e6, range });
}
function drawLink() {
  now = link(l);
  press("l-mode", l.am ? "am" : "bb");
  $("l-d").value = l.d * 100; $("l-d-o").textContent = `${Math.round(l.d * 100)} cm`; $("l-vr").value = Math.sqrt(l.vr3 / 50e3); $("l-vr-o").textContent = `${(l.vr3 / 1e3).toFixed(1)} kΩ`; $("l-lamp").checked = l.lamp;
  $("rxpath").setAttribute("d", smooth(PATHS[l.am ? "am" : "bb"][1].map(p => where(RX, p))));
  $("gap").textContent = `${Math.round(l.d * 100)} cm of light`; $("beam").style.opacity = Math.min(1, 0.35 + 0.2 / l.d); $("lampglow").style.opacity = l.lamp ? 1 : 0;
  const own = Math.abs(l.d - 0.3) < 1e-9 && l.lamp && (!l.am || Math.abs(l.vr3 - VR3) < 1);
  const row = (name, c) => `<tr><th>${name}</th>${c.map(v => `<td>${v}</td>`).join("")}</tr>`;
  $("l-table").innerHTML = row("This model", [volts(now.tone), now.hum < 5e-5 ? "under 0.1 mV" : volts(now.hum), now.hum < 5e-5 ? "over 60 dB" : `${fixed(now.ratio, 1)} dB`]) + (own ? row("ngspice, in the report", NGSPICE[l.am ? "am" : "bb"]) : "");
  $("l-note").textContent = now.clipped ? "The amplifier is clipping. Turn VR3 down." : l.am && now.tone < 0.02 ? "The signal is too small to open the diode. Turn VR3 up or move closer." : "Both are simulations, with the light level assumed in the report for 30 cm. The boards were tested and work, but the test values are not in the report.";
  showPoint(); if (playing) play();
}
pick("l-mode", v => { l.am = v === "am"; drawLink(); });
$("l-d").oninput = e => { l.d = e.target.value / 100; drawLink(); };
$("l-vr").oninput = e => { l.vr3 = 50e3 * e.target.value ** 2; drawLink(); };
$("l-lamp").onchange = e => { l.lamp = e.target.checked; drawLink(); };

// The sound at J8. Both modes play at the same loudness, as if the volume was turned up to match.
let audio, playing;
function play() {
  const rate = 48000, n = rate * now.T, step = now.j8.length / n, buffer = audio.createBuffer(1, n, rate), out = buffer.getChannelData(0); let top = 1e-3;
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let q = Math.floor(i * step); q < (i + 1) * step; q++) { s += now.j8[q]; c++; } out[i] = s / c; top = Math.max(top, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] *= 0.22 / top;
  const node = audio.createBufferSource(), gain = audio.createGain(), t = audio.currentTime; node.buffer = buffer; node.loop = true;
  gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(1, t + 0.04); node.connect(gain).connect(audio.destination); node.start();
  if (playing?.node) hush(); playing = { node, gain };
}
function hush() { const t = audio.currentTime; playing.gain.gain.cancelScheduledValues(t); playing.gain.gain.setValueAtTime(playing.gain.gain.value, t); playing.gain.gain.linearRampToValueAtTime(0, t + 0.04); playing.node.stop(t + 0.05); }
$("l-play").onclick = async () => {
  if (playing) { hush(); playing = null; } else { audio ??= new AudioContext(); await audio.resume(); play(); }
  $("l-play").lastElementChild.textContent = playing ? "Stop" : "Listen"; $("l-play").setAttribute("aria-pressed", String(!!playing));
};
document.addEventListener("visibilitychange", () => { if (document.hidden && playing) $("l-play").click(); });

// ---------- the detector

const d = { mu: 0.5, rc: 47 };
function drawDetector() {
  const r = envelope(d.mu, d.rc * 1e-6), limit = largestRC(d.mu) * 1e6, box = $("d-chart"), w = Math.max(280, box.clientWidth), h = 300, n = Math.round(w - 54), top = Math.ceil(3 * (1 + d.mu) + 0.2);
  const f = frame(w, h, "Voltage (V)", [0, 2], [Math.min(0, Math.floor(3 * (1 - d.mu))), top], "time, ms", 4, 5), x = Array.from({ length: n }, (_, i) => (i + 0.5) / n * 2), s = columns(r.s, 0, r.s.length, n), v = columns(r.v, 0, r.v.length, n);
  const area = (hi, lo) => poly(f.X, f.Y, x, hi) + poly(f.X, f.Y, [...x].reverse(), [...lo].reverse()).replace("M", "L") + "Z", low = Math.min(0, Math.floor(3 * (1 - d.mu))), e = x.map(t => 3 * (1 + d.mu * Math.cos(2 * Math.PI * t)));
  box.innerHTML = wrap(w, h, "The signal and the output of the detector", f.svg + `<path class="faint" d="${area(s.hi, s.lo.map(q => Math.max(low, q)))}"/><path class="env" d="${poly(f.X, f.Y, x, e)}"/><path class="wave" d="${area(v.hi, v.lo)}"/>`);
  hover(box, w, f, [0, 2], t => { const i = Math.min(n - 1, Math.floor(t / 2 * n)); return `${t.toFixed(2)} ms<br>envelope ${fixed(e[i], 2)} V<br>output ${fixed(v.lo[i], 2)} to ${fixed(v.hi[i], 2)} V`; });
  const follows = d.mu < 1 && d.rc <= limit, row = (a, b, c = "") => `<tr><th>${a}</th><td>${b}</td><td>${c}</td></tr>`;
  $("d-table").innerHTML = row("1 kHz tone out", `${r.tone.toFixed(2)} V`, `the message is ${(3 * d.mu).toFixed(2)} V`) + row("Distortion", `${r.thd.toFixed(2)}%`, r.thd < 1 ? `<span class="ok">✓ clean</span>` : `<span class="no">✗ audible</span>`)
    + row("Leftover carrier", `${r.ripple.toFixed(2)} V peak to peak`, "the next filter removes it") + row("Largest RC that keeps up", d.mu < 1 ? `${limit.toFixed(0)} µs` : "none", d.mu >= 1 ? `<span class="no">✗ the envelope touches zero</span>` : follows ? `<span class="ok">✓ ${d.rc.toFixed(0)} µs is below it</span>` : `<span class="no">✗ ${d.rc.toFixed(0)} µs is above it</span>`);
  $("d-rc").value = Math.log10(d.rc); $("d-rc-o").textContent = d.rc < 1000 ? `${d.rc.toFixed(0)} µs` : `${(d.rc / 1000).toFixed(2)} ms`; $("d-mu").value = d.mu; $("d-mu-o").textContent = d.mu.toFixed(2);
  press("d-preset", [47, 10, 1000].find(v => Math.abs(v / d.rc - 1) < 0.003 && d.mu === 0.5) ?? "");
}
pick("d-preset", v => { d.rc = +v; d.mu = 0.5; drawDetector(); });
$("d-rc").oninput = e => { d.rc = 10 ** e.target.value; drawDetector(); };
$("d-mu").oninput = e => { d.mu = +e.target.value; drawDetector(); };

// ---------- PCM

const cases = [{ fs: 40, n: 3, mu: 0, code: "unipolar" }, { fs: 20, n: 5, mu: 0, code: "polar" }, { fs: 20, n: 5, mu: 100, code: "manchester" }, { fs: 15, n: 4, mu: 0, code: "unipolar" }];
let q = { ...cases[0] };
function drawPcm() {
  const r = pcm({ ...q, L: 2 ** q.n }), box = $("p-chart"), w = Math.max(280, box.clientWidth), h = 290, end = 0.4, f = frame(w, h, "Voltage (V)", [0, end], [-6, 6], "time, s", 4, 5);
  const x = Array.from({ length: 401 }, (_, i) => i / 400 * end), out = x.map(r.y), k = r.xs.map((_, i) => i).filter(i => i / q.fs <= end + 1e-9);
  box.innerHTML = wrap(w, h, "The tone, its rounded samples and the tone that comes out", f.svg + (q.n < 6 ? r.levels.map(v => `<path class="level" d="M${f.L} ${f.Y(v).toFixed(1)}H${w - f.R}"/>`).join("") : "")
    + `<path class="msg" d="${poly(f.X, f.Y, x, x.map(r.m))}"/><path class="line" d="${poly(f.X, f.Y, x, out)}"/>` + k.map(i => `<path class="stem" d="M${f.X(i / q.fs)} ${f.Y(0)}V${f.Y(r.xq[i])}"/><circle class="dotB" cx="${f.X(i / q.fs)}" cy="${f.Y(r.xq[i])}" r="4.5"/>`).join(""));
  hover(box, w, f, [0, end], t => `${t.toFixed(3)} s<br>sent ${fixed(r.m(t), 2)} V<br>received ${fixed(r.y(t), 2)} V`);

  const b = $("p-bits"), words = Math.max(1, Math.floor((w > 520 ? 20 : 10) / q.n)), count = words * q.n, bh = 118, low = q.code === "unipolar" ? 0 : -1, L = 46, X = i => L + i / count * (w - L - 8), Y = v => 104 - (v - low) / (1 - low) * 48;
  let path = ""; for (let i = 0; i < 2 * count; i++) path += `${i ? "L" : "M"}${X(i / 2).toFixed(1)} ${Y(r.wave[i])}L${X((i + 1) / 2).toFixed(1)} ${Y(r.wave[i])}`;
  b.innerHTML = `<svg viewBox="0 0 ${w} ${bh}" role="img" aria-label="The first ${words} samples as bits"><text class="title" x="0" y="13">The first ${words > 1 ? `${words} samples` : "sample"} as bits</text>` + Array.from({ length: words + 1 }, (_, i) => `<path class="word" d="M${X(i * q.n)} 26V110"/>`).join("") + r.bits.slice(0, count).map((v, i) => `<text x="${X(i + 0.5)}" y="42" text-anchor="middle">${v}</text>`).join("") + `<path class="line" d="${path}"/></svg>`;

  const row = (a, v, c = "") => `<tr><th>${a}</th><td>${v}</td><td>${c}</td></tr>`;
  $("p-table").innerHTML = row("Bit rate", `${r.rate} bit/s`, `${q.fs} samples × ${q.n} bits`) + row("Signal to rounding noise", `${fixed(r.sqnr, 1)} dB`, "at the samples") + row("Signal to noise at the output", `${fixed(r.snr, 1)} dB`, r.alias ? `<span class="no">✗ wrong tone</span>` : "");
  $("p-note").textContent = r.alias ? `At ${q.fs} samples per second a 10 Hz tone looks like ${r.alias} Hz, so ${r.alias} Hz comes out. The bits are all correct. The mistake happened before them.` : q.fs === 20 ? "20 samples per second is exactly twice the frequency of the tone. It works here only because the samples land on the peaks." : "Each extra bit adds about 6 dB.";
  $("p-fs").value = q.fs; $("p-fs-o").textContent = q.fs; $("p-n").value = q.n; $("p-n-o").textContent = `${q.n}, so ${2 ** q.n} levels`; $("p-mu").checked = q.mu > 0; press("p-code", q.code);
  press("p-preset", cases.findIndex(c => Object.keys(c).every(i => c[i] === q[i])));
}
pick("p-preset", v => { q = { ...cases[v] }; drawPcm(); });
pick("p-code", v => { q.code = v; drawPcm(); });
$("p-fs").oninput = e => { q.fs = +e.target.value; drawPcm(); };
$("p-n").oninput = e => { q.n = +e.target.value; drawPcm(); };
$("p-mu").onchange = e => { q.mu = e.target.checked ? 100 : 0; drawPcm(); };

const all = () => { drawBench(); drawLink(); drawDetector(); drawPcm(); };
all();
let width = innerWidth;
addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; all(); } });
