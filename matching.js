(function (root, factory) {
  "use strict";

  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.DefibMatching = api;
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const toRad = (value) => value * Math.PI / 180;

  function distanceMetres(a, b) {
    const earth = 6371008.8;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lon - a.lon);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const h = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * earth * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function matchLocations(register, osm, radius) {
    if (!Number.isFinite(radius) || radius <= 0) {
      throw new RangeError("The matching radius must be a positive number of metres.");
    }

    // Index OSM points by grid cell to avoid comparing every pair.
    const centreLat = register.length
      ? register.reduce((sum, record) => sum + record.lat, 0) / register.length
      : 54;
    const latStep = radius / 111320;
    const lonStep = radius / (111320 * Math.max(0.15, Math.cos(toRad(centreLat))));
    const grid = new Map();
    const cellKey = (lat, lon) => `${Math.floor(lat / latStep)}:${Math.floor(lon / lonStep)}`;

    osm.forEach((point, index) => {
      const key = cellKey(point.lat, point.lon);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(index);
    });

    const edges = [];
    const registerCandidateCounts = new Array(register.length).fill(0);
    const osmCandidateCounts = new Array(osm.length).fill(0);

    register.forEach((record, registerIndex) => {
      const y = Math.floor(record.lat / latStep);
      const x = Math.floor(record.lon / lonStep);

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const candidates = grid.get(`${y + dy}:${x + dx}`) || [];
          candidates.forEach((osmIndex) => {
            const distance = distanceMetres(record, osm[osmIndex]);
            if (distance <= radius) {
              edges.push({ registerIndex, osmIndex, distance });
              registerCandidateCounts[registerIndex] += 1;
              osmCandidateCounts[osmIndex] += 1;
            }
          });
        }
      }
    });

    edges.sort((a, b) =>
      a.distance - b.distance ||
      a.registerIndex - b.registerIndex ||
      a.osmIndex - b.osmIndex
    );

    const usedRegister = new Set();
    const usedOsm = new Set();
    const matches = [];

    for (const edge of edges) {
      if (usedRegister.has(edge.registerIndex) || usedOsm.has(edge.osmIndex)) continue;

      usedRegister.add(edge.registerIndex);
      usedOsm.add(edge.osmIndex);

      const ambiguous =
        registerCandidateCounts[edge.registerIndex] > 1 ||
        osmCandidateCounts[edge.osmIndex] > 1;

      matches.push({
        register: register[edge.registerIndex],
        osm: osm[edge.osmIndex],
        distance: edge.distance,
        ambiguous,
        candidateCount: Math.max(
          registerCandidateCounts[edge.registerIndex],
          osmCandidateCounts[edge.osmIndex]
        ),
      });
    }

    return {
      matches,
      registerOnly: register.filter((_, index) => !usedRegister.has(index)),
      osmOnly: osm.filter((_, index) => !usedOsm.has(index)),
    };
  }

  return { distanceMetres, matchLocations };
}));
