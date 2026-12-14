import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { preloadedConnectionMaps } from "../app/connection-maps.ts";
import { parseLDR } from "../app/ldraw.ts";
import {
  expandCabledShortcuts,
  spikeMotorFor,
  spikeMotorSpeed,
} from "../app/spike-prime.ts";

const readJSON = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));

test("splits a motor into body and drive hub and drops its cable", () => {
  // Turned so that the motor's own -Y (the output side) points along +X.
  const { rows, cables } = expandCabledShortcuts(
    parseLDR("1 322 100 0 0 0 -1 0 1 0 0 0 0 1 54696p01c01.dat"),
  );
  assert.equal(cables, 1);
  assert.deepEqual(
    rows.map(({ part, position }) => [part, position]),
    [
      ["u9364c01", [100, 0, 0]],
      ["u9363p01", [150, 0, 0]],
    ],
  );
});

test("keeps a sensor's body in place and leaves other parts alone", () => {
  const { rows, cables } = expandCabledShortcuts(
    parseLDR(
      "1 15 0 0 0 1 0 0 0 1 0 0 0 1 37308c01.dat\n1 0 0 0 0 1 0 0 0 1 0 0 0 1 32523.dat",
    ),
  );
  assert.equal(cables, 1);
  assert.deepEqual(rows[0].position, [0, 0, -49]);
  assert.deepEqual(
    rows.map((row) => row.part),
    ["37308", "32523"],
  );
});

test("only a SPIKE motor body with its drive hub is a motor", () => {
  const medium = spikeMotorFor({ part: "u9364c01" }, { part: "u9363p01" }),
    large = spikeMotorFor({ part: "U9367c01" }, { part: "u9363", modelPart: "u9363p01" });
  assert.equal(medium.name, "Medium Angular Motor");
  assert.equal(large.name, "Large Angular Motor");
  assert.ok(Math.abs((medium.speed * 60) / (2 * Math.PI) - 135) < 1e-9);
  assert.ok(Math.abs(large.force / medium.force - 8 / 3.5) < 0.01);
  assert.equal(spikeMotorFor({ part: "u9364c01" }, { part: "6558" }), undefined);
  assert.equal(spikeMotorFor({ part: "32523" }, { part: "u9363p01" }), undefined);
});

test("wheels on both sides of a robot roll the same way", () => {
  const motor = spikeMotorFor({ part: "u9364c01" }, { part: "u9363p01" });
  // A wheel turning at w about X moves its robot along Z with the sign of w.
  const left = spikeMotorSpeed(motor, { x: -1 }) * -1,
    right = spikeMotorSpeed(motor, { x: 1 }) * 1;
  assert.equal(left, right);
  assert.ok(left < 0, "towards -Z, the front");
});

test("every SPIKE part is packaged with geometry and connectors", () => {
  const catalog = JSON.stringify(readJSON("../app/preloaded-catalog.json")),
    fileMap = readJSON("../public/ldraw/file-map.json");
  for (const part of [
    "u9364c01",
    "u9367c01",
    "u9363p01",
    "45601",
    "37308",
    "39367p01",
    "39370",
    "52629",
    "61332",
  ]) {
    const path = catalog.match(new RegExp(`[^"]*geometry/${part}-\\d+\\.json`))?.[0];
    assert.ok(path, `${part} is in the catalogue`);
    assert.ok(
      existsSync(
        new URL(`../public/catalog/geometry/${path.split("/").pop()}`, import.meta.url),
      ),
    );
    assert.ok(fileMap[`${part}.dat`], `${part} source is packaged`);
    assert.ok(preloadedConnectionMaps[part]?.length, `${part} has connectors`);
  }
});
