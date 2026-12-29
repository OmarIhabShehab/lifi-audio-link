// Write one 10 ms period of the signal at J8, with and without the carrier, to tools/link.csv.
// Run:  node tools/link_data.mjs     then     python tools/make_figures.py
import { writeFileSync } from "node:fs";
import { link } from "../site/sim.js";

const am = link({ am: true }).j8, bb = link({ am: false }).j8;
const rows = ["ms,with_carrier_V,without_carrier_V"];
for (let i = 0; i < am.length; i += 100) rows.push([(i * 1e-4).toFixed(2), am[i].toFixed(4), bb[i].toFixed(5)].join());
writeFileSync(new URL("link.csv", import.meta.url), rows.join("\n") + "\n");
