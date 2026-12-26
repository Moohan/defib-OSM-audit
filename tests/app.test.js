const test = require("node:test");
const assert = require("node:assert/strict");

const app = require("../app.js");

const square = {
  type: "Polygon",
  coordinates: [[
    [-4, 55],
    [-3, 55],
    [-3, 56],
    [-4, 56],
    [-4, 55],
  ]],
};

const boundary = { geojson: square };

test("normaliseRegisterRow accepts valid coordinates and trims fields", () => {
  const record = app.normaliseRegisterRow({
    unique_identifier: "  AED-1 ",
    location_name: "  Community hall ",
    address_line1: " Main Street ",
    address_city: " Dunkeld ",
    address_post_code: " PH8 0AA ",
    ladnm: " Perth and Kinross ",
    lat: "56.565",
    long: "-3.586",
  }, 0);

  assert.equal(record.id, "AED-1");
  assert.equal(record.name, "Community hall");
  assert.equal(record.address, "Main Street, Dunkeld, PH8 0AA");
  assert.equal(record.authority, "Perth and Kinross");
  assert.equal(record.lat, 56.565);
  assert.equal(record.lon, -3.586);
});

test("normaliseRegisterRow rejects missing and out-of-range coordinates", () => {
  assert.equal(app.normaliseRegisterRow({ lat: "", long: "-3", ladnm: "Area" }, 0), null);
  assert.equal(app.normaliseRegisterRow({ lat: "91", long: "-3", ladnm: "Area" }, 0), null);
  assert.equal(app.normaliseRegisterRow({ lat: "56", long: "181", ladnm: "Area" }, 0), null);
});

test("pointInGeometry handles polygons, holes and multipolygons", () => {
  const polygonWithHole = {
    type: "Polygon",
    coordinates: [
      [[-4, 55], [-3, 55], [-3, 56], [-4, 56], [-4, 55]],
      [[-3.7, 55.2], [-3.3, 55.2], [-3.3, 55.8], [-3.7, 55.8], [-3.7, 55.2]],
    ],
  };
  assert.equal(app.pointInGeometry(-3.9, 55.1, polygonWithHole), true);
  assert.equal(app.pointInGeometry(-3.5, 55.5, polygonWithHole), false);
  assert.equal(app.pointInGeometry(-2.5, 55.5, {
    type: "MultiPolygon",
    coordinates: [
      [[[-4, 55], [-3, 55], [-3, 56], [-4, 56], [-4, 55]]],
      [[[-2.6, 55], [-2, 55], [-2, 56], [-2.6, 56], [-2.6, 55]]],
    ],
  }), true);
});

test("normaliseOsmElement supports way centres and identifies legacy tags", () => {
  const record = app.normaliseOsmElement({
    type: "way",
    id: 42,
    center: { lat: 55.5, lon: -3.5 },
    tags: { emergency: "aed", name: "Village AED", access: "yes" },
  }, boundary);

  assert.equal(record.key, "way/42");
  assert.equal(record.lat, 55.5);
  assert.equal(record.lon, -3.5);
  assert.equal(record.name, "Village AED");
  assert.equal(record.legacy, true);
  assert.equal(app.normaliseOsmElement({
    type: "node", id: 43, lat: 57, lon: -3.5, tags: {},
  }, boundary), null);
});

test("normaliseSpatialHubFeature keeps only valid defibrillator features in the area", () => {
  const record = app.normaliseSpatialHubFeature({
    id: "feature.1",
    properties: {
      category: "Defibrillator",
      local_authority: "Test Council",
      feature_id: "101",
      address: "Main Street",
      uprn: "123",
      notes: "Outside library",
    },
    geometry: { type: "Point", coordinates: [-3.5, 55.5] },
  }, boundary, "Test Council", 0);

  assert.equal(record.name, "Main Street");
  assert.equal(record.featureId, "101");
  assert.equal(record.uprn, "123");
  assert.equal(record.lat, 55.5);

  assert.equal(app.normaliseSpatialHubFeature({
    properties: { category: "Fire hydrant" },
    geometry: { type: "Point", coordinates: [-3.5, 55.5] },
  }, boundary, "Test Council", 1), null);

  assert.equal(app.normaliseSpatialHubFeature({
    properties: { category: "Defibrillator", local_authority: "Another Council" },
    geometry: { type: "Point", coordinates: [-3.5, 55.5] },
  }, boundary, "Test Council", 2), null);

  assert.equal(app.normaliseSpatialHubFeature({
    properties: { category: "Defibrillator" },
    geometry: { type: "Point", coordinates: [-2, 55.5] },
  }, boundary, "Test Council", 3), null);
});

test("distanceMetres uses geodesic distance in metres", () => {
  const distance = app.distanceMetres({ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 });
  assert.ok(distance > 111 && distance < 112);
});

test("matchLocations assigns each record at most once", () => {
  const register = [
    { id: "a", lat: 55, lon: -4 },
    { id: "b", lat: 55.002, lon: -4 },
  ];
  const osm = [
    { key: "node/1", lat: 55.00002, lon: -4 },
    { key: "node/2", lat: 55.00202, lon: -4 },
  ];

  const result = app.matchLocations(register, osm, 30);
  assert.equal(result.matches.length, 2);
  assert.equal(result.registerOnly.length, 0);
  assert.equal(result.osmOnly.length, 0);
  assert.equal(new Set(result.matches.map((match) => match.register.id)).size, 2);
  assert.equal(new Set(result.matches.map((match) => match.osm.key)).size, 2);
});

test("matchLocations flags shared candidates as ambiguous", () => {
  const register = [
    { id: "nearer", lat: 55, lon: -4 },
    { id: "further", lat: 55.00015, lon: -4 },
  ];
  const osm = [{ key: "node/1", lat: 55.00002, lon: -4 }];

  const result = app.matchLocations(register, osm, 20);
  assert.equal(result.matches.length, 1);
  assert.equal(result.matches[0].register.id, "nearer");
  assert.equal(result.matches[0].ambiguous, true);
  assert.equal(result.matches[0].candidateCount, 2);
  assert.equal(result.registerOnly[0].id, "further");
});

test("CSV values are quoted and escaped; area slugs are URL-friendly", () => {
  assert.equal(app.csvCell('Alice said "hello"'), '"Alice said ""hello"""');
  assert.equal(app.slug("Perth & Kinross"), "perth-kinross");
  assert.equal(app.slug("  North Ayrshire  "), "north-ayrshire");
});
