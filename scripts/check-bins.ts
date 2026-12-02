// Usage: npm run check:bins -- path/to/Rx_Analytics.xlsx
// Lists every BIN in the export with its payer names, so the pharmacy can confirm its in-house BIN(s).
import { readFileSync } from "node:fs";
import { CONFIG } from "../src/config";
import { binReview, parseRxWorkbook } from "../src/lib/parsers";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run check:bins -- path/to/Rx_Analytics.xlsx");
  process.exit(1);
}
const buf = readFileSync(file);
const { rows } = parseRxWorkbook(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), CONFIG.locations[0]);
console.log(`Confirmed in-house BIN(s) (VITE_IN_HOUSE_BINS): ${CONFIG.inHouseBins.join(", ") || "(none)"}`);
console.log(`Parsed ${rows.length} Rx rows (compounds excluded below)\n`);
for (const r of binReview(rows)) {
  console.log(`${r.inHouse ? "IN-HOUSE " : "         "} BIN ${r.bin.padEnd(8)} ${String(r.count).padStart(6)} Rx  ${r.names}${r.types ? `  [${r.types}]` : ""}`);
}
console.log("\nWhich of these BINs are your in-house accounts? List them in VITE_IN_HOUSE_BINS (comma-separated).");
