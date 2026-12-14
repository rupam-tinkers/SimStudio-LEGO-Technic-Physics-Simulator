import assert from "node:assert/strict";
import test from "node:test";
import {
  LDRAW,
  LEGACY_LDRAW,
  createLDrawLibrary,
  ldrawCandidates,
  ldrawKey,
} from "../app/ldraw-library.ts";

const libraryOf = (files, requests = []) =>
  createLDrawLibrary("/ldraw/", async (url) => {
    requests.push(url);
    return files[url];
  });

test("one key for every spelling of an LDraw reference", () => {
  assert.equal(ldrawKey("48\\4-4CYLO.dat"), "48/4-4cylo.dat");
  assert.equal(ldrawKey("p/48/4-4cylo.dat"), "48/4-4cylo.dat");
  assert.equal(ldrawKey("parts/s/39367s01.dat"), "s/39367s01.dat");
});

test("looks for primitives where each mirror keeps them", () => {
  assert.deepEqual(ldrawCandidates("48/4-4cylo.dat"), [
    `${LDRAW}parts/48/4-4cylo.dat`,
    `${LEGACY_LDRAW}p/48/4-4cylo.dat`,
  ]);
});

test("falls back file by file and prefers the packaged library", async () => {
  const library = libraryOf({
    "/ldraw/file-map.json": JSON.stringify({ "39370.dat": "parts/39370.dat" }),
    "/ldraw/parts/39370.dat": "packaged",
    [`${LDRAW}parts/39370.dat`]: "remote",
    [`${LEGACY_LDRAW}p/stud.dat`]: "legacy",
  });
  assert.equal(await library.read("39370.dat"), "packaged");
  assert.equal(await library.read("stud.dat"), "legacy");
  assert.equal(library.sourceOf("stud.dat"), `${LEGACY_LDRAW}p/stud.dat`);
  assert.equal(library.missing.size, 0);
});

test("reports a file that no source has, and looks again later", async () => {
  const files = {},
    library = libraryOf(files);
  await assert.rejects(library.read("gone.dat"), /gone\.dat was not found/);
  assert.deepEqual([...library.missing], ["gone.dat"]);
  files[`${LDRAW}parts/gone.dat`] = "back";
  assert.equal(await library.read("gone.dat"), "back");
  assert.equal(library.missing.size, 0);
});

test("asks for each file once", async () => {
  const requests = [],
    library = libraryOf({ [`${LDRAW}parts/a.dat`]: "a" }, requests);
  await Promise.all([library.read("a.dat"), library.read("A.DAT")]);
  assert.equal(requests.filter((url) => url.endsWith("/a.dat")).length, 1);
});
