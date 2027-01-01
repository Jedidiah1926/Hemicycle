// Generated from frontend/src/core/worldforge — do not edit.
var hemiForgeSource = function () {
var HemiForgeLib = (function(exports) {
  "use strict";
  const LIMIT$1 = 3e3;
  function pack(changes) {
    const rows2 = /* @__PURE__ */ new Map();
    for (const { facet, key, from, to } of changes) {
      if (from === to) continue;
      const id2 = JSON.stringify([facet, from, to]), old = rows2.get(id2);
      if (old) old.keys.push(key);
      else rows2.set(id2, { facet, from, to, keys: [key] });
    }
    return [...rows2.values()];
  }
  function net(changes) {
    const last = /* @__PURE__ */ new Map();
    for (const c of changes) {
      const id2 = c.facet + "\n" + c.key, old = last.get(id2);
      if (old) old.to = c.to;
      else last.set(id2, { ...c });
    }
    return [...last.values()].filter((c) => c.from !== c.to);
  }
  function kindOf(list2, electoral) {
    const has = (f) => list2.filter((c) => c.facet === f), owner = has("owner"), held = has("occupier");
    if (owner.length) return owner.some((c) => c.from && c.to) ? "cession" : "border";
    if (held.length) return held.some((c) => c.to) ? "occupation" : "liberation";
    if (has("control").length || has("shared").length) return "control";
    if (has("claims").length) return "claim";
    const zone = list2.find((c) => c.facet.startsWith("zone/"));
    return zone ? electoral(zone.facet) ? "district" : "zone" : "admin";
  }
  function days(list2) {
    let day2 = -Infinity;
    return list2.map((e) => day2 = Math.max(day2, e.day ?? day2));
  }
  function until(list2, day2) {
    const at = days(list2);
    let lo = 0, hi = at.length;
    while (lo < hi) {
      const m = lo + hi >> 1;
      if (at[m] <= day2) lo = m + 1;
      else hi = m;
    }
    return lo;
  }
  function rewind(list2, count) {
    const facets = /* @__PURE__ */ new Map(), shapes = /* @__PURE__ */ new Map(), records = /* @__PURE__ */ new Map();
    const gone = /* @__PURE__ */ new Set(), later = /* @__PURE__ */ new Set(), touched = /* @__PURE__ */ new Set(), id2 = (f, k) => f + "\n" + k;
    for (let i = list2.length - 1; i >= count; i--) {
      const e = list2[i];
      if (e.structure) {
        for (const k of e.structure.added) {
          later.add(k);
          gone.delete(k);
          shapes.delete(k);
          records.delete(k);
        }
        for (const k of e.structure.removed) {
          later.delete(k);
          gone.add(k);
        }
        for (const [k, s] of Object.entries(e.structure.shapes)) {
          shapes.set(k, s);
          touched.add(k);
        }
        for (const [k, r] of Object.entries(e.structure.records)) records.set(k, r);
        for (const [k, row2] of Object.entries(e.structure.facets)) for (const [f, v] of Object.entries(row2)) facets.set(id2(f, k), v);
      }
      for (const d of e.changes) for (const k of d.keys) {
        facets.set(id2(d.facet, k), d.from);
        if (d.facet !== "parent") touched.add(k);
      }
    }
    return { facet: (f, k) => facets.get(id2(f, k)), shape: (k) => shapes.get(k), record: (k) => records.get(k), gone, later, touched };
  }
  function compact(list2, limit = LIMIT$1) {
    if (list2.length <= limit) return list2;
    const old = list2.slice(0, list2.length - Math.floor(limit * 0.8)), out = [];
    let run = [];
    const flush = () => {
      if (!run.length) return;
      const last = run[run.length - 1], changes = net(run.flatMap((e) => e.changes.flatMap((d) => d.keys.map((key) => ({ facet: d.facet, key, from: d.from, to: d.to })))));
      if (changes.length) out.push({ id: last.id, day: last.day, kind: run.length === 1 ? last.kind : "border", source: run.length === 1 ? last.source : "archive", ...run.length === 1 && last.note ? { note: last.note } : {}, changes: pack(changes) });
      run = [];
    };
    for (const e of old) {
      if (e.structure) {
        flush();
        out.push(e);
      } else run.push(e);
    }
    flush();
    return [...out, ...list2.slice(old.length)];
  }
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
  const TERRAINS = ["plains", "forest", "hills", "mountain", "plateau", "desert", "wetland", "farmland", "urban", "ice", "water", "ocean"];
  const CLIMATES = ["tropical", "arid", "temperate", "continental", "polar"];
  const SOILS = ["loam", "clay", "sand", "silt", "peat", "chalk", "rock", "permafrost"];
  const COVERS = ["cropland", "forest", "grassland", "shrub", "wetland", "built", "bare", "snow", "water"];
  const STATUSES = ["overseas", "autonomous", "international", "demilitarized", "leased"];
  const WATERS = ["internal", "territorial", "eez", "high"];
  const SOURCES = ["official", "estimate", "fiction", "test"];
  const MODES = ["road", "rail", "port", "air"];
  const FIELDS = {
    names: { rule: "keep" },
    rgb: { rule: "keep" },
    source: { rule: "keep" },
    partial: { rule: "join" },
    kind: { rule: "area", options: ["land", "sea", "lake"] },
    waters: { rule: "area", options: WATERS },
    status: { rule: "area", options: STATUSES },
    terrain: { rule: "area", options: TERRAINS },
    terrainColor: { rule: "area" },
    // 기후 · 토양 · 피복은 시대 확장과 모드가 새 이름을 쓸 수 있다
    climate: { rule: "area", options: CLIMATES, free: true },
    soil: { rule: "area", options: SOILS, free: true },
    cover: { rule: "area", options: COVERS, free: true },
    elevation: { rule: "mean", by: "area", min: -12e3, max: 12e3 },
    depth: { rule: "mean", by: "area", min: 0, max: 12e3 },
    rivers: { rule: "join" },
    coast: { rule: "max" },
    surface: { rule: "sum", min: 0, max: 1e9 },
    population: { rule: "sum", min: 0, max: 1e11, whole: true },
    urban: { rule: "mean", by: "population", min: 0, max: 100 },
    output: { rule: "sum", min: 0, max: 1e15 },
    industry: { rule: "mean", by: "output" },
    resources: { rule: "sum" },
    infra: { rule: "mean", by: "area", min: 0, max: 100 },
    transport: { rule: "max" },
    access: { rule: "mean", by: "population", min: 0, max: 100 }
  };
  const FIELD_IDS = Object.keys(FIELDS);
  const obj = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
  const arr = (v) => Array.isArray(v) ? v : [];
  const text = (v, max = 80) => typeof v === "string" ? v.trim().slice(0, max) : "";
  const finite = (v) => typeof v === "number" && Number.isFinite(v);
  const idText = (v) => typeof v === "string" && v.length > 0 && v.length <= 200 && v !== "__proto__";
  const slug = (v) => typeof v === "string" && /^[\w.-]{1,64}$/.test(v) && v !== "__proto__";
  const hex = (v) => typeof v === "string" && /^#[\da-f]{6}$/i.test(v);
  const table = (rows2 = []) => {
    const out = /* @__PURE__ */ Object.create(null);
    for (const [k, v] of rows2) out[k] = v;
    return out;
  };
  const names = (v) => {
    const rows2 = Object.entries(obj(v)).filter(([k, x]) => /^[\w-]{2,12}$/.test(k) && text(x)).map(([k, x]) => [k, text(x)]);
    return rows2.length ? Object.fromEntries(rows2) : void 0;
  };
  function readField(field, v) {
    const s = FIELDS[field];
    if (!s || v == null || v === "") return void 0;
    if (field === "names") return names(v);
    if (field === "rgb" || field === "terrainColor") return hex(v) ? v.toLowerCase() : void 0;
    if (field === "coast") return typeof v === "boolean" ? v : void 0;
    if (field === "rivers" || field === "partial") {
      const list2 = [...new Set(arr(v).map((x) => text(x)).filter((x) => x && (field === "rivers" || Object.hasOwn(FIELDS, x))))];
      return list2.length ? list2.slice(0, 40) : void 0;
    }
    if (field === "industry") {
      const { agri, manuf, service } = obj(v), list2 = [agri, manuf, service];
      if (!list2.every((x) => finite(x) && x >= 0)) return void 0;
      const all2 = list2.reduce((a, b) => a + b, 0);
      return all2 > 0 ? { agri: agri / all2, manuf: manuf / all2, service: service / all2 } : void 0;
    }
    if (field === "resources") {
      const rows2 = Object.entries(obj(v)).filter(([k, x]) => slug(k) && finite(x) && x >= 0);
      return rows2.length ? Object.fromEntries(rows2) : void 0;
    }
    if (field === "transport") {
      const rows2 = MODES.flatMap((k) => {
        const x = obj(v)[k];
        return finite(x) ? [[k, clamp(Math.round(x), 0, 5)]] : [];
      });
      return rows2.length ? Object.fromEntries(rows2) : void 0;
    }
    if (field === "source") {
      const x = obj(v), kind = SOURCES.find((k) => k === x.kind);
      return kind ? { kind, ...text(x.ref, 300) ? { ref: text(x.ref, 300) } : {}, ...finite(x.year) ? { year: Math.round(x.year) } : {} } : void 0;
    }
    if (s.options) return typeof v === "string" && (s.options.includes(v) || s.free && slug(v)) ? v : void 0;
    if (!finite(v) || v < s.min || v > s.max) return void 0;
    return s.whole ? Math.round(v) : v;
  }
  function cleanRecord(v) {
    const out = {};
    for (const f of FIELD_IDS) {
      const x = readField(f, obj(v)[f]);
      if (x !== void 0) out[f] = x;
    }
    return out;
  }
  function prorate(total, weights, whole = false) {
    const all2 = weights.reduce((a, b) => a + b, 0), w = all2 > 0 ? weights.map((x) => x / all2) : weights.map(() => 1 / weights.length);
    if (!whole) {
      const out2 = w.map((x) => total * x);
      out2[0] += total - out2.reduce((a, b) => a + b, 0);
      return out2;
    }
    const out = w.map((x) => Math.floor(total * x)), rest = w.map((x, i) => [total * x - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let left = Math.round(total - out.reduce((a, b) => a + b, 0)), i = 0; left > 0; left--, i++) out[rest[i % rest.length][1]]++;
    return out;
  }
  function splitRecord(r, weights, areas) {
    const out = weights.map(() => structuredClone(r));
    out.slice(1).forEach((x) => {
      delete x.rgb;
      delete x.names;
    });
    for (const f of FIELD_IDS) {
      const s = FIELDS[f], v = r[f];
      if (s.rule !== "sum" || v === void 0) continue;
      const w = f === "surface" ? areas : weights;
      if (f === "resources") {
        out.forEach((x) => {
          x.resources = {};
        });
        for (const [k, n] of Object.entries(r.resources)) prorate(n, w).forEach((x, i) => {
          out[i].resources[k] = x;
        });
      } else prorate(v, w, s.whole).forEach((x, i) => {
        out[i][f] = x;
      });
    }
    return out;
  }
  function mergeRecords(parts2) {
    const out = {}, partial = new Set(parts2.flatMap((p) => p.record.partial ?? []));
    const widest = [...parts2].sort((a, b) => b.area - a.area);
    const weight = (p, by) => by === "area" ? p.area : p.record[by];
    for (const f of FIELD_IDS) {
      const s = FIELDS[f], known = parts2.filter((p) => p.record[f] !== void 0);
      if (!known.length || f === "partial") continue;
      const gap2 = known.length < parts2.length;
      if (s.rule === "keep") {
        if (f !== "source") {
          if (parts2[0].record[f] !== void 0) out[f] = parts2[0].record[f];
        } else if (!gap2 && new Set(known.map((p) => JSON.stringify(p.record.source))).size === 1) out[f] = known[0].record[f];
      } else if (s.rule === "area") out[f] = widest.find((p) => p.record[f] !== void 0).record[f];
      else if (f === "rivers") out[f] = [...new Set(known.flatMap((p) => p.record.rivers))];
      else if (f === "coast") {
        if (known.some((p) => p.record.coast)) out[f] = true;
        else if (!gap2) out[f] = false;
      } else if (f === "transport") {
        const t = {};
        for (const k of MODES) {
          const v = known.flatMap((p) => p.record.transport[k] ?? []);
          if (v.length) t[k] = Math.max(...v);
        }
        out[f] = t;
      } else if (f === "resources") {
        const r = {};
        for (const p of known) for (const [k, n] of Object.entries(p.record.resources)) r[k] = (r[k] ?? 0) + n;
        out[f] = r;
        if (gap2) partial.add(f);
      } else if (s.rule === "sum") {
        out[f] = known.reduce((n, p) => n + p.record[f], 0);
        if (gap2) partial.add(f);
      } else {
        const by = known.every((p) => finite(weight(p, s.by))) && known.some((p) => weight(p, s.by) > 0) ? s.by : "area";
        const all2 = known.reduce((n, p) => n + weight(p, by), 0), w = (p) => all2 > 0 ? weight(p, by) / all2 : 1 / known.length;
        if (f === "industry") {
          const v = { agri: 0, manuf: 0, service: 0 };
          for (const p of known) for (const k of ["agri", "manuf", "service"]) v[k] += p.record.industry[k] * w(p);
          out[f] = v;
        } else out[f] = known.reduce((n, p) => n + p.record[f] * w(p), 0);
        if (gap2) partial.add(f);
      }
    }
    if (partial.size) out.partial = [...partial];
    return out;
  }
  const LAYER_KINDS = ["electoral", "economic", "military", "culture", "language", "religion", "climate", "basin", "trade", "timezone", "custom"];
  const LINK_KINDS = ["bridge", "tunnel", "strait", "ferry", "sea", "canal", "road", "rail", "barrier"];
  const ENTRY_KINDS = ["border", "cession", "return", "control", "occupation", "liberation", "claim", "admin", "zone", "district", "split", "merge", "unify", "secede"];
  const VERSION = 1;
  const defaultLevels = () => [{ id: "region" }, { id: "state" }];
  const emptyDoc = () => ({
    version: 1,
    serial: 0,
    scale: null,
    levels: defaultLevels(),
    units: table(),
    admin: table(),
    capitals: table(),
    records: table(),
    control: table(),
    occupier: table(),
    claims: table(),
    shared: table(),
    layers: table(),
    links: [],
    retired: table(),
    history: []
  });
  const day = (v) => finite(v) ? Math.round(v) : null;
  const cleanLevels = (v) => {
    const seen = /* @__PURE__ */ new Set(), out = [];
    for (const x of arr(v).map(obj)) if (slug(x.id) && !seen.has(x.id)) {
      seen.add(x.id);
      const n = names(x.names);
      out.push({ id: x.id, ...n ? { names: n } : {} });
    }
    return out.slice(0, 8);
  };
  const cleanUnit = (id2, v) => {
    const x = obj(v), n = names(x.names);
    if (!slug(id2) || !slug(x.level)) return null;
    return { id: id2, level: x.level, name: text(x.name), ...n ? { names: n } : {}, ...slug(x.parent) ? { parent: x.parent } : {}, ...idText(x.capital) ? { capital: x.capital } : {}, ...hex(x.color) ? { color: x.color.toLowerCase() } : {}, ...idText(x.country) ? { country: x.country } : {} };
  };
  const cleanZone = (id2, v) => {
    const x = obj(v), n = names(x.names);
    return slug(id2) ? { id: id2, name: text(x.name), ...n ? { names: n } : {}, ...hex(x.color) ? { color: x.color.toLowerCase() } : {}, ...finite(x.value) ? { value: x.value } : {} } : null;
  };
  function cleanShares(v, known) {
    const rows2 = /* @__PURE__ */ new Map();
    for (const p of arr(v)) {
      if (!Array.isArray(p) || typeof p[0] !== "string" || !known(p[0]) || !finite(p[1]) || p[1] < 0) return null;
      if (p[1] > 0) rows2.set(p[0], (rows2.get(p[0]) ?? 0) + p[1]);
    }
    const all2 = [...rows2.values()].reduce((a, b) => a + b, 0);
    if (all2 > 1 + 1e-9) return null;
    return [...rows2].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  }
  const cleanLink = (v) => {
    const x = obj(v), kind = LINK_KINDS.find((k) => k === x.kind);
    if (!kind || !slug(x.id) || !idText(x.a) || !idText(x.b) || x.a === x.b) return null;
    return { id: x.id, kind, a: x.a, b: x.b, open: x.open !== false, ...text(x.name) ? { name: text(x.name) } : {}, ...finite(x.length) && x.length >= 0 ? { length: x.length } : {} };
  };
  const FACETS = ["owner", "control", "occupier", "claims", "shared", "admin", "parent"];
  const isFacet = (v) => typeof v === "string" && (FACETS.includes(v) || v.startsWith("zone/") && slug(v.slice(5)));
  const shape = (v) => {
    const x = obj(v);
    if (!idText(x.key) || !["path", "polygon", "polyline", "rect", "circle", "ellipse"].includes(String(x.tag))) return null;
    const attrs = Object.fromEntries(Object.entries(obj(x.attrs)).filter(([k, a]) => /^(d|points|c[xy]|r[xy]?|[xy]|width|height|transform|fill-rule)$/.test(k) && ["string", "number"].includes(typeof a)).map(([k, a]) => [k, String(a)]));
    return { ...structuredClone(x), key: x.key, tag: String(x.tag), attrs };
  };
  const keyed = (v, read) => table(Object.entries(obj(v)).flatMap(([k, x]) => {
    const y = idText(k) ? read(x, k) : null;
    return y == null ? [] : [[k, y]];
  }));
  const id = (v) => idText(v) ? v : null;
  function structure(v) {
    const x = obj(v), keys = (k) => arr(x[k]).filter(idText);
    return { removed: keys("removed"), added: keys("added"), shapes: keyed(x.shapes, shape), records: keyed(x.records, cleanRecord), facets: keyed(x.facets, (row2) => Object.fromEntries(Object.entries(obj(row2)).filter(([f, s]) => isFacet(f) && typeof s === "string"))) };
  }
  function entry(v) {
    const x = obj(v), kind = ENTRY_KINDS.find((k) => k === x.kind);
    if (!kind || !slug(x.id)) return null;
    const changes = arr(x.changes).map(obj).flatMap((d) => {
      const keys = arr(d.keys).filter(idText);
      return isFacet(d.facet) && typeof d.from === "string" && typeof d.to === "string" && keys.length ? [{ facet: d.facet, from: d.from, to: d.to, keys }] : [];
    });
    if (!changes.length && !x.structure) return null;
    return { id: x.id, day: day(x.day), kind, source: text(x.source, 40), ...text(x.note, 400) ? { note: text(x.note, 400) } : {}, changes, ...x.structure ? { structure: structure(x.structure) } : {} };
  }
  const MIGRATIONS = [
    // 0: 판 번호가 없던 시험용 문서. 칸의 뜻은 1과 같다
    (v) => ({ ...v, version: 1 })
  ];
  function openDoc(value, keys) {
    let v = obj(value);
    const at = finite(v.version) ? Math.floor(v.version) : 0;
    if (!Object.keys(v).length) return { doc: emptyDoc(), newer: false, dropped: 0 };
    if (at > VERSION) return { doc: emptyDoc(), newer: true, dropped: 0 };
    for (let i = Math.max(0, at); i < VERSION; i++) v = MIGRATIONS[i](v);
    const doc = emptyDoc(), levels = cleanLevels(v.levels);
    let dropped = 0;
    const here = (part, read) => keyed(part, (x, k) => {
      const y = keys.has(k) ? read(x, k) : null;
      if (y == null) dropped++;
      return y;
    });
    doc.serial = finite(v.serial) ? Math.max(0, Math.floor(v.serial)) : 0;
    doc.scale = finite(v.scale) && v.scale > 0 ? v.scale : null;
    if (levels.length) doc.levels = levels;
    const rank = new Map(doc.levels.map((l, i) => [l.id, i]));
    doc.units = keyed(v.units, (x, k) => {
      const u = cleanUnit(k, x);
      return u && rank.has(u.level) ? u : null;
    });
    for (const u of Object.values(doc.units)) {
      const p = u.parent ? doc.units[u.parent] : void 0;
      if (u.parent && !(p && rank.get(p.level) < rank.get(u.level))) delete u.parent;
      if (u.capital && !keys.has(u.capital)) delete u.capital;
    }
    doc.admin = here(v.admin, (x) => typeof x === "string" && doc.units[x] ? x : null);
    doc.capitals = keyed(v.capitals, (x) => typeof x === "string" && keys.has(x) ? x : null);
    doc.records = here(v.records, (x) => {
      const r = cleanRecord(x);
      return Object.keys(r).length ? r : null;
    });
    doc.control = here(v.control, id);
    doc.occupier = here(v.occupier, id);
    doc.claims = here(v.claims, (x) => {
      const l = [...new Set(arr(x).filter(idText))].sort();
      return l.length ? l : null;
    });
    doc.shared = here(v.shared, (x) => {
      const l = cleanShares(x, idText);
      return l?.length ? l : null;
    });
    doc.layers = keyed(v.layers, (x, k) => {
      const l = obj(x), kind = LAYER_KINDS.find((y) => y === l.kind), n = names(l.names);
      if (!slug(k) || !kind) return null;
      const zones = keyed(l.zones, (z, zk) => cleanZone(zk, z));
      return {
        id: k,
        kind,
        name: text(l.name),
        ...n ? { names: n } : {},
        ...l.mixed === true ? { mixed: true } : {},
        ...l.external === true ? { external: true } : {},
        basis: l.basis === "area" ? "area" : "population",
        zones,
        of: here(l.of, (m) => {
          if (typeof m === "string") return zones[m] ? m : null;
          const s = cleanShares(m, (z) => !!zones[z]);
          return s?.length ? s : null;
        })
      };
    });
    const seen = /* @__PURE__ */ new Set();
    doc.links = arr(v.links).map(cleanLink).filter((l) => !!l && keys.has(l.a) && keys.has(l.b) && !seen.has(l.id) && !!seen.add(l.id));
    doc.retired = keyed(v.retired, id);
    doc.history = compact(arr(v.history).map(entry).filter((e) => !!e));
    return { doc, newer: false, dropped };
  }
  function packDoc(doc, external = /* @__PURE__ */ new Set()) {
    const out = { version: doc.version, serial: doc.serial };
    if (doc.scale != null) out.scale = doc.scale;
    if (JSON.stringify(doc.levels) !== JSON.stringify(defaultLevels())) out.levels = doc.levels;
    const records = Object.entries(doc.records).flatMap(([k, r]) => {
      const row2 = Object.fromEntries(FIELD_IDS.flatMap((f) => r[f] === void 0 || external.has(f) ? [] : [[f, r[f]]]));
      return Object.keys(row2).length ? [[k, row2]] : [];
    });
    if (records.length) out.records = Object.fromEntries(records);
    const layers = Object.entries(doc.layers).filter(([, l]) => !l.external);
    if (layers.length) out.layers = Object.fromEntries(layers);
    for (const k of ["units", "admin", "capitals", "control", "occupier", "claims", "shared", "retired"]) if (Object.keys(doc[k]).length) out[k] = doc[k];
    if (doc.links.length) out.links = doc.links;
    if (doc.history.length) out.history = doc.history;
    return Object.keys(out).length > 2 ? JSON.parse(JSON.stringify(out)) : null;
  }
  const identity = [1, 0, 0, 1, 0, 0];
  const multiply = (m, n) => [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5]
  ];
  const numbers = (s) => (String(s ?? "").match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
  function transform(text2) {
    let m = identity;
    for (const [, name, args] of String(text2 ?? "").matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
      const v = numbers(args), rad = (v[0] || 0) * Math.PI / 180;
      if (name === "matrix" && v.length === 6) m = multiply(m, v);
      else if (name === "translate") m = multiply(m, [1, 0, 0, 1, v[0] || 0, v[1] || 0]);
      else if (name === "scale") m = multiply(m, [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0]);
      else if (name === "rotate") {
        const [x, y] = [v[1] || 0, v[2] || 0];
        m = multiply(m, [1, 0, 0, 1, x, y]);
        m = multiply(m, [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0]);
        m = multiply(m, [1, 0, 0, 1, -x, -y]);
      } else if (name === "skewX") m = multiply(m, [1, 0, Math.tan(rad), 1, 0, 0]);
      else if (name === "skewY") m = multiply(m, [1, Math.tan(rad), 0, 1, 0, 0]);
    }
    return m;
  }
  function ellipse(cx, cy, rx, ry) {
    return Array.from({ length: 24 }, (_, i) => {
      const a = i / 24 * Math.PI * 2;
      return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    });
  }
  function arc(from, rx, ry, tilt, large, sweep, to) {
    rx = Math.abs(rx);
    ry = Math.abs(ry);
    if (!rx || !ry) return [to];
    const a = tilt * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const dx = (from[0] - to[0]) / 2, dy = (from[1] - to[1]) / 2;
    const x = c * dx + s * dy, y = -s * dx + c * dy;
    const grow2 = Math.sqrt(Math.max(1, x * x / (rx * rx) + y * y / (ry * ry)));
    rx *= grow2;
    ry *= grow2;
    const low = rx * rx * y * y + ry * ry * x * x;
    const k = low ? Math.sqrt(Math.max(0, (rx * rx * ry * ry - low) / low)) * (large === sweep ? -1 : 1) : 0;
    const ux = k * rx * y / ry, uy = -k * ry * x / rx;
    const cx = c * ux - s * uy + (from[0] + to[0]) / 2, cy = s * ux + c * uy + (from[1] + to[1]) / 2;
    const start = Math.atan2((y - uy) / ry, (x - ux) / rx);
    let turn = Math.atan2((-y - uy) / ry, (-x - ux) / rx) - start;
    if (sweep && turn < 0) turn += Math.PI * 2;
    if (!sweep && turn > 0) turn -= Math.PI * 2;
    const n = Math.max(2, Math.ceil(Math.abs(turn) / 0.4));
    return Array.from({ length: n }, (_, i) => {
      const t = start + turn * (i + 1) / n, px = rx * Math.cos(t), py = ry * Math.sin(t);
      return [cx + c * px - s * py, cy + s * px + c * py];
    });
  }
  const arity = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
  function path(d) {
    const rings2 = [];
    let ring = [], p = [0, 0], start = [0, 0], control = null, last = "";
    const curve = (points) => {
      const all2 = [p, ...points], n = 5;
      for (let i = 1; i <= n; i++) {
        let row2 = all2;
        while (row2.length > 1)
          row2 = row2.slice(1).map((b, j) => [row2[j][0] + (b[0] - row2[j][0]) * i / n, row2[j][1] + (b[1] - row2[j][1]) * i / n]);
        ring.push(row2[0]);
      }
      p = points[points.length - 1];
    };
    for (const [, op, rest] of d.matchAll(/([mlhvcsqtaz])([^mlhvcsqtaz]*)/gi)) {
      const kind = op.toLowerCase(), relative = op === kind, size = arity[kind];
      if (kind === "z") {
        p = start;
        last = "z";
        continue;
      }
      const v = kind === "a" ? [...rest.matchAll(/([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([01])[\s,]*([01])[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gi)].flatMap((m) => m.slice(1).map(Number)) : numbers(rest);
      for (let i = 0; i + size <= v.length; i += size) {
        const at = (k) => [v[i + k] + (relative ? p[0] : 0), v[i + k + 1] + (relative ? p[1] : 0)];
        let next = null;
        if (kind === "m" && i === 0) {
          ring = [];
          rings2.push(ring);
          p = start = at(0);
          ring.push(p);
        } else {
          if (last === "z" || !rings2.length) {
            ring = [p];
            start = p;
            rings2.push(ring);
          }
          if (kind === "m" || kind === "l") ring.push(p = at(0));
          else if (kind === "h") ring.push(p = [v[i] + (relative ? p[0] : 0), p[1]]);
          else if (kind === "v") ring.push(p = [p[0], v[i] + (relative ? p[1] : 0)]);
          else if (kind === "a") {
            const to = at(5);
            ring.push(...arc(p, v[i], v[i + 1], v[i + 2], v[i + 3], v[i + 4], to));
            p = to;
          } else {
            const mirror = control ? [2 * p[0] - control[0], 2 * p[1] - control[1]] : p;
            const points = kind === "c" ? [at(0), at(2), at(4)] : kind === "s" ? [mirror, at(0), at(2)] : kind === "q" ? [at(0), at(2)] : [mirror, at(0)];
            next = points[points.length - 2];
            curve(points);
          }
        }
        control = next;
        last = kind;
      }
    }
    return rings2;
  }
  function outline(shape2) {
    const a = shape2.attrs ?? {}, n = (k) => Number.parseFloat(String(a[k] ?? 0)) || 0;
    let rings2 = [];
    if (shape2.tag === "path") rings2 = path(String(a.d ?? ""));
    else if (shape2.tag === "polygon" || shape2.tag === "polyline") {
      const v = numbers(a.points);
      rings2 = [Array.from({ length: v.length >> 1 }, (_, i) => [v[i * 2], v[i * 2 + 1]])];
    } else if (shape2.tag === "rect") {
      const [x, y, w, h] = ["x", "y", "width", "height"].map(n);
      rings2 = [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]];
    } else if (shape2.tag === "circle") rings2 = [ellipse(n("cx"), n("cy"), n("r"), n("r"))];
    else if (shape2.tag === "ellipse") rings2 = [ellipse(n("cx"), n("cy"), n("rx"), n("ry"))];
    const m = transform(a.transform);
    return rings2.map((r) => r.map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).filter((r) => r.length > 2);
  }
  function measure$1(key, rings2) {
    let area = 0, x = 0, y = 0, perimeter = 0;
    const box2 = [Infinity, Infinity, -Infinity, -Infinity];
    for (const r of rings2)
      r.forEach((a, i) => {
        const b = r[(i + 1) % r.length], cross2 = a[0] * b[1] - b[0] * a[1];
        area += cross2 / 2;
        x += (a[0] + b[0]) * cross2 / 6;
        y += (a[1] + b[1]) * cross2 / 6;
        perimeter += Math.hypot(a[0] - b[0], a[1] - b[1]);
        box2[0] = Math.min(box2[0], a[0]);
        box2[1] = Math.min(box2[1], a[1]);
        box2[2] = Math.max(box2[2], a[0]);
        box2[3] = Math.max(box2[3], a[1]);
      });
    if (!rings2.length) return { key, area: 0, perimeter: 0, x: 0, y: 0, box: [0, 0, 0, 0] };
    const inside2 = Math.abs(area) > 1e-9;
    return {
      key,
      area: Math.abs(area),
      perimeter,
      box: box2,
      x: inside2 ? x / area : (box2[0] + box2[2]) / 2,
      y: inside2 ? y / area : (box2[1] + box2[3]) / 2
    };
  }
  const reach = (g, limit) => Math.min(limit, 0.12 * Math.sqrt(g.area || 1));
  function touching(a, b, limit) {
    const near = reach(a.geo, limit);
    const [x1, y1, x2, y2] = b.geo.box, [u1, v1, u2, v2] = a.geo.box;
    if (u1 > x2 + near || u2 < x1 - near || v1 > y2 + near || v2 < y1 - near) return 0;
    const lines = [];
    for (const r of b.rings)
      for (let i = 0; i < r.length; i++) {
        const p = r[i], q = r[i + 1] ?? r[0];
        if (Math.max(p[0], q[0]) < u1 - near || Math.min(p[0], q[0]) > u2 + near || Math.max(p[1], q[1]) < v1 - near || Math.min(p[1], q[1]) > v2 + near) continue;
        const dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy;
        lines.push(p[0], p[1], dx, dy, l ? 1 / l : 0);
      }
    if (!lines.length) return 0;
    const close = (x, y) => {
      for (let i = 0; i < lines.length; i += 5) {
        const px = x - lines[i], py = y - lines[i + 1], dx = lines[i + 2], dy = lines[i + 3];
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) * lines[i + 4]));
        if ((px - t * dx) ** 2 + (py - t * dy) ** 2 <= near * near) return true;
      }
      return false;
    };
    let length = 0;
    for (const r of a.rings) for (let i = 0; i < r.length; i++) length += Math.hypot((r[i + 1] ?? r[0])[0] - r[i][0], (r[i + 1] ?? r[0])[1] - r[i][1]);
    const step = Math.max(length / 180, 1e-6);
    let hits = 0, carry = 0;
    for (const r of a.rings)
      for (let i = 0; i < r.length; i++) {
        const p = r[i], q = r[i + 1] ?? r[0], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        for (let t = step - carry; t <= l; t += step) {
          const x = p[0] + (q[0] - p[0]) * t / l, y = p[1] + (q[1] - p[1]) * t / l;
          if (x >= x1 - near && x <= x2 + near && y >= y1 - near && y <= y2 + near && close(x, y)) hits++;
        }
        carry = (carry + l) % step;
      }
    return hits * step;
  }
  function coarse(rings2, size) {
    const least = 0.02 * size;
    return rings2.map((r) => {
      const out = [r[0]];
      for (const p of r) {
        const q = out[out.length - 1];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= least) out.push(p);
      }
      return out;
    }).filter((r) => r.length > 2).sort((a, b) => b.length - a.length).slice(0, 40);
  }
  function prepare(key, rings2) {
    const geo = measure$1(key, rings2);
    return { geo, rings: coarse(rings2, Math.sqrt(geo.area)) };
  }
  function tolerance(geo) {
    const drawn = geo.filter((g) => g.area > 0), box2 = [Infinity, Infinity, -Infinity, -Infinity];
    for (const g of drawn) {
      box2[0] = Math.min(box2[0], g.box[0]);
      box2[1] = Math.min(box2[1], g.box[1]);
      box2[2] = Math.max(box2[2], g.box[2]);
      box2[3] = Math.max(box2[3], g.box[3]);
    }
    return drawn.length ? 6e-3 * Math.hypot(box2[2] - box2[0], box2[3] - box2[1]) : 0;
  }
  function sharedBorder(p, q, limit) {
    const [a, b] = p.geo.area <= q.geo.area ? [p, q] : [q, p];
    if (!a.geo.area) return 0;
    const shared = touching(a, b, limit);
    return shared - 2 * reach(a.geo, limit) >= 0.01 * a.geo.perimeter ? shared : 0;
  }
  const cross = (r) => r.reduce((n, a, i) => {
    const b = r[(i + 1) % r.length];
    return n + (a[0] - r[0][0]) * (b[1] - r[0][1]) - (b[0] - r[0][0]) * (a[1] - r[0][1]);
  }, 0) / 2;
  const box = (r) => r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
  function inside(rings2, x, y) {
    let hit = false;
    for (const r of rings2) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[i], [bx, by] = r[j];
      if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
    }
    return hit;
  }
  function orient(rings2) {
    const list2 = rings2.filter((r) => r.length > 2), boxes = list2.map(box);
    return list2.map((r, i) => {
      let depth = 0;
      if (list2.length > 1) for (let j = 0; j < list2.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (i === j || b[0] > a[0] || b[1] > a[1] || b[2] < a[2] || b[3] < a[3]) continue;
        if (inside([list2[j]], (r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2)) depth++;
      }
      return cross(r) > 0 === (depth % 2 === 0) ? r : [...r].reverse();
    });
  }
  const rings = (s) => orient(outline(s).map((r) => {
    const a = r[0], b = r[r.length - 1];
    return r.length > 3 && a[0] === b[0] && a[1] === b[1] ? r.slice(0, -1) : r;
  }));
  const areaOf = (list2) => Math.abs(list2.reduce((n, r) => n + cross(r), 0));
  function anchor(list2) {
    let best = null, top = -1;
    for (const r of list2) {
      const a = cross(r);
      if (a > top) {
        top = a;
        best = r;
      }
    }
    if (!best) return [0, 0];
    let x = 0, y = 0, n = 0;
    const [ox, oy] = best[0];
    best.forEach((a, i) => {
      const b = best[(i + 1) % best.length], c = (a[0] - ox) * (b[1] - oy) - (b[0] - ox) * (a[1] - oy);
      n += c;
      x += (a[0] + b[0] - 2 * ox) * c;
      y += (a[1] + b[1] - 2 * oy) * c;
    });
    return Math.abs(n) > 1e-12 ? [ox + x / (3 * n), oy + y / (3 * n)] : [ox, oy];
  }
  const show = (v) => String(Math.round(v * 1e4) / 1e4);
  function toShape(base, key, list2) {
    const { attrs: _a, key: _k, tag: _t, ...extra } = base;
    const d = list2.map((r) => "M" + r.map((p) => show(p[0]) + " " + show(p[1])).join("L") + "Z").join("");
    return { ...structuredClone(extra), key, tag: "path", attrs: { d, "fill-rule": "evenodd" } };
  }
  function cut(list2, [a, b]) {
    const dx = b[0] - a[0], dy = b[1] - a[1], size = Math.hypot(dx, dy);
    if (!(size > 0)) return null;
    const side = (p) => ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / size;
    const half = (sign) => list2.map((r) => {
      const out = [];
      r.forEach((p, i) => {
        const q = r[(i + 1) % r.length], s = side(p) * sign, t = side(q) * sign;
        if (s >= 0) out.push(p);
        if (s > 0 !== t > 0 && s !== 0 && t !== 0) {
          const k = s / (s - t);
          out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
        }
      });
      return out;
    }).filter((r) => r.length > 2 && Math.abs(cross(r)) > 1e-9);
    const left = half(1), right = half(-1), all2 = areaOf(list2);
    return areaOf(left) > all2 * 1e-4 && areaOf(right) > all2 * 1e-4 ? [left, right] : null;
  }
  function dissolve(groups) {
    const at = (p) => show(p[0]) + " " + show(p[1]), points = /* @__PURE__ */ new Map(), edges = /* @__PURE__ */ new Map();
    for (const r of groups.flat()) r.forEach((p, i) => {
      const a = at(p), b = at(r[(i + 1) % r.length]);
      if (a === b) return;
      points.set(a, p);
      const back = edges.get(b), k = back ? back.indexOf(a) : -1;
      if (k >= 0) {
        back.splice(k, 1);
        if (!back.length) edges.delete(b);
      } else if (edges.has(a)) edges.get(a).push(b);
      else edges.set(a, [b]);
    });
    const out = [];
    while (edges.size) {
      const first = edges.keys().next().value, ring = [];
      for (let k = first; k !== void 0; ) {
        const next = edges.get(k);
        if (!next) break;
        ring.push(points.get(k));
        const to = next.pop();
        if (!next.length) edges.delete(k);
        k = to === first ? void 0 : to;
      }
      if (ring.length > 2) out.push(ring);
    }
    return orient(out);
  }
  class Cells {
    constructor(view, size) {
      this.view = view;
      this.size = size;
      this.cols = Math.ceil((view[2] - view[0]) / size) + 4;
    }
    view;
    size;
    cells = /* @__PURE__ */ new Map();
    placed = /* @__PURE__ */ new Map();
    cols;
    *span(b) {
      const c = (v, o, n) => Math.max(-1, Math.min(n, Math.floor((v - o) / this.size)));
      const nx = this.cols - 2, ny = Math.ceil((this.view[3] - this.view[1]) / this.size) + 2;
      for (let y = c(b[1], this.view[1], ny), y2 = c(b[3], this.view[1], ny); y <= y2; y++)
        for (let x = c(b[0], this.view[0], nx), x2 = c(b[2], this.view[0], nx); x <= x2; x++) yield (y + 1) * this.cols + x + 1;
    }
    add(key, b) {
      const at = [...this.span(b)];
      this.placed.set(key, at);
      for (const c of at) {
        const s = this.cells.get(c);
        if (s) s.add(key);
        else this.cells.set(c, /* @__PURE__ */ new Set([key]));
      }
    }
    remove(key) {
      for (const c of this.placed.get(key) ?? []) this.cells.get(c)?.delete(key);
      this.placed.delete(key);
    }
    near(b) {
      const out = /* @__PURE__ */ new Set();
      for (const c of this.span(b)) for (const k of this.cells.get(c) ?? []) out.add(k);
      return out;
    }
  }
  const grow = (b, by) => [b[0] - by, b[1] - by, b[2] + by, b[3] + by];
  const median = (v) => v.length ? v.sort((a, b) => a - b)[v.length >> 1] : 0;
  function createTopology(shapes, viewBox) {
    const sites = /* @__PURE__ */ new Map(), links = /* @__PURE__ */ new Map(), none = /* @__PURE__ */ new Map();
    const view = [viewBox[0], viewBox[1], viewBox[0] + viewBox[2], viewBox[1] + viewBox[3]];
    const measure2 = (s) => {
      const r = rings(s), base = prepare(s.key, r), [x, y] = anchor(r);
      let outer = 0;
      for (const l of base.rings) l.forEach((p, i) => {
        const q = l[(i + 1) % l.length];
        outer += Math.hypot(p[0] - q[0], p[1] - q[1]);
      });
      return { ...base, key: s.key, x, y, outer };
    };
    for (const s of shapes.values()) sites.set(s.key, measure2(s));
    const limit = tolerance([...sites.values()].map((s) => s.geo));
    const width = [...sites.values()].map((s) => Math.max(s.geo.box[2] - s.geo.box[0], s.geo.box[3] - s.geo.box[1]));
    const size = Math.max(median(width) || 0, Math.max(viewBox[2], viewBox[3]) / 400, 1e-6);
    const cells2 = new Cells(view, size);
    for (const s of sites.values()) if (s.geo.area > 0) cells2.add(s.key, s.geo.box);
    let order = new Map([...shapes.keys()].map((k, i) => [k, i])), step = 0;
    const join = (s, all2) => {
      if (!(s.geo.area > 0)) return;
      for (const k of cells2.near(grow(s.geo.box, limit))) {
        if (k === s.key || !all2 && order.get(k) < order.get(s.key)) continue;
        const length = sharedBorder(s, sites.get(k), limit);
        if (!length) continue;
        links.get(s.key).set(k, length);
        links.get(k).set(s.key, length);
      }
    };
    for (const k of sites.keys()) links.set(k, /* @__PURE__ */ new Map());
    for (const s of sites.values()) join(s, false);
    const pace = () => {
      const d = [];
      for (const [k, l] of links) for (const j of l.keys()) if (k < j) d.push(Math.hypot(sites.get(k).x - sites.get(j).x, sites.get(k).y - sites.get(j).y));
      return median(d) || size;
    };
    const recent = /* @__PURE__ */ new Map();
    const outlineOf = (k) => {
      let r = recent.get(k);
      if (!r) {
        if (recent.size > 200) recent.clear();
        recent.set(k, r = rings(shapes.get(k)));
      }
      return r;
    };
    return {
      site: (k) => sites.get(k),
      borders: (k) => links.get(k) ?? none,
      get step() {
        return step ||= pace();
      },
      at(x, y) {
        const hits = [...cells2.near([x, y, x, y])].filter((k) => {
          const b = sites.get(k).geo.box;
          return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inside(outlineOf(k), x, y);
        });
        return hits.length ? hits.reduce((a, b) => order.get(b) > order.get(a) ? b : a) : null;
      },
      within: (b) => [...cells2.near(b)].filter((k) => {
        const g = sites.get(k).geo.box;
        return g[0] <= b[2] && g[2] >= b[0] && g[1] <= b[3] && g[3] >= b[1];
      }).sort((a, c) => order.get(a) - order.get(c)),
      nearest(x, y, count, accept = () => true) {
        const far = (k) => Math.hypot(sites.get(k).x - x, sites.get(k).y - y), whole = 2 * (Math.hypot(viewBox[2], viewBox[3]) + Math.hypot(x - view[0], y - view[1]));
        for (let r = size * 2; ; r *= 2) {
          const hits = [...cells2.near([x - r, y - r, x + r, y + r])].filter(accept).map((k) => [far(k), k]).filter(([d]) => d <= r || r > whole);
          if (hits.length >= count || r > whole) return hits.sort((a, b) => a[0] - b[0] || order.get(a[1]) - order.get(b[1])).slice(0, count).map((h) => h[1]);
        }
      },
      update(changed) {
        const list2 = [...new Set(changed)];
        for (const k of list2) {
          for (const j of links.get(k)?.keys() ?? []) links.get(j)?.delete(k);
          links.delete(k);
          sites.delete(k);
          cells2.remove(k);
          recent.delete(k);
        }
        order = new Map([...shapes.keys()].map((k, i) => [k, i]));
        const fresh = list2.filter((k) => shapes.has(k)).map((k) => measure2(shapes.get(k)));
        for (const s of fresh) {
          sites.set(s.key, s);
          links.set(s.key, /* @__PURE__ */ new Map());
          if (s.geo.area > 0) cells2.add(s.key, s.geo.box);
        }
        for (const s of fresh) join(s, true);
        step = 0;
      }
    };
  }
  class Fail extends Error {
    constructor(code2, at = "") {
      super(code2 + " " + at);
      this.code = code2;
      this.at = at;
    }
    code;
    at;
  }
  const fail$1 = (code2, at = "") => {
    throw new Fail(code2, at);
  };
  const zoneFacet = (layer) => `zone/${layer}`;
  const parts = (v) => !v ? [] : v[0] === "[" ? JSON.parse(v) : [[v, 1]];
  const encode = (s) => !s.length ? "" : s.length === 1 && s[0][1] > 1 - 1e-9 ? s[0][0] : JSON.stringify(s);
  const code = (t) => {
    let h = 2166136261;
    for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
    h ^= h >>> 15;
    h = Math.imul(h, 2246822507);
    return (h ^ h >>> 13) >>> 0;
  };
  const color = (n) => "#" + (n & 16777215).toString(16).padStart(6, "0");
  function createAtlas(input) {
    const shapes = new Map(input.shapes.map((s) => [s.key, s])), opened = openDoc(input.saved, new Set(shapes.keys()));
    const doc = opened.doc, elsewhere = new Set(input.elsewhere ?? []);
    const owners = table(Object.entries(input.owners ?? {}).filter(([k, v]) => shapes.has(k) && idText(v)));
    const added = /* @__PURE__ */ new Map();
    let revision = 0, topology = null, silent = 0;
    const versions = /* @__PURE__ */ new Map(), listeners = /* @__PURE__ */ new Set();
    const stamp = (k) => versions.set(k, (versions.get(k) ?? 0) + 1);
    const topo = () => topology ??= createTopology(shapes, input.viewBox);
    const layerOf = (f) => doc.layers[f.slice(5)];
    function read(f, key) {
      if (f === "owner") return owners[key] ?? "";
      if (f === "control" || f === "occupier" || f === "admin") return doc[f][key] ?? "";
      if (f === "claims" || f === "shared") return doc[f][key] ? JSON.stringify(doc[f][key]) : "";
      if (f === "parent") return doc.units[key]?.parent ?? "";
      const v = layerOf(f)?.of[key];
      return v === void 0 ? "" : typeof v === "string" ? v : JSON.stringify(v);
    }
    function write(f, key, v) {
      const set = (t, x) => {
        if (v) t[key] = x;
        else delete t[key];
      };
      if (f === "owner") set(owners, v);
      else if (f === "control" || f === "occupier" || f === "admin") set(doc[f], v);
      else if (f === "claims") set(doc.claims, v ? JSON.parse(v) : []);
      else if (f === "shared") set(doc.shared, v ? JSON.parse(v) : []);
      else if (f === "parent") {
        const u = doc.units[key];
        if (u) {
          if (v) u.parent = v;
          else delete u.parent;
        }
      } else {
        const l = layerOf(f);
        if (l) set(l.of, v[0] === "[" ? JSON.parse(v) : v);
      }
    }
    const index = /* @__PURE__ */ new Map();
    const groups = (f, v) => f === "claims" ? v ? JSON.parse(v) : [""] : f === "shared" || f.startsWith("zone/") ? v ? parts(v).map((p) => p[0]) : [""] : [v];
    function membership(f) {
      let m = index.get(f);
      if (!m) {
        index.set(f, m = /* @__PURE__ */ new Map());
        for (const k of f === "parent" ? Object.keys(doc.units) : shapes.keys()) for (const g of groups(f, read(f, k))) {
          const s = m.get(g);
          if (s) s.add(k);
          else m.set(g, /* @__PURE__ */ new Set([k]));
        }
      }
      return m;
    }
    function shift(f, key, from, to) {
      const m = index.get(f);
      if (!m) return;
      if (from != null) for (const g of groups(f, from)) {
        const s = m.get(g);
        s?.delete(key);
        if (s && !s.size) m.delete(g);
      }
      if (to != null) for (const g of groups(f, to)) {
        const s = m.get(g);
        if (s) s.add(key);
        else m.set(g, /* @__PURE__ */ new Set([key]));
      }
    }
    function put(f, key, v) {
      const from = read(f, key);
      if (from === v) return from;
      shift(f, key, from, v);
      write(f, key, v);
      return from;
    }
    const has = (k) => shapes.has(k);
    const record = (k) => doc.records[k] ?? {};
    function value(k, f) {
      const out = input.external?.[f]?.(k);
      if (out != null) return { value: out, origin: "external" };
      const own2 = record(k)[f];
      return own2 != null ? { value: own2, origin: "record" } : null;
    }
    const kind = (k) => {
      const r = record(k);
      return r.kind ?? (r.terrain === "ocean" ? "sea" : r.terrain === "water" ? "lake" : "land");
    };
    let seaRev = -1, seas = false;
    const hasSea = () => {
      if (seaRev !== revision) {
        seaRev = revision;
        seas = [...shapes.keys()].some((k) => kind(k) === "sea");
      }
      return seas;
    };
    function coast(k) {
      const r = value(k, "coast");
      if (r) return r;
      if (!has(k)) return null;
      if (kind(k) === "sea") return { value: true, origin: "derived" };
      const t = topo(), b = t.borders(k);
      if (hasSea()) return { value: [...b.keys()].some((j) => kind(j) === "sea"), origin: "derived" };
      const s = t.site(k), shared = [...b.values()].reduce((n, v) => n + v, 0);
      return { value: s.outer > 0 && shared < s.outer * 0.88, origin: "derived" };
    }
    const owner = (k) => owners[k] ?? "";
    const controller = (k) => doc.occupier[k] || doc.control[k] || owner(k);
    const nameOf = (k, lang = "") => lang && record(k).names?.[lang] || added.get(k) || input.names?.(k) || Object.values(record(k).names ?? {})[0] || k;
    const labelOf = (x, lang = "") => x ? lang && x.names?.[lang] || x.name || Object.values(x.names ?? {})[0] || x.id : "";
    const rank = (level) => doc.levels.findIndex((l) => l.id === level);
    function lineage(id2) {
      const out = [];
      for (let u = id2 ? doc.units[id2] : void 0; u && !out.includes(u); u = u.parent ? doc.units[u.parent] : void 0) out.unshift(u);
      return out;
    }
    const place = (k) => ({ country: owner(k), units: lineage(doc.admin[k]), key: k });
    const children = (id2) => [...membership("parent").get(id2) ?? []].map((k) => doc.units[k]).filter(Boolean);
    function unitKeys(id2) {
      const own2 = membership("admin"), out = [], stack = [id2];
      while (stack.length) {
        const u = stack.pop();
        out.push(...own2.get(u) ?? []);
        stack.push(...children(u).map((c) => c.id));
      }
      return out;
    }
    const members = (f, v) => [...membership(f).get(v) ?? []];
    const sharesOf = (k, layer2) => parts(read(zoneFacet(layer2), k));
    function resolve(k) {
      for (let n = 0; n < 1e3 && !shapes.has(k); n++) {
        if (!doc.retired[k]) return null;
        k = doc.retired[k];
      }
      return shapes.has(k) ? k : null;
    }
    function area(k) {
      const r = value(k, "surface");
      if (r) return r;
      const s = doc.scale == null ? void 0 : topo().site(k);
      return s ? { value: s.geo.area * doc.scale ** 2, origin: "derived" } : null;
    }
    function density(k) {
      const p = value(k, "population"), a = area(k);
      return p && a && a.value > 0 ? p.value / a.value : null;
    }
    const capital = (id2) => doc.capitals[id2] ?? members("owner", id2).find((k) => obj(shapes.get(k).province).city === 3) ?? null;
    let ids = null;
    function palette() {
      if (ids) return ids;
      const used = /* @__PURE__ */ new Map(), rest = [];
      for (const k of shapes.keys()) {
        const own2 = doc.records[k]?.rgb ?? (/^rgb_[\da-f]{6}$/i.test(k) ? "#" + k.slice(4).toLowerCase() : "");
        if (own2 && !used.has(own2)) used.set(own2, k);
        else rest.push(k);
      }
      for (const k of rest.sort()) {
        let n = code(k), c = color(n);
        for (; used.has(c) || c === "#000000" || c === "#ffffff"; c = color(++n)) {
        }
        used.set(c, k);
        if (c !== color(code(k)) || doc.records[k]?.rgb) (doc.records[k] ??= {}).rgb = c;
      }
      return ids = used;
    }
    const colors = /* @__PURE__ */ new Map();
    let colored = null;
    function idColor(k) {
      const p = palette();
      if (colored !== p) {
        colored = p;
        colors.clear();
        for (const [c, j] of p) colors.set(j, c);
      }
      return colors.get(k) ?? "";
    }
    const next = (d, p, taken) => {
      const was = doc.serial;
      let id2 = "";
      do
        id2 = p + (++doc.serial).toString(36);
      while (taken(id2));
      d.undo.push(() => {
        doc.serial = was;
      });
      return id2;
    };
    function change(d, f, key, to) {
      const from = put(f, key, to);
      if (from === to) return;
      d.changes.push({ facet: f, key, from, to });
      d.undo.push(() => {
        put(f, key, from);
      });
    }
    function swap(d, t, k, v) {
      const had = Object.hasOwn(t, k), old = t[k];
      if (v === void 0) delete t[k];
      else t[k] = v;
      d.undo.push(() => {
        if (had) t[k] = old;
        else delete t[k];
      });
    }
    const provinces = (keys) => {
      const list2 = [...new Set(arr(keys))];
      if (!list2.length) fail$1("empty");
      for (const k of list2) if (!has(k)) fail$1("unknown-province", String(k));
      return list2;
    };
    const country = (id2, none = true) => {
      if (id2 === "" && none) return "";
      if (!idText(id2) || input.country && !input.country(id2)) fail$1("unknown-country", String(id2));
      return id2;
    };
    const free = (f, keys) => {
      if (input.managed) {
        for (const k of keys) if (input.managed(f, k)) fail$1("managed", k);
      }
    };
    const unit = (id2) => doc.units[String(id2)] ?? fail$1("unknown-unit", String(id2));
    const layer = (id2) => doc.layers[String(id2)] ?? fail$1("unknown-layer", String(id2));
    const zone = (l, id2) => l.zones[String(id2)] ?? fail$1("unknown-zone", String(id2));
    const editable = (id2) => {
      const l = layer(id2);
      if (l.external && (!input.managed || input.managed(zoneFacet(l.id), ""))) fail$1("managed", l.id);
      return l;
    };
    const parent = (level, id2) => {
      const u = unit(id2);
      return rank(u.level) < rank(level) ? u.id : fail$1("bad-parent", u.id);
    };
    function shares(v, known) {
      const s = cleanShares(v, known);
      return s ?? fail$1("shares");
    }
    function apply(d, c) {
      switch (c.do) {
        case "transfer": {
          const to = country(c.to), keys = provinces(c.keys);
          free("owner", keys);
          for (const k of keys) {
            change(d, "owner", k, to);
            if (doc.control[k] === to) change(d, "control", k, "");
            if (doc.occupier[k] === to) {
              free("occupier", [k]);
              change(d, "occupier", k, "");
            }
          }
          break;
        }
        case "control":
        case "occupy": {
          const to = country(c.to), keys = provinces(c.keys), f = c.do === "control" ? "control" : "occupier";
          free(f, keys);
          for (const k of keys) change(d, f, k, to === owner(k) ? "" : to);
          break;
        }
        case "claim": {
          const by = country(c.by, false), keys = provinces(c.keys);
          free("claims", keys);
          for (const k of keys) {
            const l = new Set(doc.claims[k] ?? []);
            if (c.on) l.add(by);
            else l.delete(by);
            change(d, "claims", k, l.size ? JSON.stringify([...l].sort()) : "");
          }
          break;
        }
        case "share": {
          const keys = provinces(c.keys), s = shares(c.parts, (id2) => idText(id2) && (!input.country || input.country(id2)));
          for (const k of keys) change(d, "shared", k, s.length > 1 ? JSON.stringify(s) : "");
          break;
        }
        case "country.merge": {
          const from = country(c.from, false), to = country(c.to, false);
          if (from === to) fail$1("same", from);
          const keys = members("owner", from);
          free("owner", keys);
          for (const k of keys) change(d, "owner", k, to);
          for (const f of ["control", "occupier"]) for (const k of shapes.keys()) {
            const v = doc[f][k] === from ? to : doc[f][k];
            if (v && v === owner(k)) {
              free(f, [k]);
              change(d, f, k, "");
            } else if (v && v !== doc[f][k]) {
              free(f, [k]);
              change(d, f, k, v);
            }
          }
          for (const k of members("claims", from)) {
            const l = [...new Set(doc.claims[k].map((x) => x === from ? to : x))].sort();
            change(d, "claims", k, JSON.stringify(l));
          }
          for (const k of members("shared", from)) {
            const l = shares(doc.shared[k].map(([x, w]) => [x === from ? to : x, w]), idText);
            change(d, "shared", k, l.length > 1 ? JSON.stringify(l) : "");
          }
          for (const u of Object.values(doc.units)) if (u.country === from) {
            swap(d, doc.units, u.id, { ...u, country: to });
            d.definitions.add("units");
          }
          if (doc.capitals[from]) {
            swap(d, doc.capitals, from, void 0);
            d.definitions.add("capitals");
          }
          break;
        }
        case "country.capital": {
          const id2 = country(c.country, false);
          if (c.key != null && !has(c.key)) fail$1("unknown-province", String(c.key));
          swap(d, doc.capitals, id2, c.key ?? void 0);
          d.definitions.add("capitals");
          break;
        }
        case "assign": {
          const keys = provinces(c.keys), to = c.unit === "" ? "" : unit(c.unit).id;
          for (const k of keys) change(d, "admin", k, to);
          break;
        }
        case "unit.add": {
          const v = obj(c.unit), id2 = v.id == null ? next(d, "u", (x) => !!doc.units[x]) : slug(v.id) ? v.id : fail$1("bad-id", String(v.id));
          if (doc.units[id2]) fail$1("duplicate", id2);
          const u = cleanUnit(id2, v);
          if (!u || rank(u.level) < 0 || !u.name) return void fail$1("bad-value", id2);
          if (v.parent) u.parent = parent(u.level, v.parent);
          if (u.capital && !has(u.capital)) fail$1("unknown-province", u.capital);
          if (u.country) country(u.country);
          const to = u.parent;
          delete u.parent;
          swap(d, doc.units, id2, u);
          shift("parent", id2, null, "");
          d.undo.push(() => shift("parent", id2, read("parent", id2), null));
          if (to) change(d, "parent", id2, to);
          d.definitions.add("units");
          d.created.push(id2);
          if (c.keys?.length) for (const k of provinces(c.keys)) change(d, "admin", k, id2);
          break;
        }
        case "unit.update": {
          const u = unit(c.id), p = obj(c.patch), v = cleanUnit(u.id, { ...u, ...p, level: u.level });
          if (!v.name) fail$1("bad-value", u.id);
          if (p.color != null && !hex(p.color)) fail$1("bad-value", "color");
          if (v.capital && !has(v.capital)) fail$1("unknown-province", v.capital);
          if (v.country && p.country) country(v.country);
          if (u.parent) v.parent = u.parent;
          else delete v.parent;
          swap(d, doc.units, u.id, v);
          if ("parent" in p) change(d, "parent", u.id, p.parent ? parent(u.level, p.parent) : "");
          d.definitions.add("units");
          break;
        }
        case "unit.remove": {
          const u = unit(c.id), up = u.parent ?? "";
          for (const x of children(u.id)) change(d, "parent", x.id, up);
          for (const k of members("admin", u.id)) change(d, "admin", k, up);
          retire(d, u.id);
          break;
        }
        case "unit.merge": {
          const to = unit(c.to), from = [...new Set(arr(c.from))].map(unit).filter((u) => u !== to);
          if (!from.length) fail$1("same", to.id);
          for (const u of from) {
            if (lineage(to.id).includes(u) || rank(u.level) !== rank(to.level)) fail$1("bad-parent", u.id);
            for (const x of children(u.id)) change(d, "parent", x.id, to.id);
            for (const k of members("admin", u.id)) change(d, "admin", k, to.id);
            retire(d, u.id);
          }
          break;
        }
        case "levels": {
          const l = cleanLevels(c.levels), was = doc.levels;
          if (!l.length || l.length !== arr(c.levels).length) fail$1("bad-value", "levels");
          for (const u of Object.values(doc.units)) {
            const at2 = l.findIndex((x) => x.id === u.level), up = u.parent ? l.findIndex((x) => x.id === doc.units[u.parent].level) : -1;
            if (at2 < 0) fail$1("in-use", u.level);
            if (up >= at2) fail$1("bad-parent", u.id);
          }
          doc.levels = l;
          d.undo.push(() => {
            doc.levels = was;
          });
          d.definitions.add("levels");
          break;
        }
        case "layer.add": {
          const v = obj(c.layer), id2 = slug(v.id) && !v.id.startsWith("ext.") ? v.id : fail$1("bad-id", String(v.id)), k = LAYER_KINDS.find((x) => x === v.kind);
          if (doc.layers[id2]) fail$1("duplicate", id2);
          if (!k || !text(v.name)) return void fail$1("bad-value", id2);
          const zones = table(Object.entries(obj(v.zones)).map(([z, x]) => [z, cleanZone(z, x) ?? fail$1("bad-value", z)]));
          swap(d, doc.layers, id2, { id: id2, kind: k, name: text(v.name), ...v.mixed === true ? { mixed: true } : {}, ...obj(v.names) && v.names ? { names: v.names } : {}, basis: v.basis === "area" ? "area" : "population", zones, of: table() });
          index.delete(zoneFacet(id2));
          d.undo.push(() => {
            index.delete(zoneFacet(id2));
          });
          for (const [key, m] of Object.entries(obj(v.of))) {
            provinces([key]);
            change(d, zoneFacet(id2), key, encode(shares(typeof m === "string" ? [[m, 1]] : m, (z) => !!zones[z])));
          }
          d.definitions.add("layers");
          d.created.push(id2);
          break;
        }
        case "layer.update": {
          const l = editable(c.id), p = obj(c.patch), mixed = "mixed" in p ? p.mixed === true : !!l.mixed;
          if (!mixed && Object.values(l.of).some((v) => typeof v !== "string")) fail$1("in-use", l.id);
          const { mixed: _m, ...rest } = l;
          swap(d, doc.layers, l.id, { ...rest, ...text(p.name) ? { name: text(p.name) } : {}, ...p.names ? { names: p.names } : {}, ...p.basis === "area" || p.basis === "population" ? { basis: p.basis } : {}, ...mixed ? { mixed: true } : {} });
          d.definitions.add("layers");
          break;
        }
        case "layer.remove": {
          const l = editable(c.id);
          for (const k of Object.keys(l.of)) change(d, zoneFacet(l.id), k, "");
          swap(d, doc.layers, l.id, void 0);
          d.definitions.add("layers");
          break;
        }
        case "zone.add": {
          const l = editable(c.layer), v = obj(c.zone), id2 = v.id == null ? next(d, "z", (x) => !!l.zones[x]) : slug(v.id) ? v.id : fail$1("bad-id", String(v.id));
          if (l.zones[id2]) fail$1("duplicate", id2);
          const z = cleanZone(id2, v);
          if (!z?.name) return void fail$1("bad-value", id2);
          swap(d, l.zones, id2, z);
          d.definitions.add("layers");
          d.created.push(id2);
          if (c.keys?.length) for (const k of provinces(c.keys)) change(d, zoneFacet(l.id), k, id2);
          break;
        }
        case "zone.update": {
          const l = editable(c.layer), z = zone(l, c.id), v = cleanZone(z.id, { ...z, ...obj(c.patch) });
          if (!v.name) fail$1("bad-value", z.id);
          swap(d, l.zones, z.id, v);
          d.definitions.add("layers");
          break;
        }
        case "zone.remove":
        case "zone.merge": {
          const l = editable(c.layer), to = c.do === "zone.merge" ? zone(l, c.to).id : "", from = (c.do === "zone.merge" ? [...new Set(arr(c.from))] : [c.id]).map((id2) => zone(l, id2)).filter((z) => z.id !== to);
          if (!from.length) fail$1("same", to);
          for (const z of from) {
            for (const k of members(zoneFacet(l.id), z.id)) {
              const rest = sharesOf(k, l.id).flatMap(([id2, w]) => id2 !== z.id ? [[id2, w]] : to ? [[to, w]] : []);
              change(d, zoneFacet(l.id), k, encode(cleanShares(rest, () => true)));
            }
            swap(d, l.zones, z.id, void 0);
          }
          d.definitions.add("layers");
          break;
        }
        case "zone.assign": {
          const l = editable(c.layer), to = c.zone === "" ? "" : zone(l, c.zone).id;
          for (const k of provinces(c.keys)) change(d, zoneFacet(l.id), k, to);
          break;
        }
        case "zone.shares": {
          const l = editable(c.layer), [k] = provinces([c.key]), s = shares(c.parts, (z) => !!l.zones[z]);
          if (!l.mixed && (s.length > 1 || s[0] && s[0][1] < 1 - 1e-9)) fail$1("shares", l.id);
          change(d, zoneFacet(l.id), k, encode(s));
          break;
        }
        case "record": {
          const keys = provinces(c.keys), rows2 = Object.entries(obj(c.patch)).map(([f, v]) => {
            if (!Object.hasOwn(FIELDS, f)) fail$1("bad-value", f);
            const x = v === null ? void 0 : readField(f, v);
            if (v !== null && x === void 0) fail$1("bad-value", f);
            return [f, x];
          });
          for (const [f] of rows2) for (const k of keys) if (input.fixed?.(f, k)) fail$1("managed", k);
          for (const k of keys) {
            const r = { ...record(k) };
            for (const [f, x] of rows2) {
              if (f === "rgb" && x) {
                const at2 = palette().get(x);
                if (at2 && at2 !== k) fail$1("duplicate", x);
              }
              if (x === void 0) delete r[f];
              else r[f] = structuredClone(x);
              if (Array.isArray(r.partial)) {
                const left = r.partial.filter((p) => p !== f);
                if (left.length) r.partial = left;
                else delete r.partial;
              }
            }
            swap(d, doc.records, k, Object.keys(r).length ? r : void 0);
            d.records.add(k);
          }
          break;
        }
        case "migrate": {
          const [from] = provinces([c.from]), [to] = provinces([c.to]), a = value(from, "population"), b = value(to, "population");
          if (from === to) fail$1("same", from);
          if (!a || !b || !(finite(c.people) && c.people > 0 && Math.round(c.people) <= a.value)) return void fail$1("bad-value", "people");
          for (const k of [from, to]) if (input.fixed?.("population", k)) fail$1("managed", k);
          const n = Math.round(c.people);
          swap(d, doc.records, from, { ...record(from), population: a.value - n });
          swap(d, doc.records, to, { ...record(to), population: b.value + n });
          d.records.add(from);
          d.records.add(to);
          break;
        }
        case "scale": {
          const was = doc.scale;
          if (c.km !== null && !(finite(c.km) && c.km > 0)) fail$1("bad-value", "scale");
          doc.scale = c.km;
          d.undo.push(() => {
            doc.scale = was;
          });
          d.definitions.add("scale");
          break;
        }
        case "link.add":
        case "link.update":
        case "link.remove": {
          const was = doc.links, at2 = c.do === "link.add" ? -1 : was.findIndex((l2) => l2.id === c.id);
          if (c.do !== "link.add" && at2 < 0) fail$1("unknown-link", c.id);
          d.undo.push(() => {
            doc.links = was;
          });
          d.definitions.add("links");
          if (c.do === "link.remove") {
            doc.links = was.filter((_, i) => i !== at2);
            break;
          }
          const raw = c.do === "link.add" ? { ...c.link, id: c.link.id ?? next(d, "l", (x) => was.some((l2) => l2.id === x)) } : { ...was[at2], ...obj(c.patch), id: c.id };
          for (const k of [raw.a, raw.b]) if (!has(k)) fail$1("unknown-province", String(k));
          if (raw.a === raw.b) fail$1("same", raw.a);
          const l = cleanLink(raw);
          if (!l) return void fail$1("bad-value", String(raw.id));
          if (c.do === "link.add" && was.some((x) => x.id === l.id)) fail$1("duplicate", l.id);
          doc.links = at2 < 0 ? [...was, l] : was.map((x, i) => i === at2 ? l : x);
          if (at2 < 0) d.created.push(l.id);
          break;
        }
        case "split":
          split(d, c);
          break;
        case "merge":
          merge2(d, c);
          break;
        default:
          fail$1("bad-value", String(c?.do));
      }
    }
    function retire(d, id2) {
      const was = read("parent", id2);
      shift("parent", id2, was, null);
      d.undo.push(() => shift("parent", id2, null, was));
      swap(d, doc.units, id2, void 0);
      d.definitions.add("units");
    }
    const perProvince2 = () => ["owner", "control", "occupier", "claims", "shared", "admin", ...Object.keys(doc.layers).map(zoneFacet)];
    const inner = () => perProvince2().filter((f) => !layerOf(f)?.external);
    const settled = (keys) => {
      for (const k of keys) for (const f of ["population", "output"]) if (input.fixed?.(f, k)) fail$1("managed", k);
    };
    function reshape(d) {
      if (d.structure) fail$1("bad-value", "structure");
      return d.structure = { removed: [], added: [], shapes: table(), records: table(), facets: table(), reshaped: /* @__PURE__ */ new Set(), parent: table(), successor: table(), share: table() };
    }
    function place2(d, key, s, after) {
      const was = [...shapes];
      d.undo.push(() => {
        shapes.clear();
        for (const [k, v] of was) shapes.set(k, v);
      });
      if (!s) shapes.delete(key);
      else if (shapes.has(key)) shapes.set(key, s);
      else {
        shapes.clear();
        for (const [k, v] of was) {
          shapes.set(k, v);
          if (k === after) shapes.set(key, s);
        }
      }
    }
    function split(d, c) {
      const [key] = provinces([c.key]), base = shapes.get(key), line = c.line;
      if (!Array.isArray(line) || line.length !== 2 || !line.every((p) => Array.isArray(p) && p.length === 2 && p.every(finite))) fail$1("bad-value", "line");
      for (const f of inner()) if (read(f, key)) free(f, [key]);
      settled([key]);
      const halves = cut(rings(base), line) ?? fail$1("no-cut", key);
      if (c.weights && (c.weights.length !== 2 || !c.weights.every((w) => finite(w) && w >= 0) || !(c.weights[0] + c.weights[1] > 0))) fail$1("bad-value", "weights");
      const areas = halves.map(areaOf), order = areas[0] >= areas[1] ? [0, 1] : [1, 0];
      const s = reshape(d), taken = (k) => shapes.has(k) || !!doc.retired[k] || doc.history.some((e) => e.structure && [...e.structure.added, ...e.structure.removed].includes(k));
      const stem2 = key.replace(/\.p[\da-z]+$/, ""), fresh = next(d, stem2 + ".p", taken);
      const made = splitRecord(record(key), order.map((i) => (c.weights ?? areas)[i]), order.map((i) => areas[i]));
      s.shapes[key] = base;
      s.records[key] = structuredClone(record(key));
      s.added = [fresh];
      s.reshaped.add(key);
      s.reshaped.add(fresh);
      s.parent[fresh] = key;
      const ratio = c.weights ?? areas, whole = ratio[0] + ratio[1];
      s.share[key] = ratio[order[0]] / whole;
      s.share[fresh] = ratio[order[1]] / whole;
      const used = palette();
      let hue = code(fresh);
      while (used.has(color(hue)) || ["#000000", "#ffffff"].includes(color(hue))) hue++;
      if (color(hue) !== color(code(fresh))) made[1].rgb = color(hue);
      place2(d, key, toShape(base, key, halves[order[0]]));
      place2(d, fresh, toShape(base, fresh, halves[order[1]]), key);
      [key, fresh].forEach((k, i) => {
        const label2 = text(c.names?.[order[i]]);
        if (label2 || i) {
          const was = added.get(k);
          added.set(k, label2 || nameOf(key) + " 2");
          d.undo.push(() => {
            if (was == null) added.delete(k);
            else added.set(k, was);
          });
        }
        swap(d, doc.records, k, Object.keys(made[i]).length ? made[i] : void 0);
        d.records.add(k);
      });
      for (const f of perProvince2()) {
        const v = read(f, key);
        write(f, fresh, v);
        shift(f, fresh, null, v);
        d.undo.push(() => {
          shift(f, fresh, v, null);
          write(f, fresh, "");
        });
      }
      relink(d, key, [key, fresh]);
      d.created.push(fresh);
    }
    function relink(d, key, to) {
      const was = doc.links, at2 = (k) => {
        const r = rings(shapes.get(k))[0] ?? [];
        return r.reduce((n, p) => [n[0] + p[0] / r.length, n[1] + p[1] / r.length], [0, 0]);
      };
      if (!was.some((l) => l.a === key || l.b === key)) return;
      d.undo.push(() => {
        doc.links = was;
      });
      const best = (other) => {
        const o = at2(other);
        return [...to].sort((p, q) => Math.hypot(at2(p)[0] - o[0], at2(p)[1] - o[1]) - Math.hypot(at2(q)[0] - o[0], at2(q)[1] - o[1]))[0];
      };
      doc.links = was.map((l) => l.a === key ? { ...l, a: best(l.b) } : l.b === key ? { ...l, b: best(l.a) } : l);
      d.definitions.add("links");
    }
    function merge2(d, c) {
      const into = provinces([c.into])[0], keys = [into, ...provinces(c.keys).filter((k) => k !== into)], gone = keys.slice(1);
      if (!gone.length) fail$1("same", into);
      for (const f of ["owner", "control", "occupier", "shared"]) for (const k of gone) if (read(f, k) !== read(f, into)) fail$1("mixed-owner", k);
      for (const f of inner()) for (const k of keys) if (read(f, k)) free(f, [k]);
      settled(keys);
      const t = topo(), seen = /* @__PURE__ */ new Set([into]), stack = [into];
      while (stack.length) for (const j of t.borders(stack.pop()).keys()) if (keys.includes(j) && !seen.has(j)) {
        seen.add(j);
        stack.push(j);
      }
      for (const k of gone) if (!seen.has(k) && [...t.borders(k).keys()].some((j) => kind(j) !== "sea")) fail$1("apart", k);
      const list2 = keys.map((k) => ({ record: full(k), area: t.site(k).geo.area })), all2 = list2.reduce((n, p) => n + p.area, 0);
      for (const l of Object.values(doc.layers)) {
        const f = zoneFacet(l.id), now = new Set(keys.map((k) => read(f, k)));
        if (now.size < 2) continue;
        if (!l.mixed && !c.mix) fail$1("mixed-zone", l.id);
        const people = l.basis === "population" && list2.every((p) => p.record.population != null) && list2.some((p) => p.record.population > 0);
        const weight = list2.map((p) => people ? p.record.population : p.area), sum = weight.reduce((a, b) => a + b, 0) || all2 || 1, rows2 = /* @__PURE__ */ new Map();
        keys.forEach((k, i) => sharesOf(k, l.id).forEach(([z, w]) => rows2.set(z, (rows2.get(z) ?? 0) + w * weight[i] / sum)));
        const mixed = [...rows2].map(([z, w]) => [z, Math.min(1, w)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
        change(d, f, into, l.mixed ? encode(mixed) : mixed[0]?.[0] ?? "");
      }
      const claims = [...new Set(keys.flatMap((k) => doc.claims[k] ?? []))].sort();
      change(d, "claims", into, claims.length ? JSON.stringify(claims) : "");
      const s = reshape(d), merged = mergeRecords(list2);
      s.removed = gone;
      s.reshaped.add(into);
      for (const k of keys) {
        s.shapes[k] = shapes.get(k);
        s.records[k] = structuredClone(record(k));
      }
      palette();
      const outline2 = dissolve(keys.map((k) => rings(shapes.get(k))));
      for (const k of gone) {
        s.facets[k] = Object.fromEntries(perProvince2().map((f) => [f, read(f, k)]).filter(([, v]) => v));
        for (const f of perProvince2()) {
          const v = read(f, k);
          shift(f, k, v, null);
          write(f, k, "");
          d.undo.push(() => {
            write(f, k, v);
            shift(f, k, null, v);
          });
        }
        swap(d, doc.records, k, void 0);
        swap(d, doc.retired, k, into);
        s.successor[k] = into;
        place2(d, k, null);
      }
      place2(d, into, toShape(shapes.get(into), into, outline2));
      swap(d, doc.records, into, Object.keys(merged).length ? merged : void 0);
      d.records.add(into);
      const was = doc.links, move = (k) => gone.includes(k) ? into : k;
      if (was.some((l) => gone.includes(l.a) || gone.includes(l.b))) {
        d.undo.push(() => {
          doc.links = was;
        });
        doc.links = was.map((l) => ({ ...l, a: move(l.a), b: move(l.b) })).filter((l) => l.a !== l.b);
        d.definitions.add("links");
      }
      for (const u of Object.values(doc.units)) if (u.capital && gone.includes(u.capital)) {
        swap(d, doc.units, u.id, { ...u, capital: into });
        d.definitions.add("units");
      }
      for (const [id2, k] of Object.entries(doc.capitals)) if (gone.includes(k)) {
        swap(d, doc.capitals, id2, into);
        d.definitions.add("capitals");
      }
    }
    function full(k) {
      const r = { ...record(k) };
      for (const f of Object.keys(input.external ?? {})) {
        const v = value(k, f);
        if (v) r[f] = v.value;
      }
      return r;
    }
    const draft = () => ({ changes: [], records: /* @__PURE__ */ new Set(), definitions: /* @__PURE__ */ new Set(), undo: [], created: [], structure: null });
    function commit(d, meta) {
      const changes = net(d.changes), s = d.structure, source = text(meta.source, 40) || "edit", day2 = finite(meta.day) ? Math.round(meta.day) : null;
      if (s) {
        topology?.update([...s.removed, ...s.reshaped]);
        ids = null;
      } else if ([...d.records].length) ids = null;
      revision++;
      for (const f of new Set(changes.map((c) => c.facet))) stamp(f);
      if (d.records.size) stamp("records");
      for (const x of d.definitions) stamp(x);
      if (s) stamp("shapes");
      const dated = changes.filter((c) => c.facet !== "parent" || doc.units[c.key]);
      if (meta.record !== false && (dated.length || s)) {
        const kind2 = meta.kind ?? (s ? s.added.length ? "split" : "merge" : kindOf(dated, (f) => layerOf(f)?.kind === "electoral")), last = days(doc.history).at(-1) ?? -Infinity;
        const entry2 = { id: "h" + (++doc.serial).toString(36), day: day2 == null ? null : Math.max(day2, Number.isFinite(last) ? last : day2), kind: kind2, source, ...text(meta.note, 400) ? { note: text(meta.note, 400) } : {}, changes: pack(dated) };
        if (s) entry2.structure = { removed: s.removed, added: s.added, shapes: s.shapes, records: s.records, facets: s.facets };
        doc.history.push(entry2);
        if (doc.history.length > 3e3) doc.history = compact(doc.history);
        stamp("history");
      }
      const event = {
        revision,
        source,
        day: day2,
        changes,
        records: [...d.records],
        definitions: [...d.definitions],
        structure: s ? { removed: s.removed, added: s.added, reshaped: [...s.reshaped], successor: s.successor, parent: s.parent, share: s.share } : null
      };
      if (!silent) for (const f of [...listeners]) {
        try {
          f(event);
        } catch (x) {
          console.error("[geography]", x);
        }
      }
      return event;
    }
    function edit(commands, meta = {}) {
      const d = draft();
      try {
        if (opened.newer) fail$1("managed", "version");
        const list2 = Array.isArray(commands) ? commands : [commands];
        if (!list2.length) fail$1("empty");
        for (const c of list2) apply(d, c);
        if (!meta.kind && list2.some((c) => c.do === "country.merge")) meta = { ...meta, kind: "unify" };
      } catch (x) {
        for (const u of d.undo.reverse()) u();
        if (x instanceof Fail) return { ok: false, code: x.code, at: x.at };
        throw x;
      }
      return { ok: true, event: commit(d, meta), created: d.created };
    }
    function sync(rows2, meta = {}) {
      const d = draft();
      for (const { facet, values } of rows2) for (const k of shapes.keys()) change(d, facet, k, values[k] ?? "");
      return d.changes.length ? commit(d, { source: "sync", record: false, ...meta }) : null;
    }
    function syncRecords(rows2, fields) {
      let n = 0;
      for (const [k, v] of rows2) {
        if (!has(k)) continue;
        const now = { ...record(k) }, clean2 = cleanRecord(v);
        for (const f of fields) if (clean2[f] === void 0) delete now[f];
        else now[f] = clean2[f];
        if (JSON.stringify(now) === JSON.stringify(record(k))) continue;
        n++;
        if (Object.keys(now).length) doc.records[k] = now;
        else delete doc.records[k];
      }
      if (n) {
        revision++;
        stamp("records");
      }
      return n;
    }
    function syncLayer(l, meta = {}) {
      const old = doc.layers[l.id], zones = table(l.zones.flatMap((z) => {
        const c = cleanZone(z.id, z);
        return c ? [[c.id, c]] : [];
      }));
      if (!old) doc.layers[l.id] = { id: l.id, kind: l.kind, name: l.name, basis: "population", external: true, zones, of: table() };
      else if (JSON.stringify(old.zones) !== JSON.stringify(zones) || old.name !== l.name) {
        old.zones = zones;
        old.name = l.name;
        old.external = true;
        revision++;
        stamp("layers");
      } else old.external = true;
      return sync([{ facet: zoneFacet(l.id), values: table(Object.entries(l.of).filter(([, z]) => zones[z])) }], meta);
    }
    function dropLayer(id2) {
      if (doc.layers[id2]?.external) {
        delete doc.layers[id2];
        index.delete(zoneFacet(id2));
        revision++;
        stamp("layers");
      }
    }
    const label = (k, level) => lineage(doc.admin[k]).find((u) => u.level === level)?.name ?? "";
    const projection = (k) => ({ region: label(k, "region"), state: label(k, "state") });
    function adopt(rows2, meta = {}) {
      const d = draft(), byName = /* @__PURE__ */ new Map(), tag = (level, name, up = "") => level + "\n" + name + "\n" + up;
      for (const u of Object.values(doc.units)) if (!byName.has(tag(u.level, u.name, u.parent))) byName.set(tag(u.level, u.name, u.parent), u);
      const ensure = (level, name, up) => {
        const old = byName.get(tag(level, name, up));
        if (old) return old.id;
        const stem2 = level[0] + "_" + code(tag(level, name, up)).toString(36);
        let id2 = stem2;
        for (let n = 2; doc.units[id2]; n++) id2 = stem2 + "_" + n;
        const u = { id: id2, level, name };
        swap(d, doc.units, id2, u);
        shift("parent", id2, null, "");
        if (up) change(d, "parent", id2, up);
        byName.set(tag(level, name, up), u);
        d.definitions.add("units");
        return id2;
      };
      const levels = new Set(doc.levels.map((l) => l.id));
      for (const [k, row2] of rows2) {
        if (!has(k)) continue;
        const now = projection(k), region = levels.has("region") ? row2.region : "", state = levels.has("state") ? row2.state : "";
        if (now.region === region && now.state === state) continue;
        const top = region ? ensure("region", region, "") : "";
        change(d, "admin", k, state ? ensure("state", state, top) : top);
      }
      return d.changes.length || d.definitions.size ? commit(d, { source: "map", record: false, ...meta }) : null;
    }
    function renameCountries(map) {
      const to = (id2) => map.get(id2) ?? id2, all2 = (f, v) => !v ? v : f === "claims" ? JSON.stringify([...new Set(JSON.parse(v).map(to))].sort()) : f === "shared" ? JSON.stringify(JSON.parse(v).map(([a, w]) => [to(a), w])) : to(v);
      const mine = ["owner", "control", "occupier", "claims", "shared"];
      for (const f of mine) for (const k of shapes.keys()) put(f, k, all2(f, read(f, k)));
      for (const u of Object.values(doc.units)) if (u.country) u.country = to(u.country);
      doc.capitals = table(Object.entries(doc.capitals).map(([a, k]) => [to(a), k]));
      for (const e of doc.history) {
        for (const c of e.changes) if (mine.includes(c.facet)) {
          c.from = all2(c.facet, c.from);
          c.to = all2(c.facet, c.to);
        }
        for (const row2 of Object.values(e.structure?.facets ?? {})) for (const f of mine) if (row2[f]) row2[f] = all2(f, row2[f]);
      }
      revision++;
      for (const f of mine) stamp(f);
    }
    function at(day2) {
      const p = rewind(doc.history, until(doc.history, day2)), exists = (k) => shapes.has(k) ? !p.later.has(k) : p.gone.has(k);
      const facet = (f, k) => p.facet(f, k) ?? (shapes.has(k) || f === "parent" ? read(f, k) : "");
      return {
        day: day2,
        has: exists,
        keys: () => [...[...shapes.keys()].filter(exists), ...p.gone],
        facet,
        controller: (k) => facet("occupier", k) || facet("control", k) || facet("owner", k),
        shape: (k) => exists(k) ? p.shape(k) ?? shapes.get(k) : void 0,
        record: (k) => p.record(k) ?? record(k),
        changed: [...p.touched, ...p.gone].filter((k, i, l) => exists(k) && l.indexOf(k) === i)
      };
    }
    function recall(e) {
      try {
        if (!finite(e.day)) fail$1("bad-value", "day");
        if (!e.facet || e.facet === "parent" || e.facet.startsWith("zone/") && !layerOf(e.facet)) fail$1("bad-value", "facet");
        if (typeof e.from !== "string" || typeof e.to !== "string" || e.from === e.to) fail$1("same");
        if (["owner", "control", "occupier"].includes(e.facet)) {
          country(e.from);
          country(e.to);
        } else if (e.facet === "admin") {
          if (e.from) unit(e.from);
          if (e.to) unit(e.to);
        } else if (e.facet.startsWith("zone/")) {
          const l = layerOf(e.facet);
          if (e.from) zone(l, e.from);
          if (e.to) zone(l, e.to);
        } else fail$1("bad-value", "facet");
        if (!e.keys?.length) fail$1("empty");
        const then = at(e.day);
        for (const k of e.keys) {
          if (!then.has(k)) fail$1("unknown-province", k);
          if (then.facet(e.facet, k) !== e.to) fail$1("chain", k);
        }
      } catch (x) {
        if (x instanceof Fail) return { ok: false, code: x.code, at: x.at };
        throw x;
      }
      const list2 = e.keys.map((key) => ({ facet: e.facet, key, from: e.from, to: e.to }));
      const entry2 = { id: "h" + (++doc.serial).toString(36), day: Math.round(e.day), kind: e.kind ?? kindOf(list2, (f) => layerOf(f)?.kind === "electoral"), source: e.source ?? "chronicle", ...text(e.note, 400) ? { note: text(e.note, 400) } : {}, changes: pack(list2) };
      doc.history.splice(until(doc.history, e.day), 0, entry2);
      revision++;
      stamp("history");
      return { ok: true, event: { revision, source: entry2.source, day: entry2.day, changes: [], records: [], structure: null, definitions: [] }, created: [entry2.id] };
    }
    function forget(id2) {
      const i = doc.history.findIndex((e2) => e2.id === id2), e = doc.history[i];
      if (!e) return { ok: false, code: "unknown-entry", at: id2 };
      const mine = new Set(e.changes.flatMap((c) => c.keys.map((k) => c.facet + "\n" + k)));
      if (e.structure || doc.history.slice(0, i).some((x) => x.changes.some((c) => c.keys.some((k) => mine.has(c.facet + "\n" + k))))) return { ok: false, code: "chain", at: id2 };
      doc.history.splice(i, 1);
      revision++;
      stamp("history");
      return { ok: true, event: { revision, source: "chronicle", day: e.day, changes: [], records: [], structure: null, definitions: [] }, created: [] };
    }
    return {
      /** 읽기 전용으로 쓴다. 고치려면 edit */
      doc,
      newer: opened.newer,
      dropped: opened.dropped,
      viewBox: input.viewBox,
      get revision() {
        return revision;
      },
      version: (...k) => k.reduce((n, x) => n + (versions.get(x) ?? 0), 0),
      keys: () => [...shapes.keys()],
      get size() {
        return shapes.size;
      },
      has,
      resolve,
      shape: (k) => shapes.get(k),
      shapes: () => [...shapes.values()],
      name: nameOf,
      label: labelOf,
      record,
      value,
      kind,
      coast,
      area,
      density,
      idColor,
      byColor: (c) => palette().get(c.toLowerCase()) ?? null,
      owner,
      control: (k) => doc.control[k] ?? "",
      occupier: (k) => doc.occupier[k] ?? "",
      controller,
      claims: (k) => doc.claims[k] ?? [],
      shared: (k) => doc.shared[k] ?? [],
      capital,
      place,
      unit: (id2) => doc.units[id2],
      units: (level) => Object.values(doc.units).filter((u) => !level || u.level === level),
      children,
      unitKeys,
      lineage,
      layer: (id2) => doc.layers[id2],
      layers: () => Object.values(doc.layers),
      zones: sharesOf,
      facet: read,
      members,
      groups: (f) => [...membership(f).keys()].filter(Boolean),
      links: () => doc.links,
      get topology() {
        return topo();
      },
      borders: (k) => topo().borders(k),
      pick: (x, y) => topo().at(x, y),
      within: (b) => topo().within(b),
      nearest: (x, y, n = 1, accept) => topo().nearest(x, y, n, accept),
      search(q, limit = 50) {
        const t = q.trim().toLowerCase(), out = [];
        if (t) for (const k of shapes.keys()) {
          if (k.toLowerCase().includes(t) || nameOf(k).toLowerCase().includes(t) || Object.values(record(k).names ?? {}).some((n) => n.toLowerCase().includes(t))) out.push(k);
          if (out.length >= limit) break;
        }
        return out;
      },
      inside: (k, x, y) => shapes.has(k) && inside(rings(shapes.get(k)), x, y),
      /** 밖에서 온 값이 바뀌어 다시 읽어야 할 때 */
      touch(k) {
        revision++;
        stamp(k);
      },
      edit,
      sync,
      syncRecords,
      syncLayer,
      dropLayer,
      adopt,
      projection,
      renameCountries,
      /** 알림 없이 여러 번 고칠 때 */
      quietly(f) {
        silent++;
        try {
          return f();
        } finally {
          silent--;
        }
      },
      subscribe(f) {
        listeners.add(f);
        return () => {
          listeners.delete(f);
        };
      },
      at,
      recall,
      forget,
      history: () => doc.history,
      save: () => opened.newer ? JSON.parse(JSON.stringify(input.saved)) : (palette(), packDoc(doc, elsewhere))
    };
  }
  const FORMAT = "hemicycle-world@1";
  const UNKNOWN = -32768;
  const MAX_CELLS = 16e6;
  const MAX_SIDE = 16384;
  const MAX_PROVINCES = 1e4;
  const LAND = { unknown: 0, land: 1, sea: 2, lake: 3 };
  const GROUNDS = ["", "plains", "forest", "hills", "mountain", "plateau", "desert", "wetland", "farmland", "urban", "ice", "water", "ocean"];
  const CLIMATE_IDS = ["", "tropical", "arid", "temperate", "continental", "polar"];
  const RESOURCES = ["crops", "coal", "oil", "gas", "iron", "metals", "rare"];
  class ForgeError extends Error {
    constructor(code2, values = {}) {
      super(code2 + (Object.keys(values).length ? " " + JSON.stringify(values) : ""));
      this.code = code2;
      this.values = values;
    }
    code;
    values;
  }
  const fail = (code2, values) => {
    throw new ForgeError(code2, values);
  };
  const WORLD_VIEW = { projection: "equirect", west: -180, east: 180, south: -90, north: 90, wrap: true };
  function blankWorld(w, h, o = {}) {
    w = Math.round(w);
    h = Math.round(h);
    if (!(w >= 4 && h >= 4)) fail("tooSmall");
    if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_CELLS) fail("tooLarge", { w, h });
    const n = w * h;
    return {
      format: FORMAT,
      name: o.name ?? "",
      seed: o.seed ?? 1,
      w,
      h,
      view: o.view ?? { ...WORLD_VIEW },
      label: new Int32Array(n),
      land: new Uint8Array(n),
      elevation: new Int16Array(n).fill(UNKNOWN),
      real: new Uint8Array(n),
      ground: new Uint8Array(n),
      climate: new Uint8Array(n),
      rain: new Uint16Array(n),
      origin: { land: "none", label: "none", elevation: "none", climate: "none", ground: "none", rivers: "none" },
      provinces: [],
      states: [],
      regions: [],
      countries: [],
      cities: [],
      rivers: [],
      basins: [],
      palette: {},
      attrs: { columns: [], rows: {} },
      vector: null,
      base: null,
      source: { kind: "fiction", ref: "" }
    };
  }
  const locked = (o) => o === "imported" || o === "edited";
  const toHex = (n) => "#" + (n & 16777215).toString(16).padStart(6, "0");
  const fromHex = (s) => parseInt(s.slice(1), 16);
  const isWater = (v) => v === LAND.sea || v === LAND.lake;
  function around(i, w, h, wrap, out) {
    const x = i % w;
    out[0] = x > 0 ? i - 1 : wrap ? i + w - 1 : -1;
    out[1] = x < w - 1 ? i + 1 : wrap ? i - w + 1 : -1;
    out[2] = i >= w ? i - w : -1;
    out[3] = i < w * (h - 1) ? i + w : -1;
  }
  function latitudes(W) {
    const { view: v, h } = W, out = new Float64Array(h);
    const merc = (d) => Math.log(Math.tan(Math.PI / 4 + Math.max(-85, Math.min(85, d)) * Math.PI / 360));
    const top = merc(v.north), low = merc(v.south), [north, south] = v.projection === "plane" ? v.lat ?? [45, 30] : [v.north, v.south];
    for (let y = 0; y < h; y++) {
      const t = (y + 0.5) / h;
      out[y] = v.projection === "mercator" ? 360 / Math.PI * Math.atan(Math.exp(top + (low - top) * t)) - 90 : north + (south - north) * t;
    }
    return out;
  }
  function cellAreas(W) {
    const { view: v, w, h } = W, lat = latitudes(W), out = new Float64Array(h), deg = 111.195;
    if (v.projection === "plane") return out.fill(((v.km ?? 1e3) / w) ** 2);
    const wide = Math.abs(v.east - v.west) / w;
    for (let y = 0; y < h; y++) {
      const c = Math.max(0.01, Math.cos(lat[y] * Math.PI / 180));
      const high = v.projection === "mercator" ? wide * c : Math.abs(v.north - v.south) / h;
      const across = v.projection === "equal-earth" ? wide * 0.85 : wide * c;
      out[y] = across * high * deg * deg;
    }
    return out;
  }
  const kmPerCell = (W) => {
    const a = cellAreas(W);
    return Math.round(Math.sqrt(a.reduce((x, y) => x + y, 0) / a.length) * 1e3) / 1e3;
  };
  function components(w, h, wrap, take2, same) {
    const n = w * h, id2 = new Int32Array(n).fill(-1), queue = new Int32Array(n), sizes = [], first = [], near = new Int32Array(4);
    for (let s = 0; s < n; s++) {
      if (id2[s] >= 0 || !take2(s)) continue;
      const c = sizes.length;
      let a = 0, b = 0;
      queue[b++] = s;
      id2[s] = c;
      while (a < b) {
        const i = queue[a++];
        around(i, w, h, wrap, near);
        for (let k = 0; k < 4; k++) {
          const j = near[k];
          if (j >= 0 && id2[j] < 0 && take2(j) && same(i, j)) {
            id2[j] = c;
            queue[b++] = j;
          }
        }
      }
      sizes.push(b);
      first.push(s);
    }
    return { id: id2, sizes, first };
  }
  function distance(w, h, wrap, source, from) {
    const n = w * h, d = new Float32Array(n).fill(1e9), D = Math.SQRT2;
    for (let i = 0; i < n; i++) if (source(i)) {
      d[i] = 0;
      if (from) from[i] = i;
    }
    const relax = (i, j, c) => {
      if (d[j] + c < d[i]) {
        d[i] = d[j] + c;
        if (from) from[i] = from[j];
      }
    };
    for (let pass = 0; pass < (wrap ? 2 : 1); pass++) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x, l = x > 0 ? i - 1 : wrap ? i + w - 1 : -1;
        if (l >= 0) relax(i, l, 1);
        if (y > 0) {
          relax(i, i - w, 1);
          if (x > 0) relax(i, i - w - 1, D);
          if (x < w - 1) relax(i, i - w + 1, D);
        }
      }
      for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x, r = x < w - 1 ? i + 1 : wrap ? i - w + 1 : -1;
        if (r >= 0) relax(i, r, 1);
        if (y < h - 1) {
          relax(i, i + w, 1);
          if (x > 0) relax(i, i + w - 1, D);
          if (x < w - 1) relax(i, i + w + 1, D);
        }
      }
    }
    return d;
  }
  function adjacency(W) {
    const { w, h, label } = W, out = Array.from({ length: W.provinces.length + 1 }, () => /* @__PURE__ */ new Map());
    const add = (a, b) => {
      if (a === b || !a || !b) return;
      out[a].set(b, (out[a].get(b) ?? 0) + 1);
      out[b].set(a, (out[b].get(a) ?? 0) + 1);
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x < w - 1) add(label[i], label[i + 1]);
      else if (W.view.wrap) add(label[i], label[i - x]);
      if (y < h - 1) add(label[i], label[i + w]);
    }
    return out;
  }
  function measure(W) {
    const { w, h, label, land } = W, km = cellAreas(W), n = W.provinces.length + 1;
    const out = Array.from({ length: n }, () => ({ count: 0, x: 0, y: 0, area: 0, land: 0, sea: 0, lake: 0 })), first = new Int32Array(n).fill(-1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, c = out[label[i]], l = label[i];
      if (first[l] < 0) first[l] = x;
      let at = x;
      if (W.view.wrap) {
        if (at - first[l] > w / 2) at -= w;
        else if (first[l] - at > w / 2) at += w;
      }
      c.count++;
      c.x += at;
      c.y += y;
      c.area += km[y];
      if (land[i] === LAND.sea) c.sea++;
      else if (land[i] === LAND.lake) c.lake++;
      else c.land++;
    }
    for (const c of out) if (c.count) {
      c.x = ((c.x / c.count + 0.5) % w + w) % w;
      c.y = c.y / c.count + 0.5;
    }
    return out;
  }
  function freshColors(used) {
    const taken = new Set(used);
    let n = 0;
    return () => {
      for (; ; ) {
        n = n + 10368889 & 16777215;
        const c = toHex(n);
        if (!taken.has(c) && n) {
          taken.add(c);
          return c;
        }
      }
    };
  }
  const provinceIndex = (W) => new Map(W.provinces.map((p, i) => [p.key, i + 1]));
  const countryOf = (W, id2) => W.countries.find((c) => c.id === id2);
  function freshKeys(W, stem2 = "p") {
    const taken = new Set(W.provinces.map((p) => p.key));
    let n = W.provinces.length;
    return () => {
      do
        n++;
      while (taken.has(stem2 + n));
      taken.add(stem2 + n);
      return stem2 + n;
    };
  }
  function compactLabels(W, keepEmpty = () => false) {
    const seen = new Uint8Array(W.provinces.length + 1);
    for (const l of W.label) seen[l] = 1;
    const to = new Int32Array(W.provinces.length + 1), list2 = [];
    W.provinces.forEach((p, i) => {
      if (seen[i + 1] || keepEmpty(p)) {
        list2.push(p);
        to[i + 1] = list2.length;
      }
    });
    if (list2.length === W.provinces.length) return;
    const label = new Int32Array(W.label.length);
    for (let i = 0; i < label.length; i++) label[i] = to[W.label[i]];
    W.label = label;
    W.provinces = list2;
    const live = new Set(list2.map((p) => p.key));
    W.cities = W.cities.filter((c) => live.has(c.province));
    for (const c of W.countries) if (c.capital && !live.has(c.capital)) delete c.capital;
    if (W.vector) {
      for (const k of Object.keys(W.vector.shapes)) if (!live.has(k)) delete W.vector.shapes[k];
    }
  }
  const fromBlob = (b) => ({ name: b.name ?? "", size: b.size, slice: async (a, z) => new Uint8Array(await b.slice(a, z).arrayBuffer()) });
  const fromBytes = (name, b) => ({ name, size: b.length, slice: async (a, z) => b.slice(a, z) });
  const all$1 = (s) => s.slice(0, s.size);
  const extension = (name) => /\.([^./\\]+)$/.exec(name)?.[1].toLowerCase() ?? "";
  const stem = (name) => name.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");
  async function inflate(chunks, format, each) {
    const d = new DecompressionStream(format), w = d.writable.getWriter(), r = d.readable.getReader();
    let stop = null;
    const feed = (async () => {
      try {
        for await (const c of chunks) await w.write(c);
        await w.close();
      } catch (e) {
        stop ??= e;
        w.abort(e).catch(() => {
        });
      }
    })();
    for (; ; ) {
      let got;
      try {
        got = await r.read();
      } catch (e) {
        await feed.catch(() => {
        });
        throw stop && stop.name === "ForgeError" ? stop : e;
      }
      if (got.done) break;
      try {
        each(got.value);
      } catch (e) {
        r.cancel(e).catch(() => {
        });
        throw e;
      }
    }
    await feed;
  }
  async function inflateAll(bytes, format, limit) {
    const parts2 = [];
    let n = 0;
    await inflate([bytes], format, (b) => {
      n += b.length;
      if (n > limit) fail("tooLarge", { w: 0, h: 0 });
      parts2.push(b);
    });
    const out = new Uint8Array(n);
    let at = 0;
    for (const p of parts2) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  }
  async function deflate(bytes) {
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  }
  function decode(b, label = "") {
    if (label) try {
      return new TextDecoder(label).decode(b);
    } catch {
    }
    const wide = b[0] === 255 && b[1] === 254 ? "utf-16le" : b[0] === 254 && b[1] === 255 ? "utf-16be" : "";
    if (wide) return new TextDecoder(wide).decode(b);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(b);
    } catch {
      return new TextDecoder("euc-kr").decode(b);
    }
  }
  async function unzip(s, limit = 512 * 1024 * 1024) {
    const tail = await s.slice(Math.max(0, s.size - 65557), s.size), v = new DataView(tail.buffer);
    let e = tail.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 101010256) e--;
    if (e < 0) return fail("badZip");
    const count = v.getUint16(e + 10, true), size = v.getUint32(e + 12, true), from = v.getUint32(e + 16, true);
    if (count > 2e3 || from + size > s.size) return fail("badZip");
    const dir = await s.slice(from, from + size), d = new DataView(dir.buffer), out = [];
    let at = 0, total = 0;
    for (let i = 0; i < count; i++) {
      if (at + 46 > dir.length || d.getUint32(at, true) !== 33639248) return fail("badZip");
      const how = d.getUint16(at + 10, true), packed = d.getUint32(at + 20, true), full = d.getUint32(at + 24, true), nl = d.getUint16(at + 28, true), xl = d.getUint16(at + 30, true), cl = d.getUint16(at + 32, true), head = d.getUint32(at + 42, true), flags = d.getUint16(at + 8, true);
      const name = decode(dir.slice(at + 46, at + 46 + nl));
      at += 46 + nl + xl + cl;
      if (name.endsWith("/") || /(^|\/)(__MACOSX|\.)/.test(name)) continue;
      if (flags & 1 || how !== 0 && how !== 8) return fail("badZip");
      if ((total += full) > limit) return fail("tooLarge", { w: 0, h: 0 });
      const lh = new DataView((await s.slice(head, head + 30)).buffer), start = head + 30 + lh.getUint16(26, true) + lh.getUint16(28, true), raw = await s.slice(start, start + packed);
      out.push(fromBytes(name, how ? await inflateAll(raw, "deflate-raw", full) : raw));
    }
    return out;
  }
  function squeeze(g) {
    let out = new Uint8Array(Math.max(64, g.length >> 2)), n = 0, last = 0;
    const put = (v) => {
      if (n + 6 > out.length) {
        const b = new Uint8Array(out.length * 2);
        b.set(out);
        out = b;
      }
      while (v > 127) {
        out[n++] = v & 127 | 128;
        v >>>= 7;
      }
      out[n++] = v;
    };
    for (let i = 0; i < g.length; i++) {
      const d = g[i] - last;
      last = g[i];
      put((d << 1 ^ d >> 31) >>> 0);
      if (!d) {
        let k = 0;
        while (i + 1 < g.length && g[i + 1] === last) {
          i++;
          k++;
        }
        put(k);
      }
    }
    return out.slice(0, n);
  }
  function expand(b, out) {
    let at = 0, last = 0, i = 0;
    const get = () => {
      let v = 0, s = 0, c;
      do {
        c = b[at++];
        v |= (c & 127) << s;
        s += 7;
      } while (c & 128 && at < b.length);
      return v >>> 0;
    };
    while (i < out.length && at < b.length) {
      const z = get(), d = z >>> 1 ^ -(z & 1);
      last += d;
      out[i++] = last;
      if (!d) {
        const k = Math.min(get(), out.length - i);
        out.fill(last, i, i + k);
        i += k;
      }
    }
    if (i < out.length || at < b.length) fail("badWorld");
    return out;
  }
  function toText(b) {
    let s = "";
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return btoa(s);
  }
  function fromText(t) {
    if (typeof t !== "string") return fail("badWorld");
    let s = "";
    try {
      s = atob(t);
    } catch {
      fail("badWorld");
    }
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  const packGrid = async (g) => toText(await deflate(squeeze(g)));
  const openGrid = async (t, out) => expand(await inflateAll(fromText(t), "deflate-raw", out.length * 6 + 64).catch(() => fail("badWorld")), out);
  const R = Math.PI / 180;
  const WGS = { a: 6378137, f: 1 / 298.257223563 };
  const ident = (x, y) => [x, y];
  const PLANE = { name: "", kind: "plane", inverse: ident, forward: ident };
  const LONLAT = { name: "EPSG:4326", kind: "geographic", inverse: ident, forward: ident };
  const webMercator = (name = "EPSG:3857") => ({
    name,
    kind: "projected",
    inverse: (x, y) => [x / WGS.a / R, (2 * Math.atan(Math.exp(y / WGS.a)) - Math.PI / 2) / R],
    forward: (l, p) => [WGS.a * l * R, WGS.a * Math.log(Math.tan(Math.PI / 4 + Math.max(-89.9, Math.min(89.9, p)) * R / 2))]
  });
  function transverseMercator(name, p) {
    const { a, f } = p.ell ?? WGS, e2 = f * (2 - f), e4 = e2 * e2, e6 = e4 * e2, ep = e2 / (1 - e2), k = p.k ?? 1, u = p.unit ?? 1, x0 = p.x0 ?? 0, y0 = p.y0 ?? 0;
    const M = (q) => a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * q - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * q) + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * q) - 35 * e6 / 3072 * Math.sin(6 * q));
    const M0 = M((p.lat0 ?? 0) * R), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
    return {
      name,
      kind: "projected",
      forward(l, q) {
        const s = Math.sin(q * R), c = Math.cos(q * R), T2 = (s / c) ** 2, C = ep * c * c, A = (l - p.lon0) * R * c, N = a / Math.sqrt(1 - e2 * s * s);
        return [
          (k * N * (A + (1 - T2 + C) * A ** 3 / 6 + (5 - 18 * T2 + T2 * T2 + 72 * C - 58 * ep) * A ** 5 / 120) + x0) / u,
          (k * (M(q * R) - M0 + N * (s / c) * (A * A / 2 + (5 - T2 + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T2 + T2 * T2 + 600 * C - 330 * ep) * A ** 6 / 720)) + y0) / u
        ];
      },
      inverse(x, y) {
        const m = M0 + (y * u - y0) / k, mu = m / (a * (1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256));
        const q = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + 151 * e1 ** 3 / 96 * Math.sin(6 * mu) + 1097 * e1 ** 4 / 512 * Math.sin(8 * mu);
        const s = Math.sin(q), c = Math.cos(q), t = s / c, C = ep * c * c, T2 = t * t, w = 1 - e2 * s * s, N = a / Math.sqrt(w), r = a * (1 - e2) / w ** 1.5, D = (x * u - x0) / (N * k);
        return [
          p.lon0 + (D - (1 + 2 * T2 + C) * D ** 3 / 6 + (5 - 2 * C + 28 * T2 - 3 * C * C + 8 * ep + 24 * T2 * T2) * D ** 5 / 120) / c / R,
          (q - N * t / r * (D * D / 2 - (5 + 3 * T2 + 10 * C - 4 * C * C - 9 * ep) * D ** 4 / 24 + (61 + 90 * T2 + 298 * C + 45 * T2 * T2 - 252 * ep - 3 * C * C) * D ** 6 / 720)) / R
        ];
      }
    };
  }
  function conic(name, equalArea, p) {
    const { a, f } = p.ell ?? WGS, e2 = f * (2 - f), e = Math.sqrt(e2), u = p.unit ?? 1, x0 = p.x0 ?? 0, y0 = p.y0 ?? 0, lat1 = (p.lat1 ?? p.lat0 ?? 0) * R, lat2 = (p.lat2 ?? p.lat1 ?? p.lat0 ?? 0) * R, lat0 = (p.lat0 ?? 0) * R;
    const m = (q) => Math.cos(q) / Math.sqrt(1 - e2 * Math.sin(q) ** 2);
    const t = (q) => Math.tan(Math.PI / 4 - q / 2) / ((1 - e * Math.sin(q)) / (1 + e * Math.sin(q))) ** (e / 2);
    const Q = (q) => {
      const s = Math.sin(q);
      return e ? (1 - e2) * (s / (1 - e2 * s * s) - Math.log((1 - e * s) / (1 + e * s)) / (2 * e)) : 2 * s;
    };
    const wrap = (d) => ((d + 180) % 360 + 360) % 360 - 180;
    let n, rho, back;
    if (equalArea) {
      n = Math.abs(lat1 - lat2) < 1e-10 ? Math.sin(lat1) : (m(lat1) ** 2 - m(lat2) ** 2) / (Q(lat2) - Q(lat1));
      const C = m(lat1) ** 2 + n * Q(lat1);
      rho = (q) => a * Math.sqrt(Math.max(0, C - n * Q(q))) / n;
      back = (r) => {
        const q = (C - (r * n / a) ** 2) / n;
        let v = Math.asin(Math.max(-1, Math.min(1, q / 2)));
        for (let i = 0; i < 12; i++) {
          const s = Math.sin(v), w = 1 - e2 * s * s, c = Math.cos(v);
          if (Math.abs(c) < 1e-12) break;
          v += w * w / (2 * c) * (q / (1 - e2) - s / w + Math.log((1 - e * s) / (1 + e * s)) / (2 * e));
        }
        return v;
      };
    } else {
      n = Math.abs(lat1 - lat2) < 1e-10 ? Math.sin(lat1) : (Math.log(m(lat1)) - Math.log(m(lat2))) / (Math.log(t(lat1)) - Math.log(t(lat2)));
      const F = m(lat1) / (n * t(lat1) ** n) * (p.k ?? 1);
      rho = (q) => a * F * t(q) ** n;
      back = (r) => {
        const z = (Math.abs(r) / (a * F)) ** (1 / n);
        let v = Math.PI / 2 - 2 * Math.atan(z);
        for (let i = 0; i < 12; i++) v = Math.PI / 2 - 2 * Math.atan(z * ((1 - e * Math.sin(v)) / (1 + e * Math.sin(v))) ** (e / 2));
        return v;
      };
    }
    const r0 = rho(lat0);
    return {
      name,
      kind: "projected",
      forward(l, q) {
        const r = rho(q * R), th = n * wrap(l - p.lon0) * R;
        return [(r * Math.sin(th) + x0) / u, (r0 - r * Math.cos(th) + y0) / u];
      },
      inverse(x, y) {
        const X = x * u - x0, Y = r0 - (y * u - y0), s = Math.sign(n) || 1;
        return [p.lon0 + Math.atan2(s * X, s * Y) / n / R, back(s * Math.hypot(X, Y)) / R];
      }
    };
  }
  const ellMercator = (name, p) => {
    const { a, f } = p.ell ?? WGS, e = Math.sqrt(f * (2 - f)), m = (q) => Math.cos(q) / Math.sqrt(1 - (e * Math.sin(q)) ** 2), k = p.k ?? (p.lat1 != null ? m(p.lat1 * R) : 1), x0 = p.x0 ?? 0, y0 = p.y0 ?? 0, u = p.unit ?? 1;
    return {
      name,
      kind: "projected",
      forward: (l, q) => {
        const s = Math.sin(Math.max(-89.9, Math.min(89.9, q)) * R);
        return [(a * k * (l - p.lon0) * R + x0) / u, (a * k * (Math.atanh(s) - e * Math.atanh(e * s)) + y0) / u];
      },
      inverse: (x, y) => {
        const t = Math.exp(-(y * u - y0) / (a * k));
        let v = Math.PI / 2 - 2 * Math.atan(t);
        for (let i = 0; i < 12; i++) v = Math.PI / 2 - 2 * Math.atan(t * ((1 - e * Math.sin(v)) / (1 + e * Math.sin(v))) ** (e / 2));
        return [p.lon0 + (x * u - x0) / (a * k) / R, v / R];
      }
    };
  };
  const GRS = { a: 6378137, f: 1 / 298.257222101 };
  function fromEpsg(code2) {
    const name = "EPSG:" + code2;
    if ([4326, 4258, 4269, 4737, 4979, 4019, 4612, 6668].includes(code2)) return { ...LONLAT, name };
    if ([3857, 900913, 3785, 102100].includes(code2)) return webMercator(name);
    if (code2 === 3395) return ellMercator(name, { lon0: 0 });
    if (code2 > 32600 && code2 <= 32660 || code2 > 32700 && code2 <= 32760) {
      const z = code2 % 100;
      return transverseMercator(name, { lon0: z * 6 - 183, k: 0.9996, x0: 5e5, y0: code2 > 32700 ? 1e7 : 0 });
    }
    if (code2 > 25828 && code2 < 25838) return transverseMercator(name, { lon0: code2 % 100 * 6 - 183, k: 0.9996, x0: 5e5, ell: GRS });
    if (code2 > 26900 && code2 <= 26923) return transverseMercator(name, { lon0: code2 % 100 * 6 - 183, k: 0.9996, x0: 5e5, ell: GRS });
    if (code2 >= 5185 && code2 <= 5188) return transverseMercator(name, { lon0: 125 + (code2 - 5185) * 2, lat0: 38, x0: 2e5, y0: 6e5, ell: GRS });
    if (code2 >= 5180 && code2 <= 5184) return transverseMercator(name, { lon0: [125, 127, 127, 129, 131][code2 - 5180], lat0: 38, x0: 2e5, y0: code2 === 5182 ? 55e4 : 5e5, ell: GRS });
    if (code2 === 5179) return transverseMercator(name, { lon0: 127.5, lat0: 38, k: 0.9996, x0: 1e6, y0: 2e6, ell: GRS });
    if (code2 === 2154) return conic(name, false, { lon0: 3, lat0: 46.5, lat1: 49, lat2: 44, x0: 7e5, y0: 66e5, ell: GRS });
    if (code2 === 5070) return conic(name, true, { lon0: -96, lat0: 23, lat1: 29.5, lat2: 45.5, ell: GRS });
    if (code2 === 3034) return conic(name, false, { lon0: 10, lat0: 52, lat1: 35, lat2: 65, x0: 4e6, y0: 28e5, ell: GRS });
    return null;
  }
  function fromWkt(text2) {
    const wkt = text2.trim(), title = /^\s*(?:PROJCS|GEOGCS|PROJCRS|GEOGCRS)\s*\[\s*"([^"]*)"/i.exec(wkt)?.[1] ?? "";
    const ids = [...wkt.matchAll(/(?:AUTHORITY\s*\[\s*"EPSG"\s*,\s*"?(\d+)"?\s*\]|ID\s*\[\s*"EPSG"\s*,\s*(\d+)\s*\])\s*\]\s*$/gi)], code2 = ids.length ? Number(ids[0][1] ?? ids[0][2]) : 0;
    if (code2) {
      const c = fromEpsg(code2);
      if (c) return c;
    }
    const num2 = (...names2) => {
      for (const n of names2) {
        const m = new RegExp('PARAMETER\\s*\\[\\s*"' + n + '"\\s*,\\s*([-+\\d.eE]+)', "i").exec(wkt);
        if (m) return Number(m[1]);
      }
      return void 0;
    };
    const s = /SPHEROID\s*\[\s*"[^"]*"\s*,\s*([\d.eE+]+)\s*,\s*([\d.eE+]+)/i.exec(wkt), ell = s ? { a: Number(s[1]), f: Number(s[2]) ? 1 / Number(s[2]) : 0 } : void 0;
    const prime = Number(/PRIMEM\s*\[\s*"[^"]*"\s*,\s*([-+\d.eE]+)/i.exec(wkt)?.[1] ?? 0);
    if (/^(GEOGCS|GEOGCRS)/i.test(wkt)) return prime ? { name: title, kind: "geographic", inverse: (x, y) => [x + prime, y], forward: (x, y) => [x - prime, y] } : { ...LONLAT, name: title || LONLAT.name };
    const how = (/PROJECTION\s*\[\s*"([^"]+)"/i.exec(wkt)?.[1] ?? "").toLowerCase().replace(/[\s_-]/g, ""), unit = Number([...wkt.matchAll(/UNIT\s*\[\s*"[^"]*"\s*,\s*([\d.eE+-]+)/gi)].at(-1)?.[1] ?? 1);
    const p = { lon0: (num2("central_meridian", "longitude_of_center", "longitude_of_origin") ?? 0) + prime, lat0: num2("latitude_of_origin", "latitude_of_center", "central_parallel"), lat1: num2("standard_parallel_1"), lat2: num2("standard_parallel_2"), k: num2("scale_factor"), x0: num2("false_easting") ?? 0, y0: num2("false_northing") ?? 0, ell };
    p.unit = unit;
    p.x0 *= unit;
    p.y0 *= unit;
    if (how === "transversemercator" || how === "gausskruger") return transverseMercator(title, p);
    if (how.startsWith("lambertconformalconic")) return conic(title, false, p);
    if (how.startsWith("albers")) return conic(title, true, p);
    if (how === "mercatorauxiliarysphere" || how === "popularvisualisationpseudomercator") return webMercator(title);
    if (how.startsWith("mercator")) return /3857|pseudo-?mercator|web_mercator/i.test(title) ? webMercator(title) : ellMercator(title, p);
    if (how === "equirectangular" || how === "platecarree" || how === "equidistantcylindrical") {
      const a = (ell ?? WGS).a * R, c = Math.cos((p.lat1 ?? 0) * R);
      return { name: title, kind: "projected", inverse: (x, y) => [p.lon0 + (x * unit - p.x0) / a / c, (y * unit - p.y0) / a], forward: (l, q) => [((l - p.lon0) * a * c + p.x0) / unit, (q * a + p.y0) / unit] };
    }
    return null;
  }
  const A1 = 1.340264, A2 = -0.081106, A3 = 893e-6, A4 = 3796e-6, RT = Math.sqrt(3) / 2;
  function screen(v) {
    const dx = v.east - v.west;
    if (v.projection === "mercator") {
      const m = (d) => Math.log(Math.tan(Math.PI / 4 + Math.max(-85.0511, Math.min(85.0511, d)) * R / 2)), top = m(v.north), low = m(v.south);
      return { to: (l, p) => [(l - v.west) / dx, (top - m(p)) / (top - low)], from: (x, y) => [v.west + x * dx, (2 * Math.atan(Math.exp(top + (low - top) * y)) - Math.PI / 2) / R], aspect: dx * R / (top - low) };
    }
    if (v.projection === "equal-earth") {
      const mid = (v.west + v.east) / 2;
      const raw = (l, p) => {
        const t = Math.asin(RT * Math.sin(p * R)), q = t * t, s = q * q * q;
        return [(l - mid) * R * Math.cos(t) / (RT * (A1 + 3 * A2 * q + s * (7 * A3 + 9 * A4 * q))), t * (A1 + A2 * q + s * (A3 + A4 * q))];
      };
      const wide = v.south * v.north <= 0 ? 0 : Math.abs(v.south) < Math.abs(v.north) ? v.south : v.north, X = raw(v.east, wide)[0], top = raw(0, v.north)[1], low = raw(0, v.south)[1];
      return {
        to: (l, p) => {
          const [x, y] = raw(l, p);
          return [(x / X + 1) / 2, (top - y) / (top - low)];
        },
        from: (x, y) => {
          const Y = top + (low - top) * y;
          let t = Y / A1;
          for (let i = 0; i < 12; i++) {
            const q2 = t * t, s2 = q2 * q2 * q2, d = (t * (A1 + A2 * q2 + s2 * (A3 + A4 * q2)) - Y) / (A1 + 3 * A2 * q2 + s2 * (7 * A3 + 9 * A4 * q2));
            t -= d;
            if (Math.abs(d) < 1e-9) break;
          }
          const q = t * t, s = q * q * q, a = Math.sin(t) / RT;
          if (Math.abs(a) > 1) return null;
          const l = mid + (x * 2 - 1) * X * RT * (A1 + 3 * A2 * q + s * (7 * A3 + 9 * A4 * q)) / Math.cos(t) / R;
          return l < v.west - 1e-6 || l > v.east + 1e-6 ? null : [l, Math.asin(a) / R];
        },
        aspect: 2 * X / (top - low)
      };
    }
    return { to: (l, p) => [(l - v.west) / dx, (v.north - p) / (v.north - v.south)], from: (x, y) => [v.west + x * dx, v.north + (v.south - v.north) * y], aspect: dx / (v.north - v.south) };
  }
  function unwrap(r) {
    const out = [[...r[0]]];
    for (let i = 1; i < r.length; i++) {
      let x = r[i][0];
      const last = out[i - 1][0];
      while (x - last > 180) x -= 360;
      while (x - last < -180) x += 360;
      out.push([x, r[i][1]]);
    }
    return out;
  }
  function halfplane(r, x, keepRight) {
    const out = [], inside2 = (p) => keepRight ? p[0] >= x : p[0] <= x;
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length];
      if (inside2(p)) out.push(p);
      if (inside2(p) !== inside2(q)) out.push([x, p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])]);
    });
    return out;
  }
  function cutRing(ring, west) {
    let r = unwrap(ring);
    const a = r[0], b = r[r.length - 1], turn = Math.round((b[0] - a[0]) / 360);
    if (turn === 0) {
      if (a[0] === b[0] && a[1] === b[1]) r = r.slice(0, -1);
    } else {
      const pole = r.reduce((s, p) => s + p[1], 0) >= 0 ? 90 : -90;
      r = [...r, [b[0], pole], [a[0], pole]];
    }
    if (r.length < 3) return [];
    let low = Infinity, high = -Infinity;
    for (const p of r) {
      low = Math.min(low, p[0]);
      high = Math.max(high, p[0]);
    }
    if (low >= west && high <= west + 360) return [r];
    const out = [];
    for (let k = Math.floor((low - west) / 360); west + k * 360 < high; k++) {
      const l = west + k * 360, part = halfplane(halfplane(r, l, true), l + 360, false).map(([x, y]) => [x - k * 360, y]);
      if (part.length > 2 && Math.abs(part.reduce((s, p, i) => {
        const q = part[(i + 1) % part.length];
        return s + p[0] * q[1] - q[0] * p[1];
      }, 0)) > 1e-12) out.push(part);
    }
    return out;
  }
  function simplify(p, eps) {
    const n = p.length / 2;
    if (n < 3) return p;
    const keep = new Uint8Array(n);
    keep[0] = keep[n - 1] = 1;
    const run = (from, to) => {
      const stack = [[from, to]];
      while (stack.length) {
        const [s, e] = stack.pop(), ax = p[s * 2], ay = p[s * 2 + 1], dx = p[e * 2] - ax, dy = p[e * 2 + 1] - ay, L2 = Math.hypot(dx, dy) || 1;
        let best = eps, at = -1;
        for (let i = s + 1; i < e; i++) {
          const d = Math.abs(dy * (p[i * 2] - ax) - dx * (p[i * 2 + 1] - ay)) / L2;
          if (d > best) {
            best = d;
            at = i;
          }
        }
        if (at > 0) {
          keep[at] = 1;
          stack.push([s, at], [at, e]);
        }
      }
    };
    if (p[0] === p[(n - 1) * 2] && p[1] === p[(n - 1) * 2 + 1]) {
      let far = 0, top = -1;
      for (let i = 1; i < n; i++) {
        const d = (p[i * 2] - p[0]) ** 2 + (p[i * 2 + 1] - p[1]) ** 2;
        if (d > top) {
          top = d;
          far = i;
        }
      }
      keep[far] = 1;
      run(0, far);
      run(far, n - 1);
    } else run(0, n - 1);
    const out = [];
    for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1]);
    return out;
  }
  function traceLabels(label, w, h, smooth) {
    const V2 = w + 1, at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : label[y * w + x];
    const edge = (x, y, d) => d === 0 ? x < w && at(x, y - 1) !== at(x, y) : d === 1 ? y < h && at(x - 1, y) !== at(x, y) : d === 2 ? x > 0 && at(x - 1, y - 1) !== at(x - 1, y) : y > 0 && at(x - 1, y - 1) !== at(x, y - 1);
    const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], seen = new Uint8Array(V2 * (h + 1)), count = /* @__PURE__ */ new Map();
    for (const l of label) if (l) count.set(l, (count.get(l) ?? 0) + 1);
    const arcs = [];
    const walk = (x, y, d, node) => {
      const a = y * V2 + x, pts = [x, y];
      const right = d === 0 ? at(x, y) : d === 1 ? at(x - 1, y) : d === 2 ? at(x - 1, y - 1) : at(x, y - 1), left = d === 0 ? at(x, y - 1) : d === 1 ? at(x, y) : d === 2 ? at(x - 1, y) : at(x - 1, y - 1);
      for (let was = -1; ; ) {
        seen[y * V2 + x] |= 1 << d;
        if (was >= 0 && was !== d) pts.push(x, y);
        x += DX[d];
        y += DY[d];
        seen[y * V2 + x] |= 1 << (d + 2 & 3);
        was = d;
        if (y * V2 + x === a || node(x, y)) break;
        for (let k = 0; k < 4; k++) if (k !== (was + 2 & 3) && edge(x, y, k)) {
          d = k;
          break;
        }
      }
      pts.push(x, y);
      arcs.push({ a, b: y * V2 + x, right, left, points: pts });
    };
    const degree = (x, y) => Number(edge(x, y, 0)) + Number(edge(x, y, 1)) + Number(edge(x, y, 2)) + Number(edge(x, y, 3)), isNode = (x, y) => degree(x, y) > 2;
    for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) if (isNode(x, y)) {
      for (let d = 0; d < 4; d++) if (edge(x, y, d) && !(seen[y * V2 + x] & 1 << d)) walk(x, y, d, isNode);
    }
    for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) for (let d = 0; d < 2; d++) if (edge(x, y, d) && !(seen[y * V2 + x] & 1 << d)) walk(x, y, d, isNode);
    const small = (l) => l > 0 && count.get(l) < 24;
    if (smooth > 0) {
      for (const a of arcs) if (!small(a.left) && !small(a.right)) a.points = simplify(a.points, smooth);
    }
    const of = /* @__PURE__ */ new Map();
    const use = (l, from, arc2, back) => {
      if (!l) return;
      let t = of.get(l);
      if (!t) of.set(l, t = { from: /* @__PURE__ */ new Map() });
      const s = t.from.get(from);
      if (s) s.push({ arc: arc2, back });
      else t.from.set(from, [{ arc: arc2, back }]);
    };
    for (const a of arcs) {
      use(a.right, a.a, a, false);
      use(a.left, a.b, a, true);
    }
    const out = /* @__PURE__ */ new Map();
    for (const [l, t] of of) {
      const list2 = [];
      while (t.from.size) {
        const start = t.from.keys().next().value, ring = [];
        let v = start;
        do {
          const s = t.from.get(v);
          if (!s) break;
          const { arc: arc2, back } = s.pop(), p = arc2.points;
          if (!s.length) t.from.delete(v);
          if (back) for (let i = p.length - 2; i > 0; i -= 2) ring.push([p[i], p[i + 1]]);
          else for (let i = 0; i < p.length - 2; i += 2) ring.push([p[i], p[i + 1]]);
          v = back ? arc2.a : arc2.b;
        } while (v !== start);
        if (ring.length > 2) list2.push(ring);
      }
      if (list2.length) out.set(l, list2);
    }
    return out;
  }
  const toPath = (list2, digits = 100) => {
    const show2 = (v) => String(Math.round(v * digits) / digits);
    return list2.map((r) => "M" + r.map((p) => show2(p[0]) + " " + show2(p[1])).join("L") + "Z").join("");
  };
  function fillRings(list2, w, h, each) {
    let y1 = Infinity, y2 = -Infinity;
    for (const r of list2) for (const p of r) {
      if (p[1] < y1) y1 = p[1];
      if (p[1] > y2) y2 = p[1];
    }
    const from = Math.max(0, Math.ceil(y1 - 0.5)), to = Math.min(h - 1, Math.floor(y2 - 0.5));
    if (to < from) return;
    const hits = Array.from({ length: to - from + 1 }, () => []);
    for (const r of list2) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      let [ax, ay] = r[j], [bx, by] = r[i];
      if (ay === by) continue;
      if (ay > by) {
        [ax, bx] = [bx, ax];
        [ay, by] = [by, ay];
      }
      for (let y = Math.max(from, Math.ceil(ay - 0.5)); y <= to && y + 0.5 < by; y++) hits[y - from].push(ax + (y + 0.5 - ay) * (bx - ax) / (by - ay));
    }
    hits.forEach((xs, k) => {
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(0, Math.ceil(xs[i] - 0.5)), e = Math.min(w, xs[i + 1] - 0.5); x < e; x++) each((from + k) * w + x);
    });
  }
  function rasterize(shapes, frame, w, h) {
    const label = new Int32Array(w * h), sx = w / frame[2], sy = h / frame[3];
    shapes.forEach((s, n) => {
      const list2 = rings(s).map((r) => r.map(([x, y]) => [(x - frame[0]) * sx, (y - frame[1]) * sy]));
      fillRings(list2, w, h, (i) => {
        label[i] = n + 1;
      });
    });
    const size = new Int32Array(shapes.length + 1);
    for (const l of label) size[l]++;
    return { label, lost: shapes.flatMap((s, n) => {
      if (size[n + 1]) return [];
      const pts = rings(s).flat();
      if (!pts.length) return [n];
      const x = Math.floor((pts.reduce((a, p) => a + p[0], 0) / pts.length - frame[0]) * sx), y = Math.floor((pts.reduce((a, p) => a + p[1], 0) / pts.length - frame[1]) * sy), i = y * w + x;
      if (x < 0 || y < 0 || x >= w || y >= h || label[i] && size[label[i]] < 2) return [n];
      size[label[i]]--;
      label[i] = n + 1;
      size[n + 1] = 1;
      return [];
    }) };
  }
  const bounds = (fs) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const f of fs) for (const r of f.rings) for (const [x, y] of r) {
      if (x < a) a = x;
      if (x > c) c = x;
      if (y < b) b = y;
      if (y > d) d = y;
    }
    return [a, b, c, d];
  };
  function fromVector(file, name, seed, o = {}, report = () => {
  }) {
    const plane = file.crs.kind === "plane", size = Math.max(64, Math.min(8192, Math.round(o.size ?? 2048)));
    let features = file.features, view, cut2 = 0;
    if (plane) {
      const [a, b, c, d] = bounds(features);
      if (!(c > a && d > b)) fail("flat");
      const m = Math.max(c - a, d - b) * 0.02;
      view = { projection: "plane", west: a - m, east: c + m, south: b - m, north: d + m, wrap: false, lat: [45, 30], km: c - a > 5e3 ? Math.round((c - a + 2 * m) / 100) / 10 : 1e3 };
    } else {
      if (file.crs.kind === "projected") features = features.map((f) => ({ ...f, rings: f.rings.map((r) => r.map(([x, y]) => file.crs.inverse(x, y))) }));
      for (const f of features) for (const r of f.rings) for (const p of r) if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]) || Math.abs(p[1]) > 90.01) fail("outOfRange");
      const [a, b, c, d] = bounds(features), all2 = o.whole ?? (c - a > 300 || d - b > 150);
      const west = o.center === void 0 ? -180 : o.center - 180;
      if (all2) view = { projection: o.projection ?? "equirect", west, east: west + 360, south: -90, north: 90, wrap: (o.projection ?? "equirect") !== "equal-earth" };
      else {
        const m = Math.max(c - a, d - b, 1e-6) * 0.02;
        if (!(c > a && d > b)) fail("flat");
        view = { projection: o.projection ?? "equirect", west: a - m, east: c + m, south: Math.max(-90, b - m), north: Math.min(90, d + m), wrap: false };
      }
      if (view.projection === "mercator") {
        view.north = Math.min(85, view.north);
        view.south = Math.max(-85, view.south);
      }
      if (all2) features = features.map((f) => ({ ...f, rings: f.rings.flatMap((r) => {
        const parts2 = cutRing(r, view.west);
        if (parts2.length > 1) cut2++;
        return parts2;
      }) }));
    }
    const s = screen(view), mid = (view.north + view.south) / 2 * (Math.PI / 180);
    const aspect = view.projection === "equirect" && !view.wrap ? s.aspect * Math.max(0.2, Math.cos(mid)) : s.aspect;
    const w = aspect >= 1 ? size : Math.max(16, Math.round(size * aspect)), h = aspect >= 1 ? Math.max(16, Math.round(size / aspect)) : size;
    const W = blankWorld(w, h, { name, seed, view }), bend = view.projection === "equal-earth";
    const project = (r) => r.flatMap((p, i) => {
      const q = r[(i + 1) % r.length], n = bend ? Math.min(90, Math.ceil(Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])) / 2)) : 1;
      return Array.from({ length: n || 1 }, (_, k) => {
        const [x, y] = s.to(p[0] + (q[0] - p[0]) * k / (n || 1), p[1] + (q[1] - p[1]) * k / (n || 1));
        return [x * w, y * h];
      });
    });
    const shapes = [], provinces = [], used = /* @__PURE__ */ new Set(), color2 = freshColors([]), attrs = { columns: [], rows: {} }, place = /* @__PURE__ */ new Map();
    features.forEach((f, i) => {
      if (!(i % 200)) report(i / features.length * 0.6);
      const code2 = f.id || String(f.props.id ?? f.props.ISO_A3 ?? f.props.ADM0_A3 ?? "");
      let key = "gis_" + (/^[\w-]+$/.test(code2) ? code2 : i + 1);
      if (used.has(key)) key += "_" + (i + 1);
      while (used.has(key)) key += "_";
      used.add(key);
      const d = toPath(f.rings.map(project).filter((r) => r.length > 2), 1e4);
      shapes.push({ key, tag: "path", attrs: { d, "fill-rule": "evenodd" } });
      provinces.push({ key, name: key, rgb: color2(), kind: "land" });
      for (const k of Object.keys(f.props)) if (!place.has(k) && attrs.columns.length < 60) {
        place.set(k, attrs.columns.length);
        attrs.columns.push(k);
      }
      attrs.rows[key] = attrs.columns.map((c) => f.props[c] ?? "");
    });
    for (const r of Object.values(attrs.rows)) while (r.length < attrs.columns.length) r.push("");
    const g = rasterize(shapes, [0, 0, w, h], w, h);
    W.label = g.label;
    W.provinces = provinces;
    W.attrs = attrs;
    for (let i = 0; i < W.land.length; i++) W.land[i] = W.label[i] ? LAND.land : LAND.sea;
    W.origin = { ...W.origin, label: "imported", land: "imported" };
    W.vector = { frame: [0, 0, w, h], shapes: Object.fromEntries(shapes.map((x) => [x.key, x])) };
    W.source = { kind: "estimate", ref: "" };
    return { world: connect(W, guessColumns(attrs.columns)), lost: g.lost.map((n) => shapes[n].key), cut: cut2 };
  }
  function fromShapes(shapes, frame, name, seed, o = {}) {
    if (!shapes.length) fail("noPolygons");
    if (shapes.length > MAX_PROVINCES) fail("tooManyShapes", { max: MAX_PROVINCES });
    if (!(frame[2] > 0 && frame[3] > 0)) fail("flat");
    const size = Math.min(8192, o.size ?? 2048), k = size / Math.max(frame[2], frame[3]), w = Math.max(16, Math.round(frame[2] * k)), h = Math.max(16, Math.round(frame[3] * k));
    const W = blankWorld(w, h, { name, seed, view: o.view ?? { projection: "equirect", west: -60, east: 60, south: -60 * (h / w), north: 60 * (h / w), wrap: false } });
    if (W.view.north > 90) {
      W.view.north = 90;
      W.view.south = -90;
    }
    const g = rasterize(shapes, frame, w, h), taken = /* @__PURE__ */ new Set(), color2 = freshColors(Object.values(o.colors ?? {}));
    W.label = g.label;
    W.provinces = shapes.map((s) => {
      let rgb = o.colors?.[s.key] ?? "";
      if (!/^#[\da-f]{6}$/i.test(rgb) || taken.has(rgb)) rgb = color2();
      taken.add(rgb);
      return { key: s.key, name: o.names?.[s.key] || s.key, rgb, kind: "land" };
    });
    for (let i = 0; i < W.land.length; i++) W.land[i] = W.label[i] ? LAND.land : LAND.sea;
    W.origin = { ...W.origin, label: "imported", land: "imported" };
    W.vector = { frame, shapes: Object.fromEntries(shapes.map((x) => [x.key, x])) };
    return { world: W, lost: g.lost.map((n) => shapes[n].key) };
  }
  const COLUMN_FIELDS = ["name", "name_en", "country", "region", "state", "kind", "terrain", "climate", "elevation", "depth", "population", "urban", "output", "infra", "resources"];
  const HINT = {
    name: /^(name|name_ko|이름|nom|nombre|nl_name_1|province|provincename|admin)$/i,
    name_en: /^(name_en|eng_name|name_eng|영문)$/i,
    country: /^(country|sovereignt|owner|name_0|국가|나라)$/i,
    region: /^(region|region_un|권역)$/i,
    state: /^(state|name_1|주)$/i,
    kind: /^(kind|종류)$/i,
    terrain: /^(terrain|지형)$/i,
    climate: /^(climate|기후)$/i,
    elevation: /^(elevation|elev|height|고도)$/i,
    depth: /^(depth|수심)$/i,
    population: /^(population|pop|pop_est|pop_total|인구)$/i,
    urban: /^(urban|도시화율)$/i,
    output: /^(output|gdp|gdp_md|gdp_md_est|생산)$/i,
    infra: /^(infra|기반시설)$/i,
    resources: /^(resources|자원)$/i
  };
  const guessColumns = (columns) => Object.fromEntries(COLUMN_FIELDS.flatMap((f) => {
    const c = columns.find((x) => HINT[f].test(x.trim()));
    return c ? [[f, c]] : [];
  }));
  const number = (v, min, max) => {
    const n = typeof v === "number" ? v : v === "" ? NaN : Number(v.replace(/,/g, ""));
    return Number.isFinite(n) && n >= min && n <= max ? n : void 0;
  };
  const own = (p, f) => {
    if (p.made?.[f]) {
      const { [f]: _, ...rest } = p.made;
      p.made = rest;
    }
  };
  const tint = (n) => {
    const h = n * 137.508 % 360, c = 0.42, l = 0.5, f = (k) => {
      const t = (k + h / 30) % 12;
      return Math.round(255 * (l - c * Math.min(l, 1 - l) * Math.max(-1, Math.min(t - 3, 9 - t, 1))));
    };
    return toHex(f(0) << 16 | f(8) << 8 | f(4));
  };
  const countryColor = (used) => {
    const s = new Set(used);
    let n = s.size;
    while (s.has(tint(n))) n++;
    return tint(n);
  };
  function connect(W, c) {
    const { columns, rows: rows2 } = W.attrs, at = Object.fromEntries(Object.entries(c).map(([f, n]) => [f, columns.indexOf(n)]));
    const provinces = W.provinces.map((p) => ({ ...p })), states = W.states.map((s) => ({ ...s })), regions = W.regions.map((s) => ({ ...s })), countries = W.countries.map((s) => ({ ...s }));
    const unit = (list2, stem2, name, region) => {
      let u = list2.find((x) => x.name === name && (region === void 0 || x.region === region));
      if (!u) {
        let n = list2.length + 1;
        while (list2.some((x) => x.id === stem2 + n)) n++;
        list2.push(u = { id: stem2 + n, name, ...region ? { region } : {} });
      }
      return u.id;
    };
    const nation = (name) => {
      let x = countries.find((k) => k.name === name || k.id === name);
      if (!x) {
        let n = countries.length + 1;
        while (countries.some((k) => k.id === "wf" + n)) n++;
        countries.push(x = { id: "wf" + n, name, color: countryColor(countries.map((k) => k.color)) });
      }
      return x.id;
    };
    for (const p of provinces) {
      const r = rows2[p.key];
      if (!r) continue;
      const v = (f) => {
        const i = at[f];
        return i === void 0 || i < 0 ? "" : r[i] ?? "";
      }, text2 = (f) => String(v(f)).trim().slice(0, 80);
      if (text2("name")) {
        p.name = text2("name");
        own(p, "name");
      }
      if (text2("name_en")) p.names = { ...p.names, en: text2("name_en") };
      const k = text2("kind");
      if (k === "land" || k === "sea" || k === "lake") p.kind = k;
      const t = text2("terrain").toLowerCase();
      if (TERRAINS.includes(t)) {
        p.terrain = t;
        own(p, "terrain");
      }
      const cl = text2("climate").toLowerCase();
      if (CLIMATES.includes(cl) || cl && slug(cl)) {
        p.climate = cl;
        own(p, "climate");
      }
      for (const [f, lo, hi] of [["elevation", -12e3, 12e3], ["depth", 0, 12e3], ["population", 0, 1e11], ["urban", 0, 100], ["output", 0, 1e15], ["infra", 0, 100]]) {
        const n = number(v(f), lo, hi);
        if (n !== void 0) {
          p[f] = f === "population" ? Math.round(n) : n;
          own(p, f);
        }
      }
      const goods = Object.fromEntries(text2("resources").split(/[\s,;]+/).flatMap((x) => {
        const [id2, n] = x.split("=");
        return id2 && slug(id2) && n && finite(Number(n)) && Number(n) >= 0 ? [[id2, Number(n)]] : [];
      }));
      if (Object.keys(goods).length) {
        p.resources = goods;
        own(p, "resources");
      }
      const region = text2("region") ? unit(regions, "r", text2("region")) : void 0;
      if (text2("state") || region) {
        p.state = unit(states, "s", text2("state") || text2("region"), region);
        own(p, "state");
        if (!text2("state")) states.find((x) => x.id === p.state).bare = 1;
      }
      if (text2("country")) {
        p.country = nation(text2("country"));
        own(p, "country");
      }
    }
    let land = W.land;
    if (at.kind !== void 0 && at.kind >= 0) {
      land = land.slice();
      for (let i = 0; i < land.length; i++) if (W.label[i]) land[i] = LAND[provinces[W.label[i] - 1].kind];
    }
    return { ...W, land, provinces, states, regions, countries };
  }
  function applyHeights(W, H, o = {}, report = () => {
  }) {
    const { w, h } = W, elevation = W.elevation.slice(), real = W.real.slice(), v = W.view;
    const k = o.low !== void 0 && o.high !== void 0 ? (o.high - o.low) / (H.bits === 16 ? 65535 : 255) : 1, base = o.low !== void 0 && o.high !== void 0 ? o.low : 0;
    const planeBoth = v.projection === "plane" && H.geo && !H.geo.crs, byPlace = !!H.geo && (planeBoth || v.projection !== "plane" && !!H.geo.crs), s = screen(v), fx = H.w / H.from[0], fy = H.h / H.from[1];
    const shift = (x) => {
      if (!byPlace || planeBoth) return [x];
      return [x, x - 360, x + 360];
    };
    const at = (x, y) => {
      if (x < 0 || y < 0 || x > H.w || y > H.h) return NaN;
      const X = Math.min(H.w - 1, Math.max(0, x - 0.5)), Y = Math.min(H.h - 1, Math.max(0, y - 0.5)), a = X | 0, b = Y | 0, u = X - a, t = Y - b;
      let sum = 0, all2 = 0;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const z = H.data[Math.min(H.h - 1, b + j) * H.w + Math.min(H.w - 1, a + i)], g = (i ? u : 1 - u) * (j ? t : 1 - t);
        if (g > 0 && !Number.isNaN(z)) {
          sum += z * g;
          all2 += g;
        }
      }
      return all2 > 0.3 ? sum / all2 : NaN;
    };
    const n = Math.max(1, Math.min(4, Math.ceil(H.w / w / 1.5)));
    let covered = 0;
    for (let y = 0; y < h; y++) {
      if (!(y & 63)) report(y / h);
      for (let x = 0; x < w; x++) {
        let sum = 0, got = 0;
        for (let j = 0; j < n; j++) for (let i2 = 0; i2 < n; i2++) {
          const px = (x + (i2 + 0.5) / n) / w, py = (y + (j + 0.5) / n) / h;
          let z = NaN;
          if (byPlace) {
            const g = s.from(px, py);
            if (!g) continue;
            for (const l of shift(g[0])) {
              const [a, b] = planeBoth ? g : (H.geo.crs ?? LONLAT).forward(l, g[1]), [c, d] = H.geo.toPixel(a, b);
              z = at(c * fx, d * fy);
              if (!Number.isNaN(z)) break;
            }
          } else z = at(px * H.w, py * H.h);
          if (!Number.isNaN(z)) {
            sum += z;
            got++;
          }
        }
        if (!got) continue;
        const i = y * w + x;
        elevation[i] = Math.max(-12e3, Math.min(12e3, Math.round(base + sum / got * k)));
        real[i] = 1;
        covered++;
      }
    }
    if (!covered) fail("noOverlap");
    const land = W.land.slice();
    if (W.origin.land === "none" || o.coast === "redraw") {
      for (let i = 0; i < land.length; i++) if (real[i] && land[i] !== LAND.lake) land[i] = elevation[i] <= 0 ? LAND.sea : LAND.land;
      for (let i = 0; i < land.length; i++) if (!land[i]) land[i] = LAND.sea;
    }
    const out = { ...W, elevation, real, land, origin: { ...W.origin, elevation: "imported", land: W.origin.land === "none" || o.coast === "redraw" ? "imported" : W.origin.land } };
    return { world: withHeights(out), covered: covered / (w * h), placed: byPlace ? "coordinates" : "stretched" };
  }
  function withHeights(W) {
    if (!W.provinces.length) return W;
    const n = W.provinces.length + 1, sum = new Float64Array(n), count = new Float64Array(n), known = new Float64Array(n);
    for (let i = 0; i < W.label.length; i++) {
      const z = W.elevation[i], l = W.label[i];
      if (z !== UNKNOWN && l) {
        sum[l] += z;
        count[l]++;
        known[l] += W.real[i];
      }
    }
    return { ...W, provinces: W.provinces.map((p, i) => {
      const l = i + 1, f = p.kind === "land" ? "elevation" : "depth";
      if (!count[l] || p[f] !== void 0 && !p.made?.[f]) return p;
      const z = Math.round(sum[l] / count[l]), q = { ...p, [f]: p.kind === "land" ? z : Math.max(0, -z) };
      const { [f]: _, ...rest } = p.made ?? {};
      q.made = known[l] * 2 >= count[l] ? rest : { ...rest, [f]: 1 };
      return q;
    }) };
  }
  function paintHeight(W, at, o) {
    const elevation = W.elevation.slice(), real = W.real.slice();
    for (const i of at) {
      const z = o.set ?? (elevation[i] === UNKNOWN ? W.land[i] === LAND.land ? 50 : -50 : elevation[i]) + (o.add ?? 0), dry = W.land[i] === LAND.land;
      elevation[i] = Math.round(Math.max(dry ? -500 : -12e3, Math.min(dry || W.land[i] === LAND.lake ? 12e3 : -1, z)));
      real[i] = 1;
    }
    return withHeights({ ...W, elevation, real, origin: { ...W.origin, elevation: "edited" } });
  }
  const row$1 = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
  const list = (v) => Array.isArray(v) ? v : [];
  const num = (v) => typeof v === "number" && Number.isFinite(v);
  const str = (v) => typeof v === "string" ? v : "";
  const SIDE = 2e3, RELIEF = 768;
  function packRelief(W, box2) {
    const k = Math.max(1, Math.ceil(Math.max(W.w, W.h) / RELIEF)), width = Math.ceil(W.w / k), height2 = Math.ceil(W.h / k), step = 10, data = new Int16Array(width * height2), mask = new Int16Array(width * height2);
    let real = 0, known = 0;
    for (let y = 0; y < height2; y++) for (let x = 0; x < width; x++) {
      let s = 0, n = 0, r = 0;
      for (let b = y * k; b < Math.min(W.h, y * k + k); b++) for (let a = x * k; a < Math.min(W.w, x * k + k); a++) {
        const i = b * W.w + a;
        if (W.elevation[i] === UNKNOWN) continue;
        s += W.elevation[i];
        n++;
        r += W.real[i];
      }
      if (n) {
        known++;
        if (r * 2 >= n) {
          real++;
          mask[y * width + x] = 1;
        }
      }
      const z = n ? s / n : 0, q = Math.round(z / step);
      data[y * width + x] = n ? q || (z < 0 ? -1 : z > 0 ? 1 : 0) : UNKNOWN;
    }
    return known ? { version: 1, width, height: height2, box: [box2[0], box2[1], box2[2] * width * k / W.w, box2[3] * height2 * k / W.h], source: real * 2 >= known ? "real" : "generated", step, data: toText(squeeze(data)), ...real && real < known ? { mask: toText(squeeze(mask)) } : {} } : null;
  }
  function toHemimap(W, o = {}) {
    if (!W.provinces.length) fail("needProvinces");
    const base = structuredClone(W.base ?? {}), raster = !W.vector, k = SIDE / Math.max(W.w, W.h), frame = W.vector?.frame ?? [0, 0, W.w * k, W.h * k], unit = frame[2] / W.w, at = measure(W);
    const r4 = (v) => Math.round(v * 1e4) / 1e4, mx = (x) => r4(frame[0] + x * unit), my = (y) => r4(frame[1] + y * (frame[3] / W.h));
    const old = row$1(row$1(base.district).svgMap), before = new Map(list(old.shapes).map((s) => [str(row$1(s).key), row$1(s)])), rings2 = raster ? traceLabels(W.label, W.w, W.h, o.smooth ?? 0.75) : null, shapes = [], kept = [], city = /* @__PURE__ */ new Map();
    for (const c of W.cities) city.set(c.province, Math.max(city.get(c.province) ?? 0, c.capital ? 3 : c.population >= 1e6 ? 2 : 1));
    W.provinces.forEach((p, i) => {
      const extra = before.get(p.key) ?? {}, own2 = raster ? rings2.get(i + 1) : null;
      if (raster && !own2) return;
      const shape2 = raster ? { tag: "path", attrs: { d: toPath(own2.map((r) => r.map(([x, y]) => [x * unit, y * unit])), 100), "fill-rule": "evenodd" } } : W.vector.shapes[p.key];
      if (!shape2) return;
      const held = { ...row$1(extra.province) };
      if (city.has(p.key)) held.city = city.get(p.key);
      else delete held.city;
      const out = { ...extra, ...shape2, key: p.key };
      if (Object.keys(held).length) out.province = held;
      else delete out.province;
      shapes.push(out);
      kept.push(p);
    });
    if (!shapes.length) fail("noProvinces");
    const viewBox = frame.join(" "), worldMap = row$1(base.worldMap), geo = row$1(worldMap.provinceGeography), names2 = Object.fromEntries(kept.map((p) => [p.key, p.name])), owners = Object.fromEntries(kept.flatMap((p) => p.country ? [[p.key, p.country]] : []));
    const ids = new Set(W.countries.map((c) => c.id)), atlas = createAtlas({ shapes, viewBox: [...frame], owners, saved: worldMap.geography, names: (key) => names2[key] ?? key, country: (id2) => ids.has(id2), elsewhere: ["terrain", "terrainColor", "elevation"] });
    const run = (cmds2, why) => {
      for (let i = 0; i < cmds2.length; i += 4e3) {
        const r = atlas.edit(cmds2.slice(i, i + 4e3), { source: "world-forge", record: false });
        if (!r.ok) fail("atlas", { why, code: r.code, at: r.at });
      }
    };
    const hereKeys = new Set(kept.map((p) => p.key)), cmds = [], of = (key, level) => atlas.lineage(atlas.doc.admin[key]).find((u) => u.level === level)?.id ?? "";
    if (!atlas.doc.levels.some((l) => l.id === "region") || !atlas.doc.levels.some((l) => l.id === "state")) cmds.push({ do: "levels", levels: [...[{ id: "region" }, { id: "state" }].filter((l) => !atlas.doc.levels.some((x) => x.id === l.id)), ...atlas.doc.levels] });
    const used = new Set(kept.map((p) => p.state)), states = W.states.filter((s) => used.has(s.id) || !s.made), put = (u, level, parent) => {
      const body = { name: u.name || u.id, ...u.names ? { names: u.names } : {}, ...u.color ? { color: u.color } : {} };
      cmds.push(atlas.doc.units[u.id] ? { do: "unit.update", id: u.id, patch: { ...body, parent: parent ?? "" } } : { do: "unit.add", unit: { id: u.id, level, ...body, ...parent ? { parent } : {} } });
    };
    for (const u of W.regions) put(u, "region");
    for (const u of states) if (!u.bare) put(u, "state", u.region);
    run(cmds.splice(0), "units");
    const unitsNow = new Set([...W.regions, ...states.filter((s) => !s.bare)].map((u) => u.id)), byState = /* @__PURE__ */ new Map();
    for (const p of kept) {
      const s = W.states.find((x) => x.id === p.state), to = s ? s.bare ? s.region ?? "" : s.id : "", now = s && !s.bare ? of(p.key, "state") : s ? of(p.key, "state") ? "" : of(p.key, "region") : atlas.doc.admin[p.key] ?? "";
      if (to !== now) {
        const l = byState.get(to);
        if (l) l.push(p.key);
        else byState.set(to, [p.key]);
      }
    }
    for (const [unit2, keys] of byState) cmds.push({ do: "assign", keys, unit: unit2 });
    for (const u of Object.values(atlas.doc.units)) if ((u.level === "state" || u.level === "region") && !unitsNow.has(u.id)) cmds.push({ do: "unit.remove", id: u.id });
    run(cmds.splice(0), "admin");
    const withRgb = kept.filter((p) => atlas.record(p.key).rgb).map((p) => p.key);
    if (withRgb.length) run([{ do: "record", keys: withRgb, patch: { rgb: null } }], "colors");
    kept.forEach((p) => {
      const i = W.provinces.indexOf(p) + 1, c = at[i], made2 = Object.keys(p.made ?? {}).length, rec = {
        rgb: p.rgb,
        kind: p.kind,
        terrain: p.terrain ?? null,
        terrainColor: p.terrain && W.palette[p.terrain] || null,
        climate: p.climate ?? null,
        elevation: p.kind === "land" ? p.elevation ?? null : null,
        depth: p.kind === "land" ? null : p.depth ?? null,
        coast: p.coast ?? null,
        rivers: p.rivers?.length ? p.rivers : null,
        population: p.population ?? null,
        urban: p.urban ?? null,
        output: p.output ?? null,
        infra: p.infra ?? null,
        resources: p.resources && Object.keys(p.resources).length ? p.resources : null,
        source: { kind: made2 && W.source.kind === "official" ? "estimate" : W.source.kind, ...W.source.ref ? { ref: W.source.ref } : {}, ...W.source.year !== void 0 ? { year: W.source.year } : {} }
      };
      if (p.names) rec.names = p.names;
      if (c.area > 0 && (raster || atlas.record(p.key).surface === void 0) && (W.view.projection !== "plane" || W.view.km)) rec.surface = Math.round(c.area * 100) / 100;
      const was = atlas.record(p.key).transport;
      if (p.port) rec.transport = { ...was, port: p.port };
      cmds.push({ do: "record", keys: [p.key], patch: rec });
    });
    for (const c of W.countries) cmds.push({ do: "country.capital", country: c.id, key: c.capital && hereKeys.has(c.capital) ? c.capital : null });
    cmds.push({ do: "scale", km: Math.round(kmPerCell(W) / unit * 1e5) / 1e5 });
    for (const id2 of ["forge-basin", "forge-climate"]) if (atlas.doc.layers[id2]) cmds.push({ do: "layer.remove", id: id2 });
    const layer = (id2, kind, name, en, zones, zone) => {
      const of2 = Object.fromEntries(kept.flatMap((p) => {
        const z = zone(p);
        return z && zones.some((x) => x.id === z) ? [[p.key, z]] : [];
      }));
      if (Object.keys(of2).length) cmds.push({ do: "layer.add", layer: { id: id2, kind, name, names: { ko: name, en }, basis: "area", zones: Object.fromEntries(zones.map((z) => [z.id, z])), of: of2 } });
    };
    layer("forge-basin", "basin", "하천 유역", "River basins", W.basins, (p) => p.basin);
    const seams = atlas.doc.links.filter((l) => l.id.startsWith("seam")), again = raster || !seams.length;
    if (again) for (const l of seams) cmds.push({ do: "link.remove", id: l.id });
    if (W.view.wrap && again) {
      const pairs = /* @__PURE__ */ new Map(), near = new Int32Array(4);
      for (let y = 0; y < W.h; y++) {
        const i = y * W.w;
        around(i, W.w, W.h, true, near);
        const a = W.provinces[W.label[i] - 1], b = W.provinces[W.label[near[0]] - 1];
        if (a && b && a !== b && hereKeys.has(a.key) && hereKeys.has(b.key)) pairs.set([a.key, b.key].sort().join("\n"), [a, b]);
      }
      let n = 0;
      for (const [a, b] of pairs.values()) cmds.push({ do: "link.add", link: { id: "seam" + ++n, kind: a.kind === "land" && b.kind === "land" ? "road" : "sea", a: a.key, b: b.key, length: 1 } });
    }
    run(cmds, "records");
    const regionOf = (p) => {
      const s = W.states.find((x) => x.id === p.state);
      return [W.regions.find((x) => x.id === s?.region)?.name ?? "", s && !s.bare ? s.name : ""];
    };
    const provinceGeography = Object.fromEntries(kept.map((p) => {
      const [region, state] = regionOf(p), r = atlas.record(p.key);
      return [p.key, { ...row$1(geo[p.key]), region, state, terrain: r.terrain ?? "", elevation: r.elevation ?? null, terrainColor: r.terrainColor ?? "" }];
    }));
    const relief = o.relief === false ? null : packRelief(W, [...frame]), made = Object.fromEntries(kept.flatMap((p) => {
      const m = Object.keys(p.made ?? {});
      return m.length ? [[p.key, m]] : [];
    }));
    const district = row$1(base.district), nameTable = { ...row$1(row$1(district.names).house) }, oldCountries = new Map(list(worldMap.countries).map((c) => [str(row$1(c).id), row$1(c)]));
    for (const key of Object.keys(nameTable)) if (before.has(key) && !hereKeys.has(key)) delete nameTable[key];
    const next = {
      ...base,
      format: "hemicycle-districts",
      version: 1,
      meta: { ...row$1(base.meta), name: W.name },
      district: { ...district, mapMode: "svg", names: { ...row$1(district.names), house: { ...nameTable, ...names2 } }, svgMap: { ...old, viewBox, shapes } },
      worldMap: {
        ...worldMap,
        version: 1,
        countries: W.countries.map((c) => ({ ...oldCountries.get(c.id), id: c.id, name: c.name, flag: c.flag || "🏳", self: !!c.self, ...c.names ? { names: c.names } : {} })),
        owners,
        colors: Object.fromEntries(W.countries.map((c) => [c.id, c.color])),
        provinceGeography,
        geography: atlas.save(),
        rivers: W.rivers.map((r) => ({ id: r.id, name: r.name, ...r.names ? { names: r.names } : {}, flow: r.flow, ...r.basin ? { basin: r.basin } : {}, ...r.made ? { made: 1 } : {}, points: r.points.map((v, i) => Math.round((i & 1 ? my(v) : mx(v)) * 100) / 100) })),
        cities: W.cities.filter((c) => hereKeys.has(c.province)).map((c) => ({ ...c, x: mx(c.x), y: my(c.y) })),
        forge: { version: 1, seed: W.seed, w: W.w, h: W.h, view: W.view, source: W.source, palette: W.palette, made, generated: { countries: W.countries.filter((c) => c.made).map((c) => c.id), units: [...W.states, ...W.regions].filter((u) => u.made).map((u) => u.id) } }
      }
    };
    const wm = next.worldMap;
    if (relief) wm.relief = relief;
    else delete wm.relief;
    for (const k2 of ["rivers", "cities"]) if (!wm[k2].length) delete wm[k2];
    return next;
  }
  function fromHemimap(file, seed, size = 2048) {
    const f = row$1(file), district = row$1(f.district), svg = row$1(district.svgMap), wm = row$1(f.worldMap), forge = row$1(wm.forge), box2 = str(svg.viewBox).trim().split(/[\s,]+/).map(Number);
    if (f.format !== "hemicycle-districts") fail("notMap");
    if (!list(svg.shapes).length) fail("noShapes");
    if (box2.length !== 4 || !box2.every(Number.isFinite)) fail("flat");
    const shapes = list(svg.shapes).map((s) => {
      const x = row$1(s);
      return { key: str(x.key), tag: str(x.tag).replace(/^[\w-]+:/, "") || "path", attrs: Object.fromEntries(Object.entries(row$1(x.attrs)).map(([k, v2]) => [k, String(v2)])) };
    }), keys = new Set(shapes.map((s) => s.key));
    if (keys.size !== shapes.length || keys.has("")) fail("badMapKeys");
    const names2 = Object.fromEntries(Object.entries(row$1(row$1(district.names).house)).flatMap(([k, v2]) => str(v2) ? [[k, str(v2)]] : [])), v = row$1(forge.view), view = ["equirect", "mercator", "equal-earth", "plane"].includes(str(v.projection)) && ["west", "east", "south", "north"].every((k) => num(v[k])) ? v : void 0;
    const owners = Object.fromEntries(Object.entries(row$1(wm.owners)).filter((e) => keys.has(e[0]) && typeof e[1] === "string" && !!e[1]));
    const atlas = createAtlas({ shapes, viewBox: box2, owners, saved: wm.geography, elsewhere: ["terrain", "terrainColor", "elevation"] }), doc = atlas.doc;
    const out = fromShapes(shapes, box2, str(row$1(f.meta).name), num(forge.seed) ? forge.seed : seed, { size: num(forge.w) && num(forge.h) ? Math.max(256, Math.min(8192, Math.max(forge.w, forge.h))) : size, names: names2, colors: Object.fromEntries(shapes.flatMap((s) => {
      const c = doc.records[s.key]?.rgb;
      return c ? [[s.key, c]] : [];
    })), view }), W = out.world;
    W.base = structuredClone(f);
    const src = row$1(forge.source);
    if (["official", "estimate", "fiction", "test"].includes(str(src.kind))) W.source = { kind: src.kind, ref: str(src.ref).slice(0, 300), ...num(src.year) ? { year: src.year } : {} };
    else W.source = { kind: "estimate", ref: "" };
    W.palette = Object.fromEntries(Object.entries(row$1(forge.palette)).filter((e) => GROUNDS.includes(e[0]) && /^#[\da-f]{6}$/i.test(str(e[1]))));
    const geo = row$1(wm.provinceGeography), colors = row$1(wm.colors), made = row$1(forge.made), gen = row$1(forge.generated), madeUnits = new Set(list(gen.units)), madeCountries = new Set(list(gen.countries));
    for (const c of list(wm.countries).map(row$1)) if (str(c.id) && typeof c.name === "string" && !W.countries.some((x) => x.id === c.id)) W.countries.push({ id: str(c.id), name: c.name, color: /^#[\da-f]{6}$/i.test(str(colors[str(c.id)])) ? str(colors[str(c.id)]).toLowerCase() : countryColor(W.countries.map((x) => x.color)), ...c.self ? { self: true } : {}, ...str(c.flag) && c.flag !== "🏳" ? { flag: str(c.flag) } : {}, ...Object.keys(row$1(c.names)).length ? { names: row$1(c.names) } : {}, ...doc.capitals[str(c.id)] ? { capital: doc.capitals[str(c.id)] } : {}, ...madeCountries.has(c.id) ? { made: 1 } : {} });
    for (const id2 of new Set(Object.values(owners))) if (!W.countries.some((c) => c.id === id2)) W.countries.push({ id: id2, name: id2, color: /^#[\da-f]{6}$/i.test(str(colors[id2])) ? str(colors[id2]).toLowerCase() : countryColor(W.countries.map((x) => x.color)) });
    const unit = (u, extra = {}) => ({ id: u.id, name: u.name, ...u.names ? { names: u.names } : {}, ...u.color ? { color: u.color } : {}, ...madeUnits.has(u.id) ? { made: 1 } : {}, ...extra });
    for (const u of Object.values(doc.units)) {
      const up = atlas.lineage(u.id).find((x) => x.level === "region");
      if (u.level === "region") W.regions.push(unit(u));
      else if (u.level === "state") W.states.push(unit(u, up ? { region: up.id } : {}));
    }
    const fresh = (l, stem2) => {
      let n = l.length + 1;
      while (l.some((x) => x.id === stem2 + n)) n++;
      return stem2 + n;
    };
    for (const p of W.provinces) {
      const r = doc.records[p.key] ?? {}, g = row$1(geo[p.key]), line = atlas.lineage(doc.admin[p.key]);
      p.kind = r.kind ?? (g.terrain === "ocean" ? "sea" : g.terrain === "water" ? "lake" : "land");
      if (owners[p.key]) p.country = owners[p.key];
      for (const k of ["names", "climate", "depth", "population", "urban", "output", "infra", "resources", "rivers", "coast"]) if (r[k] !== void 0) p[k] = structuredClone(r[k]);
      if (r.transport?.port !== void 0) p.port = r.transport.port;
      if (str(g.terrain) || r.terrain) p.terrain = str(g.terrain) || r.terrain;
      if (num(g.elevation)) p.elevation = g.elevation;
      const b = doc.layers["forge-basin"]?.of[p.key];
      if (typeof b === "string") p.basin = b;
      let region = line.find((u) => u.level === "region")?.id, state = line.find((u) => u.level === "state")?.id;
      if (!line.length && str(g.region)) {
        let u = W.regions.find((x) => x.name === g.region);
        if (!u) W.regions.push(u = { id: fresh(W.regions, "r"), name: str(g.region) });
        region = u.id;
      }
      if (!line.length && str(g.state)) {
        let u = W.states.find((x) => x.name === g.state && x.region === region && !x.bare);
        if (!u) W.states.push(u = { id: fresh(W.states, "s"), name: str(g.state), ...region ? { region } : {} });
        state = u.id;
      }
      if (!state && region) {
        let u = W.states.find((x) => x.bare && x.region === region);
        if (!u) W.states.push(u = { id: fresh(W.states, "s"), name: W.regions.find((x) => x.id === region)?.name ?? "", region, bare: 1 });
        state = u.id;
      }
      if (state) p.state = state;
      const m = list(made[p.key]).filter((x) => typeof x === "string");
      if (m.length) p.made = Object.fromEntries(m.map((x) => [x, 1]));
    }
    for (const z of Object.values(doc.layers["forge-basin"]?.zones ?? {})) W.basins.push({ id: z.id, name: z.name, ...z.names ? { names: z.names } : {}, size: W.provinces.filter((p) => p.basin === z.id).length });
    const cl = W.provinces.map((p) => CLIMATE_IDS.indexOf(p.climate)), gr = W.provinces.map((p) => GROUNDS.indexOf(p.terrain));
    for (let i = 0; i < W.label.length; i++) {
      const l = W.label[i];
      if (l) {
        W.land[i] = LAND[W.provinces[l - 1].kind];
        if (cl[l - 1] > 0) W.climate[i] = cl[l - 1];
        if (gr[l - 1] > 0) W.ground[i] = gr[l - 1];
      }
    }
    const ux = W.w / box2[2], uy = W.h / box2[3], points = (v2) => list(v2).filter(num).map((n, i) => Math.round((i & 1 ? (n - box2[1]) * uy : (n - box2[0]) * ux) * 100) / 100), label = (v2) => Object.keys(row$1(v2.names)).length ? { names: row$1(v2.names) } : {};
    W.rivers = list(wm.rivers).map(row$1).flatMap((r, i) => {
      const p = points(r.points);
      return p.length >= 4 && p.length % 2 === 0 ? [{ id: str(r.id) || "w" + (i + 1), name: str(r.name), ...label(r), points: p, flow: num(r.flow) ? Math.max(0, Math.min(1, r.flow)) : 0.3, basin: str(r.basin), ...r.made ? { made: 1 } : {} }] : [];
    });
    W.cities = list(wm.cities).map(row$1).flatMap((c, i) => {
      const [x, y] = points([c.x, c.y]);
      return num(x) && num(y) && keys.has(str(c.province)) ? [{ id: str(c.id) || "c" + (i + 1), name: str(c.name), ...label(c), x, y, province: str(c.province), population: num(c.population) ? c.population : 0, ...c.capital ? { capital: true } : {}, ...c.made ? { made: 1 } : {} }] : [];
    });
    if (W.rivers.length) W.origin.rivers = W.rivers.every((r) => r.made) ? "generated" : "imported";
    const rel = openRelief(wm.relief);
    if (rel) {
      for (let y = 0; y < W.h; y++) for (let x = 0; x < W.w; x++) {
        const a = Math.floor((box2[0] + (x + 0.5) / ux - rel.box[0]) / rel.box[2] * rel.width), b = Math.floor((box2[1] + (y + 0.5) / uy - rel.box[1]) / rel.box[3] * rel.height), z = a >= 0 && b >= 0 && a < rel.width && b < rel.height ? rel.data[b * rel.width + a] : UNKNOWN, i = y * W.w + x;
        if (z !== UNKNOWN) {
          W.elevation[i] = z;
          W.real[i] = rel.mask ? rel.mask[b * rel.width + a] && 1 : Number(rel.source === "real");
        }
      }
      W.origin.elevation = rel.mask || rel.source === "real" ? "imported" : "generated";
    }
    const full = rel ? withHeights(W).provinces.map((q, i) => {
      const p = W.provinces[i];
      return p.elevation !== void 0 || p.depth !== void 0 ? p : q;
    }) : W.provinces;
    return { world: { ...W, provinces: full }, lost: out.lost };
  }
  function openRelief(v) {
    const r = row$1(v), w = r.width, h = r.height, step = r.step, box2 = list(r.box);
    if (r.version !== 1 || !num(w) || !num(h) || !num(step) || !(w > 0 && h > 0 && w * h <= 4e6) || box2.length !== 4 || !box2.every(num)) return null;
    try {
      const data = expand(fromText(r.data), new Int16Array(w * h));
      for (let i = 0; i < data.length; i++) if (data[i] !== UNKNOWN) data[i] *= step;
      return { width: w, height: h, box: box2, source: r.source === "real" ? "real" : "generated", data, ...typeof r.mask === "string" ? { mask: expand(fromText(r.mask), new Int16Array(w * h)) } : {} };
    } catch {
      return null;
    }
  }
  function startWith(state, read, title) {
    const next = structuredClone(state), countries = list(read.countries).map(row$1), self = countries.find((c) => c.self);
    if (!self) return fail("needSelf");
    const records = row$1(row$1(row$1(read.extra).geography).records), owners = row$1(read.owners), output = /* @__PURE__ */ new Map();
    for (const [key, id2] of Object.entries(owners)) {
      const r = row$1(records[key]), v = num(r.output) ? r.output : 0;
      output.set(str(id2), (output.get(str(id2)) ?? 0) + v);
    }
    const top = Math.max(0, ...output.values()), rows2 = countries.map((c) => ({ id: c.id, name: c.name, flag: c.flag || "🏳", bloc: "", ideo: "", score: top ? Math.round((output.get(str(c.id)) ?? 0) / top * 1e3) / 10 : 0, prevRank: null, self: !!c.self })).sort((a, b) => b.score - a.score);
    const economic = read.economic;
    next.worldMap = Object.fromEntries(Object.entries(read).filter(([k]) => k !== "economic"));
    if (economic) next.economicRegions = economic;
    else delete next.economicRegions;
    delete next.worldColors;
    next.history = { ...row$1(next.history), ranking: { title, rows: rows2 }, blocs: list(row$1(next.history).blocs) };
    next.config = { ...row$1(next.config), nationName: self.name };
    return next;
  }
  const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
  const isPng = (b) => SIG.every((v, i) => b[i] === v);
  async function pngHead(s) {
    const b = await s.slice(0, 33), v = new DataView(b.buffer);
    if (b.length < 33 || !isPng(b) || v.getUint32(12) !== 1229472850) return fail("badImage", { name: s.name });
    const type = b[25];
    return { w: v.getUint32(16), h: v.getUint32(20), depth: b[24], channels: [1, 0, 3, 4, 2, 0, 4][type] ?? 0, palette: type === 3, lossy: false };
  }
  async function readPng(s, row2, report = () => {
  }) {
    const head = await pngHead(s), b = await s.slice(0, 33), type = b[25], depth = b[24], lace = b[28], { w, h } = head;
    if (!head.channels || ![1, 2, 4, 8, 16].includes(depth) || !w || !h || b[26] || b[27] || lace > 1) fail("badImage", { name: s.name });
    const raw = type === 3 ? 1 : head.channels, bits = raw * depth, bpp = Math.max(1, bits >> 3);
    let palette = null, trans = null;
    async function* idat() {
      for (let at = 8; at + 8 <= s.size; ) {
        const v = new DataView((await s.slice(at, at + 8)).buffer), n = v.getUint32(0), t = v.getUint32(4);
        if (at + 12 + n > s.size) fail("badImage", { name: s.name });
        if (t === 1347179589) palette = await s.slice(at + 8, at + 8 + n);
        else if (t === 1951551059) trans = await s.slice(at + 8, at + 8 + n);
        else if (t === 1229209940) {
          for (let o = 0; o < n; o += 1 << 20) yield await s.slice(at + 8 + o, at + 8 + Math.min(n, o + (1 << 20)));
          report(at / s.size);
        } else if (t === 1229278788) return;
        at += 12 + n;
      }
    }
    const passes = lace ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
    const plan = passes.map(([x, y2, dx, dy]) => ({ x, y: y2, dx, dy, w: Math.ceil((w - x) / dx), h: Math.ceil((h - y2) / dy) })).filter((p) => p.w > 0 && p.h > 0);
    let pass = 0, y = 0, fill = 0, line = new Uint8Array(1 + Math.ceil(plan[0].w * bits / 8)), prev = new Uint8Array(line.length), done = false;
    const out = new Uint16Array(w * (type === 3 ? 4 : head.channels));
    const flush = () => {
      const p = plan[pass], f = line[0], n = line.length;
      if (f > 4) fail("badImage", { name: s.name });
      for (let i = 1; i < n; i++) {
        const a = i > bpp ? line[i - bpp] : 0, u = prev[i], c = i > bpp ? prev[i - bpp] : 0;
        if (f === 1) line[i] += a;
        else if (f === 2) line[i] += u;
        else if (f === 3) line[i] += a + u >> 1;
        else if (f === 4) {
          const q = a + u - c, A = Math.abs(q - a), B = Math.abs(q - u), C = Math.abs(q - c);
          line[i] += A <= B && A <= C ? a : B <= C ? u : c;
        }
      }
      const count = p.w * raw, sample = (i) => depth === 8 ? line[1 + i] : depth === 16 ? line[1 + i * 2] << 8 | line[2 + i * 2] : line[1 + (i * depth >> 3)] >> 8 - depth - (i * depth & 7) & (1 << depth) - 1;
      if (type === 3) for (let i = 0; i < p.w; i++) {
        const k = sample(i);
        if (!palette || k * 3 + 2 >= palette.length) fail("badImage", { name: s.name });
        out[i * 4] = palette[k * 3];
        out[i * 4 + 1] = palette[k * 3 + 1];
        out[i * 4 + 2] = palette[k * 3 + 2];
        out[i * 4 + 3] = trans && k < trans.length ? trans[k] : 255;
      }
      else {
        const up = depth < 8 ? 255 / ((1 << depth) - 1) : 1;
        for (let i = 0; i < count; i++) out[i] = sample(i) * up;
      }
      row2(p.y + y * p.dy, out, p.x, p.dx);
      const t = prev;
      prev = line;
      line = t;
      fill = 0;
      if (++y >= p.h) {
        y = 0;
        if (++pass >= plan.length) done = true;
        else {
          line = new Uint8Array(1 + Math.ceil(plan[pass].w * bits / 8));
          prev = new Uint8Array(line.length);
        }
      }
    };
    await inflate(idat(), "deflate", (c) => {
      for (let i = 0; i < c.length && !done; ) {
        const n = Math.min(c.length - i, line.length - fill);
        line.set(c.subarray(i, i + n), fill);
        fill += n;
        i += n;
        if (fill === line.length) flush();
      }
    }).catch((e) => {
      if (e?.name === "ForgeError" || e?.code) throw e;
      fail("badImage", { name: s.name });
    });
    if (!done) fail("badImage", { name: s.name });
    return type === 3 ? { ...head, channels: 4, depth: 8 } : { ...head, depth: Math.max(8, depth) };
  }
  function readBmp(b) {
    const v = new DataView(b.buffer);
    if (b.length < 54 || v.getUint16(0) !== 16973) return null;
    const off = v.getUint32(10, true), hs = v.getUint32(14, true), w = v.getInt32(18, true), H = v.getInt32(22, true), h = Math.abs(H), bpp = v.getUint16(28, true), comp = v.getUint32(30, true);
    if (hs < 40 || w < 1 || h < 1 || w * h > MAX_CELLS || ![1, 4, 8, 24, 32].includes(bpp) || comp !== 0 && !(comp === 3 && bpp === 32)) return null;
    const stride = (bpp * w + 31 >> 5) * 4, rgba = new Uint8ClampedArray(w * h * 4);
    if (off + stride * h > b.length) return null;
    const mask = comp === 3 ? [54, 58, 62].map((o) => v.getUint32(o, true)) : [16711680, 65280, 255], am = comp === 3 && hs >= 56 ? v.getUint32(66, true) : 0;
    const sh = [...mask, am].map((m) => m ? 31 - Math.clz32(m & -m) : 0);
    if (bpp === 32 && mask.some((m, i) => m >>> sh[i] !== 255)) return null;
    for (let y = 0; y < h; y++) for (let x = 0, r = off + (H > 0 ? h - 1 - y : y) * stride, o = y * w * 4; x < w; x++, o += 4) {
      if (bpp === 24) {
        rgba[o] = b[r + x * 3 + 2];
        rgba[o + 1] = b[r + x * 3 + 1];
        rgba[o + 2] = b[r + x * 3];
        rgba[o + 3] = 255;
      } else if (bpp === 32) {
        const p = v.getUint32(r + x * 4, true);
        for (let k = 0; k < 3; k++) rgba[o + k] = (p & mask[k]) >>> sh[k];
        rgba[o + 3] = am ? (p & am) >>> sh[3] : 255;
      } else {
        const bit = x * bpp, k = 14 + hs + (b[r + (bit >> 3)] >> 8 - bpp - (bit & 7) & (1 << bpp) - 1) * 4;
        rgba[o] = b[k + 2];
        rgba[o + 1] = b[k + 1];
        rgba[o + 2] = b[k];
        rgba[o + 3] = 255;
      }
    }
    return { w, h, rgba };
  }
  async function isLossy(s) {
    const b = await s.slice(0, 64), at = (i, t) => [...t].every((c, k) => b[i + k] === c.charCodeAt(0));
    if (b[0] === 255 && b[1] === 216) return true;
    if (!at(0, "RIFF") || !at(8, "WEBP")) return false;
    if (at(12, "VP8 ")) return true;
    if (!at(12, "VP8X")) return false;
    for (let o = 12; o + 8 < s.size; ) {
      const c = await s.slice(o, o + 8), n = new DataView(c.buffer).getUint32(4, true), tag = String.fromCharCode(...c.slice(0, 4));
      if (tag === "VP8 ") return true;
      if (tag === "VP8L") return false;
      o += 8 + n + (n & 1);
    }
    return true;
  }
  const check = (w, h) => {
    if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_CELLS) fail("tooLarge", { w, h });
  };
  async function readPicture(s, report = () => {
  }) {
    const first = await s.slice(0, 33);
    let faint = 0;
    if (isPng(first)) {
      const { w: w2, h: h2, channels: n, depth, palette } = await pngHead(s);
      check(w2, h2);
      const rgb2 = new Int32Array(w2 * h2), c = palette ? 4 : n, sh = depth === 16 ? 8 : 0;
      await readPng(s, (y, r, x0, dx) => {
        for (let x = x0, i = 0; x < w2; x += dx, i += c) {
          const a = c === 4 ? r[i + 3] >> sh : c === 2 ? r[i + 1] >> sh : 255;
          if (a > 0 && a < 255) faint++;
          rgb2[y * w2 + x] = a < 128 ? -1 : c > 2 ? r[i] >> sh << 16 | r[i + 1] >> sh << 8 | r[i + 2] >> sh : (r[i] >> sh) * 65793;
        }
      }, report);
      return { w: w2, h: h2, rgb: rgb2, lossy: false, faint };
    }
    let px = first[0] === 66 && first[1] === 77 ? readBmp(await all$1(s)) : null;
    if (!px) {
      if (typeof createImageBitmap !== "function" || typeof OffscreenCanvas !== "function") return fail("badImage", { name: s.name });
      const bytes = await all$1(s), type = { jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", bmp: "image/bmp", gif: "image/gif" }[extension(s.name)] ?? "";
      const bmp = await createImageBitmap(new Blob([bytes], { type }), { colorSpaceConversion: "none", premultiplyAlpha: "none" }).catch(() => fail("badImage", { name: s.name }));
      try {
        check(bmp.width, bmp.height);
      } catch (e) {
        bmp.close();
        throw e;
      }
      const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext("2d", { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0);
      px = { w: bmp.width, h: bmp.height, rgba: ctx.getImageData(0, 0, bmp.width, bmp.height).data };
      bmp.close();
    }
    const { w, h, rgba: d } = px, rgb = new Int32Array(w * h);
    for (let i = 0, o = 0; i < rgb.length; i++, o += 4) {
      const a = d[o + 3];
      if (a > 0 && a < 255) faint++;
      rgb[i] = a < 128 ? -1 : d[o] << 16 | d[o + 1] << 8 | d[o + 2];
    }
    return { w, h, rgb, lossy: await isLossy(s), faint };
  }
  const LIMIT = 2e6, MAX = 1e4;
  const row = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
  const rows = (v) => Array.isArray(v) ? v : [];
  const cell = (v) => typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" ? v.trim().slice(0, 200) : typeof v === "boolean" ? Number(v) : null;
  const cells = (v) => Object.fromEntries(Object.entries(row(v)).flatMap(([k, x]) => {
    const c = cell(x);
    return c === null || c === "" || k === "__proto__" ? [] : [[k.slice(0, 60), c]];
  }).slice(0, 60));
  function guess(features, crs) {
    if (crs) return { crs, sure: true };
    const ok = features.every((f) => f.rings.every((r) => r.every(([x, y]) => Math.abs(x) <= 360 && Math.abs(y) <= 90.0001)));
    return { crs: ok ? LONLAT : PLANE, sure: false };
  }
  function clean(raw, note) {
    return raw.flatMap((r) => {
      const a = r[0], b = r[r.length - 1];
      if (r.length > 2 && (a[0] !== b[0] || a[1] !== b[1])) {
        note.repaired++;
        r = [...r, a];
      }
      if (r.length < 4) {
        note.repaired++;
        return [];
      }
      return [r];
    });
  }
  function readJson(text2) {
    let data;
    try {
      data = row(JSON.parse(text2.replace(/^\ufeff/, "")));
    } catch {
      return fail("badJson");
    }
    const topo = data.type === "Topology", note = { repaired: 0 }, features = [];
    let left = LIMIT, skipped = 0;
    const t = topo ? row(data.transform) : {}, [sx, sy] = data.transform ? rows(t.scale).map(Number) : [1, 1], [tx, ty] = data.transform ? rows(t.translate).map(Number) : [0, 0];
    const point = (v) => {
      const [x, y] = rows(v);
      return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y) ? [x, y] : fail("badPoint");
    };
    const arcs = topo ? rows(data.arcs).map((a) => {
      let x = 0, y = 0;
      return rows(a).map((p) => {
        const [u, v] = point(p);
        if (!data.transform) return [u, v];
        x += u;
        y += v;
        return [x * sx + tx, y * sy + ty];
      });
    }) : [];
    const ring = (v) => {
      if (!topo) {
        const r = rows(v);
        if ((left -= r.length) < 0) fail("tooManyPoints", { max: LIMIT });
        return r.map(point);
      }
      const out = [];
      for (const id2 of rows(v)) {
        const n = Number(id2), a = arcs[n < 0 ? ~n : n];
        if (!a || !Number.isInteger(n)) return fail("badArc", { id: String(id2).slice(0, 20) });
        if ((left -= a.length) < 0) fail("tooManyPoints", { max: LIMIT });
        const use = n < 0 ? [...a].reverse() : a;
        for (let i = out.length ? 1 : 0; i < use.length; i++) out.push(use[i]);
      }
      return out;
    };
    const visit = (v, depth, outer) => {
      if (depth > 12) fail("badJson");
      const f = row(v);
      if (f.type === "FeatureCollection") return rows(f.features).forEach((x) => visit(x, depth + 1));
      if (f.type === "Feature") return f.geometry ? visit(f.geometry, depth + 1, f) : void skipped++;
      if (f.type === "GeometryCollection" && !outer) return rows(f.geometries).forEach((x) => visit(x, depth + 1));
      const from = topo ? f : outer ?? f, shapes = [];
      const collect = (g) => {
        const c = topo ? g.arcs : g.coordinates;
        if (g.type === "Polygon") shapes.push(c);
        else if (g.type === "MultiPolygon") shapes.push(...rows(c));
        else if (g.type === "GeometryCollection") rows(g.geometries).forEach((x) => collect(row(x)));
        else skipped++;
      };
      collect(f);
      const rings2 = clean(shapes.flatMap((p) => rows(p).map(ring)), note);
      if (!rings2.length) return;
      if (features.length >= MAX) fail("tooManyShapes", { max: MAX });
      const id2 = cell(from.id);
      features.push({ id: id2 === null ? "" : String(id2), props: cells(from.properties), rings: rings2 });
    };
    if (topo) {
      const score = (o) => {
        const g = row(o).geometries;
        return rows(g ?? [o]).filter((x) => /Polygon$/.test(String(row(x).type))).length;
      };
      const best = Object.values(row(data.objects)).sort((a, b) => score(b) - score(a))[0];
      visit(best, 0);
    } else if (/^(FeatureCollection|Feature|GeometryCollection|(Multi)?Polygon)$/.test(String(data.type))) visit(data, 0);
    else fail(typeof data.format === "string" ? "wrongFile" : "notMap");
    if (!features.length) fail("noPolygons");
    const named = String(row(row(data.crs).properties).name ?? ""), code2 = /(\d{4,6})\s*$/.exec(named)?.[1], crs = /CRS84/i.test(named) ? LONLAT : code2 ? fromEpsg(Number(code2)) : null;
    if (code2 && !crs) fail("unknownCrs", { name: named.slice(0, 80) });
    return { features, ...guess(features, crs), skipped, ...note };
  }
  function readDbf(b, cpg = "") {
    if (b.length < 33) return fail("badDbf");
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint32(4, true), head = v.getUint16(8, true), size = v.getUint16(10, true);
    if (!size || head + size * n > b.length + 1) return fail("badDbf");
    const label = /^\s*(\d+)\s*$/.test(cpg) ? { 949: "euc-kr", 65001: "utf-8", 932: "shift_jis", 936: "gbk", 950: "big5", 1252: "windows-1252" }[cpg.trim()] ?? "" : cpg.trim() || { 78: "euc-kr", 121: "euc-kr", 19: "shift_jis", 123: "shift_jis", 77: "gbk", 87: "windows-1252", 3: "windows-1252" }[b[29]] || "";
    const cols = [];
    for (let o = 32, at = 1; o + 32 <= head && b[o] !== 13; o += 32) {
      const raw = b.subarray(o, o + 11), z = raw.indexOf(0);
      cols.push({ name: decode(raw.slice(0, z < 0 ? 11 : z), label).trim(), type: String.fromCharCode(b[o + 11]), at, len: b[o + 16] });
      at += b[o + 16];
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = head + i * size, rec = {};
      for (const c of cols) {
        const t = decode(b.slice(r + c.at, r + c.at + c.len), label).replace(/\0/g, "").trim();
        if (!t || /^\*+$/.test(t)) continue;
        if (c.type === "N" || c.type === "F") {
          const x = Number(t);
          if (Number.isFinite(x)) rec[c.name] = x;
        } else if (c.type === "L") {
          if (/[YyTtNnFf]/.test(t)) rec[c.name] = /[YyTt]/.test(t) ? 1 : 0;
        } else rec[c.name] = t.slice(0, 200);
      }
      out.push(rec);
    }
    return { columns: cols.map((c) => c.name), rows: out };
  }
  function readShp(b, side = {}) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), int = (o) => v.getInt32(o, true), note = { repaired: 0 }, features = [];
    if (b.length < 100 || v.getInt32(0) !== 9994 || int(28) !== 1e3) return fail("badShp");
    if (![5, 15, 25].includes(int(32))) return fail("noPolygons");
    const table2 = side.dbf ? readDbf(side.dbf, side.cpg) : null;
    let total = 0, skipped = 0;
    for (let at = 100, n = 0; at + 12 <= b.length; n++) {
      const s = at + 8, end = s + v.getInt32(at + 4) * 2;
      if (end <= s || end > b.length) return fail("badShp");
      at = end;
      if (!int(s)) {
        skipped++;
        continue;
      }
      if (int(s) !== int(32) || s + 44 > end) return fail("badShp");
      const parts2 = int(s + 36), size = int(s + 40), xy = s + 44 + 4 * parts2;
      if (parts2 < 1 || size < 1 || xy + 16 * size > end) return fail("badShp");
      if ((total += size) > LIMIT) return fail("tooManyPoints", { max: LIMIT });
      const rings2 = [];
      for (let i = 0; i < parts2; i++) {
        const a = int(s + 44 + 4 * i), z = i + 1 < parts2 ? int(s + 48 + 4 * i) : size;
        if (a < 0 || z <= a || z > size) return fail("badShp");
        const r = [];
        for (let k = a; k < z; k++) {
          const x = v.getFloat64(xy + k * 16, true), y = v.getFloat64(xy + k * 16 + 8, true);
          if (!Number.isFinite(x) || !Number.isFinite(y)) return fail("badPoint");
          r.push([x, y]);
        }
        rings2.push(r);
      }
      const ok = clean(rings2, note);
      if (!ok.length) {
        skipped++;
        continue;
      }
      if (features.length >= MAX) return fail("tooManyShapes", { max: MAX });
      features.push({ id: "", props: table2?.rows[n] ?? {}, rings: ok });
    }
    if (!features.length) return fail("noPolygons");
    const crs = side.prj?.trim() ? fromWkt(side.prj) : null;
    if (side.prj?.trim() && !crs) return fail("unknownCrs", { name: side.prj.trim().slice(0, 60) });
    return { features, ...guess(features, crs), skipped, ...note };
  }
  function readCsv(text2) {
    const t = text2.replace(/^\ufeff/, ""), line = t.slice(0, t.search(/[\r\n]|$/)), sep = [",", ";", "	", "|"].map((c2) => [c2, line.split(c2).length]).sort((a, b) => b[1] - a[1])[0][0];
    const out = [];
    let r = [], c = "", q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) {
        if (ch === '"') {
          if (t[i + 1] === '"') {
            c += '"';
            i++;
          } else q = false;
        } else c += ch;
      } else if (ch === '"' && !c) q = true;
      else if (ch === sep) {
        r.push(c.trim());
        c = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && t[i + 1] === "\n") i++;
        r.push(c.trim());
        c = "";
        if (r.some(Boolean)) out.push(r);
        r = [];
      } else c += ch;
    }
    r.push(c.trim());
    if (r.some(Boolean)) out.push(r);
    if (q) fail("badCsv");
    if (out.length < 1) fail("emptyTable");
    if (out.length > 2e5) fail("tooManyRows", { max: 2e5 });
    return { columns: out[0], rows: out.slice(1) };
  }
  const quote = (v) => {
    const s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) || /^[=+@]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const writeCsv = (columns, list2) => "\uFEFF" + [columns, ...list2].map((r) => r.map(quote).join(",")).join("\r\n") + "\r\n";
  const gap = (a, b) => Math.max(Math.abs((a >> 16) - (b >> 16)), Math.abs((a >> 8 & 255) - (b >> 8 & 255)), Math.abs((a & 255) - (b & 255)));
  function tally(p) {
    const n = /* @__PURE__ */ new Map();
    for (const c of p.rgb) if (c >= 0) n.set(c, (n.get(c) ?? 0) + 1);
    return n;
  }
  function blends(p, count, minimum) {
    const { w, h, rgb } = p, hit = /* @__PURE__ */ new Map(), near = new Int32Array(4), rare = (c) => count.get(c) < minimum;
    const solid = /* @__PURE__ */ new Set();
    for (let y = 1; y < h; y++) for (let x = 1, i = y * w + 1; x < w; x++, i++) {
      const c = rgb[i];
      if (c === rgb[i - 1] && c === rgb[i - w] && c === rgb[i - w - 1]) solid.add(c);
    }
    for (let i = 0; i < rgb.length; i++) {
      const c = rgb[i];
      if (c < 0 || !rare(c) && solid.has(c)) continue;
      const x = i % w, y = i / w | 0, seen = [];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const u = x + dx, v = y + dy;
        if (u < 0 || v < 0 || u >= w || v >= h) continue;
        const q = rgb[v * w + u];
        if (q >= 0 && q !== c && !rare(q) && !seen.includes(q)) seen.push(q);
      }
      around(i, w, h, false, near);
      let mixed = false;
      for (let a = 0; a < seen.length && !mixed; a++) for (let b = a + 1; b < seen.length && !mixed; b++) mixed = between(c, seen[a], seen[b]);
      if (mixed) hit.set(c, (hit.get(c) ?? 0) + 1);
    }
    return new Set([...hit].filter(([c, n]) => n >= count.get(c) * 0.5).map(([c]) => c));
  }
  function between(c, a, b) {
    let t = 0, n = 0;
    const A = [a >> 16, a >> 8 & 255, a & 255], B = [b >> 16, b >> 8 & 255, b & 255], C = [c >> 16, c >> 8 & 255, c & 255];
    for (let k = 0; k < 3; k++) {
      t += (C[k] - A[k]) * (B[k] - A[k]);
      n += (B[k] - A[k]) ** 2;
    }
    if (!n) return false;
    t /= n;
    return t > 0.02 && t < 0.98 && C.every((v, k) => Math.abs(v - (A[k] + (B[k] - A[k]) * t)) <= 4);
  }
  function audit(p, tinyBelow = 8) {
    const count = tally(p), minimum = Math.max(4, Math.round(p.rgb.length * 2e-6)), colors = [...count.keys()].sort((a, b) => a - b);
    const mixed = blends(p, count, Math.max(minimum, 24));
    const scattered = [], tiny = [], close = [];
    if (colors.length <= MAX_PROVINCES * 2) {
      const c = components(p.w, p.h, false, (i) => p.rgb[i] >= 0, (i, j) => p.rgb[i] === p.rgb[j]), parts2 = /* @__PURE__ */ new Map();
      c.first.forEach((i, k) => {
        const s = parts2.get(p.rgb[i]);
        if (s) s.push(k);
        else parts2.set(p.rgb[i], [k]);
      });
      for (const [color2, list2] of parts2) if (list2.length > 1 && !mixed.has(color2)) {
        const main = list2.reduce((a, b) => c.sizes[b] > c.sizes[a] ? b : a), at = (k) => [c.first[k] % p.w, c.first[k] / p.w | 0];
        const [x, y] = at(main), far = Math.max(...list2.map((k) => {
          const [u, v] = at(k);
          return Math.hypot(u - x, v - y);
        })) / Math.max(p.w, p.h);
        scattered.push({ color: toHex(color2), parts: list2.length, gap: Math.round(far * 1e3) / 1e3 });
      }
      for (const [color2, n] of count) if (n < tinyBelow && !mixed.has(color2)) tiny.push({ color: toHex(color2), pixels: n });
      const solid = colors.filter((x) => !mixed.has(x));
      for (let i = 0; i < solid.length && close.length < 200; i++) for (let j = i + 1; j < solid.length && (solid[j] >> 16) - (solid[i] >> 16) <= 2; j++) if (gap(solid[i], solid[j]) <= 2) {
        close.push([toHex(solid[i]), toHex(solid[j])]);
        if (close.length >= 200) break;
      }
    }
    let transparent = 0, blendedPixels = 0;
    for (const c of p.rgb) if (c < 0) transparent++;
    else if (mixed.has(c)) blendedPixels++;
    return { colors: colors.length, blended: mixed.size, blendedPixels, scattered: scattered.sort((a, b) => b.gap - a.gap).slice(0, 500), tiny: tiny.slice(0, 500), close, transparent, faint: p.faint, lossy: p.lossy };
  }
  function repair(p, lossy = p.lossy) {
    const count = tally(p), { w, h } = p, rgb = p.rgb.slice();
    let bad;
    if (lossy) {
      const strong = [...count].filter(([, n]) => n >= Math.max(12, rgb.length * 4e-5)).sort((a, b) => b[1] - a[1]), keep = [];
      for (const [c] of strong) if (!keep.some((k) => gap(k, c) <= 24)) {
        keep.push(c);
        if (keep.length > MAX_PROVINCES) fail("tooManyColors", { n: keep.length, max: MAX_PROVINCES });
      }
      if (!keep.length) fail("noSolidColors");
      const to = /* @__PURE__ */ new Map();
      for (const c of count.keys()) {
        let best = -1, d = 25;
        for (const k of keep) {
          const g = gap(k, c);
          if (g < d) {
            d = g;
            best = k;
          }
        }
        to.set(c, best);
      }
      for (let i = 0; i < rgb.length; i++) if (rgb[i] >= 0) {
        const t = to.get(rgb[i]);
        rgb[i] = t < 0 ? -2 : t;
      }
      bad = (c) => c === -2;
    } else {
      const mixed = blends(p, count, Math.max(24, Math.round(rgb.length * 2e-6)));
      bad = (c) => mixed.has(c);
    }
    let queue = [], changed = 0;
    const near = new Int32Array(4), open2 = new Uint8Array(rgb.length);
    for (let i = 0; i < rgb.length; i++) if (rgb[i] !== -1 && bad(rgb[i])) {
      open2[i] = 1;
      changed++;
    }
    for (let i = 0; i < rgb.length; i++) if (!open2[i] && rgb[i] >= 0) {
      around(i, w, h, false, near);
      for (const j of near) if (j >= 0 && open2[j]) {
        queue.push(i);
        break;
      }
    }
    while (queue.length) {
      const next = [];
      for (const i of queue) {
        around(i, w, h, false, near);
        for (const j of near) if (j >= 0 && open2[j]) {
          open2[j] = 0;
          rgb[j] = rgb[i];
          next.push(j);
        }
      }
      queue = next;
    }
    for (let i = 0; i < rgb.length; i++) if (open2[i]) rgb[i] = -1;
    return { picture: { ...p, rgb, lossy: false }, changed };
  }
  function fromColors(W, p, o = {}) {
    if (p.w !== W.w || p.h !== W.h) fail("sizeDiffers", { w: p.w, h: p.h });
    const sea = new Set(o.sea?.map(fromHex)), lakes = new Set(o.lakes?.map(fromHex)), lines = new Set(o.lines?.map(fromHex)), at = /* @__PURE__ */ new Map(), label = new Int32Array(p.rgb.length), land = new Uint8Array(p.rgb.length), list2 = [];
    for (let i = 0; i < p.rgb.length; i++) {
      const c = p.rgb[i];
      if (c < 0 || lines.has(c)) continue;
      let n = at.get(c);
      if (!n) {
        if (list2.length >= MAX_PROVINCES) fail("tooManyColors", { n: new Set(p.rgb).size, max: MAX_PROVINCES });
        const kind = sea.has(c) ? "sea" : lakes.has(c) ? "lake" : "land", hex2 = toHex(c);
        list2.push({ key: "rgb_" + hex2.slice(1), name: hex2, rgb: hex2, kind });
        at.set(c, n = list2.length);
      }
      label[i] = n;
      land[i] = LAND[list2[n - 1].kind];
    }
    if (!list2.length) fail("noProvinces");
    const next = { ...W, label, land, provinces: list2, origin: { ...W.origin, label: "imported", land: "imported" }, vector: null, states: [], regions: [], cities: [], countries: W.countries.map(({ capital: _, ...c }) => c) };
    if (lines.size) spread(next, (i) => p.rgb[i] >= 0 && lines.has(p.rgb[i]));
    return next;
  }
  function spread(W, open2) {
    const { w, h, label, land } = W, near = new Int32Array(4);
    let queue = [], n = 0;
    const free = (i) => !label[i] && open2(i);
    for (let i = 0; i < label.length; i++) if (label[i]) {
      around(i, w, h, W.view.wrap, near);
      for (const j of near) if (j >= 0 && free(j)) {
        queue.push(i);
        break;
      }
    }
    while (queue.length) {
      const next = [];
      for (const i of queue) {
        around(i, w, h, W.view.wrap, near);
        for (const j of near) if (j >= 0 && free(j)) {
          label[j] = label[i];
          land[j] = LAND[W.provinces[label[i] - 1].kind];
          n++;
          next.push(j);
        }
      }
      queue = next;
    }
    return n;
  }
  const begin = (W) => ({ ...W, label: W.label.slice(), land: W.land.slice(), provinces: W.provinces.map((p) => ({ ...p })), cities: W.cities.map((c) => ({ ...c })), countries: W.countries.map((c) => ({ ...c })), origin: { ...W.origin, label: "edited" } });
  const noVector = (W) => {
    if (W.vector) fail("vectorLocked");
  };
  const toGrid = (W) => ({ ...W, vector: null });
  function paint(W, at, key) {
    noVector(W);
    const n = key === null ? 0 : W.provinces.findIndex((p) => p.key === key) + 1;
    if (key !== null && !n) fail("unknownProvince", { key });
    const out = begin(W);
    for (const i of at) {
      out.label[i] = n;
      if (n) out.land[i] = LAND[out.provinces[n - 1].kind];
    }
    compactLabels(out);
    return out;
  }
  function newProvince(W, at, kind, name = "") {
    noVector(W);
    if (!at.length) fail("emptySelection");
    if (W.provinces.length >= MAX_PROVINCES) fail("tooManyColors", { n: W.provinces.length + 1, max: MAX_PROVINCES });
    const out = begin(W), key = freshKeys(W)();
    out.provinces.push({ key, name: name || key, rgb: freshColors(W.provinces.map((p) => p.rgb))(), kind });
    for (const i of at) {
      out.label[i] = out.provinces.length;
      out.land[i] = LAND[kind];
    }
    compactLabels(out);
    return out;
  }
  function merge(W, keys, into) {
    noVector(W);
    const at = new Map(W.provinces.map((p2, i) => [p2.key, i + 1])), n = at.get(into);
    if (!n || keys.some((k) => !at.has(k))) fail("unknownProvince", { key: into });
    const from = new Set(keys.filter((k) => k !== into).map((k) => at.get(k)));
    if (!from.size) fail("pickTwo");
    const out = begin(W), m = measure(W), p = out.provinces[n - 1];
    for (let i = 0; i < out.label.length; i++) if (from.has(out.label[i])) {
      out.label[i] = n;
      out.land[i] = LAND[p.kind];
    }
    const parts2 = [n, ...from].map((k) => ({ p: W.provinces[k - 1], area: m[k].area }));
    for (const f of ["population", "output"]) {
      const known = parts2.filter((x) => x.p[f] !== void 0);
      if (known.length) p[f] = known.reduce((s, x) => s + x.p[f], 0);
    }
    for (const f of ["elevation", "depth", "infra"]) {
      const known = parts2.filter((x) => x.p[f] !== void 0), all22 = known.reduce((s, x) => s + x.area, 0);
      if (all22) p[f] = Math.round(known.reduce((s, x) => s + x.p[f] * x.area, 0) / all22);
    }
    const people = parts2.filter((x) => x.p.urban !== void 0 && x.p.population), all2 = people.reduce((s, x) => s + x.p.population, 0);
    if (all2) p.urban = Math.round(people.reduce((s, x) => s + x.p.urban * x.p.population, 0) / all2 * 10) / 10;
    const goods = {};
    for (const x of parts2) for (const [k, v] of Object.entries(x.p.resources ?? {})) goods[k] = Math.round(((goods[k] ?? 0) + v) * 10) / 10;
    if (Object.keys(goods).length) p.resources = goods;
    const gone = new Set(keys);
    for (const c of out.cities) if (gone.has(c.province)) c.province = into;
    for (const c of out.countries) if (c.capital && gone.has(c.capital)) c.capital = into;
    compactLabels(out);
    return out;
  }
  function separate(W, keys, smallest = 1) {
    noVector(W);
    const out = begin(W), pick = new Set(keys.map((k) => W.provinces.findIndex((p) => p.key === k) + 1)), c = components(W.w, W.h, W.view.wrap, (i) => pick.has(W.label[i]), (i, j) => W.label[i] === W.label[j]);
    const big = /* @__PURE__ */ new Map(), key = freshKeys(W), color2 = freshColors(W.provinces.map((p) => p.rgb)), to = /* @__PURE__ */ new Map(), created = [];
    c.first.forEach((i, k) => {
      const l = W.label[i];
      if (!big.has(l) || c.sizes[k] > c.sizes[big.get(l)]) big.set(l, k);
    });
    c.first.forEach((i, k) => {
      const l = W.label[i];
      if (big.get(l) === k || c.sizes[k] < smallest) return;
      if (out.provinces.length >= MAX_PROVINCES) fail("tooManyColors", { n: out.provinces.length + 1, max: MAX_PROVINCES });
      const p = W.provinces[l - 1], id2 = key();
      out.provinces.push({ key: id2, name: p.name + " " + (created.length + 2), rgb: color2(), kind: p.kind, ...p.state ? { state: p.state } : {}, ...p.country ? { country: p.country } : {}, ...p.terrain ? { terrain: p.terrain } : {}, ...p.climate ? { climate: p.climate } : {} });
      to.set(k, out.provinces.length);
      created.push(id2);
    });
    for (let i = 0; i < out.label.length; i++) {
      const t = c.id[i] >= 0 ? to.get(c.id[i]) : void 0;
      if (t) out.label[i] = t;
    }
    shareOut(W, out, created);
    return { world: out, created };
  }
  function shareOut(before, after, created) {
    if (!created.length) return;
    const fresh = new Set(created), b = measure(before), a = measure(after), from = /* @__PURE__ */ new Map();
    for (let i = 0; i < after.label.length; i++) {
      const l = after.label[i];
      if (l && fresh.has(after.provinces[l - 1].key) && !from.has(l)) from.set(l, [before.label[i]]);
    }
    const groups = /* @__PURE__ */ new Map();
    for (const [n, [o]] of from) if (o) {
      const s = groups.get(o);
      if (s) s.push(n);
      else groups.set(o, [n]);
    }
    for (const [o, list2] of groups) {
      const src = before.provinces[o - 1], main = after.provinces.findIndex((p) => p.key === src.key) + 1;
      for (const f of ["population", "output"]) {
        if (src[f] === void 0) continue;
        let left = src[f];
        for (const n of list2) {
          const v = Math.round(src[f] * (a[n].area / (b[o].area || 1)));
          after.provinces[n - 1][f] = Math.min(left, v);
          left -= Math.min(left, v);
        }
        if (main) after.provinces[main - 1][f] = left;
      }
      for (const n of list2) for (const f of ["urban", "infra", "elevation", "depth"]) if (src[f] !== void 0) after.provinces[n - 1][f] = src[f];
    }
  }
  function absorbTiny(W, below) {
    noVector(W);
    let out = W, merged = 0;
    for (let round = 0; round < 4; round++) {
      const m = measure(out), near = adjacency(out), to = /* @__PURE__ */ new Map();
      out.provinces.forEach((p, i) => {
        const n = i + 1;
        if (m[n].count >= below) return;
        const best = [...near[n]].filter(([k]) => out.provinces[k - 1].kind === p.kind && !to.has(k)).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
        if (best) to.set(n, best[0]);
      });
      if (!to.size) break;
      const next = begin(out);
      for (let i = 0; i < next.label.length; i++) {
        const t = to.get(next.label[i]);
        if (t) next.label[i] = t;
      }
      for (const [a, b] of to) for (const f of ["population", "output"]) {
        const v = out.provinces[a - 1][f];
        if (v !== void 0) next.provinces[b - 1][f] = (next.provinces[b - 1][f] ?? 0) + v;
      }
      const key = new Map([...to].map(([a, b]) => [out.provinces[a - 1].key, out.provinces[b - 1].key]));
      for (const c of next.cities) c.province = key.get(c.province) ?? c.province;
      for (const c of next.countries) if (c.capital) c.capital = key.get(c.capital) ?? c.capital;
      merged += to.size;
      compactLabels(next);
      out = next;
    }
    return { world: out, merged };
  }
  function tidyBorders(W) {
    noVector(W);
    const out = begin(W), near = new Int32Array(4), { w, h } = W;
    for (let round = 0; round < 2; round++) for (let i = 0; i < out.label.length; i++) {
      const l = out.label[i];
      if (!l) continue;
      around(i, w, h, W.view.wrap, near);
      for (let a = 0; a < 2; a++) {
        const c = near[a] >= 0 ? out.label[near[a]] : 0;
        if (!c || c === l || out.provinces[c - 1].kind !== out.provinces[l - 1].kind) continue;
        let n = 0;
        for (const j of near) if (j >= 0 && out.label[j] === c) n++;
        if (n >= 3) {
          out.label[i] = c;
          break;
        }
      }
    }
    compactLabels(out);
    return out;
  }
  function classify(W, p, rule) {
    const land = new Uint8Array(W.land.length), colors = rule.colors?.map(fromHex) ?? [], tol = rule.tolerance ?? 0;
    if (p && (p.w !== W.w || p.h !== W.h)) fail("sizeDiffers", { w: p.w, h: p.h });
    for (let i = 0; i < land.length; i++) {
      const c = p ? p.rgb[i] : 0;
      const sea = rule.level !== void 0 ? W.elevation[i] <= rule.level : c < 0 ? rule.transparent !== false : colors.some((s) => gap(s, c) <= tol);
      land[i] = sea ? LAND.sea : LAND.land;
    }
    lakesOf(land, W);
    return settle({ ...W, land, origin: { ...W.origin, land: "imported" } });
  }
  function lakesOf(land, W) {
    const c = components(W.w, W.h, W.view.wrap, (i) => isWater(land[i]), () => true), rim = new Uint8Array(c.sizes.length);
    let top = 0;
    c.sizes.forEach((n, k) => {
      if (n > c.sizes[top]) top = k;
    });
    for (let y = 0; y < W.h; y++) for (let x = 0; x < W.w; x++) if (y === 0 || y === W.h - 1 || !W.view.wrap && (x === 0 || x === W.w - 1)) {
      const k = c.id[y * W.w + x];
      if (k >= 0) rim[k] = 1;
    }
    for (let i = 0; i < land.length; i++) {
      const k = c.id[i];
      if (k >= 0) land[i] = k === top || rim[k] || c.sizes[k] > W.w * W.h * 4e-3 ? LAND.sea : LAND.lake;
    }
  }
  function settle(W) {
    if (!W.provinces.length) return W;
    const m = measure(W);
    return { ...W, provinces: W.provinces.map((p, i) => {
      const c = m[i + 1], kind = c.land * 2 >= c.count ? "land" : c.sea >= c.lake ? "sea" : "lake";
      return kind === p.kind || !c.count ? p : { ...p, kind };
    }) };
  }
  function setKind(W, keys, kind) {
    const pick = new Set(keys), land = W.land.slice(), provinces = W.provinces.map((p) => pick.has(p.key) ? { ...p, kind, ...kind === "land" ? {} : { state: void 0, population: void 0 } } : p);
    for (let i = 0; i < land.length; i++) {
      const l = W.label[i];
      if (l && pick.has(W.provinces[l - 1].key)) land[i] = LAND[kind];
    }
    return { ...W, land, provinces, origin: { ...W.origin, land: "edited" } };
  }
  function paintLand(W, at, v) {
    const land = W.land.slice();
    for (const i of at) land[i] = v;
    return settle({ ...W, land, origin: { ...W.origin, land: "edited" } });
  }
  const COLS = ["key", "r", "g", "b", "hex", "name", "name_en", "kind", "terrain", "climate", "elevation", "depth", "population", "urban", "output", "infra", "resources", "country", "state", "region", "neighbors"];
  function exportTable(W) {
    const near = adjacency(W), state = new Map(W.states.map((s) => [s.id, s])), region = new Map(W.regions.map((s) => [s.id, s.name])), country = new Map(W.countries.map((c) => [c.id, c.name]));
    return writeCsv([...COLS], W.provinces.map((p, i) => {
      const c = fromHex(p.rgb), s = p.state ? state.get(p.state) : void 0;
      return [p.key, c >> 16, c >> 8 & 255, c & 255, p.rgb, p.name, p.names?.en, p.kind, p.terrain, p.climate, p.elevation, p.depth, p.population, p.urban, p.output, p.infra, Object.entries(p.resources ?? {}).map(([k, v]) => k + "=" + v).join(" "), p.country ? country.get(p.country) ?? p.country : "", s?.name, s?.region ? region.get(s.region) : "", [...near[i + 1].keys()].sort((a, b) => a - b).map((n) => W.provinces[n - 1].key).join(" ")];
    }));
  }
  const norm = (s) => s.toLowerCase().replace(/[\s_-]/g, "");
  function joinTable(W, text2) {
    let t = readCsv(text2);
    if (t.columns.length >= 4 && t.columns.slice(0, 4).every((c) => /^\d+$/.test(c))) t = { columns: ["id", "r", "g", "b", "name", ...t.columns.slice(5).map((_, i) => "x" + (i + 1))].slice(0, Math.max(5, t.columns.length)), rows: [t.columns, ...t.rows] };
    const col = t.columns.map(norm), find = (...n) => col.findIndex((c) => n.includes(c)), r = find("r", "red"), g = find("g", "green"), b = find("b", "blue"), hex2 = find("hex", "rgb", "color", "colour", "색"), key = find("key", "provinceid", "프로빈스id"), name = find("name", "province", "이름", "provincename");
    const byKey = new Map(W.provinces.map((p) => [p.key, p.key])), byRgb = new Map(W.provinces.map((p) => [p.rgb, p.key])), byName = new Map(W.provinces.map((p) => [norm(p.name), p.key]));
    const color2 = (x) => {
      if (r >= 0 && g >= 0 && b >= 0) {
        const v = [x[r], x[g], x[b]].map(Number);
        return v.every((n) => Number.isInteger(n) && n >= 0 && n < 256) && x[r] !== "" ? toHex(v[0] << 16 | v[1] << 8 | v[2]) : "";
      }
      const h = hex2 >= 0 ? x[hex2]?.toLowerCase().replace(/^(0x|#)?/, "#") : "";
      return /^#[\da-f]{6}$/.test(h) ? h : "";
    };
    const ways = [["key", key >= 0 ? (x) => byKey.get(x[key]) : null, (x) => x[key]], ["rgb", r >= 0 || hex2 >= 0 ? (x) => byRgb.get(color2(x)) : null, color2], ["name", name >= 0 ? (x) => byName.get(norm(x[name] ?? "")) : null, (x) => x[name]]];
    const best = ways.flatMap(([by, to, tag]) => to ? [{ by, to, tag, n: t.rows.filter((x) => to(x)).length }] : []).sort((a, b2) => b2.n - a.n)[0];
    if (!best) return fail("tableColumns");
    if (!best.n) return fail("tableMatch");
    const seen = /* @__PURE__ */ new Set(), duplicates = [], skip = new Set([key, r, g, b, hex2].filter((i) => i >= 0)), columns = [...W.attrs.columns], index = t.columns.map((c, i) => {
      if (skip.has(i) || !c || norm(c) === "neighbors") return -1;
      const k = columns.indexOf(c);
      return k >= 0 ? k : columns.push(c) - 1;
    }), rows2 = { ...W.attrs.rows };
    let matched = 0, unknown = 0;
    for (const x of t.rows) {
      const tag = best.tag(x) ?? "", p = best.to(x);
      if (tag && seen.has(tag)) {
        duplicates.push(tag);
        continue;
      }
      if (tag) seen.add(tag);
      if (!p) {
        unknown++;
        continue;
      }
      matched++;
      const line = [...rows2[p] ?? []];
      index.forEach((k, i) => {
        if (k < 0) return;
        const v = x[i] ?? "", n = Number(v.replace(/,/g, ""));
        if (v !== "") line[k] = Number.isFinite(n) ? n : v;
      });
      for (let k = 0; k < columns.length; k++) line[k] ??= "";
      rows2[p] = line;
    }
    return { world: { ...W, attrs: { columns, rows: rows2 } }, matched, unknown, duplicates: duplicates.slice(0, 200), by: best.by };
  }
  const GRIDS = ["label", "land", "elevation", "real", "ground", "climate", "rain"];
  const PLAIN = ["name", "seed", "view", "origin", "provinces", "states", "regions", "countries", "cities", "rivers", "basins", "palette", "attrs", "vector", "base", "source"];
  async function packWorld(W) {
    const grids = {};
    for (const g of GRIDS) grids[g] = await packGrid(W[g]);
    return { format: FORMAT, meta: { name: W.name }, w: W.w, h: W.h, grids, ...Object.fromEntries(PLAIN.map((k) => [k, W[k]])) };
  }
  function checkWorldFile(v) {
    const r = v && typeof v === "object" ? v : {};
    if (typeof r.format !== "string" || !/^hemicycle-world@\d+$/.test(r.format)) return fail("notWorld");
    if (Number(r.format.split("@")[1]) > 1) return fail("newerWorld");
    if (typeof r.w !== "number" || typeof r.h !== "number" || !Number.isInteger(r.w) || !Number.isInteger(r.h)) return fail("badWorld");
    return r;
  }
  async function openWorld(v) {
    const r = checkWorldFile(v), g = r.grids && typeof r.grids === "object" ? r.grids : {};
    const view = r.view, W = blankWorld(r.w, r.h, { name: String(r.name ?? ""), seed: Number(r.seed) || 1, ...view && ["equirect", "mercator", "equal-earth", "plane"].includes(view.projection) && [view.west, view.east, view.south, view.north].every(Number.isFinite) ? { view } : {} });
    for (const k of GRIDS) await openGrid(g[k], W[k]);
    for (const k of ["provinces", "states", "regions", "countries", "cities", "rivers", "basins"]) {
      const l = r[k];
      if (!Array.isArray(l) || !l.every((x2) => x2 && typeof x2 === "object")) fail("badWorld");
      W[k] = structuredClone(l);
    }
    const keys = new Set(W.provinces.map((p) => p.key)), n = W.provinces.length;
    if (n > MAX_PROVINCES || keys.size !== n || W.provinces.some((p) => typeof p.key !== "string" || !/^#[\da-f]{6}$/.test(p.rgb) || !Object.hasOwn(LAND, p.kind))) fail("badWorld");
    for (const l of W.label) if (l < 0 || l > n) fail("badWorld");
    const o = r.origin ?? {};
    for (const k of Object.keys(W.origin)) if (["none", "generated", "imported", "edited"].includes(o[k])) W.origin[k] = o[k];
    for (const k of ["palette", "source"]) if (r[k] && typeof r[k] === "object") W[k] = structuredClone(r[k]);
    const a = r.attrs;
    if (a && Array.isArray(a.columns) && a.rows && typeof a.rows === "object") W.attrs = structuredClone(a);
    const x = r.vector;
    if (x && Array.isArray(x.frame) && x.shapes && typeof x.shapes === "object") W.vector = structuredClone(x);
    if (r.base && typeof r.base === "object") W.base = structuredClone(r.base);
    return W;
  }
  const SAMPLES = 4e6;
  function shrink(w, h) {
    const k = Math.max(1, Math.ceil(Math.sqrt(w * h / SAMPLES))), W = Math.ceil(w / k), H = Math.ceil(h / k);
    const sum = new Float64Array(W * H), n = new Uint32Array(W * H);
    return {
      add(x, y, v) {
        const i = (y / k | 0) * W + (x / k | 0);
        sum[i] += v;
        n[i]++;
      },
      done() {
        const data = new Float32Array(W * H);
        let min = Infinity, max = -Infinity;
        for (let i = 0; i < data.length; i++) {
          const v = n[i] ? sum[i] / n[i] : NaN;
          data[i] = v;
          if (v < min) min = v;
          if (v > max) max = v;
        }
        if (!(min <= max)) fail("noHeights");
        return { w: W, h: H, data, min, max };
      }
    };
  }
  function lzw(b, limit) {
    const out = new Uint8Array(limit), prefix = new Int32Array(4097), suffix = new Uint8Array(4097), len = new Int32Array(4097);
    for (let i = 0; i < 256; i++) {
      suffix[i] = i;
      len[i] = 1;
      prefix[i] = -1;
    }
    let at = 0, bits = 9, next = 258, old = -1, hold = 0, have = 0, p = 0;
    const put = (c) => {
      const n = len[c];
      for (let k = c, i = at + n - 1; k >= 0; k = prefix[k], i--) if (i < limit) out[i] = suffix[k];
      let f = c;
      while (prefix[f] >= 0) f = prefix[f];
      at += n;
      return suffix[f];
    };
    while (p < b.length && at < limit) {
      while (have < bits && p < b.length) {
        hold = (hold << 8 | b[p++]) >>> 0;
        have += 8;
      }
      if (have < bits) break;
      const c = hold >>> have - bits & (1 << bits) - 1;
      have -= bits;
      hold &= (1 << have) - 1;
      if (c === 257) break;
      if (c === 256) {
        bits = 9;
        next = 258;
        old = -1;
        continue;
      }
      if (old < 0) {
        put(c);
        old = c;
        continue;
      }
      if (c > next || next > 4096) fail("badTiff");
      if (c < next) {
        const f = put(c);
        prefix[next] = old;
        suffix[next] = f;
      } else {
        let f = old;
        while (prefix[f] >= 0) f = prefix[f];
        prefix[next] = old;
        suffix[next] = suffix[f];
        len[next] = len[old] + 1;
        put(c);
      }
      len[next] = len[old] + 1;
      next++;
      old = c;
      if (next + 1 >= 1 << bits && bits < 12) bits++;
    }
    return out;
  }
  function packbits(b, limit) {
    const out = new Uint8Array(limit);
    for (let i = 0, o = 0; i < b.length && o < limit; ) {
      const n = b[i++] << 24 >> 24;
      if (n >= 0) {
        out.set(b.subarray(i, Math.min(i + n + 1, i + limit - o)), o);
        o += n + 1;
        i += n + 1;
      } else if (n !== -128) {
        out.fill(b[i++], o, Math.min(limit, o + 1 - n));
        o += 1 - n;
      }
    }
    return out;
  }
  async function readTiff(s, report = () => {
  }) {
    const head = await s.slice(0, 16), le = head[0] === 73, hv = new DataView(head.buffer);
    if (head.length < 16 || head[0] !== head[1] || head[0] !== 73 && head[0] !== 77) return fail("badTiff");
    const magic = hv.getUint16(2, le), big = magic === 43;
    if (magic !== 42 && !big) return fail("badTiff");
    const num64 = (v, at) => Number(v.getBigUint64(at, le));
    const start = big ? num64(hv, 8) : hv.getUint32(4, le), nb = new DataView((await s.slice(start, start + 8)).buffer);
    if (nb.byteLength < 8) return fail("badTiff");
    const count = big ? num64(nb, 0) : nb.getUint16(0, le), size = big ? 20 : 12;
    if (!count || count > 400) return fail("badTiff");
    const dir = await s.slice(start + (big ? 8 : 2), start + (big ? 8 : 2) + count * size), d = new DataView(dir.buffer), tags = /* @__PURE__ */ new Map(), texts = /* @__PURE__ */ new Map();
    for (let i = 0; i < count && (i + 1) * size <= dir.length; i++) {
      const at = i * size, tag = d.getUint16(at, le), type = d.getUint16(at + 2, le), n = big ? num64(d, at + 4) : d.getUint32(at + 4, le), unit = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4, 0, 0, 8, 8, 8][type] ?? 0, room = big ? 8 : 4, pos = at + (big ? 12 : 8);
      if (!unit || n > 2e7) continue;
      const total = unit * n, off = total <= room ? 0 : big ? num64(d, pos) : d.getUint32(pos, le);
      if (total > room && off + total > s.size) return fail("badTiff");
      const v = total <= room ? new DataView(dir.buffer, pos, total) : new DataView((await s.slice(off, off + total)).buffer);
      if (type === 2) {
        texts.set(tag, decodeAscii(v));
        continue;
      }
      tags.set(tag, Array.from({ length: n }, (_, k) => {
        const o = k * unit;
        return type === 3 ? v.getUint16(o, le) : type === 4 || type === 13 ? v.getUint32(o, le) : type === 12 ? v.getFloat64(o, le) : type === 11 ? v.getFloat32(o, le) : type >= 16 ? num64(v, o) : type === 8 ? v.getInt16(o, le) : type === 9 ? v.getInt32(o, le) : type === 5 ? v.getUint32(o, le) / (v.getUint32(o + 4, le) || 1) : v.getUint8(o);
      }));
    }
    const one = (t, or) => tags.get(t)?.[0] ?? or, w = one(256, 0), h = one(257, 0), bits = one(258, 1), comp = one(259, 1), spp = one(277, 1), planar = one(284, 1), fmt = one(339, 1), pred = one(317, 1);
    if (!(w > 0 && h > 0)) return fail("badTiff");
    if (w * h > 2e9) return fail("tooLarge", { w, h });
    if (![8, 16, 32, 64].includes(bits) || bits === 64 && fmt !== 3 || fmt === 3 && bits < 32 || fmt > 3) return fail("tiffSample", { bits });
    if (![1, 5, 8, 32773, 32946].includes(comp)) return fail("tiffCompression", { n: comp });
    const tiled = tags.has(322), bw = tiled ? one(322, w) : w, bh = tiled ? one(323, h) : Math.min(h, one(278, h)), offs = tags.get(tiled ? 324 : 273) ?? [], lens = tags.get(tiled ? 325 : 279) ?? [];
    const cols = Math.ceil(w / bw), lines = Math.ceil(h / bh), B = bits >> 3, step = planar === 2 ? 1 : spp, stride = bw * step * B;
    if (!(bw > 0 && bh > 0) || offs.length < cols * lines || stride * bh > 1 << 29) return fail("badTiff");
    const none = texts.has(42113) ? Number(texts.get(42113)) : NaN, small = shrink(w, h);
    for (let i = 0; i < cols * lines; i++) {
      const cx = i % cols, cy = i / cols | 0, tall = tiled ? bh : Math.min(bh, h - cy * bh), want = stride * tall;
      if (!offs[i] && !lens[i]) continue;
      const n = lens[i] ?? want;
      if (offs[i] + n > s.size) return fail("badTiff");
      const raw = await s.slice(offs[i], offs[i] + n);
      const b = comp === 1 ? raw : comp === 5 ? lzw(raw, want) : comp === 32773 ? packbits(raw, want) : await inflateAll(raw, "deflate", want * 2 + 1024).catch(() => fail("badTiff"));
      if (b.length < want) return fail("badTiff");
      if (pred === 2) undo2(b, stride, tall, step, B, le);
      else if (pred === 3) undo3(b, stride, tall, step, B, le);
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      for (let y = 0; y < tall; y++) {
        const Y = cy * bh + y;
        if (Y >= h) break;
        for (let x = 0; x < bw; x++) {
          const X = cx * bw + x;
          if (X >= w) break;
          const o = y * stride + x * step * B;
          const z = fmt === 3 ? B === 4 ? v.getFloat32(o, le) : v.getFloat64(o, le) : B === 1 ? fmt === 2 ? v.getInt8(o) : v.getUint8(o) : B === 2 ? fmt === 2 ? v.getInt16(o, le) : v.getUint16(o, le) : fmt === 2 ? v.getInt32(o, le) : v.getUint32(o, le);
          if (!Number.isFinite(z) || z === none || Math.abs(z) > 1e30 || Number.isFinite(none) && Math.abs(none) > 1e6 && Math.abs(z - none) < Math.abs(none) * 1e-6) continue;
          small.add(X, Y, z);
        }
      }
      if (!(i & 15)) report(i / (cols * lines));
    }
    const scale = tags.get(33550), tie = tags.get(33922), mat = tags.get(34264), keys = tags.get(34735) ?? [], key = (id2) => {
      for (let i = 4; i + 3 < keys.length; i += 4) if (keys[i] === id2 && !keys[i + 1]) return keys[i + 3];
      return 0;
    };
    let geo = null;
    if (mat?.length === 16 || scale && tie && tie.length >= 6) {
      const half = key(1025) === 2 ? 0.5 : 0;
      const [a, b, c, e, f, g] = mat?.length === 16 ? [mat[0], mat[1], mat[3], mat[4], mat[5], mat[7]] : [scale[0], 0, tie[3] - tie[0] * scale[0], 0, -scale[1], tie[4] + tie[1] * scale[1]], det = a * f - b * e;
      if (det) {
        const projected = key(3072), geographic = key(2048), epsg = projected && projected !== 32767 ? projected : key(1024) === 2 ? geographic || 4326 : 0;
        const crs = epsg ? fromEpsg(epsg) ?? (key(1024) === 2 ? LONLAT : null) : null;
        geo = { toMap: (x, y) => {
          const X = x - half, Y = y - half;
          return [a * X + b * Y + c, e * X + f * Y + g];
        }, toPixel: (x, y) => [(f * (x - c) - b * (y - g)) / det + half, (a * (y - g) - e * (x - c)) / det + half], crs, epsg };
      }
    }
    return { ...small.done(), from: [w, h], bits, lossy: false, geo };
  }
  const decodeAscii = (v) => {
    let t = "";
    for (let i = 0; i < v.byteLength && v.getUint8(i); i++) t += String.fromCharCode(v.getUint8(i));
    return t.trim();
  };
  function undo2(b, stride, h, step, B, le) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    for (let y = 0; y < h; y++) for (let o = y * stride + step * B, z = (y + 1) * stride; o < z; o += B) {
      if (B === 1) b[o] += b[o - step];
      else if (B === 2) v.setUint16(o, v.getUint16(o, le) + v.getUint16(o - step * 2, le), le);
      else if (B === 4) v.setUint32(o, v.getUint32(o, le) + v.getUint32(o - step * 4, le) >>> 0, le);
    }
  }
  function undo3(b, stride, h, step, B, le) {
    const t = new Uint8Array(stride), n = stride / B;
    for (let y = 0; y < h; y++) {
      const r = b.subarray(y * stride, (y + 1) * stride);
      for (let i = step; i < stride; i++) r[i] += r[i - step];
      t.set(r);
      for (let i = 0; i < n; i++) for (let k = 0; k < B; k++) r[i * B + k] = t[(le ? B - 1 - k : k) * n + i];
    }
  }
  async function readHeights(s, report = () => {
  }) {
    const b = await s.slice(0, 33);
    if (b[0] === 73 && b[1] === 73 || b[0] === 77 && b[1] === 77) return readTiff(s, report);
    if (isPng(b)) {
      const { w, h, channels: n, palette, depth } = await pngHead(s);
      if (w * h > 1e9) return fail("tooLarge", { w, h });
      const small2 = shrink(w, h), c = palette ? 4 : n;
      await readPng(s, (y, r, x0, dx) => {
        for (let x = x0, i = 0; x < w; x += dx, i += c) {
          if (c === 4 && !r[i + 3] || c === 2 && !r[i + 1]) continue;
          small2.add(x, y, c > 2 ? 0.299 * r[i] + 0.587 * r[i + 1] + 0.114 * r[i + 2] : r[i]);
        }
      }, report);
      return { ...small2.done(), from: [w, h], bits: depth === 16 ? 16 : 8, lossy: false, geo: null };
    }
    const p = await readPicture(s, report), small = shrink(p.w, p.h);
    for (let i = 0; i < p.rgb.length; i++) {
      const c = p.rgb[i];
      if (c >= 0) small.add(i % p.w, i / p.w | 0, 0.299 * (c >> 16) + 0.587 * (c >> 8 & 255) + 0.114 * (c & 255));
    }
    return { ...small.done(), from: [p.w, p.h], bits: 8, lossy: p.lossy, geo: null };
  }
  const withPrj = (H, prj) => H.geo && !H.geo.crs && prj ? { ...H, geo: { ...H.geo, crs: fromWkt(prj) } } : H;
  const PICTURES = ["png", "bmp", "webp", "jpg", "jpeg"], TIFF = ["tif", "tiff"];
  async function open(files, report = () => {
  }) {
    if (!files.length) fail("noFile");
    const first = files[0];
    if ("drawing" in first) return { kind: "drawing", name: stem(first.name), drawing: first.drawing };
    if ("json" in first) {
      const f = String(first.json?.format ?? "");
      return f.startsWith("hemicycle-world@") ? { kind: "world", name: stem(first.name), json: first.json } : f === "hemicycle-districts" ? { kind: "map", name: stem(first.name), json: first.json } : { kind: "vector", name: stem(first.name), vector: readJson(JSON.stringify(first.json)) };
    }
    let list2 = files.map((f) => "arrayBuffer" in f ? fromBlob(f) : f);
    const zips = list2.filter((s2) => extension(s2.name) === "zip");
    if (zips.length) list2 = [...list2.filter((s2) => !zips.includes(s2)), ...(await Promise.all(zips.map((z) => unzip(z)))).flat()];
    const find = (...e2) => list2.filter((s2) => e2.includes(extension(s2.name))), text2 = async (s2) => decode(await all$1(s2));
    const shp = find("shp");
    if (shp.length > 1) return fail("manyShp", { n: shp.length });
    if (shp.length) {
      const mate = (e2) => find(e2).find((s2) => stem(s2.name).toLowerCase() === stem(shp[0].name).toLowerCase()) ?? (find(e2).length === 1 ? find(e2)[0] : void 0), [dbf, prj2, cpg] = ["dbf", "prj", "cpg"].map(mate);
      return { kind: "vector", name: stem(shp[0].name), vector: readShp(await all$1(shp[0]), { ...dbf ? { dbf: await all$1(dbf) } : {}, ...prj2 ? { prj: await text2(prj2) } : {}, ...cpg ? { cpg: await text2(cpg) } : {} }) };
    }
    const s = find(...PICTURES, ...TIFF, "geojson", "topojson", "json", "csv", "tsv", "txt")[0];
    if (!s) return fail(find("dbf", "prj", "cpg", "shx").length ? "needShp" : "unknownFile", { name: list2[0]?.name ?? "" });
    const e = extension(s.name), prj = find("prj")[0], name = stem(s.name);
    if (TIFF.includes(e)) return { kind: "heights", name, source: s, ...prj ? { prj: await text2(prj) } : {} };
    if (PICTURES.includes(e)) return { kind: "picture", name, source: s };
    report(0.2);
    const t = await text2(s);
    if (e === "csv" || e === "tsv" || e === "txt") return { kind: "table", name, text: t };
    return { kind: "vector", name, vector: readJson(t) };
  }
  const thumbOf = (w, h, at, side = 1024) => {
    const k = Math.max(1, Math.max(w, h) / side), W = Math.max(1, Math.round(w / k)), H = Math.max(1, Math.round(h / k)), rgba = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = at(Math.min(h - 1, (y + 0.5) * k | 0) * w + Math.min(w - 1, (x + 0.5) * k | 0)), o = (y * W + x) * 4;
      if (c >= 0) {
        rgba[o] = c >> 16;
        rgba[o + 1] = c >> 8 & 255;
        rgba[o + 2] = c & 255;
        rgba[o + 3] = 255;
      }
    }
    return { w: W, h: H, rgba };
  };
  async function inspect(files, report = () => {
  }) {
    const o = await open(files, (d) => report(d * 0.3, "read")), base = { kind: o.kind, name: o.name }, read = (d) => report(0.1 + d * 0.7, "read");
    if (o.vector) {
      const v = o.vector;
      return { ...base, features: v.features.length, skipped: v.skipped, repaired: v.repaired, crs: v.crs.kind, sure: v.sure, columns: [...new Set(v.features.slice(0, 2e3).flatMap((f) => Object.keys(f.props)))].slice(0, 60) };
    }
    if (o.kind === "heights") {
      const H = withPrj(await readHeights(o.source, read), o.prj ?? "");
      return { ...base, ...heightFacts(H) };
    }
    if (o.kind === "picture") {
      const p = await readPicture(o.source, read), grey = isGrey(p), a = audit(p), count = /* @__PURE__ */ new Map();
      for (const c of p.rgb) if (c >= 0) count.set(c, (count.get(c) ?? 0) + 1);
      const colors = [...count].sort((x, y) => y[1] - x[1] || x[0] - y[0]), solid = a.colors - a.blended, line = lineColors(p, colors.slice(0, 6).map((c) => c[0])), blue = colors.slice(0, 12).filter(([c, n]) => (c & 255) > (c >> 16) * 1.15 && (c & 255) >= (c >> 8 & 255) && n > p.rgb.length * 0.04)[0];
      report(0.95, "check");
      const heights = grey ? heightFacts(await readHeights(o.source)).heights : null;
      const suits = !p.lossy && !grey && solid >= 8 && solid <= 1e4 && solid < p.rgb.length / 30 ? "provinces" : grey && (solid > 24 || heights.bits === 16) ? "heights" : "land";
      return { ...base, w: p.w, h: p.h, suits, audit: a, colors: colors.slice(0, 24).map(([c, n]) => [toHex(c), n]), lines: line.map(toHex), ...blue ? { sea: toHex(blue[0]) } : colors[0] ? { sea: toHex(colors[0][0]) } : {}, thumb: thumbOf(p.w, p.h, (i) => p.rgb[i]), ...heights ? { heights } : {} };
    }
    if (o.kind === "table") {
      const t = readCsv(o.text);
      return { ...base, columns: t.columns, rows: t.rows.length };
    }
    if (o.kind === "drawing") return { ...base, features: o.drawing.shapes.length };
    if (o.kind === "world") checkWorldFile(o.json);
    const j = o.json;
    return { ...base, name: j.meta?.name || o.name, features: (o.kind === "world" ? j.provinces : j.district?.svgMap?.shapes)?.length ?? 0, countries: (o.kind === "world" ? j.countries : j.worldMap?.countries)?.length ?? 0 };
  }
  function heightFacts(H) {
    const span = H.max - H.min || 1;
    return { w: H.from[0], h: H.from[1], heights: { min: H.min, max: H.max, bits: H.bits, lossy: H.lossy, placed: !!H.geo, epsg: H.geo?.epsg ?? 0 }, thumb: thumbOf(H.w, H.h, (i) => Number.isNaN(H.data[i]) ? -1 : Math.round((H.data[i] - H.min) / span * 255) * 65793) };
  }
  const isGrey = (p) => {
    let n = 0, g = 0;
    for (let i = 0; i < p.rgb.length; i += 7) {
      const c = p.rgb[i];
      if (c < 0) continue;
      n++;
      if (Math.max(Math.abs((c >> 16) - (c & 255)), Math.abs((c >> 8 & 255) - (c & 255))) < 4) g++;
    }
    return n > 0 && g > n * 0.995;
  };
  function lineColors(p, top) {
    return top.filter((c) => {
      if (Math.max(Math.abs((c >> 16) - (c & 255)), Math.abs((c >> 8 & 255) - (c & 255))) > 12) return false;
      let n = 0, thick = 0;
      for (let y = 2; y < p.h - 2; y++) for (let x = 2; x < p.w - 2; x++) {
        const i = y * p.w + x;
        if (p.rgb[i] !== c) continue;
        n++;
        if (p.rgb[i - 2] === c && p.rgb[i + 2] === c && p.rgb[i - 2 * p.w] === c && p.rgb[i + 2 * p.w] === c) thick++;
      }
      return n > 20 && thick < n * 0.08;
    });
  }
  const PICTURE_VIEW = (w, h) => Math.abs(w / h - 2) < 0.02 ? { projection: "equirect", west: -180, east: 180, south: -90, north: 90, wrap: true } : { projection: "plane", west: 0, east: w, south: 0, north: h, wrap: false, lat: [60, 20], km: 4e3 };
  async function take(W, files, o = {}, report = () => {
  }) {
    const f = await open(files, (d) => report(d * 0.2, "read")), name = o.name || f.name, seed = o.seed ?? W?.seed ?? 1, read = (d) => report(0.05 + d * 0.55, "read"), work = (d) => report(0.6 + d * 0.4, "place");
    if (f.kind === "world") return { world: await openWorld(f.json) };
    if (f.kind === "map") return fromHemimap(f.json, seed, o.size);
    if (f.kind === "vector") return fromVector(f.vector, name, seed, o.vector, work);
    if (f.kind === "drawing") return fromShapes(f.drawing.shapes, f.drawing.frame, name, seed, { size: o.size, names: f.drawing.names });
    if (f.kind === "table") {
      if (!W?.provinces.length) return fail("needProvinces");
      const { world, ...joined } = joinTable(W, f.text);
      return { world: connect(world, guessColumns(world.attrs.columns)), joined };
    }
    if (f.kind === "heights" || o.as === "heights") {
      const H = withPrj(await readHeights(f.source, read), f.prj ?? "");
      if (W) return applyHeights(W, H, o.heights, work);
      const k = Math.min(1, 2048 / Math.max(H.from[0], H.from[1])), w = Math.max(16, Math.round(H.from[0] * k)), h = Math.max(16, Math.round(H.from[1] * k)), B2 = blankWorld(w, h, { name, seed, view: o.view ?? viewOf(H) ?? PICTURE_VIEW(w, h) });
      return applyHeights(B2, H, o.heights, work);
    }
    let p = await readPicture(f.source, read), changed = 0;
    if (o.repair) {
      const r = repair(p);
      p = r.picture;
      changed = r.changed;
    }
    const B = blankWorld(p.w, p.h, { name, seed, view: o.view ?? PICTURE_VIEW(p.w, p.h) });
    B.source = { kind: "fiction", ref: "" };
    if (o.as === "provinces") return { world: fromColors(B, p, o.colors), changed };
    return { world: classify(B, p, o.sea ?? {}), changed };
  }
  function viewOf(H) {
    if (!H.geo?.crs) return;
    let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
    const [w, h] = H.from;
    for (let k = 0; k <= 16; k++) for (const [x, y] of [[w * k / 16, 0], [w * k / 16, h], [0, h * k / 16], [w, h * k / 16]]) {
      const g = H.geo.crs.inverse(...H.geo.toMap(x, y));
      if (!Number.isFinite(g[0]) || !Number.isFinite(g[1])) return;
      west = Math.min(west, g[0]);
      east = Math.max(east, g[0]);
      south = Math.min(south, g[1]);
      north = Math.max(north, g[1]);
    }
    if (!(east - west > 1e-3 && north - south > 1e-3) || east - west > 360.5) return;
    return { projection: "equirect", west, east, south: Math.max(-90, south), north: Math.min(90, north), wrap: east - west > 359.5 };
  }
  async function colorsInto(W, files, o, report = () => {
  }) {
    const f = await open(files);
    if (f.kind !== "picture") return fail("needPicture");
    let p = await readPicture(f.source, (d) => report(d * 0.7, "read")), changed = 0;
    if (o.repair) {
      const r = repair(p);
      p = r.picture;
      changed = r.changed;
    }
    const next = fromColors(W, p, o.colors);
    if (W.origin.land !== "none") {
      const n = new Float64Array((next.provinces.length + 1) * 4);
      for (let i = 0; i < W.land.length; i++) n[next.label[i] * 4 + W.land[i]]++;
      next.provinces = next.provinces.map((q, i) => {
        const c = n.subarray((i + 1) * 4, (i + 2) * 4), k = c[LAND.sea] > c[LAND.land] && c[LAND.sea] >= c[LAND.lake] ? "sea" : c[LAND.lake] > c[LAND.land] ? "lake" : "land";
        return { ...q, kind: k };
      });
      for (let i = 0; i < next.label.length; i++) next.land[i] = next.label[i] ? LAND[next.provinces[next.label[i] - 1].kind] : W.land[i];
    }
    return { world: next, changed };
  }
  const hash = (text2, seed = 0) => {
    let h = 2166136261 ^ seed;
    for (let i = 0; i < text2.length; i++) h = Math.imul(h ^ text2.charCodeAt(i), 16777619);
    h ^= h >>> 15;
    h = Math.imul(h, 2246822507);
    return (h ^ h >>> 13) >>> 0;
  };
  function random(seed, stage) {
    let s = hash(stage, seed | 0) | 0;
    return () => {
      s = s + 1831565813 | 0;
      let t = Math.imul(s ^ s >>> 15, 1 | s);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function noise3(seed, stage) {
    const r = random(seed, stage), p = new Uint8Array(512), g = new Float32Array(256 * 3);
    for (let i = 0; i < 256; i++) {
      p[i] = i;
      const z = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - z * z);
      g[i * 3] = s * Math.cos(a);
      g[i * 3 + 1] = s * Math.sin(a);
      g[i * 3 + 2] = z;
    }
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1)), t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    for (let i = 0; i < 256; i++) p[256 + i] = p[i];
    return (x, y, z) => {
      const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = x - X, b = y - Y, c = z - Z, u = fade(a), v = fade(b), w = fade(c);
      let out = 0;
      for (let k = 0; k < 8; k++) {
        const i = k & 1, j = k >> 1 & 1, l = k >> 2, q = p[p[p[X + i & 255] + (Y + j & 255)] + (Z + l & 255)] * 3;
        out += (i ? u : 1 - u) * (j ? v : 1 - v) * (l ? w : 1 - w) * (g[q] * (a - i) + g[q + 1] * (b - j) + g[q + 2] * (c - l));
      }
      return out * 1.6;
    };
  }
  function fbm(n, x, y, z, octaves, gain = 0.5) {
    let sum = 0, amp = 1, all2 = 0;
    for (let o = 0; o < octaves; o++) {
      sum += n(x, y, z) * amp;
      all2 += amp;
      amp *= gain;
      x = x * 2.03 + 7.1;
      y = y * 2.03 + 3.7;
      z = z * 2.03 + 5.3;
    }
    return sum / all2;
  }
  function sampler(w, h, wrap, lat) {
    const cos = new Float64Array(w), sin = new Float64Array(w), side = Math.max(w, h);
    for (let x = 0; x < w; x++) {
      const a = (x + 0.5) / w * Math.PI * 2;
      cos[x] = Math.cos(a);
      sin[x] = Math.sin(a);
    }
    const C = lat.map((d) => Math.cos(d * Math.PI / 180)), S = lat.map((d) => Math.sin(d * Math.PI / 180));
    return wrap ? (x, y, out) => {
      out[0] = cos[x] * C[y];
      out[1] = sin[x] * C[y];
      out[2] = S[y];
    } : (x, y, out) => {
      out[0] = (x + 0.5) / side * 3;
      out[1] = (y + 0.5) / side * 3;
      out[2] = 0.5;
    };
  }
  const ON = [["", ""], ["ㄱ", "g"], ["ㄴ", "n"], ["ㄷ", "d"], ["ㄹ", "r"], ["ㅁ", "m"], ["ㅂ", "b"], ["ㅅ", "s"], ["ㅇ", ""], ["ㅈ", "j"], ["ㅋ", "k"], ["ㅌ", "t"], ["ㅍ", "p"], ["ㅎ", "h"]];
  const MID = [["ㅏ", "a"], ["ㅔ", "e"], ["ㅣ", "i"], ["ㅗ", "o"], ["ㅜ", "u"], ["ㅏ", "a"], ["ㅗ", "o"], ["ㅕ", "yeo"]];
  const END = [["", ""], ["", ""], ["", ""], ["ㄴ", "n"], ["ㄹ", "l"], ["ㅁ", "m"], ["ㄴ", "n"], ["ㄱ", "k"]];
  const L = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ", V = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ", T = " ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";
  const block = (a, b, c) => String.fromCharCode(44032 + (L.indexOf(a || "ㅇ") * 21 + V.indexOf(b)) * 28 + Math.max(0, T.indexOf(c || " ")));
  const TAIL = {
    province: [["", ""]],
    city: [["", ""]],
    river: [["강", " River"]],
    region: [["권", " Region"]],
    state: [["주", ""], ["도", ""]],
    country: [["", ""], ["국", "ia"], [" 공화국", " Republic"], [" 왕국", " Kingdom"], [" 연방", " Federation"]]
  };
  function nameMaker(seed, stage, taken = []) {
    const r = random(seed, "name " + stage), used = new Set(taken), pick = (a) => a[Math.floor(r() * a.length)];
    return (thing) => {
      for (let tries = 0; ; tries++) {
        let ko = "", en = "";
        const n = 2 + Number(r() < 0.45) + (tries > 20 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const a = pick(i ? ON.slice(1) : ON), b = pick(MID), c = pick(i === n - 1 ? END : END.slice(0, 5));
          ko += block(a[0], b[0], c[0]);
          en += a[1] + b[1] + c[1];
        }
        const t = pick(TAIL[thing]), name = ko + t[0];
        if (used.has(name)) continue;
        used.add(name);
        return { name, names: { ko: name, en: en[0].toUpperCase() + en.slice(1) + t[1] } };
      }
    };
  }
  const height = (W, i) => W.elevation[i] === UNKNOWN ? 0 : W.elevation[i];
  const temperature = (lat, z, warmth = 0) => 27.5 - 44 * Math.sin(Math.min(90, Math.abs(lat)) * Math.PI / 180) ** 3 - Math.max(0, z) * 62e-4 + warmth;
  function makeClimate(W, o = {}, report = () => {
  }) {
    const { w, h, view } = W, n = w * h, lat = latitudes(W), rain = new Uint16Array(n), climate = new Uint8Array(n), f = new Float32Array(n), put = sampler(w, h, view.wrap, lat), q = new Float64Array(3), vary = noise3(W.seed, "rain");
    if (W.origin.land === "none") fail("needLand");
    const km = Math.sqrt(cellAreas(W)[h >> 1]), take2 = Math.exp(-km / 260), fall = 1 - Math.exp(-km / 2600), wet = o.wetness ?? 1;
    for (let y = 0; y < h; y++) {
      if (!(y & 31)) report(y / h * 0.6, "rain");
      const L2 = Math.abs(lat[y]), east = L2 < 30 || L2 > 62;
      const zone = (0.35 + 1.45 * Math.exp(-((L2 / 13) ** 2)) + 0.75 * Math.exp(-(((L2 - 50) / 15) ** 2)) - 0.18 * Math.exp(-(((L2 - 26) / 8) ** 2))) * (L2 > 66 ? 0.5 : 1);
      let m = 0.5, last = 0;
      for (let k = view.wrap ? -Math.floor(w / 3) : 0; k < w; k++) {
        const x = ((east ? w - 1 - k : k) % w + w) % w, i = y * w + x, z = Math.max(0, height(W, i));
        if (W.land[i] !== LAND.land) {
          m = 1 - (1 - m) * take2;
          last = 0;
          if (k >= 0) f[i] = zone * 900 * m;
          continue;
        }
        const lift = Math.max(0, z - last) / 900, drop = Math.min(m, m * (fall + lift * 0.9));
        last = z;
        if (k >= 0) f[i] = zone * (330 + 900 * m + Math.min(1600, drop / Math.max(km, 1) * 9e4 * 0.55)) * (0.4 + 0.6 * m);
        m = Math.max(0.12, m - drop * 0.7);
      }
    }
    const r = Math.max(1, Math.round(h / 90)), col = new Float32Array(h);
    for (let pass = 0; pass < 2; pass++) for (let x = 0; x < w; x++) {
      let sum = 0, c = 0;
      for (let y = -r; y < h; y++) {
        const a = y + r, b = y - r - 1;
        if (a < h) {
          sum += f[a * w + x];
          c++;
        }
        if (b >= 0) {
          sum -= f[b * w + x];
          c--;
        }
        if (y >= 0) col[y] = sum / c;
      }
      for (let y = 0; y < h; y++) f[y * w + x] = col[y];
    }
    for (let y = 0; y < h; y++) {
      if (!(y & 31)) report(0.7 + y / h * 0.3, "climate");
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        put(x, y, q);
        const t = temperature(lat[y], height(W, i), o.warmth) + 5 * (fbm(vary, q[0] * 2.1 + 9, q[1] * 2.1, q[2] * 2.1, 4) * 1), p = Math.max(0, Math.min(9e3, f[i] * wet * (1 + 0.45 * fbm(vary, q[0] * 3.3, q[1] * 3.3, q[2] * 3.3, 4))));
        rain[i] = p;
        if (W.land[i] !== LAND.land) {
          climate[i] = 0;
          continue;
        }
        climate[i] = t < -4 ? 5 : p < Math.max(90, 15 * t + 110) ? 2 : t >= 19.5 ? 1 : t >= 7.5 ? 3 : 4;
      }
    }
    return perProvince({ ...W, rain, climate, origin: { ...W.origin, climate: "generated" } });
  }
  function perProvince(W) {
    if (!W.provinces.length) return W;
    const n = W.provinces.length + 1, C = CLIMATE_IDS.length, G = GROUNDS.length, a = new Float64Array(n * C), b = new Float64Array(n * G);
    for (let i = 0; i < W.label.length; i++) {
      const l = W.label[i];
      if (!l) continue;
      if (W.climate[i]) a[l * C + W.climate[i]]++;
      if (W.ground[i]) b[l * G + W.ground[i]]++;
    }
    const top = (t, l, size, skip = []) => {
      let best = 0;
      for (let k = 1; k < size; k++) if (!skip.includes(k) && t[l * size + k] > (best ? t[l * size + best] : 0)) best = k;
      return best;
    };
    return { ...W, provinces: W.provinces.map((p, i) => {
      const q = { ...p, made: { ...p.made } }, c = top(a, i + 1, C), g = p.kind === "sea" ? 12 : p.kind === "lake" ? 11 : top(b, i + 1, G, [11, 12]);
      if (c && p.kind === "land" && (p.climate === void 0 || p.made?.climate)) {
        q.climate = CLIMATE_IDS[c];
        q.made.climate = 1;
      }
      if (g && W.origin.ground !== "none" && (p.terrain === void 0 || p.made?.terrain) && p.terrain !== "urban") {
        q.terrain = GROUNDS[g];
        q.made.terrain = 1;
      }
      return q;
    }) };
  }
  class Heap {
    k = new Float32Array(1024);
    v = new Int32Array(1024);
    size = 0;
    push(key, value) {
      if (this.size === this.k.length) {
        const k = new Float32Array(this.size * 2), v = new Int32Array(this.size * 2);
        k.set(this.k);
        v.set(this.v);
        this.k = k;
        this.v = v;
      }
      let i = this.size++;
      while (i) {
        const p = i - 1 >> 1;
        if (this.k[p] <= key) break;
        this.k[i] = this.k[p];
        this.v[i] = this.v[p];
        i = p;
      }
      this.k[i] = key;
      this.v[i] = value;
    }
    pop() {
      const out = this.v[0], key = this.k[--this.size], value = this.v[this.size];
      let i = 0;
      for (; ; ) {
        let c = i * 2 + 1;
        if (c >= this.size) break;
        if (c + 1 < this.size && this.k[c + 1] < this.k[c]) c++;
        if (this.k[c] >= key) break;
        this.k[i] = this.k[c];
        this.v[i] = this.v[c];
        i = c;
      }
      this.k[i] = key;
      this.v[i] = value;
      return out;
    }
  }
  function flood(W, report) {
    const k = Math.max(1, Math.ceil(Math.max(W.w, W.h * 2) / 1400)), w = Math.ceil(W.w / k), h = Math.ceil(W.h / k), n = w * h, wrap = W.view.wrap && W.w % k === 0;
    const z = new Float32Array(n), dry = new Uint8Array(n), wet = new Float32Array(n), areas = cellAreas(W), jitter = noise3(W.seed, "rivers");
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, c = 0, d = 0, r = 0, all2 = 0;
      for (let b = y * k; b < Math.min(W.h, (y + 1) * k); b++) for (let a = x * k; a < Math.min(W.w, (x + 1) * k); a++) {
        const i2 = b * W.w + a;
        all2++;
        if (W.land[i2] !== LAND.sea) d++;
        if (W.elevation[i2] !== UNKNOWN) {
          s += W.elevation[i2];
          c++;
        }
        r += W.origin.climate === "none" ? 800 : W.rain[i2];
      }
      const i = y * w + x;
      dry[i] = d * 2 >= all2 ? 1 : 0;
      z[i] = (c ? s / c : 0) + jitter(x * 0.35, y * 0.35, 0.5) * 6;
      wet[i] = Math.max(0, r / all2 - 180) * areas[Math.min(W.h - 1, y * k)] * k * k;
    }
    const to = new Int32Array(n).fill(-2), order = new Int32Array(n), fill = new Float32Array(n), heap = new Heap(), near = new Int32Array(8);
    const eight = (i) => {
      const x = i % w, l = x > 0 ? i - 1 : wrap ? i + w - 1 : -1, r = x < w - 1 ? i + 1 : wrap ? i - w + 1 : -1, u = i >= w ? w : 0, d = i < n - w ? w : 0;
      near[0] = l;
      near[1] = r;
      near[2] = u ? i - w : -1;
      near[3] = d ? i + w : -1;
      near[4] = l >= 0 && u ? l - w : -1;
      near[5] = r >= 0 && u ? r - w : -1;
      near[6] = l >= 0 && d ? l + w : -1;
      near[7] = r >= 0 && d ? r + w : -1;
    };
    for (let i = 0; i < n; i++) {
      const x = i % w;
      if (!dry[i]) {
        to[i] = -1;
        continue;
      }
      eight(i);
      let mouth = -1;
      for (const j of near) if (j >= 0 && !dry[j]) {
        mouth = j;
        break;
      }
      if (mouth >= 0 || i < w || i >= n - w || !wrap && (x === 0 || x === w - 1)) {
        to[i] = mouth >= 0 ? mouth : -1;
        fill[i] = z[i];
        heap.push(z[i], i);
      }
    }
    let m = 0;
    while (heap.size) {
      const i = heap.pop();
      order[m++] = i;
      if (!(m & 65535)) report(m / n * 0.6, "flow");
      eight(i);
      for (const j of near) if (j >= 0 && to[j] === -2) {
        to[j] = i;
        fill[j] = Math.max(z[j], fill[i] + 1e-3);
        heap.push(fill[j], j);
      }
    }
    const outlet = new Int32Array(n).fill(-1);
    for (let t = 0; t < m; t++) {
      const i = order[t], j = to[i];
      outlet[i] = j >= 0 && dry[j] ? outlet[j] : i;
    }
    return { k, w, h, n, m, z, dry, wet, to, order, fill, outlet };
  }
  function attach(W, f, basinOf) {
    const basins = W.basins.map((b) => ({ ...b, size: 0 })), provinces = W.provinces.map((p) => {
      const { basin: _, ...q } = p;
      if (q.made?.rivers) {
        delete q.rivers;
        q.made = { ...q.made };
        delete q.made.rivers;
      }
      return q;
    });
    const N = provinces.length + 1, votes = Array.from({ length: N }, () => /* @__PURE__ */ new Map()), through = Array.from({ length: N }, () => /* @__PURE__ */ new Set());
    for (let y = 0; y < W.h; y++) for (let x = 0; x < W.w; x++) {
      const l = W.label[y * W.w + x];
      if (!l) continue;
      const id2 = basinOf.get(f.outlet[(y / f.k | 0) * f.w + (x / f.k | 0)]);
      if (id2) votes[l].set(id2, (votes[l].get(id2) ?? 0) + 1);
    }
    for (const r of W.rivers) for (let a = 0; a < r.points.length; a += 2) {
      const l = W.label[Math.min(W.h - 1, r.points[a + 1] | 0) * W.w + Math.min(W.w - 1, r.points[a] | 0)];
      if (l) through[l].add(r.name);
    }
    provinces.forEach((p, i) => {
      if (p.kind === "sea") return;
      const v = [...votes[i + 1]].sort((a, b) => b[1] - a[1])[0];
      if (v) {
        p.basin = v[0];
        const b = basins.find((x) => x.id === v[0]);
        if (b) b.size++;
      }
      if (through[i + 1].size && !p.rivers) {
        p.rivers = [...through[i + 1]].slice(0, 6);
        p.made = { ...p.made, rivers: 1 };
      }
    });
    return { ...W, provinces, basins };
  }
  function reattach(W) {
    if (!W.rivers.length || W.origin.elevation === "none") return W;
    const f = flood(W, () => {
    }), of = /* @__PURE__ */ new Map();
    for (const r of W.rivers) if (r.basin && W.basins.some((b) => b.id === r.basin)) {
      const n = r.points.length, at = (a) => Math.min(f.h - 1, r.points[a + 1] / f.k | 0) * f.w + Math.min(f.w - 1, r.points[a] / f.k | 0);
      for (const i of [at(n - 2), at(n - 4)]) if (f.outlet[i] === i && !of.has(i)) {
        of.set(i, r.basin);
        break;
      }
    }
    return attach(W, f, of);
  }
  function makeRivers(W, o = {}, report = () => {
  }) {
    if (W.origin.land === "none") fail("needLand");
    if (W.origin.elevation === "none") fail("needHeights");
    if (locked(W.origin.rivers)) return W;
    const f = flood(W, report), { k, w, n, m, z, dry, wet, to, order, fill, outlet } = f;
    const flow = Float64Array.from(wet);
    for (let t = m - 1; t >= 0; t--) {
      const i = order[t], j = to[i];
      if (j >= 0 && dry[j]) flow[j] += flow[i];
    }
    let total = 0, top = 0;
    for (let t = 0; t < m; t++) {
      total += wet[order[t]];
      if (flow[order[t]] > top) top = flow[order[t]];
    }
    const need2 = Math.max(total / Math.max(1, m) * 60, total / 700 / Math.max(0.1, o.density ?? 1)), best = new Int32Array(n).fill(-1), heads = [];
    for (let t = m - 1; t >= 0; t--) {
      const i = order[t], j = to[i];
      if (flow[i] < need2) continue;
      if (j >= 0 && dry[j] && (best[j] < 0 || flow[i] > flow[best[j]])) best[j] = i;
    }
    for (let t = 0; t < m; t++) {
      const i = order[t], j = to[i];
      if (flow[i] >= need2 && (!(j >= 0 && dry[j]) || best[j] !== i)) heads.push(i);
    }
    const name = nameMaker(W.seed, "rivers"), rivers = [], basinSize = /* @__PURE__ */ new Map();
    for (let t = 0; t < m; t++) basinSize.set(outlet[order[t]], (basinSize.get(outlet[order[t]]) ?? 0) + 1);
    const mains = [...basinSize].filter(([i, c]) => c > m * 2e-3 && flow[i] >= need2).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 80), basinId = new Map(mains.map(([i], x) => [i, "b" + (x + 1)])), basins = [];
    for (const mouth of heads.sort((a, b) => flow[b] - flow[a] || a - b).slice(0, 1500)) {
      const pts = [];
      const push = (i) => pts.push(Math.round((i % w + 0.5) * k * 10) / 10, Math.round(((i / w | 0) + 0.5) * k * 10) / 10);
      for (let i = mouth; i >= 0; i = best[i]) push(i);
      pts.reverse();
      for (let a = 0; a < pts.length; a += 2) {
        const t = pts[a];
        pts[a] = pts[a + 1];
        pts[a + 1] = t;
      }
      if (to[mouth] >= 0) push(to[mouth]);
      if (pts.length < 8) continue;
      const id2 = basinId.get(outlet[mouth]) ?? "", main = mouth === outlet[mouth], title = name("river");
      rivers.push({ id: "w" + (rivers.length + 1), ...title, points: pts, flow: Math.round(Math.sqrt(flow[mouth] / top) * 1e3) / 1e3, basin: id2, made: 1 });
      if (main && id2) basins.push({ id: id2, name: title.name, names: title.names, size: 0 });
    }
    report(0.8, "basins");
    let land = W.land;
    if (o.lakes && W.origin.land === "generated" && !locked(W.origin.label)) {
      land = land.slice();
      for (let i = 0; i < land.length; i++) {
        const j = ((i / W.w | 0) / k | 0) * w + (i % W.w / k | 0);
        if (land[i] === LAND.lake) land[i] = LAND.land;
        if (land[i] === LAND.land && dry[j] && fill[j] - z[j] > 45 && W.real[i] === 0) land[i] = LAND.lake;
      }
      const least = Math.max(12, land.length / 2e4), c = components(W.w, W.h, W.view.wrap, (i) => land[i] === LAND.lake, () => true);
      for (let i = 0; i < land.length; i++) if (c.id[i] >= 0 && c.sizes[c.id[i]] < least) land[i] = LAND.land;
    }
    const next = { ...W, land, rivers, basins, origin: { ...W.origin, rivers: "generated" } };
    return attach(next, f, basinId);
  }
  function makeGround(W, o = {}, report = () => {
  }) {
    if (W.origin.elevation === "none") fail("needHeights");
    const { w, h } = W, lat = latitudes(W), ground = new Uint8Array(w * h), near = new Int32Array(4), km = Math.sqrt(cellAreas(W)[h >> 1]), id2 = (g) => GROUNDS.indexOf(g), vary = noise3(W.seed, "ground"), farms = o.farms ?? 0.5;
    const river = new Uint8Array(w * h);
    for (const r of W.rivers) for (let a = 0; a + 3 < r.points.length; a += 2) {
      const [x, y, X, Y] = r.points.slice(a, a + 4), n = Math.max(1, Math.ceil(Math.hypot(X - x, Y - y)));
      for (let s = 0; s <= n; s++) {
        const u = Math.min(w - 1, x + (X - x) * s / n | 0), v = Math.min(h - 1, y + (Y - y) * s / n | 0);
        river[v * w + u] = 1;
      }
    }
    for (let y = 0; y < h; y++) {
      if (!(y & 31)) report(y / h, "ground");
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (W.land[i] === LAND.sea) {
          ground[i] = id2("ocean");
          continue;
        }
        if (W.land[i] === LAND.lake) {
          ground[i] = id2("water");
          continue;
        }
        const z = height(W, i), v = vary(x * 0.045, y * 0.045, 0.5), t = temperature(lat[y], z, o.warmth) + v * 3, p = W.origin.climate === "none" ? 700 : W.rain[i];
        around(i, w, h, W.view.wrap, near);
        let low = z, high = z, wet = river[i];
        for (const j of near) if (j >= 0) {
          const q = Math.max(0, height(W, j));
          if (W.land[j] === LAND.land) {
            if (q < low) low = q;
            if (q > high) high = q;
          }
          wet |= river[j];
        }
        const slope = (high - low) / Math.max(1, 2 * km) * 20 * Math.max(1, Math.sqrt(km / 8));
        ground[i] = id2(
          t < -9 || W.climate[i] === 5 && t < -6 ? "ice" : z > 2100 && slope > 200 || slope > 480 || z > 4200 ? "mountain" : z > 900 && slope < 230 ? "plateau" : slope > 190 || z > 1e3 ? "hills" : p < 260 && t > 2 && (!wet || p < 60) ? "desert" : wet && z < 120 && p > 1100 && v > 0 || p > 1500 && z < 40 && slope < 25 && v > 0.25 ? "wetland" : t > 4 && p > 380 && p < 1700 && slope < 170 && (wet ? 0.35 : 0) + farms * 0.9 - 0.4 + v * 0.7 > 0 ? "farmland" : p > 460 + Math.max(0, t) * 14 + v * 220 ? "forest" : "plains"
        );
      }
    }
    return perProvince({ ...W, ground, origin: { ...W.origin, ground: "generated" } });
  }
  class Buckets {
    b = [];
    at = 0;
    size = 0;
    push(d, v) {
      (this.b[d] ??= []).push(v);
      this.size++;
      if (d < this.at) this.at = d;
    }
    pop() {
      while (!this.b[this.at]?.length) this.at++;
      this.size--;
      return [this.at, this.b[this.at].pop()];
    }
  }
  function comfort(W) {
    const { w, h } = W, out = new Float32Array(w * h), lat = latitudes(W), coast = distance(w, h, W.view.wrap, (i) => W.land[i] !== LAND.land), river = riverCells(W), toRiver = W.rivers.length ? distance(w, h, W.view.wrap, (i) => !!river[i]) : null, unit = Math.max(w, h) / 2048;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (W.land[i] !== LAND.land) continue;
      const z = W.elevation[i] === UNKNOWN ? 100 : Math.max(0, W.elevation[i]), t = temperature(lat[y], z), p = W.origin.climate === "none" ? 800 : W.rain[i];
      const warm = Math.exp(-(((t - 16) / 13) ** 2)), water = p / (p + 420) * Math.exp(-((Math.max(0, p - 2200) / 1800) ** 2)), low = Math.exp(-z / 1300);
      const by = 1 + 0.9 * Math.exp(-coast[i] / (14 * unit)) + (toRiver ? 1.1 * Math.exp(-toRiver[i] / (8 * unit)) : 0);
      out[i] = Math.min(1, warm * Math.min(1, water + (toRiver ? 0.45 * Math.exp(-toRiver[i] / (5 * unit)) : 0)) * low * by * 0.62);
    }
    return out;
  }
  function riverCells(W) {
    const out = new Float32Array(W.w * W.h);
    for (const r of W.rivers) for (let a = 0; a + 3 < r.points.length; a += 2) {
      const x = r.points[a], y = r.points[a + 1], X = r.points[a + 2], Y = r.points[a + 3];
      if (Math.abs(X - x) > W.w / 2) continue;
      const n = Math.max(1, Math.ceil(Math.hypot(X - x, Y - y) * 1.5));
      for (let s = 0; s <= n; s++) {
        const i = Math.min(W.h - 1, y + (Y - y) * s / n | 0) * W.w + Math.min(W.w - 1, x + (X - x) * s / n | 0);
        out[i] = Math.max(out[i], r.flow);
      }
    }
    return out;
  }
  function partition(W, o = {}, report = () => {
  }) {
    if (W.origin.land === "none") fail("needLand");
    const within = o.within?.length ? new Set(o.within) : null;
    if (within && W.vector) fail("vectorLocked");
    const { w, h } = W, wrap = W.view.wrap, n = w * h, keep = locked(W.origin.label) || !!within, r = random(W.seed, within ? "split " + [...within].join() + W.provinces.length : "provinces");
    const inside2 = within ? new Set(W.provinces.flatMap((p, i) => within.has(p.key) ? [i + 1] : [])) : null;
    const label = keep ? W.label.slice() : new Int32Array(n), open2 = new Uint8Array(n), old = W.label;
    for (let i = 0; i < n; i++) if (inside2 ? inside2.has(label[i]) : !label[i]) {
      open2[i] = 1;
      label[i] = 0;
    }
    const provinces = keep ? W.provinces.map((p) => ({ ...p })) : [], good = comfort(W), areas = cellAreas(W);
    let landArea = 0, seaArea = 0;
    for (let i = 0; i < n; i++) if (open2[i]) {
      if (W.land[i] === LAND.land) landArea += areas[i / w | 0] * (0.35 + good[i]);
      else if (W.land[i] === LAND.sea) seaArea += areas[i / w | 0];
    }
    const count = Math.max(1, Math.min(MAX_PROVINCES - 1, Math.round(o.count ?? 600))), seas = Math.max(0, Math.min(MAX_PROVINCES - count, Math.round(o.sea ?? count / 5)));
    if (!landArea && !seaArea) return W;
    const key = freshKeys({ provinces }), color2 = freshColors(provinces.map((p) => p.rgb)), cost = new Int32Array(n).fill(2147483647), q = new Buckets(), coast = distance(w, h, wrap, (i) => W.land[i] === LAND.land);
    const kindAt = (i) => W.land[i] === LAND.land ? "land" : W.land[i] === LAND.lake ? "lake" : "sea";
    const seed = (i) => {
      if (provinces.length >= MAX_PROVINCES) fail("tooManyColors", { n: provinces.length + 1, max: MAX_PROVINCES });
      const src = within ? W.provinces[old[i] - 1] : null;
      provinces.push({ key: key(), name: "", rgb: color2(), kind: src ? src.kind : kindAt(i), ...src ? { country: src.country, state: src.state } : {} });
      label[i] = provinces.length;
      cost[i] = 0;
      q.push(0, i);
    };
    const taken = [], cell2 = 16, cw = Math.ceil(w / cell2), ch = Math.ceil(h / cell2);
    const place = (kind, wanted, all2) => {
      if (!wanted || !all2) return 0;
      let made = 0;
      const fits = (i, gap2) => {
        const x = i % w, y = i / w | 0, g = Math.min(64, Math.ceil(gap2 / cell2));
        for (let b = Math.max(0, (y / cell2 | 0) - g); b <= Math.min(ch - 1, (y / cell2 | 0) + g); b++) for (let a = (x / cell2 | 0) - g; a <= (x / cell2 | 0) + g; a++) {
          const c = wrap ? (a % cw + cw) % cw : a;
          if (c < 0 || c >= cw) continue;
          for (const j of taken[b * cw + c] ?? []) {
            let dx = Math.abs(j % w - x);
            if (wrap) dx = Math.min(dx, w - dx);
            if (dx * dx + ((j / w | 0) - y) ** 2 < gap2 * gap2) return false;
          }
        }
        return true;
      };
      for (let round = 0, shrink2 = 0.86; round < 6 && made < wanted; round++, shrink2 *= 0.82) for (let t = 0, tries = wanted * 60; t < tries && made < wanted; t++) {
        const i = Math.floor(r() * n);
        if (!open2[i] || label[i] || (kind === "land" ? W.land[i] !== LAND.land : W.land[i] !== LAND.sea)) continue;
        const a = areas[i / w | 0], dens = kind === "land" ? 0.35 + good[i] : 1 + 1.4 * Math.exp(-coast[i] / (w / 40)), size = all2 / wanted / dens / a;
        if (r() > dens / 2.4) continue;
        if (!fits(i, Math.sqrt(size) * shrink2)) continue;
        seed(i);
        made++;
        (taken[((i / w | 0) / cell2 | 0) * cw + (i % w / cell2 | 0)] ??= []).push(i);
      }
      return made;
    };
    if (!within) {
      const lake = components(w, h, wrap, (i) => !!open2[i] && W.land[i] === LAND.lake, () => true);
      lake.first.forEach((i, k) => {
        if (lake.sizes[k] >= 3) seed(i);
      });
    }
    provinces.length;
    if (within) {
      const kinds = new Set([...within].map((k) => W.provinces.find((p) => p.key === k)?.kind)), sea = !kinds.has("land");
      place(sea ? "sea" : "land", count, sea ? seaArea : landArea);
    } else {
      place("land", count, landArea);
      report(0.2, "seeds");
      place("sea", seas, seaArea);
    }
    report(0.3, "seeds");
    const rough = Math.max(0, Math.min(1, o.natural ?? 0.7)), river = riverCells(W), wobble = noise3(W.seed, "border"), near = new Int32Array(4);
    let done = 0;
    const grow2 = () => {
      while (q.size) {
        const [d, i] = q.pop();
        if (d !== cost[i]) continue;
        if (!(++done & 262143)) report(0.3 + Math.min(0.5, done / n * 0.5), "borders");
        around(i, w, h, wrap, near);
        for (const j of near) {
          if (j < 0 || !open2[j] || W.land[i] === LAND.land !== (W.land[j] === LAND.land) || W.land[i] === LAND.lake !== (W.land[j] === LAND.lake)) continue;
          if (inside2 && old[i] !== old[j] && inside2.size > 1) continue;
          const zi = W.elevation[i], zj = W.elevation[j], climb = zi === UNKNOWN || zj === UNKNOWN ? 0 : Math.min(60, Math.abs(zi - zj) / 9);
          const step = 10 + Math.round(rough * (climb + (river[j] > 0.12 && !river[i] ? 45 : 0)) + 6 * (1 + wobble(j % w * 0.09, (j / w | 0) * 0.09, 0.5)));
          if (d + step < cost[j]) {
            cost[j] = d + step;
            label[j] = label[i];
            q.push(cost[j], j);
          }
        }
      }
    };
    grow2();
    const left = components(w, h, wrap, (i) => !!open2[i] && !label[i] && W.land[i] !== LAND.unknown, (i, j) => W.land[i] === W.land[j] && (!inside2 || old[i] === old[j])), mean = n / Math.max(1, count) * 0.02;
    if (left.sizes.length) {
      left.first.forEach((i, k) => {
        if (left.sizes[k] >= Math.max(6, mean) && provinces.length < MAX_PROVINCES && (W.land[i] !== LAND.sea || seas || within)) seed(i);
      });
      grow2();
      for (const kind of [LAND.land, LAND.sea]) {
        const from = new Int32Array(n).fill(-1);
        if (kind === LAND.sea && !seas) break;
        distance(w, h, wrap, (i) => !!label[i] && W.land[i] === kind && (!within || !!open2[i]), from);
        for (let i = 0; i < n; i++) if (open2[i] && !label[i] && from[i] >= 0 && (W.land[i] === kind || kind === LAND.land && W.land[i] === LAND.lake)) label[i] = label[from[i]];
      }
    }
    report(0.9, "names");
    const out = { ...W, label, provinces, cities: W.cities.map((c) => ({ ...c })), countries: W.countries.map((c) => ({ ...c })), states: W.states, origin: { ...W.origin, label: keep ? W.origin.label === "generated" ? "generated" : "edited" : "generated" } };
    if (!keep) {
      out.states = [];
      out.regions = [];
      out.cities = [];
      for (const c of out.countries) delete c.capital;
    }
    const name = nameMaker(W.seed, "provinces" + (within ? provinces.length : ""), provinces.map((p) => p.name));
    for (const p of provinces) if (!p.name) {
      const t = name("province");
      p.name = t.name;
      p.names = t.names;
      p.made = { ...p.made, name: 1 };
    }
    if (within) {
      const size = /* @__PURE__ */ new Map();
      for (let i = 0; i < n; i++) if (open2[i] && label[i]) {
        let m = size.get(old[i]);
        if (!m) size.set(old[i], m = /* @__PURE__ */ new Map());
        m.set(label[i], (m.get(label[i]) ?? 0) + 1);
      }
      const created = [];
      for (const [o2, m] of size) {
        const top = [...m].sort((a, b) => b[1] - a[1])[0][0], src = W.provinces[o2 - 1];
        for (let i = 0; i < n; i++) if (label[i] === top && open2[i]) label[i] = o2;
        provinces[o2 - 1] = { ...src };
        for (const l of m.keys()) if (l !== top) created.push(provinces[l - 1].key);
      }
      for (let i = 0; i < n; i++) if (open2[i] && !label[i]) label[i] = old[i];
      splitTotals(W, out, created, old);
      for (const c of out.cities) {
        const l = label[Math.min(h - 1, c.y | 0) * w + Math.min(w - 1, c.x | 0)];
        if (l) c.province = provinces[l - 1].key;
      }
    }
    compactLabels(out);
    return reattach(withHeights(out));
  }
  function splitTotals(before, after, created, old) {
    const fresh = new Set(created), m = measure(after), from = /* @__PURE__ */ new Map(), whole = measure(before);
    for (let i = 0; i < old.length; i++) {
      const l = after.label[i];
      if (l && !from.has(l) && fresh.has(after.provinces[l - 1].key)) from.set(l, old[i]);
    }
    for (const f of ["population", "output"]) {
      const left = /* @__PURE__ */ new Map();
      for (const [l, o] of from) {
        const v = before.provinces[o - 1][f];
        if (v === void 0) continue;
        const part = Math.min(left.get(o) ?? v, Math.round(v * m[l].area / (whole[o].area || 1)));
        after.provinces[l - 1][f] = part;
        left.set(o, (left.get(o) ?? v) - part);
      }
      for (const [o, v] of left) after.provinces[o - 1][f] = v;
    }
    for (const [l, o] of from) for (const f of ["urban", "infra", "terrain", "climate"]) if (before.provinces[o - 1][f] !== void 0) after.provinces[l - 1][f] = before.provinces[o - 1][f];
  }
  function group(nodes, near, weight, at, k, span, wrap, r, uneven = 0) {
    if (!nodes.length) return [];
    const pool = new Set(nodes), far = (a, b) => {
      let dx = Math.abs(at[a].x - at[b].x);
      if (wrap) dx = Math.min(dx, span - dx);
      return Math.hypot(dx, at[a].y - at[b].y);
    };
    k = Math.max(1, Math.min(k, nodes.length));
    const seeds = [nodes.reduce((a, b) => weight(b) * (0.7 + r() * 0.3) > weight(a) ? b : a)], gap2 = new Map(nodes.map((i) => [i, far(i, seeds[0])]));
    while (seeds.length < k) {
      let best = -1, top = -1;
      for (const [i, d] of gap2) {
        const v = d * (0.6 + 0.4 * r());
        if (!seeds.includes(i) && v > top) {
          top = v;
          best = i;
        }
      }
      if (best < 0) break;
      seeds.push(best);
      for (const i of nodes) gap2.set(i, Math.min(gap2.get(i), far(i, best)));
    }
    const out = seeds.map((i) => [i]), sum = seeds.map(weight), want = seeds.map(() => 1 + uneven * (r() ** 2 * 6)), edge = seeds.map((i) => new Set([...near[i].keys()].filter((j) => pool.has(j)))), live = new Set(seeds.keys());
    seeds.forEach((i) => pool.delete(i));
    while (pool.size) {
      let g = -1;
      for (const i of live) if (g < 0 || sum[i] / want[i] < sum[g] / want[g]) g = i;
      if (g < 0) break;
      let best = -1, score = Infinity;
      for (const j of edge[g]) {
        if (!pool.has(j)) {
          edge[g].delete(j);
          continue;
        }
        let touch = 0;
        for (const [m, l] of near[j]) if (out[g].includes(m)) touch += l;
        const v = far(j, seeds[g]) / (1 + Math.sqrt(touch) * 0.25);
        if (v < score) {
          score = v;
          best = j;
        }
      }
      if (best < 0) {
        live.delete(g);
        continue;
      }
      pool.delete(best);
      out[g].push(best);
      sum[g] += weight(best);
      edge[g].delete(best);
      for (const j of near[best].keys()) if (pool.has(j)) edge[g].add(j);
    }
    for (const i of pool) {
      let g = 0, d = Infinity;
      out.forEach((list2, x) => {
        for (const j of list2) {
          const v = far(i, j);
          if (v < d) {
            d = v;
            g = x;
          }
        }
      });
      out[g].push(i);
    }
    return out;
  }
  function makeAdmin(W, o = {}, report = () => {
  }) {
    if (!W.provinces.length) fail("needProvinces");
    const near = adjacency(W), at = measure(W), r = random(W.seed, "admin"), good = comfort(W), worth = new Float64Array(W.provinces.length + 1);
    for (let i = 0; i < good.length; i++) worth[W.label[i]] += 0.15 + good[i];
    const provinces = W.provinces.map((p) => {
      const q = { ...p, made: { ...p.made } };
      if (q.made.country) {
        delete q.country;
        delete q.made.country;
      }
      if (q.made.state || q.state && !W.states.some((s) => s.id === q.state)) {
        delete q.state;
        delete q.made.state;
      }
      return q;
    });
    const names2 = nameMaker(W.seed, "admin", [...W.countries, ...W.states, ...W.regions].map((x) => x.name)), countries = W.countries.filter((c) => !c.made || provinces.some((p) => p.country === c.id)).map((c) => ({ ...c })), land = provinces.flatMap((p, i) => p.kind === "land" && at[i + 1].count ? [i + 1] : []);
    const free = land.filter((i) => !provinces[i - 1].country), wanted = Math.max(0, Math.round(o.countries ?? Math.max(1, Math.min(40, Math.sqrt(land.length)))));
    if (free.length && wanted) {
      const taken = new Set(countries.map((c) => c.id)), empty = countries.filter((c) => !provinces.some((p) => p.country === c.id)), id2 = () => {
        let n = countries.length + 1;
        while (taken.has("wf" + n)) n++;
        taken.add("wf" + n);
        return "wf" + n;
      };
      for (const list2 of group(free, near, (i) => worth[i], at, wanted, W.w, W.view.wrap, r, o.uneven ?? 0.5)) {
        let c = empty.shift();
        if (!c) {
          c = { id: id2(), ...names2("country"), color: countryColor(countries.map((x) => x.color)), made: 1 };
          countries.push(c);
        }
        for (const i of list2) {
          provinces[i - 1].country = c.id;
          provinces[i - 1].made.country = 1;
        }
      }
    }
    if (countries.length && !countries.some((c) => c.self)) {
      const size = /* @__PURE__ */ new Map();
      for (const i of land) {
        const c = provinces[i - 1].country;
        if (c) size.set(c, (size.get(c) ?? 0) + worth[i]);
      }
      const top = [...size].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
      if (top) countries.find((c) => c.id === top[0]).self = true;
    }
    report(0.4, "states");
    const states = W.states.filter((s) => provinces.some((p) => p.state === s.id)).map((s) => ({ ...s })), regions = W.regions.filter((g) => states.some((s) => s.region === g.id)).map((s) => ({ ...s }));
    const unitId = (list2, stem2) => {
      const used = new Set(list2.map((x) => x.id));
      let n = list2.length;
      return () => {
        do
          n++;
        while (used.has(stem2 + n));
        used.add(stem2 + n);
        return stem2 + n;
      };
    }, sid = unitId(states, "s"), rid = unitId(regions, "r");
    const byCountry = /* @__PURE__ */ new Map();
    for (const i of land) if (!provinces[i - 1].state) {
      const c = provinces[i - 1].country ?? "";
      const s = byCountry.get(c);
      if (s) s.push(i);
      else byCountry.set(c, [i]);
    }
    const perState = Math.max(1, o.perState ?? 6), perRegion = Math.max(1, o.perRegion ?? 4);
    let done = 0;
    for (const [, list2] of byCountry) {
      const made = [];
      for (const part of group(list2, near, (i) => worth[i], at, Math.max(1, Math.round(list2.length / perState)), W.w, W.view.wrap, r)) {
        const s = { id: sid(), ...names2("state"), made: 1 };
        states.push(s);
        made.push({ id: s.id, list: part });
        for (const i of part) {
          provinces[i - 1].state = s.id;
          provinces[i - 1].made.state = 1;
        }
      }
      const where = new Map(made.flatMap((m, x) => m.list.map((i) => [i, x + 1]))), links = Array.from({ length: made.length + 1 }, () => /* @__PURE__ */ new Map()), spot = [at[0], ...made.map((m) => ({ ...at[m.list[0]] }))];
      for (const [i, x] of where) for (const [j, l] of near[i]) {
        const y = where.get(j);
        if (y && y !== x) links[x].set(y, (links[x].get(y) ?? 0) + l);
      }
      for (const g of group(made.map((_, x) => x + 1), links, (x) => made[x - 1].list.reduce((s, i) => s + worth[i], 0), spot, Math.max(1, Math.round(made.length / perRegion)), W.w, W.view.wrap, r)) {
        const u = { id: rid(), ...names2("region"), made: 1 };
        regions.push(u);
        for (const x of g) states.find((s) => s.id === made[x - 1].id).region = u.id;
      }
      report(0.4 + ++done / byCountry.size * 0.6, "states");
    }
    return { ...W, provinces, countries, states, regions };
  }
  function makePeople(W, o = {}, report = () => {
  }) {
    if (!W.provinces.length) fail("needProvinces");
    const { w, h } = W, good = comfort(W), n = W.provinces.length + 1, at = measure(W), areas = cellAreas(W), worth = new Float64Array(n), best = new Int32Array(n).fill(-1), r = random(W.seed, "people"), jitter = Array.from({ length: n }, () => 0.6 + r() * 0.8);
    const shore = new Uint8Array(n), near = new Int32Array(4);
    for (let i = 0; i < good.length; i++) {
      const l = W.label[i];
      if (!l || W.land[i] !== LAND.land) continue;
      worth[l] += good[i] ** 1.6 * areas[i / w | 0];
      if (best[l] < 0 || good[i] > good[best[l]]) best[l] = i;
      around(i, w, h, W.view.wrap, near);
      for (const j of near) if (j >= 0 && W.land[j] === LAND.sea) shore[l] = 1;
    }
    report(0.3, "people");
    const keepCities = W.cities.filter((c) => !c.made), provinces = W.provinces.map((p) => {
      const q = { ...p, made: { ...p.made } };
      for (const f of ["population", "urban", "output", "infra", "resources"]) if (q.made[f]) {
        delete q[f];
        delete q.made[f];
      }
      if (q.terrain === "urban" && q.made.terrain) delete q.terrain;
      return q;
    });
    const land = provinces.flatMap((p, i) => p.kind === "land" && at[i + 1].count ? [i + 1] : []), known = land.filter((i) => provinces[i - 1].population !== void 0), free = land.filter((i) => provinces[i - 1].population === void 0);
    const all2 = free.reduce((s, i) => s + worth[i] * jitter[i], 0), target = Math.max(0, (o.population ?? Math.round(land.reduce((s, i) => s + at[i].area, 0) * 38)) - known.reduce((s, i) => s + provinces[i - 1].population, 0)), share = Math.max(0.02, Math.min(0.95, o.urban ?? 0.45));
    const list2 = [], want = Math.max(0, Math.round(o.cities ?? Math.max(1, land.length / 7))), gap2 = Math.sqrt(w * h * 0.3 / Math.max(1, want)) * 0.5, home = new Set(keepCities.map((c) => c.province));
    for (const i of [...land].sort((a, b) => good[best[b]] * jitter[b] - good[best[a]] * jitter[a] || a - b)) {
      if (list2.length >= want) break;
      if (best[i] < 0 || home.has(provinces[i - 1].key)) continue;
      const x = best[i] % w, y = best[i] / w | 0;
      if (list2.every((j) => Math.hypot(best[j] % w - x, (best[j] / w | 0) - y) > gap2)) list2.push(i);
    }
    for (const c of W.countries) {
      const mine = land.filter((i) => provinces[i - 1].country === c.id && best[i] >= 0);
      if (mine.length && !mine.some((i) => list2.includes(i) || home.has(provinces[i - 1].key))) list2.push(mine.reduce((a, b) => worth[b] > worth[a] ? b : a));
    }
    const zipf = list2.map((_, k) => 1 / (k + 1) ** 0.75), z = zipf.reduce((a, b) => a + b, 0), names2 = nameMaker(W.seed, "cities", W.cities.map((c) => c.name)), cities = keepCities.map((c) => ({ ...c })), town = /* @__PURE__ */ new Map(), settled = Math.min(target * share * 0.8, z * 0.15 * target * Math.sqrt(1e7 / Math.max(1e7, target)));
    list2.forEach((i, k) => {
      const p = provinces[i - 1], people = p.population === void 0 ? Math.round(settled * zipf[k] / z) : Math.round(p.population * (p.urban !== void 0 ? p.urban / 100 : 0.5));
      town.set(i, people);
      cities.push({ id: "", ...names2("city"), x: best[i] % w + 0.5, y: (best[i] / w | 0) + 0.5, province: p.key, population: people, made: 1 });
    });
    const ids = new Set(cities.map((c) => c.id));
    let serial = 0;
    for (const c of cities) if (!c.id) {
      do
        serial++;
      while (ids.has("c" + serial));
      c.id = "c" + serial;
      ids.add(c.id);
    }
    const placed = free.reduce((s, i) => s + (town.get(i) ?? 0), 0), fields = Math.max(0, target - placed), ore = RESOURCES.map((id2) => [id2, noise3(W.seed, "ore " + id2)]), rich = o.resources ?? 1, income = o.income ?? 12e3, rest = Math.max(0, Math.min(0.95, (target * share - placed) / Math.max(1, fields)));
    report(0.6, "resources");
    for (const i of land) {
      const p = provinces[i - 1], m = p.made, c = at[i], t = town.get(i) ?? 0;
      if (p.population === void 0) {
        const v = all2 > 0 ? fields * worth[i] * jitter[i] / all2 : 0;
        p.population = Math.round(v) + t;
        m.population = 1;
        if (p.urban === void 0) {
          p.urban = p.population ? Math.round((t + v * rest) / p.population * 1e3) / 10 : 0;
          m.urban = 1;
        }
      }
      const density = p.population / Math.max(1, c.area);
      if (p.urban === void 0) {
        p.urban = Math.round(Math.min(95, 12 + 20 * Math.log10(1 + density)) * 10) / 10;
        m.urban = 1;
      }
      if (p.infra === void 0) {
        p.infra = Math.round(Math.min(95, 14 + 17 * Math.log10(1 + density) + p.urban * 0.25));
        m.infra = 1;
      }
      if (p.output === void 0) {
        p.output = Math.round(p.population * income * (0.55 + p.urban / 110) * jitter[i] ** 0.5);
        m.output = 1;
      }
      if (density > 900 && (p.terrain === void 0 || m.terrain)) {
        p.terrain = "urban";
        m.terrain = 1;
      }
      if (t && shore[i] && p.port === void 0) p.port = Math.max(1, Math.min(5, Math.round(Math.log10(1 + t) - 3)));
      if (p.resources === void 0) {
        const hill = p.terrain === "mountain" || p.terrain === "hills" || p.terrain === "plateau", dry = p.terrain === "desert", x = c.x / w * 9, y = c.y / w * 9, size = Math.sqrt(c.area / 2500), got = {};
        for (const [id2, noise] of ore) {
          if (id2 === "crops") {
            const v2 = worth[i] / Math.max(1, c.area) * (p.terrain === "farmland" ? 60 : p.terrain === "plains" ? 26 : 9) * size;
            if (v2 >= 1) got.crops = Math.round(v2 * 10) / 10;
            continue;
          }
          const fit = id2 === "oil" || id2 === "gas" ? (dry ? 0.22 : hill ? -0.3 : 0.02) + (shore[i] ? 0.06 : 0) : id2 === "coal" ? hill ? 0.08 : 0 : hill ? 0.16 : -0.14, v = noise(x, y, 0.5) * 0.75 + fit - 0.34 + (rich - 1) * 0.2;
          if (v > 0) got[id2] = Math.round(Math.min(100, v * 130 * size) * 10) / 10;
        }
        if (Object.keys(got).length) {
          p.resources = got;
          m.resources = 1;
        }
      }
    }
    for (const [i, p] of provinces.entries()) if (p.kind === "land") p.coast = !!shore[i + 1];
    const countries = W.countries.map((c) => ({ ...c }));
    for (const c of countries) {
      const mine = cities.filter((x) => provinces[W.provinces.findIndex((p) => p.key === x.province)]?.country === c.id);
      if (!c.capital || !provinces.some((p) => p.key === c.capital && p.country === c.id)) {
        const top = mine.sort((a, b) => b.population - a.population)[0];
        if (top) c.capital = top.province;
        else delete c.capital;
      }
      for (const x of mine) {
        if (x.province === c.capital) x.capital = true;
        else delete x.capital;
      }
    }
    return { ...W, provinces, cities, countries };
  }
  function makeRelief(W, o = {}, report = () => {
  }) {
    const { w, h, view } = W, n = w * h, lat = latitudes(W), put = sampler(w, h, view.wrap, lat), q = new Float64Array(3);
    const scale = 1 / Math.max(0.2, Math.min(4, o.scale ?? 1)), peaks = o.mountains ?? 1, rough = o.rough ?? 0.5;
    const base = noise3(W.seed, "continent"), warp = noise3(W.seed, "warp"), ridge = noise3(W.seed, "ridge"), belt = noise3(W.seed, "belt"), fine = noise3(W.seed, "fine");
    const fresh = W.origin.land === "none", land = W.land.slice(), shape2 = new Float32Array(n);
    for (let y = 0; y < h; y++) {
      if (!(y & 31)) report(y / h * 0.35, "continents");
      for (let x = 0; x < w; x++) {
        put(x, y, q);
        const a = q[0] * 1.35 * scale, b = q[1] * 1.35 * scale, c = q[2] * 1.35 * scale;
        const d = warp(a * 1.7 + 11, b * 1.7, c * 1.7) * 0.45, e = warp(a * 1.7, b * 1.7 + 17, c * 1.7) * 0.45;
        let v = fbm(base, a + d, b + e, c + d * 0.5, 7, 0.52);
        if (!view.wrap && fresh) {
          const m = Math.min(x, w - 1 - x, y, h - 1 - y) / (Math.min(w, h) * 0.12);
          if (m < 1) v -= (1 - m) ** 2 * 0.8;
        }
        shape2[y * w + x] = v;
      }
    }
    if (fresh) {
      const share = Math.max(0.02, Math.min(0.98, o.landShare ?? 0.32)), bins = new Float64Array(4096);
      let all2 = 0;
      for (let y = 0; y < h; y++) {
        const g = view.wrap ? Math.cos(lat[y] * Math.PI / 180) : 1;
        for (let x = 0; x < w; x++) {
          bins[Math.max(0, Math.min(4095, (shape2[y * w + x] + 1.5) / 3 * 4096 | 0))] += g;
          all2 += g;
        }
      }
      let k = 4095, got = 0;
      while (k > 0 && got + bins[k] < all2 * share) got += bins[k--];
      const level = k / 4096 * 3 - 1.5;
      for (let i = 0; i < n; i++) {
        shape2[i] -= level;
        land[i] = shape2[i] > 0 ? LAND.land : LAND.sea;
      }
    }
    report(0.4, "coast");
    const isLand = (i) => land[i] === LAND.land, toSea = distance(w, h, view.wrap, (i) => !isLand(i)), toLand = distance(w, h, view.wrap, isLand), unit = Math.max(w, h) / 2048;
    const made = new Int16Array(n);
    for (let y = 0; y < h; y++) {
      if (!(y & 31)) report(0.45 + y / h * 0.4, "mountains");
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        put(x, y, q);
        const a = q[0] * 2.4 * scale, b = q[1] * 2.4 * scale, c = q[2] * 2.4 * scale;
        if (isLand(i)) {
          const t = toSea[i] / unit, rise = 1 - Math.exp(-t / 60), where = Math.max(0, fbm(belt, a, b, c, 3) * 2.4 + 0.22);
          let r = 0, amp = 1, f = 2.1, sum = 0;
          for (let k = 0; k < 6; k++) {
            r += (1 - Math.abs(ridge(a * f, b * f, c * f)) * 1.7) ** 2 * amp;
            sum += amp;
            amp *= 0.5;
            f *= 2.05;
          }
          const hills = fbm(fine, a * 6, b * 6, c * 6, 4);
          const tall = (Math.max(0, r / sum - 0.28) * where) ** 1.15 * 11500 * peaks * Math.min(1, 0.25 + t / 40);
          made[i] = Math.max(1, Math.min(8900, 4 + rise * 260 + t * 0.25 + tall + Math.max(-0.8, hills) * (90 + 420 * rough) * Math.min(1, 0.15 + t / 50) * (0.4 + where)));
        } else {
          const t = toLand[i] / unit, shelf = Math.min(1, t / 14), deep = 1 - Math.exp(-Math.max(0, t - 12) / 38), v = fbm(belt, a * 1.3, b * 1.3, c * 1.3, 4);
          const trench = Math.max(0, 1 - Math.abs(ridge(a * 1.2, b * 1.2, c * 1.2)) * 9) * deep * 4200 * Math.max(0, v + 0.35);
          made[i] = -Math.max(1, Math.min(11e3, 4 + shelf * 150 + deep * 3900 + v * deep * 1500 + trench));
        }
      }
    }
    const elevation = W.elevation.slice(), keep = W.origin.elevation === "imported" || W.origin.elevation === "edited";
    if (keep && W.real.some((v) => v)) {
      const from = new Int32Array(n).fill(-1), d = distance(w, h, view.wrap, (i) => !!W.real[i], from);
      for (let i = 0; i < n; i++) if (!W.real[i]) {
        const j = from[i], fix = j >= 0 ? (W.elevation[j] - made[j]) * Math.exp(-d[i] / (24 * unit)) : 0, z = made[i] + fix;
        elevation[i] = isLand(i) ? Math.max(1, Math.min(8900, z)) : Math.min(-1, Math.max(-11e3, z));
      }
    } else elevation.set(made);
    report(0.95, "provinces");
    return withHeights({ ...W, land, elevation, origin: { ...W.origin, land: fresh ? "generated" : W.origin.land, elevation: keep ? W.origin.elevation : "generated" } });
  }
  const STAGES = ["relief", "climate", "rivers", "ground", "provinces", "admin", "people"];
  const all = /* @__PURE__ */ new Map();
  function registerGenerator(g) {
    if (!/^[\w.-]{1,64}$/.test(g?.id) || !STAGES.includes(g.stage) || typeof g.run !== "function" || all.has(g.id)) fail("badGenerator", { id: String(g?.id) });
    all.set(g.id, g);
  }
  const generators = (stage) => [...all.values()].filter((g) => !stage || g.stage === stage).map(({ run: _, ...g }) => g);
  function generate(id2, W, o, report) {
    const g = all.get(id2);
    if (!g) return fail("unknownGenerator", { id: id2 });
    return g.run(typeof o.seed === "number" ? { ...W, seed: o.seed } : W, o, report);
  }
  for (const [id2, stage, run] of [
    ["relief", "relief", makeRelief],
    ["climate", "climate", makeClimate],
    ["rivers", "rivers", makeRivers],
    ["ground", "ground", makeGround],
    ["provinces", "provinces", partition],
    ["admin", "admin", makeAdmin],
    ["people", "people", makePeople]
  ]) registerGenerator({ id: id2, stage, run });
  function generateAll(W, o, report) {
    const order = W.origin.label === "imported" || W.origin.label === "edited" ? ["relief", "climate", "rivers", "ground", "admin", "people"] : ["relief", "climate", "rivers", "ground", "provinces", "ground", "admin", "people"];
    order.forEach((s, i) => {
      W = generate(String(o[s]?.generator ?? s), W, o[s] ?? {}, (d, stage) => report((i + d) / order.length, stage ?? s));
    });
    return W;
  }
  function validate(W) {
    const out = [], add = (level, code2, keys = [], values = {}) => {
      out.push({ level, code: code2, values: { n: keys.length, ...values }, ...keys.length ? { keys: keys.slice(0, 500) } : {} });
    };
    const keysOf = (f) => W.provinces.flatMap((p, i) => f(p, i + 1) ? [p.key] : []);
    let dry = 0, blank = 0, noHeight = 0;
    for (let i = 0; i < W.land.length; i++) {
      if (W.land[i] === LAND.land) {
        dry++;
        if (!W.label[i]) blank++;
        if (W.elevation[i] === UNKNOWN) noHeight++;
      }
    }
    if (W.origin.land === "none") add("error", "noSea");
    else if (!dry) add("error", "noLand");
    if (!W.provinces.length) {
      add("error", "noProvinces");
      return out;
    }
    const at = measure(W), near = adjacency(W), land = (p) => p.kind === "land";
    if (!W.provinces.some(land)) add("error", "noLandProvince");
    const owned = /* @__PURE__ */ new Map();
    for (const p of W.provinces) if (p.country) {
      const s = owned.get(p.country);
      if (s) s.push(p.key);
      else owned.set(p.country, [p.key]);
    }
    if (!W.countries.length) add("error", "noCountry");
    else {
      const self = W.countries.filter((c) => c.self);
      if (self.length !== 1) add("error", "noSelf", [], { n: self.length });
      else if (!owned.has(self[0].id)) add("error", "selfEmpty", [], { name: self[0].name });
      for (const c of W.countries) if (!owned.has(c.id)) add("warning", "countryEmpty", [], { name: c.name });
      else if (!c.capital || !owned.get(c.id).includes(c.capital)) add("warning", "noCapital", [], { name: c.name });
      const same = W.countries.filter((c, i) => W.countries.findIndex((d) => d.name === c.name) !== i);
      for (const c of same) add("warning", "sameCountryName", [], { name: c.name });
    }
    const ghost = keysOf((p) => p.country && !W.countries.some((c) => c.id === p.country));
    if (ghost.length) add("error", "ghostCountry", ghost);
    const noOwner = keysOf((p) => land(p) && !p.country);
    if (noOwner.length && W.countries.length) add("note", "noOwner", noOwner);
    if (blank > dry * 1e-3) add("warning", "blank", [], { n: blank, share: Math.round(blank / dry * 1e3) / 10 });
    const hidden = keysOf((_, i) => !at[i].count);
    if (hidden.length) add(W.vector ? "note" : "error", "hidden", hidden);
    const tiny = keysOf((_, i) => at[i].count > 0 && at[i].count < 8);
    if (tiny.length) add("warning", "tiny", tiny);
    const mixed = keysOf((p, i) => {
      const c = at[i], own2 = p.kind === "land" ? c.land : p.kind === "sea" ? c.sea : c.lake;
      return c.count >= 8 && own2 < c.count * 0.5;
    });
    if (mixed.length) add("warning", "kind", mixed);
    const alone = keysOf((p, i) => land(p) && at[i].count && !near[i].size), hasSea = W.provinces.some((p) => p.kind === "sea");
    if (alone.length) add(hasSea ? "warning" : "note", "alone", alone);
    const parts2 = components(W.w, W.h, W.view.wrap, (i) => !!W.label[i], (i, j) => W.label[i] === W.label[j]), pieces = new Uint16Array(W.provinces.length + 1);
    for (const i of parts2.first) pieces[W.label[i]]++;
    const split = keysOf((_, i) => pieces[i] > 1);
    if (split.length) add("note", "pieces", split);
    const names2 = /* @__PURE__ */ new Map();
    for (const p of W.provinces) {
      const s = names2.get(p.name);
      if (s) s.push(p.key);
      else names2.set(p.name, [p.key]);
    }
    const twins = [...names2.values()].filter((l) => l.length > 1).flat();
    if (twins.length) add("note", "sameName", twins);
    if (noHeight) add("note", "noElevation", keysOf((p) => land(p) && p.elevation === void 0), { share: Math.round(noHeight / Math.max(1, dry) * 100) });
    for (const f of ["terrain", "climate", "population", "state"]) {
      const gap2 = keysOf((p) => land(p) && p[f] === void 0);
      if (gap2.length) add("note", "no_" + f, gap2);
    }
    const order = { error: 0, warning: 1, note: 2 };
    return out.sort((a, b) => order[a.level] - order[b.level]);
  }
  const need = (W) => W ?? fail("needWorld");
  const OPS = {
    inspect: async (_, a, r) => ({ seen: await inspect(a.files, r) }),
    take: async (W, a, r) => ({ ...await take(W, a.files, a.options, r) }),
    colors: async (W, a, r) => ({ ...await colorsInto(need(W), a.files, a.options, r) }),
    sea: (W, a) => ({ world: classify(need(W), null, a.rule) }),
    generate: (W, a, r) => ({ world: generate(a.id, need(W), a.options ?? {}, r) }),
    all: (W, a, r) => ({ world: generateAll(need(W), a.options ?? {}, r) }),
    columns: (W, a) => ({ world: connect(need(W), a.columns) }),
    grid: (W) => ({ world: toGrid(need(W)) }),
    merge: (W, a) => ({ world: merge(need(W), a.keys, a.into) }),
    separate: (W, a) => ({ ...separate(need(W), a.keys, a.smallest) }),
    tiny: (W, a) => ({ ...absorbTiny(need(W), a.below) }),
    tidy: (W) => ({ world: tidyBorders(need(W)) }),
    settle: (W) => ({ world: settle(need(W)) }),
    kind: (W, a) => ({ world: setKind(need(W), a.keys, a.kind) }),
    check: (W) => ({ issues: validate(need(W)) }),
    map: (W, a) => ({ map: toHemimap(need(W), a) }),
    open: async (_, a) => ({ world: await openWorld(a.file) }),
    fromMap: (_, a) => ({ ...fromHemimap(a.map, a.seed, a.size) }),
    pack: async (W) => ({ file: await packWorld(need(W)) })
  };
  const runOp = async (op, W, a, report) => Object.hasOwn(OPS, op) ? OPS[op](W, a, report) : fail("unknownOp", { op });
  function serve(port) {
    port.onmessage = async (e) => {
      const { op, args, world } = e.data;
      let last = 0;
      try {
        const value = await runOp(op, world, args, (done, stage = "") => {
          const now = Date.now();
          if (now - last > 80) {
            last = now;
            port.postMessage({ type: "progress", done: Math.max(0, Math.min(1, done)), stage });
          }
        });
        const same = [], move = [], out = { ...value };
        if (value.world) {
          const w = { ...value.world };
          for (const g of GRIDS) if (world && w[g] === world[g]) {
            same.push(g);
            w[g] = null;
          } else move.push(w[g].buffer);
          if (world && w.base && w.base === world.base) {
            same.push("base");
            w.base = null;
          }
          if (world && w.vector && w.vector === world.vector) {
            same.push("vector");
            w.vector = null;
          }
          out.world = w;
        }
        const thumb = value.seen?.thumb;
        if (thumb) move.push(thumb.rgba.buffer);
        port.postMessage({ type: "done", value: out, same }, [...new Set(move)]);
      } catch (err) {
        port.postMessage(err instanceof ForgeError ? { type: "error", code: err.code, values: err.values, text: "" } : { type: "error", code: err instanceof RangeError && /alloc|length|size/i.test(err.message) ? "memory" : "broken", values: {}, text: String(err?.message ?? err) });
      }
    };
  }
  exports.CLIMATE_IDS = CLIMATE_IDS;
  exports.COLUMN_FIELDS = COLUMN_FIELDS;
  exports.FORMAT = FORMAT;
  exports.ForgeError = ForgeError;
  exports.GROUNDS = GROUNDS;
  exports.LAND = LAND;
  exports.MAX_CELLS = MAX_CELLS;
  exports.MAX_PROVINCES = MAX_PROVINCES;
  exports.MAX_SIDE = MAX_SIDE;
  exports.OPS = OPS;
  exports.RESOURCES = RESOURCES;
  exports.STAGES = STAGES;
  exports.UNKNOWN = UNKNOWN;
  exports.WORLD_VIEW = WORLD_VIEW;
  exports.absorbTiny = absorbTiny;
  exports.adjacency = adjacency;
  exports.applyHeights = applyHeights;
  exports.around = around;
  exports.audit = audit;
  exports.blankWorld = blankWorld;
  exports.cellAreas = cellAreas;
  exports.classify = classify;
  exports.connect = connect;
  exports.countryColor = countryColor;
  exports.countryOf = countryOf;
  exports.exportTable = exportTable;
  exports.fail = fail;
  exports.freshColors = freshColors;
  exports.freshKeys = freshKeys;
  exports.fromColors = fromColors;
  exports.fromHemimap = fromHemimap;
  exports.fromHex = fromHex;
  exports.fromShapes = fromShapes;
  exports.fromVector = fromVector;
  exports.generate = generate;
  exports.generateAll = generateAll;
  exports.generators = generators;
  exports.guessColumns = guessColumns;
  exports.inspect = inspect;
  exports.joinTable = joinTable;
  exports.kmPerCell = kmPerCell;
  exports.locked = locked;
  exports.makeAdmin = makeAdmin;
  exports.makeClimate = makeClimate;
  exports.makeGround = makeGround;
  exports.makePeople = makePeople;
  exports.makeRelief = makeRelief;
  exports.makeRivers = makeRivers;
  exports.measure = measure;
  exports.merge = merge;
  exports.nameMaker = nameMaker;
  exports.newProvince = newProvince;
  exports.open = open;
  exports.openRelief = openRelief;
  exports.openWorld = openWorld;
  exports.packRelief = packRelief;
  exports.packWorld = packWorld;
  exports.paint = paint;
  exports.paintHeight = paintHeight;
  exports.paintLand = paintLand;
  exports.partition = partition;
  exports.provinceIndex = provinceIndex;
  exports.registerGenerator = registerGenerator;
  exports.repair = repair;
  exports.runOp = runOp;
  exports.separate = separate;
  exports.serve = serve;
  exports.setKind = setKind;
  exports.settle = settle;
  exports.startWith = startWith;
  exports.take = take;
  exports.tidyBorders = tidyBorders;
  exports.toGrid = toGrid;
  exports.toHemimap = toHemimap;
  exports.toHex = toHex;
  exports.validate = validate;
  exports.withHeights = withHeights;
  Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
  return exports;
})({});

return HemiForgeLib;
};
var HemiForge = hemiForgeSource();
