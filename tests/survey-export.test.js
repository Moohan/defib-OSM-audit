const assert = require("node:assert/strict");
const { test } = require("node:test");

const { toCsv } = require("../survey-export.js");

test("returns an empty string when there are no survey records", () => {
  assert.equal(toCsv([]), "");
});

test("quotes commas, quotes and line breaks in exported values", () => {
  const csv = toCsv([
    { name: "Main Street, north", notes: 'Checked "in person"\nAccess confirmed' },
  ]);

  assert.equal(
    csv,
    '"name","notes"\r\n"Main Street, north","Checked ""in person""\nAccess confirmed"'
  );
});

test("includes the union of columns when records have different sources", () => {
  const csv = toCsv([
    { source: "register", id: "A1" },
    { source: "spatial_hub", id: "B2", uprn: "123456789" },
  ]);

  assert.equal(
    csv,
    '"source","id","uprn"\r\n"register","A1",""\r\n"spatial_hub","B2","123456789"'
  );
});
