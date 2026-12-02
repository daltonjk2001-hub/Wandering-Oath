import test from "node:test";
import { fixtures, runFixtureCase } from "../scripts/run-regression.mjs";

for (const fixture of fixtures) {
  test(`${fixture.test_id} — ${fixture.subsystem} (${fixture.mode})`, () => {
    const result = runFixtureCase(fixture);
    if (result.result !== "PASS") throw new Error(`Unexpected result for ${fixture.test_id}`);
  });
}
