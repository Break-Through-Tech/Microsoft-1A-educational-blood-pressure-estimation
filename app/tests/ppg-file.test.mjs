import assert from "node:assert/strict";
import test from "node:test";
import { readPpgWindow } from "../web/ppg-file.js";

test("reads the first 30 seconds from the PPG column and keeps the signal scale", () => {
  const rows = Array.from({ length: 751 }, (_, i) => `"notes, here",${2 + i / 1000},0`);
  const window = readPpgWindow(`\uFEFFNote," PPG ",ABP\r\n${rows.join("\r\n")}`, 25);
  assert.equal(window.length, 750);
  assert.equal(window[0], 2);
  assert.equal(window.at(-1), 2.749);
});

test("rejects holes, malformed readings and ambiguous columns", () => {
  const rows = Array(750).fill("2.5");
  assert.equal(readPpgWindow(rows.join("\n"), 25).length, 750);
  rows[10] = "";
  assert.throws(() => readPpgWindow(rows.join("\n"), 25), /Row 11/);
  rows[10] = "NaN";
  assert.throws(() => readPpgWindow(rows.join("\n"), 25), /Row 11/);
  assert.throws(() => readPpgWindow("1,2\n2,3", 25), /column named PPG/);
  assert.throws(() => readPpgWindow("PPG\n1\n2", 25), /at least 750/);
  assert.throws(() => readPpgWindow("PPG\n1", 0), /sample rate/);
});
