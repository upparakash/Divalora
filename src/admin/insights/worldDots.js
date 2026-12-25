// Dotted world map: land is drawn as an even grid of dots (no country
// borders). Built once per page load from world-atlas's merged land outline.
import { feature } from "topojson-client";
import { geoBounds, geoContains, geoEqualEarth } from "d3-geo";

export const MAP_WIDTH = 960;
const PAD = 8;
const STEP = 7; // px between dots in map space
const MIN_LAT = -56; // crop Antarctica / Southern Ocean
export const DOT_RADIUS = 1.75;

export function makeProjection() {
  const h = (MAP_WIDTH - PAD * 2) / 2.0536; // Equal Earth aspect ratio
  return geoEqualEarth().fitExtent(
    [
      [PAD, PAD],
      [MAP_WIDTH - PAD, PAD + h],
    ],
    { type: "Sphere" },
  );
}

// Planar even-odd test in lon/lat space: accurate enough for dot placement
// and far faster than geoContains. Rings that cross the antimeridian are
// "unwrapped" (longitudes made continuous, so they may run past ±180) and
// tested at lon, lon + 360 and lon - 360. Only a ring around a pole can't be
// unwrapped (Antarctica, which is cropped anyway) — it falls back to geoContains.
function unwrapRing(ring) {
  const out = [];
  let offset = 0;
  let prev = ring[0][0];
  for (const [x, y] of ring) {
    const d = x - prev;
    if (d > 180) offset -= 360;
    else if (d < -180) offset += 360;
    prev = x;
    out.push([x + offset, y]);
  }
  const closes = Math.abs(out[0][0] - out[out.length - 1][0]) < 1e-6;
  return closes ? out : null;
}

function splitPolygons(land) {
  const features = land.type === "FeatureCollection" ? land.features : [land];
  const polys = [];
  for (const f of features) {
    const g = f.geometry;
    if (!g) continue;
    const list = g.type === "MultiPolygon" ? g.coordinates : g.type === "Polygon" ? [g.coordinates] : [];
    for (const rings of list) {
      const flat = rings.map(unwrapRing);
      const spherical = flat.some((r) => !r);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const ring of spherical ? rings : flat) {
        for (const [x, y] of ring) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
      if (spherical) {
        const [[, by0], [, by1]] = geoBounds({ type: "Polygon", coordinates: rings });
        polys.push({ rings, spherical, x0: -540, x1: 540, y0: Math.min(by0, by1), y1: Math.max(by0, by1) });
      } else {
        polys.push({ rings: flat, spherical, x0, y0, x1, y1 });
      }
    }
  }
  return polys;
}

function inRings(rings, x, y) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

function onLand(polys, lon, lat) {
  for (const p of polys) {
    if (lat < p.y0 || lat > p.y1) continue;
    if (p.spherical) {
      if (geoContains({ type: "Polygon", coordinates: p.rings }, [lon, lat])) return true;
      continue;
    }
    for (const x of [lon, lon + 360, lon - 360]) {
      if (x >= p.x0 && x <= p.x1 && inRings(p.rings, x, lat)) return true;
    }
  }
  return false;
}

let cache = null;

/** Resolves to { width, height, path } — `path` is one SVG path of all dots. */
export function loadWorldDots() {
  if (!cache) {
    cache = import("world-atlas/land-110m.json")
      .then((mod) => {
        const topo = mod.default || mod;
        const land = feature(topo, topo.objects.land);
        const polys = splitPolygons(land);
        const projection = makeProjection();
        const height = Math.ceil(projection([0, MIN_LAT])[1] + PAD);
        const r = DOT_RADIUS;
        const parts = [];
        for (let y = PAD + STEP / 2; y < height; y += STEP) {
          for (let x = PAD + STEP / 2; x < MAP_WIDTH - PAD; x += STEP) {
            const ll = projection.invert([x, y]);
            if (!ll || !Number.isFinite(ll[0]) || ll[1] < MIN_LAT) continue;
            // invert() happily returns points outside the globe outline; reject them.
            const back = projection(ll);
            if (!back || Math.abs(back[0] - x) > 0.5 || Math.abs(back[1] - y) > 0.5) continue;
            if (!onLand(polys, ll[0], ll[1])) continue;
            parts.push(`M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`);
          }
        }
        return { width: MAP_WIDTH, height, path: parts.join(""), count: parts.length };
      })
      .catch((err) => {
        cache = null;
        throw err;
      });
  }
  return cache;
}
