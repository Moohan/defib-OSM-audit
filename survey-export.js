(function (root, factory) {
  "use strict";

  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.DefibSurveyExport = api;
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function cell(value) {
    return `"${String(value ?? "").replace(/"/g, '""')}"`;
  }

  function toCsv(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return "";

    const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    return [
      headers.map(cell).join(","),
      ...rows.map((row) => headers.map((header) => cell(row[header])).join(",")),
    ].join("\r\n");
  }

  return { toCsv };
}));
