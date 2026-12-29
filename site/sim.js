// Everything the page computes: the light link, the envelope detector and the PCM chain.
// The detector and the PCM chain follow the MATLAB code in am/ and pcm/. The link follows the circuit in the report.

const TAU = 2 * Math.PI, { exp, cos, sin, max, min, abs, log, log10, round, floor, sign, sqrt } = Math;

/** Amplitude of one frequency in a record that holds a whole number of its periods. */
export function amplitude(y, f, T) {
  let re = 0, im = 0;
  const w = TAU * f * T / y.length, cw = cos(w), sw = sin(w);
  let c = 1, s = 0;
  for (let i = 0; i < y.length; i++) { re += y[i] * c; im += y[i] * s; const q = c * cw - s * sw; s = c * sw + s * cw; c = q; }
  return 2 * Math.hypot(re, im) / y.length;
}
const db = v => 20 * log10(v);

// ---------- the detector on the receiver board: 1N4148, then R20 C13, then R21 C14 (hw_detector.m)

const IS = 4.352e-9, NVT = 1.906 * 0.02585;
function detector(dt, R1, C1, R2, C2) {
  const c1 = C1 / dt, c2 = C2 / dt, g1 = 1 / R1, g2 = 1 / R2, a = g2 / (c2 + g2), b = c2 / (c2 + g2);
  const o = { v1: 0, v2: 0, step(v) {
    let x = o.v1;
    for (let k = 0; k < 50; k++) {
      const e = exp((v - x) / NVT);
      const F = c1 * (x - o.v1) + g1 * x + g2 * (x - (b * o.v2 + a * x)) - IS * (e - 1), dF = c1 + g1 + g2 * (1 - a) + IS * e / NVT;
      const dx = max(-0.1, min(0.1, -F / dF));
      x += dx; if (abs(dx) < 1e-9) break;
    }
    o.v1 = x; o.v2 = b * o.v2 + a * x;
  } };
  return o;
}

// ---------- the whole link, from the Arduino pin to J8, the input of the volume control

export const VR3 = 2600;                                   // gain setting that puts 1.9 V at TP6, as in the report

/**
 * One 10 ms record of every test point.
 * am: jumpers on AM or on baseband. d: distance in metres. vr3: gain trimmer in ohms. lamp: room light on or off.
 * send: "tone" is the 1 kHz test signal, "carrier" is the 100 kHz carrier without a message.
 */
export function link({ am = true, d = 0.3, vr3 = VR3, lamp = true, send = "tone", dt = 1e-7 } = {}) {
  const T = 0.01, N = round(T / dt), S = round(0.003 / dt), F = () => new Float32Array(N);
  const o = { T, dt, sent: F(), tp3: F(), ipd: F(), tp4: F(), tp5: F(), tp7: F(), tp6: F(), j8: F() };
  const low = f => 1 - exp(-TAU * f * dt);
  // transmitter: 1 k, C4 470 n, R6 68 k, R8 10 k, and the bias from R7 47 k and VR2 10 k with C5 100 n
  const Vb = 1.5, x = Vb / 12 * 57e3, Rb = x * (57e3 - x) / 57e3, duty = send === "carrier" || !am ? 0.5 : 0.25;
  let vc = 5 * duty - Vb, vw = Vb, e = Vb;
  const kDriver = low(3e6), optical = 32e-6 * (0.3 / d) ** 2;
  // receiver: R13 47 k with C8 10 p, then two high-pass stages of the NE5532
  const kTia = low(1 / (TAU * 47e3 * 10e-12)), kHigh = exp(-dt / (1e4 * 1e-8)), kZero = 1 - exp(-dt / (1e3 * 1e-8));
  const stage = Rf => ({ Rf, k: low(10e6 / (1 + Rf / 1e3)), hp: 0, px: null, vC: 0, y: 0, step(u) {
    this.hp = kHigh * (this.hp + u - (this.px ?? u)); this.px = u; this.vC += kZero * (this.hp - this.vC);
    this.y += this.k * (this.hp + (this.hp - this.vC) / 1e3 * this.Rf - this.y); return this.y;
  } });
  const s1 = stage(10e3), s2 = stage(1e3 + vr3), det = detector(dt, 10e3, 4.7e-9, 47e3, 680e-12);
  let tia = null;
  for (let k = -S; k < N; k++) {
    const t = k * dt, on = floor(t * 2e3 + 1e-6) % 2 === 0, half = ((floor(t * 2e5 + 1e-6) % 2) + 2) % 2 === 0;
    const v = 5 * (send === "carrier" ? half : am ? half && on : on);
    const i = (v - vc - vw) / 79e3;
    vc += dt / 470e-9 * i; vw += dt / 100e-9 * (i - (vw - Vb) / Rb); e += kDriver * (vw + 10e3 * i - e);
    const ipd = optical * e / 10 + (lamp ? 15e-6 + 1.5e-6 * sin(TAU * 100 * t) : 0), want = -47e3 * ipd;
    tia = tia === null ? want : tia + kTia * (max(-7.5, want) - tia);
    const u = max(-7.5, min(10.5, s2.step(s1.step(tia))));
    det.step(u);
    if (k >= 0) { o.sent[k] = v; o.tp3[k] = e; o.ipd[k] = ipd; o.tp4[k] = tia; o.tp5[k] = u; o.tp7[k] = det.v1; o.tp6[k] = det.v2; }
  }
  // C15 470 n into the 10 k volume control, in its periodic steady state
  const src = am ? o.tp6 : o.tp4, a = exp(-dt / (1e4 * 470e-9)); let w = 0;
  for (let i = 0; i < N; i++) w = a * w + src[i] - src[i ? i - 1 : N - 1];
  w /= 1 - a ** N;
  for (let i = 0; i < N; i++) o.j8[i] = w = a * w + src[i] - src[i ? i - 1 : N - 1];
  o.tone = amplitude(o.j8, 1000, T); o.hum = amplitude(o.j8, 100, T); o.ratio = db(o.tone / max(o.hum, 1e-9));
  let lo = Infinity, hi = -Infinity; for (const q of o.tp5) { if (q < lo) lo = q; if (q > hi) hi = q; }
  o.clipped = am && (lo <= -7.49 || hi >= 10.49);
  return o;
}

// ---------- the envelope detector with an ideal diode (env_detector.m, tone_thd.m)

const FS = 4e6, FC = 1e5, FM = 1e3;
const carrier = Float64Array.from({ length: FS / FC }, (_, i) => cos(TAU * i * FC / FS)), message = Float64Array.from({ length: FS / FM }, (_, i) => cos(TAU * i * FM / FS));

function toneAndThd(y, T, fm = FM) {
  const A = Array.from({ length: 9 }, (_, i) => amplitude(y, (i + 1) * fm, T));
  return { tone: A[0], thd: 100 * sqrt(A.slice(1).reduce((s, v) => s + v * v, 0)) / A[0] };
}
// peak to peak of what is above 20 kHz, over one message period of a periodic signal
function ripple(p, fm, fs) {
  const n = p.length, rest = Float64Array.from(p);
  for (let k = 0; k <= 20e3 / fm; k++) {
    let re = 0, im = 0; for (let i = 0; i < n; i++) { const w = TAU * k * i / n; re += p[i] * cos(w); im += p[i] * sin(w); }
    const g = (k ? 2 : 1) / n; for (let i = 0; i < n; i++) { const w = TAU * k * i / n; rest[i] -= g * (re * cos(w) + im * sin(w)); }
  }
  let lo = Infinity, hi = -Infinity; for (const q of rest) { if (q < lo) lo = q; if (q > hi) hi = q; }
  return hi - lo;
}
/** AM with a 1 kHz tone into a diode, a capacitor and a resistor. mu: modulation index. tau: R times C in seconds. */
export function envelope(mu, tau, Ac = 3) {
  const N = 0.02 * FS, P = FS / FM, s = new Float64Array(N), v = new Float64Array(N), a = exp(-1 / (FS * tau));
  for (let k = 0; k < N; k++) s[k] = Ac * (1 + mu * message[k % P]) * carrier[k % carrier.length];
  v[0] = max(s[0], 0);
  for (let k = 1; k < N; k++) v[k] = max(s[k], a * v[k - 1]);
  return { s: s.subarray(N - 2 * P), v: v.subarray(N - 2 * P), dt: 1 / FS, ...toneAndThd(v, 0.02), ripple: ripple(v.subarray(N / 2, N / 2 + P), FM, FS) };
}
/** Largest RC that still follows the envelope of a tone. */
export const largestRC = mu => (mu > 0 && mu < 1 ? sqrt(1 - mu * mu) / (mu * TAU * FM) : 0);

/** The same signal through the parts on the receiver board: a real diode, then a low-pass filter. */
export function boardDetector(mu, C1, Ac = 3) {
  const fs = 20e6, N = 0.004 * fs, P = fs / FM, det = detector(1 / fs, 10e3, C1, 47e3, 680e-12), v2 = new Float64Array(2 * P);
  for (let k = 1; k < N; k++) { det.step(Ac * (1 + mu * cos(TAU * FM * k / fs)) * cos(TAU * FC * k / fs)); if (k >= N - 2 * P) v2[k - N + 2 * P] = det.v2; }
  return { ...toneAndThd(v2, 0.002), ripple: ripple(v2.subarray(P), FM, fs) };
}

// ---------- PCM (pcm/*.m)

export const levels = (L, mp, mu) => Array.from({ length: L }, (_, k) => { const v = -mp + (k + 0.5) * 2 * mp / L; return mu > 0 ? sign(v) * mp / mu * ((1 + mu) ** (abs(v) / mp) - 1) : v; });

/** m(t) = 5 cos(2 pi 10 t) for one second: sampled, quantized, coded, decoded and filtered. */
export function pcm({ fs, L, mu = 0, code = "unipolar", fm = 10, mp = 5 }) {
  const m = t => mp * cos(TAU * fm * t), D = 2 * mp / L, n = max(1, Math.ceil(Math.log2(L))), v = levels(L, mp, mu);
  const xs = Array.from({ length: fs }, (_, k) => m(k / fs));
  const idx = xs.map(x => { const y = mu > 0 ? mp * sign(x) * log(1 + mu * min(abs(x), mp) / mp) / log(1 + mu) : x; return min(max(floor((y + mp) / D + 1e-9), 0), L - 1); });
  const bits = idx.flatMap(i => Array.from({ length: n }, (_, k) => (i >> (n - 1 - k)) & 1));
  const wave = bits.flatMap(b => (code === "manchester" ? (b ? [1, -1] : [-1, 1]) : code === "polar" ? [2 * b - 1, 2 * b - 1] : [b, b]));   // two halves of each bit
  const back = bits.map((_, k) => { const a = wave[2 * k], b = wave[2 * k + 1]; return code === "manchester" ? +(a - b > 0) : +((a + b) / 2 > (code === "polar" ? 0 : 0.5)); });
  const xq = xs.map((_, k) => v[min(L - 1, back.slice(k * n, k * n + n).reduce((s, b) => 2 * s + b, 0))]);
  // ideal low-pass filter at fs/2 on the decoded samples
  const X = Array.from({ length: floor(fs / 2) + 1 }, (_, k) => { let re = 0, im = 0; xq.forEach((x, i) => { re += x * cos(TAU * k * i / fs); im -= x * sin(TAU * k * i / fs); }); const g = (k === 0 || 2 * k === fs ? 1 : 2) / fs; return [g * re, g * im]; });
  const y = t => X.reduce((s, [re, im], k) => s + re * cos(TAU * k * t) - (2 * k === fs ? 0 : im * sin(TAU * k * t)), 0);
  let Px = 0, Pe = 0; for (let i = 0; i < 2000; i++) { const t = i / 2000, a = m(t), b = y(t); Px += a * a; Pe += (b - a) ** 2; }
  const power = a => a.reduce((s, q) => s + q * q, 0);
  return { n, rate: n * fs, step: D, xs, xq, idx, bits, wave, y, m, levels: v, errors: bits.filter((b, k) => b !== back[k]).length, sqnr: 10 * log10(power(xs) / power(xs.map((x, k) => xq[k] - x))), snr: 10 * log10(Px / Pe), alias: 2 * fm > fs ? abs(fm - fs * round(fm / fs)) : 0 };
}
