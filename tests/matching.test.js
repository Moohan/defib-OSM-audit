const assert = require("node:assert/strict");
const { test } = require("node:test");

const { distanceMetres, matchLocations } = require("../matching.js");

test("calculates a great-circle distance in metres", () => {
  const distance = distanceMetres(
    { lat: 0, lon: 0 },
    { lat: 0.001, lon: 0 }
  );

  assert.ok(Math.abs(distance - 111.195) < 0.5, `unexpected distance: ${distance}`);
});

test("returns unmatched records when no candidates are within the radius", () => {
  const register = [{ id: "r1", lat: 55, lon: -4 }];
  const osm = [{ key: "node/1", lat: 55, lon: -3.99 }];

  const result = matchLocations(register, osm, 30);

  assert.equal(result.matches.length, 0);
  assert.deepEqual(result.registerOnly, register);
  assert.deepEqual(result.osmOnly, osm);
});

test("assigns nearby pairs one-to-one and flags competing candidates", () => {
  const register = [
    { id: "r1", lat: 55, lon: -4.00000 },
    { id: "r2", lat: 55, lon: -3.99980 },
  ];
  const osm = [
    { key: "node/1", lat: 55, lon: -3.99997 },
    { key: "node/2", lat: 55, lon: -3.99983 },
  ];

  const result = matchLocations(register, osm, 20);

  assert.equal(result.matches.length, 2);
  assert.deepEqual(
    result.matches.map((match) => [match.register.id, match.osm.key]),
    [["r1", "node/1"], ["r2", "node/2"]]
  );
  assert.ok(result.matches.every((match) => match.ambiguous));
  assert.equal(result.registerOnly.length, 0);
  assert.equal(result.osmOnly.length, 0);
});

test("does not assign one OSM object to multiple register records", () => {
  const register = [
    { id: "first", lat: 0, lon: 0 },
    { id: "second", lat: 0, lon: 0.0001 },
  ];
  const osm = [{ key: "node/1", lat: 0, lon: 0.00005 }];

  const result = matchLocations(register, osm, 20);

  assert.equal(result.matches.length, 1);
  assert.equal(result.matches[0].register.id, "first");
  assert.equal(result.matches[0].ambiguous, true);
  assert.deepEqual(result.registerOnly.map((record) => record.id), ["second"]);
  assert.equal(result.osmOnly.length, 0);
});

test("rejects an invalid matching radius", () => {
  assert.throws(() => matchLocations([], [], 0), RangeError);
  assert.throws(() => matchLocations([], [], Number.NaN), RangeError);
});
