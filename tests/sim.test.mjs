// Compare the web page's calculations with the numbers in the two reports.
// Run:  node tests/sim.test.mjs
import { link, envelope, boardDetector, largestRC, pcm } from "../site/sim.js";

const wrong = [];
let count = 0;
const near = (name, got, want, tol) => {
  count++;
  if (!(Math.abs(got - want) <= tol)) wrong.push(`${name}: got ${got}, the report has ${want}`);
};
const atLeast = (name, got, want) => {
  count++;
  if (!(got >= want)) wrong.push(`${name}: got ${got}, the report has more than ${want}`);
};

// PCM report: the four test cases, with bit rate, step, SQNR and output SNR
const cases = [
  [{ fs: 40, L: 8, code: "unipolar" }, 120, 1.25, 15.05, 15.63],
  [{ fs: 20, L: 32, code: "polar" }, 100, 0.3125, 30.10, 30.10],
  [{ fs: 20, L: 32, mu: 100, code: "manchester" }, 100, 0.3125, 17.35, 17.35],
  [{ fs: 15, L: 16, code: "unipolar" }, 60, 0.625, 21.07, -2.65],
];
cases.forEach(([c, rate, step, sqnr, snr], i) => {
  const r = pcm(c), name = `PCM case ${i + 1}`;
  near(`${name} bit rate`, r.rate, rate, 0);
  near(`${name} step`, r.step, step, 1e-9);
  near(`${name} bit errors`, r.errors, 0, 0);
  near(`${name} SQNR`, r.sqnr, sqnr, 0.005);
  near(`${name} output SNR`, r.snr, snr, 0.005);
});
near("PCM case 4 alias", pcm(cases[3][0]).alias, 5, 0);

// Li-Fi report, Tables 1 and 2: the detector with an ideal diode
for (const [mu, tone, thd] of [[0.5, 1.43, 0.01], [1, 2.79, 3.67], [1.5, 3.27, 25.67]]) {
  const r = envelope(mu, 100e-6);
  near(`tone at mu ${mu}`, r.tone, tone, 0.0051);
  near(`THD at mu ${mu}`, r.thd, thd, 0.0051);
}
for (const [tau, tone, thd, ripple] of [[10e-6, 1.07, 0.01, 2.46], [100e-6, 1.43, 0.01, 0.42], [1e-3, 0.91, 28.89, 0.12]]) {
  const r = envelope(0.5, tau);
  near(`tone at RC ${tau}`, r.tone, tone, 0.0051);
  near(`THD at RC ${tau}`, r.thd, thd, 0.0051);
  near(`ripple at RC ${tau}`, r.ripple, ripple, 0.0051);
}
near("largest RC at mu 0.5", largestRC(0.5) * 1e6, 276, 0.5);

// Li-Fi report, Table 5: the detector with the parts on the board
const table5 = {
  "10e-9": [[0.3, 0.832, 0.15, 12.0], [0.5, 1.384, 0.40, 14.5], [0.8, 2.138, 3.91, 18.3], [1, 2.495, 9.15, 21.0]],
  "4.7e-9": [[0.3, 0.796, 0.09, 23.3], [0.5, 1.325, 0.19, 27.6], [0.8, 2.097, 1.35, 34.2], [1, 2.488, 6.40, 38.7]],
};
for (const [C1, rows] of Object.entries(table5)) for (const [mu, tone, thd, ripple] of rows) {
  const r = boardDetector(mu, +C1), name = `board detector, C13 ${C1}, mu ${mu}`;
  near(`${name}, tone`, r.tone, tone, 0.0006);
  near(`${name}, THD`, r.thd, thd, 0.006);
  near(`${name}, ripple`, r.ripple * 1e3, ripple, 0.06);
}

// Li-Fi report, Table 7: the whole link in ngspice. This page uses a lighter model of the same circuit.
const bb = link({ am: false }), am = link({ am: true });
near("baseband tone at J8 [mV]", bb.tone * 1e3, 63, 0.5);
near("baseband hum at J8 [mV]", bb.hum * 1e3, 67, 0.5);
near("baseband tone against hum [dB]", bb.ratio, -0.5, 0.05);
near("AM tone at J8 [V]", am.tone, 1.11, 0.03);
near("highest voltage at TP6 [V]", Math.max(...am.tp6.filter((_, i) => i % 100 === 0)), 1.9, 0.03);
atLeast("AM tone against hum [dB]", am.ratio, 60);

if (wrong.length) throw new Error(wrong.join("\n"));
export const result = `${count} numbers match the reports`;
console.log(result);
