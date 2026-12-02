import test from "node:test";
import assert from "node:assert/strict";
import { parseAmount, priceAt, units } from "../src/amounts.js";

test("collateral operations preserve all six decimal places", () => {
  assert.equal(parseAmount("25.000001"), 25000001n);
  assert.equal(units(25000001n), "25.000001");
  assert.equal(units(1000000n), "1.00");
  for (const invalid of ["0", "-1", "1e2", "1.0000001", "9007199254740991", ""])
    assert.throws(() => parseAmount(invalid));
});

test("price readout formats Pyth precision without pretending comparisons use the display value", () => {
  assert.equal(priceAt(9999999999n, -8), "$99.99999999");
  assert.equal(priceAt(100000000n, -6), "$100.00");
});
