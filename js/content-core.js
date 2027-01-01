(function(global, factory) {
  typeof exports === "object" && typeof module !== "undefined" ? factory(exports) : typeof define === "function" && define.amd ? define(["exports"], factory) : (global = typeof globalThis !== "undefined" ? globalThis : global || self, factory(global.HemiContent = {}));
})(this, (function(exports2) {
  "use strict";
  const VERSION = /^v?(\d{1,9})(?:\.(\d{1,9}))?(?:\.(\d{1,9}))?(?:-([0-9a-z.-]+))?$/i;
  function parseVersion(text2) {
    const m = VERSION.exec(String(text2 ?? "").trim());
    return m ? {
      nums: [+m[1], +(m[2] ?? 0), +(m[3] ?? 0)],
      pre: m[4] ? m[4].split(".") : []
    } : null;
  }
  function compareVersions(a, b) {
    for (let i = 0; i < 3; i++)
      if (a.nums[i] !== b.nums[i]) return a.nums[i] - b.nums[i];
    if (!a.pre.length || !b.pre.length) return b.pre.length - a.pre.length;
    for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
      const x = a.pre[i], y = b.pre[i];
      if (x === void 0) return -1;
      if (y === void 0) return 1;
      if (x === y) continue;
      const nx = /^\d+$/.test(x), ny = /^\d+$/.test(y);
      if (nx && ny) return Number(x) - Number(y);
      if (nx !== ny) return nx ? -1 : 1;
      return x < y ? -1 : 1;
    }
    return 0;
  }
  function comparator(text2) {
    const m = /^(>=|<=|>|<|=)?(.+)$/.exec(text2);
    const v = m && parseVersion(m[2]);
    if (!m || !v) return null;
    switch (m[1]) {
      case ">=":
        return (x) => compareVersions(x, v) >= 0;
      case "<=":
        return (x) => compareVersions(x, v) <= 0;
      case ">":
        return (x) => compareVersions(x, v) > 0;
      case "<":
        return (x) => compareVersions(x, v) < 0;
      case "=":
        return (x) => compareVersions(x, v) === 0;
    }
    if (v.pre.length) return (x) => compareVersions(x, v) === 0;
    const places = m[2].split(".").length;
    return (x) => v.nums.slice(0, places).every((n, i) => x.nums[i] === n);
  }
  function parseRange(text2) {
    const source = String(text2 ?? "").trim();
    if (!source || source === "*") return () => true;
    const groups = [];
    for (const part of source.split("||")) {
      const tokens = part.trim().replace(/(>=|<=|>|<|=)\s+/g, "$1").split(/\s+/);
      const tests = tokens.map(comparator);
      if (tests.some((t) => !t)) return null;
      groups.push(tests);
    }
    return (v) => groups.some((tests) => tests.every((t) => t(v)));
  }
  const ID$1 = /^[a-z0-9_.-]{1,64}$/i;
  const RESERVED = /^(?:campaign|challenge|hemicycle|builtin|dlc)\./i;
  const MAX_REFS = 100;
  const validModId = (id) => typeof id === "string" && ID$1.test(id) && // 모드별 저장 칸은 id를 객체 열쇠로 쓴다. "__proto__"나 "constructor"가 열쇠가 되면 공용 객체가 바뀐다.
  !(id in Object.prototype);
  const reservedModId = (id) => RESERVED.test(id);
  const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const text = (v, max) => typeof v === "string" || typeof v === "number" ? String(v).slice(0, max) : "";
  function shown(value) {
    try {
      return (JSON.stringify(value) ?? String(value)).slice(0, 80);
    } catch {
      return "?";
    }
  }
  function readRefs(value, field, issues) {
    const refs = [];
    if (value == null) return refs;
    const bad = (v) => issues.push({ code: "bad-field", field, value: shown(v) });
    const list = Array.isArray(value) ? value : isObject(value) ? Object.entries(value).map(([id, version]) => ({ id, version })) : null;
    if (!list || list.length > MAX_REFS) {
      bad(value);
      return refs;
    }
    for (const item of list) {
      const ref = typeof item === "string" ? { id: item } : item;
      if (!isObject(ref) || !validModId(ref.id)) {
        bad(item);
        continue;
      }
      const range = ref.version == null ? "" : ref.version;
      if (typeof range !== "string" || !parseRange(range)) {
        bad(item);
        continue;
      }
      if (!refs.some((r) => r.id === ref.id && r.range === range))
        refs.push({ id: ref.id, range: range.trim() });
    }
    return refs;
  }
  function readRequirements(pick, issues) {
    const value = pick("gameVersion");
    const range = value == null ? "" : value;
    const ok = typeof range === "string" && !!parseRange(range);
    if (!ok)
      issues.push({ code: "bad-field", field: "gameVersion", value: shown(value) });
    return {
      gameVersion: ok ? range.trim() : "",
      dependencies: readRefs(pick("dependencies"), "dependencies", issues),
      requiresContent: readRefs(pick("requiresContent"), "requiresContent", issues)
    };
  }
  function readModMeta(data, item, { trusted = false } = {}) {
    const issues = [];
    const d = isObject(data) ? data : {};
    const m = isObject(item) ? item : {};
    const pick = (key) => d[key] ?? m[key];
    const id = text(pick("id"), 200).trim();
    if (!validModId(id)) return { meta: null, issues: [{ code: "bad-id" }] };
    if (!trusted && reservedModId(id))
      return { meta: null, issues: [{ code: "reserved-id", id }] };
    const needs = readRequirements(pick, issues);
    const refs = (list) => list.filter((r) => r.id !== id);
    return {
      meta: {
        id,
        name: text(pick("name") ?? m.title, 120).trim() || id,
        description: text(pick("description") ?? d.desc, 4e3),
        author: text(pick("author"), 120),
        version: text(pick("version"), 40).trim(),
        gameVersion: needs.gameVersion,
        dependencies: refs(needs.dependencies),
        conflicts: refs(readRefs(pick("conflicts"), "conflicts", issues)),
        loadAfter: refs(readRefs(pick("loadAfter"), "loadAfter", issues)).map((r) => r.id),
        requiresContent: refs(needs.requiresContent).map((r) => r.id)
      },
      issues
    };
  }
  function satisfies(version, range) {
    if (!range || range === "*") return true;
    const v = parseVersion(version);
    const test = parseRange(range);
    return !!v && !!test && test(v);
  }
  function sortByOrder(ids, order = []) {
    const known = new Set(ids);
    const first = [...new Set(order)].filter((id) => known.has(id));
    const placed = new Set(first);
    return [...first, ...ids.filter((id) => !placed.has(id))];
  }
  function cycleOf(id, needs) {
    const reach = (from) => {
      const seen = /* @__PURE__ */ new Set();
      const todo = needs(from);
      while (todo.length) {
        const next = todo.pop();
        if (seen.has(next)) continue;
        seen.add(next);
        todo.push(...needs(next));
      }
      return seen;
    };
    const mine = reach(id);
    return mine.has(id) ? [...mine].filter((x) => reach(x).has(id)).sort() : [];
  }
  function resolveMods(list, { order, off = /* @__PURE__ */ new Set(), gameVersion = "", hasContent = () => false } = {}) {
    const byId = new Map(list.map((m) => [m.meta.id, m]));
    const ids = sortByOrder([...byId.keys()], order);
    const issues = new Map(
      ids.map((id) => [id, [...byId.get(id)?.issues ?? []]])
    );
    const meta = (id) => byId.get(id).meta;
    const note = (id, issue) => issues.get(id).push(issue);
    const on = ids.filter((id) => !off.has(id));
    const isOn = new Set(on);
    const needs = (id) => meta(id).dependencies.map((d) => d.id).filter((d) => isOn.has(d));
    const queue = [];
    const left = new Set(on);
    const waiting = (deps) => deps.some((d) => left.has(d));
    while (left.size) {
      const ready = [...left].filter((id) => !waiting(needs(id)));
      const next = ready.find((id) => !waiting(meta(id).loadAfter)) ?? ready[0] ?? [...left][0];
      left.delete(next);
      queue.push(next);
    }
    const active = [];
    const isActive = /* @__PURE__ */ new Set();
    const clash = (a, b) => {
      const names = (refs, other) => refs.some(
        (r) => r.id === other.id && satisfies(other.version, r.range)
      );
      return names(a.conflicts, b) || names(b.conflicts, a);
    };
    for (const id of queue) {
      const m = meta(id);
      if (gameVersion && !satisfies(gameVersion, m.gameVersion))
        note(id, {
          code: "game-version",
          range: m.gameVersion,
          current: gameVersion
        });
      for (const c of m.requiresContent)
        if (!hasContent(c)) note(id, { code: "content", id: c });
      const cycle = cycleOf(id, needs);
      if (cycle.length) note(id, { code: "cycle", ids: cycle });
      for (const dep of m.dependencies) {
        if (!byId.has(dep.id)) {
          note(id, { code: "dependency-missing", id: dep.id, range: dep.range });
          continue;
        }
        const target = meta(dep.id);
        const ref = { id: dep.id, name: target.name };
        if (!isOn.has(dep.id)) note(id, { code: "dependency-off", ...ref });
        else if (!satisfies(target.version, dep.range))
          note(id, {
            code: "dependency-version",
            ...ref,
            range: dep.range,
            current: target.version
          });
        else if (!isActive.has(dep.id) && !cycle.includes(dep.id))
          note(id, { code: "dependency-blocked", ...ref });
      }
      if (issues.get(id).length) continue;
      for (const other of active)
        if (clash(m, meta(other)))
          note(id, { code: "conflict", id: other, name: meta(other).name });
      if (issues.get(id).length) continue;
      active.push(id);
      isActive.add(id);
    }
    return {
      active,
      mods: ids.map((id) => ({
        id,
        status: !isOn.has(id) ? "off" : isActive.has(id) ? "active" : "blocked",
        issues: isOn.has(id) ? issues.get(id) : []
      }))
    };
  }
  function issueVars({ code, ...issue }) {
    const v = {};
    for (const [key, value] of Object.entries(issue))
      v[key] = Array.isArray(value) ? value.join(", ") : String(value);
    if (code === "dependency-missing")
      v.range = v.range && v.range !== "*" ? ` (${v.range})` : "";
    if (v.current === "") v.current = "?";
    return v;
  }
  function moveMod(ids, order, id, step) {
    const next = sortByOrder(ids, order);
    const from = next.indexOf(id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= next.length) return next;
    [next[from], next[to]] = [next[to], next[from]];
    return next;
  }
  const label = (v, max) => typeof v === "string" ? v.slice(0, max) : "";
  function readUse(value) {
    const raw = value?.mods;
    const seen = /* @__PURE__ */ new Set();
    const mods = [];
    for (const item of Array.isArray(raw) ? raw.slice(0, 1e3) : []) {
      if (!item || !validModId(item.id) || seen.has(item.id)) continue;
      seen.add(item.id);
      mods.push({
        id: item.id,
        version: label(item.version, 40),
        name: label(item.name, 120) || item.id
      });
    }
    return { v: 1, mods };
  }
  function writeUse(previous, active, hasData, content = []) {
    const on = new Set(active.map((m) => m.id));
    const mods = [
      ...active.map(({ id, version, name }) => ({ id, version, name })),
      ...previous.mods.filter((m) => !on.has(m.id) && hasData(m.id))
    ];
    if (!mods.length && !content.length) return null;
    return { v: 1, mods, ...content.length ? { content: [...content] } : {} };
  }
  function versionChange(saved, current) {
    const a = parseVersion(saved);
    const b = parseVersion(current);
    if (!a || !b) return "other";
    if (compareVersions(b, a) < 0) return "older";
    return b.nums[0] > a.nums[0] ? "major" : "newer";
  }
  function compareUse(use, installed) {
    return use.mods.flatMap((m) => {
      const now = installed.get(m.id);
      if (!now) return [{ ...m, kind: "missing" }];
      if (!now.active) return [{ ...m, kind: "inactive" }];
      return now.version === m.version ? [] : [{ ...m, kind: "version", current: now.version, change: versionChange(m.version, now.version) }];
    });
  }
  const noWorkshop = {
    platform: "none",
    available: () => false,
    installed: () => []
  };
  const workshopSource = (adapter) => ({
    id: "workshop",
    list: () => adapter.available() ? adapter.installed().map((p) => ({ ...p, source: "workshop" })) : []
  });
  function collectMods(sources) {
    const packages = [];
    const failed = [];
    for (const source of sources) {
      try {
        packages.push(...source.list().filter((p) => p && typeof p === "object"));
      } catch (e) {
        failed.push({
          source: source.id,
          message: e instanceof Error ? e.message : String(e)
        });
      }
    }
    return { packages, failed };
  }
  const IMPORTED_KEY = "hemicycleScriptMods";
  const withImported = (list, data, now) => [
    ...(Array.isArray(list) ? list : []).filter((m) => m && m.data?.id !== data.id),
    { data, importedAt: now }
  ];
  const isRow$4 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const OFF_KEY = "hemicycleScriptModsOff";
  const IMPORTED_MAX = 1e3;
  function readImported(store) {
    let raw = null;
    try {
      raw = store.getItem(IMPORTED_KEY);
      if (raw == null) return { list: [], broken: false, kept: true };
      const list = JSON.parse(raw);
      if (list === null) return { list: [], broken: false, kept: true };
      if (Array.isArray(list)) return { list: list.filter(isRow$4).slice(0, IMPORTED_MAX), broken: false, kept: true };
    } catch {
      if (raw == null) return { list: [], broken: false, kept: false };
    }
    try {
      store.setItem("hemiQuarantine:" + IMPORTED_KEY, raw);
      return { list: [], broken: true, kept: true };
    } catch {
      return { list: [], broken: true, kept: false };
    }
  }
  function installedMods(desktop, store) {
    const out = /* @__PURE__ */ new Map();
    const d = isRow$4(desktop) ? desktop : {};
    const list = (v) => Array.isArray(v) ? v.filter(isRow$4) : [];
    let off;
    try {
      off = JSON.parse(store.getItem(OFF_KEY) ?? "[]");
    } catch {
      off = [];
    }
    const isOff = new Set(Array.isArray(off) ? off.map(String) : []);
    for (const m of [...list(d.modScripts), ...readImported(store).list]) {
      const { meta } = readModMeta(m.data, m.item);
      if (meta && !out.has(meta.id)) out.set(meta.id, { name: meta.name, version: meta.version, on: !isOff.has(meta.id) });
    }
    for (const m of list(d.modItems)) {
      const meta = isRow$4(m.meta) ? m.meta : {};
      const id = String(meta.id ?? "");
      if (id && !out.has(id)) out.set(id, { name: String(meta.name ?? id), version: String(meta.version ?? ""), on: m.status === "active" });
    }
    return out;
  }
  const index$2 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    IMPORTED_KEY,
    OFF_KEY,
    collectMods,
    compareUse,
    installedMods,
    issueVars,
    moveMod,
    noWorkshop,
    readImported,
    readModMeta,
    readRequirements,
    readUse,
    reservedModId,
    resolveMods,
    satisfies,
    sortByOrder,
    validModId,
    versionChange,
    withImported,
    workshopSource,
    writeUse
  }, Symbol.toStringTag, { value: "Module" }));
  const localName = (names, lang, id) => names[lang] || names.en || Object.values(names)[0] || id;
  const EXPANSIONS_PER_PACK = 3;
  const ID = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
  function checkCatalog(data) {
    const errors = [];
    const seen = /* @__PURE__ */ new Set();
    for (const { id } of [...data.content, ...data.dlcs, ...data.packs]) {
      if (!ID.test(id)) errors.push(`${id}: bad id`);
      if (seen.has(id)) errors.push(`${id}: duplicate id`);
      seen.add(id);
    }
    const dlcs = new Map(data.dlcs.map((d) => [d.id, d]));
    for (const d of data.dlcs) {
      for (const r of d.requires ?? []) {
        if (!dlcs.has(r)) errors.push(`${d.id}: requires unknown DLC ${r}`);
        else if (d.free && !dlcs.get(r)?.free)
          errors.push(`${d.id}: free DLC requires paid DLC ${r}`);
      }
      if (requiredDlcs(d.id, dlcs).includes(d.id))
        errors.push(`${d.id}: requires itself`);
    }
    for (const c of data.content) {
      const open = c.tier === "base" || c.tier === "free-update";
      const dlc = c.dlc === void 0 ? void 0 : dlcs.get(c.dlc);
      if (open && c.dlc !== void 0)
        errors.push(`${c.id}: ${c.tier} content cannot belong to a DLC`);
      if (!open && !dlc) errors.push(`${c.id}: needs a known DLC`);
      if (dlc && !!dlc.free !== (c.tier === "free-dlc"))
        errors.push(`${c.id}: ${c.tier} does not match DLC ${dlc.id}`);
      if (c.freeFrom !== void 0 && c.tier !== "early-access")
        errors.push(`${c.id}: only early-access content can become free`);
      for (const key of ["since", "freeFrom"])
        if (c[key] !== void 0 && !parseVersion(c[key]))
          errors.push(`${c.id}: bad ${key}`);
    }
    for (const p of data.packs) {
      const items = new Set(p.expansions);
      if (items.size !== EXPANSIONS_PER_PACK || p.expansions.length !== items.size)
        errors.push(`${p.id}: needs ${EXPANSIONS_PER_PACK} different expansions`);
      for (const id of items)
        if (dlcs.get(id)?.kind !== "expansion")
          errors.push(`${p.id}: ${id} is not an expansion`);
    }
    return errors;
  }
  function createCatalog(data) {
    const errors = checkCatalog(data);
    if (errors.length) throw Error("Invalid DLC catalog\n" + errors.join("\n"));
    return {
      content: new Map(data.content.map((c) => [c.id, c])),
      dlcs: new Map(data.dlcs.map((d) => [d.id, d])),
      packs: new Map(data.packs.map((p) => [p.id, p]))
    };
  }
  function requiredDlcs(id, dlcs) {
    const found = /* @__PURE__ */ new Set();
    const todo = [...dlcs.get(id)?.requires ?? []];
    while (todo.length) {
      const next = todo.pop();
      if (found.has(next)) continue;
      found.add(next);
      todo.push(...dlcs.get(next)?.requires ?? []);
    }
    return [...found];
  }
  function expandOwned(ids, catalog) {
    const owned = /* @__PURE__ */ new Set();
    for (const id of ids) {
      if (catalog.dlcs.has(id)) owned.add(id);
      catalog.packs.get(id)?.expansions.forEach((x) => owned.add(x));
    }
    return owned;
  }
  const reached = (release, target) => {
    const now = parseVersion(release), then = parseVersion(target);
    return !!now && !!then && compareVersions(now, then) >= 0;
  };
  function contentAccess(id, catalog, state) {
    const c = catalog.content.get(id);
    if (!c) return { available: false, reason: "unknown" };
    if (c.since && !reached(state.release, c.since))
      return { available: false, reason: "not-yet", dlc: c.dlc };
    if (!c.dlc) return { available: true, reason: "included" };
    const at = (available, reason, missing2) => ({
      available,
      reason,
      dlc: c.dlc,
      ...missing2 ? { missing: missing2 } : {}
    });
    if (reached(state.release, c.freeFrom)) return at(true, "now-free");
    if (!state.owned.has(c.dlc)) {
      if (!state.known) return at(false, "unverified");
      const free = catalog.dlcs.get(c.dlc)?.free;
      return at(false, free ? "not-claimed" : "not-owned");
    }
    if (state.off.has(c.dlc)) return at(false, "off");
    const missing = requiredDlcs(c.dlc, catalog.dlcs).filter(
      (d) => !state.owned.has(d) || state.off.has(d)
    );
    return missing.length ? at(false, "needs-dlc", missing) : at(true, "owned");
  }
  const CURRENT = { content: [], dlcs: [], packs: [] };
  const noStore = {
    platform: "none",
    read: async () => ({ status: "none" })
  };
  function testOwnership(owned = []) {
    let answer = { status: "ok", owned };
    return {
      platform: "test",
      async read() {
        if (answer instanceof Error) throw answer;
        return answer;
      },
      set(next) {
        answer = next;
      }
    };
  }
  const OFF = "hemicycleDlcOff";
  const strings = (v) => Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  function readUsedContent(value) {
    const list = value?.content;
    const out = /* @__PURE__ */ new Map();
    for (const c of Array.isArray(list) ? list.slice(0, 1e3) : []) {
      if (!c || typeof c.id !== "string" || !c.id || out.has(c.id)) continue;
      const name = c.name && typeof c.name === "object" ? c.name : {};
      out.set(c.id, {
        id: c.id.slice(0, 64),
        dlc: typeof c.dlc === "string" ? c.dlc.slice(0, 64) : "",
        name: Object.fromEntries(
          Object.entries(name).filter(([, v]) => typeof v === "string").map(([k, v]) => [k, v.slice(0, 120)])
        )
      });
    }
    return [...out.values()];
  }
  function createDlc(options) {
    const { catalog, provider, store, release, timeoutMs = 3e3 } = options;
    const listeners = /* @__PURE__ */ new Set();
    const load = (key) => {
      try {
        return JSON.parse(store.get(key) ?? "null");
      } catch {
        return null;
      }
    };
    const save = (key, value) => {
      try {
        store.set(key, JSON.stringify(value));
      } catch {
      }
    };
    let known = false;
    let owned = [];
    let source = "none";
    let off = new Set(strings(load(OFF)));
    let used = [];
    const state = () => ({
      release,
      known,
      off,
      owned: expandOwned(owned, catalog)
    });
    const access = (id) => contentAccess(id, catalog, state());
    const changed = () => listeners.forEach((fn) => fn());
    async function ask() {
      let timer;
      try {
        const answer = await Promise.race([
          provider.read(),
          new Promise((resolve) => {
            timer = setTimeout(() => resolve({ status: "offline" }), timeoutMs);
          })
        ]);
        return answer ?? { status: "offline" };
      } catch {
        return { status: "offline" };
      } finally {
        clearTimeout(timer);
      }
    }
    let turn = 0;
    async function refresh() {
      const mine = ++turn;
      const answer = await ask();
      if (mine !== turn) return;
      if (answer.status === "ok") {
        owned = strings(answer.owned);
        known = true;
        source = answer.lastCheck ? "last-check" : "store";
      } else source = known ? "last-check" : "none";
      changed();
    }
    return {
      catalog,
      access,
      available: (id) => access(id).available,
      refresh,
      get source() {
        return source;
      },
      onChange(fn) {
        listeners.add(fn);
        return () => void listeners.delete(fn);
      },
      /** 다른 창(설정)에서 켜고 끈 것을 다시 읽는다. */
      syncChoices() {
        off = new Set(strings(load(OFF)));
        changed();
      },
      /** 설정 › DLC용. 지금은 등록된 DLC가 없다. */
      list: () => [...catalog.dlcs.values()].map((d) => {
        const has = state().owned;
        return {
          ...d,
          owned: has.has(d.id),
          known,
          off: off.has(d.id),
          missing: requiredDlcs(d.id, catalog.dlcs).filter(
            (r) => !has.has(r) || off.has(r)
          ),
          content: [...catalog.content.values()].filter((c) => c.dlc === d.id)
        };
      }),
      setEnabled(dlc, on) {
        off = new Set(off);
        if (on) off.delete(dlc);
        else off.add(dlc);
        save(OFF, [...off]);
        changed();
      },
      /**
       * 이 세이브가 콘텐츠를 쓰기 시작했다고 적는다. 쓸 수 없는 콘텐츠면 적지 않고 false.
       * 테마는 화면만 바꾸고, 기본 콘텐츠는 늘 있으므로 적지 않는다.
       */
      use(id) {
        const c = catalog.content.get(id);
        if (!c || !access(id).available) return false;
        if (c.dlc && c.kind !== "theme" && !used.some((u) => u.id === id))
          used = [...used, { id, dlc: c.dlc, name: c.name }];
        return true;
      },
      loadUsed(value) {
        used = readUsedContent(value);
      },
      /** 저장할 기록. 지금 쓸 수 없는 콘텐츠도 지우지 않는다. */
      usedContent: () => used.map((u) => ({ ...u })),
      missing: () => used.map((u) => ({ ...u, access: access(u.id) })).filter((u) => !u.access.available)
    };
  }
  const index$1 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    CURRENT,
    EXPANSIONS_PER_PACK,
    OFF,
    checkCatalog,
    contentAccess,
    createCatalog,
    createDlc,
    expandOwned,
    localName,
    noStore,
    readUsedContent,
    requiredDlcs,
    testOwnership
  }, Symbol.toStringTag, { value: "Module" }));
  const MB = 1024 * 1024;
  const LIMITS = {
    /** 고른 파일의 크기. 압축하지 않은 예전 .json 세이브도 열리게 넉넉히 둔다 */
    file: 256 * MB,
    /** 압축을 푼 뒤의 크기. 작은 파일이 메모리를 다 쓰지 못하게 한다 */
    text: 256 * MB
  };
  const megabytes = (bytes) => Math.max(1, Math.round(bytes / MB));
  function decodeText(bytes) {
    const label2 = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : "utf-8";
    try {
      return { text: new TextDecoder(label2, { fatal: true }).decode(bytes), damaged: false };
    } catch {
      return { text: new TextDecoder(label2).decode(bytes), damaged: true };
    }
  }
  const isRow$3 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  function fatalIssues(state) {
    if (!isRow$3(state)) return [{ code: "notObject", path: "" }];
    const p = state.parliament || state.data;
    if (!isRow$3(p)) return [{ code: "noParliament", path: "parliament" }];
    return ["parties", "ideologies", "coalitions"].filter((k) => !Array.isArray(p[k])).map((k) => ({ code: "noList", path: "parliament." + k }));
  }
  const isRow$2 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const FORMATS = {
    "hemicycle-campaign": { kind: "campaign", latest: 1 },
    "hemicycle-challenge": { kind: "challenge", latest: 1 },
    "hemicycle-scenario": { kind: "challenge", latest: 1 },
    // 챌린지의 첫 이름
    "hemicycle-districts": { kind: "map", latest: 1 },
    // 번호를 version 칸에 적는다
    "hemicycle-map-project": { kind: "mapProject", latest: 1 },
    "hemicycle-world": { kind: "world", latest: 1 },
    // 세계 메이커의 작업 파일 (src/core/worldforge/project.ts)
    "hemicycle-script": { kind: "script", latest: 1 },
    "hemicycle-theme": { kind: "theme", latest: 1 },
    "hemicycle-lang": { kind: "language", latest: 2 },
    "dno-lang-pack": { kind: "language", latest: 2 }
  };
  function identify(value) {
    if (!isRow$2(value)) return null;
    if (typeof value.format === "string") {
      const [, name, tail] = /^([a-z-]+)(?:@(\d+))?$/.exec(value.format) ?? [];
      const known = name && Object.hasOwn(FORMATS, name) ? FORMATS[name] : void 0;
      if (known) {
        const version = Number(tail ?? value.version ?? 1) || 1;
        return { kind: known.kind, version, newer: version > known.latest };
      }
    }
    if (isRow$2(value.parliament) || isRow$2(value.data) && Array.isArray(value.data.parties))
      return { kind: "save", version: isRow$2(value.meta) ? Number(value.meta.schema) || 0 : 0, newer: false };
    return null;
  }
  function jsonErrorAt(text2) {
    const token = /[ \t\n\r]*(?:([{}[\]:,])|("(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*")|(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null))/y;
    const stack = [];
    let want = "value";
    const space = /[ \t\n\r]*/y;
    let at = 0;
    for (; ; ) {
      token.lastIndex = at;
      const m = token.exec(text2);
      space.lastIndex = at;
      space.exec(text2);
      const start = space.lastIndex;
      if (!m) {
        if (want === "end" && start === text2.length) return null;
        at = start;
        break;
      }
      const [mark, string] = [m[1], m[2]];
      const top = stack[stack.length - 1];
      const isValue = want === "value" || want === "first";
      if ((mark === "{" || mark === "[") && isValue) {
        stack.push(mark);
        want = mark === "{" ? "open" : "first";
      } else if (mark === "}" && top === "{" && (want === "open" || want === "next") || mark === "]" && top === "[" && (want === "first" || want === "next")) {
        stack.pop();
        want = stack.length ? "next" : "end";
      } else if (mark === "," && want === "next") want = top === "{" ? "key" : "value";
      else if (mark === ":" && want === "colon") want = "value";
      else if (string && (want === "key" || want === "open")) want = "colon";
      else if (!mark && isValue) want = stack.length ? "next" : "end";
      else {
        at = start;
        break;
      }
      at = token.lastIndex;
    }
    const before = text2.slice(0, at).split("\n");
    return { line: before.length, column: before[before.length - 1].length + 1 };
  }
  const LATER = /* @__PURE__ */ new Set([
    "tooBig",
    "tooBigText",
    "encoding",
    "encodingLoaded",
    "tooDeep",
    "tooMany",
    "flatShape",
    "oddShape",
    "badPopulation",
    "reservedName",
    "badNumber",
    "badCheck",
    "noEvent",
    "noDecision",
    "hiddenLoop",
    "langSlots",
    "langUnread",
    "langUnknown",
    "langMissing",
    "langTwice",
    "langCode",
    "langBuiltin",
    "langName",
    "langEmpty",
    "langGone",
    "themeId",
    "themeName",
    "themeBase",
    "themeColors",
    "themeCss",
    "themeTwice",
    "noFile",
    "outside",
    "notPreset",
    "noFont",
    "badFont",
    "unknownType",
    "typeMismatch",
    "noContent",
    "nested",
    "looseFile",
    "tooManyFiles",
    "scanFailed",
    "noPermission"
  ]);
  const messageKey = (code) => (LATER.has(code) ? "compat." : "maker.content.") + code;
  const MAX_DEPTH = 200;
  function tooDeep(value, max = MAX_DEPTH) {
    let level = [value];
    for (let depth = 0; level.length; depth++) {
      if (depth > max) return true;
      const next = [];
      for (const v of level) if (v && typeof v === "object") for (const k in v) {
        const x = v[k];
        if (x && typeof x === "object") next.push(x);
      }
      level = next;
    }
    return false;
  }
  function readContent(text2, expected) {
    const no = (code, values = {}) => ({ ok: false, code, values });
    const source = text2.replace(/^\uFEFF/, "");
    if (!source.trim()) return no("empty");
    let value;
    try {
      value = JSON.parse(source);
    } catch {
      return no("json", jsonErrorAt(source) ?? { line: 1, column: 1 });
    }
    if (!isRow$2(value)) return no("unknown");
    if (value.__hemiFiles) return no("folder");
    const found = identify(value);
    if (!found) return no("unknown");
    if (tooDeep(value)) return no("tooDeep", { max: MAX_DEPTH });
    if (!expected.includes(found.kind)) return no("wrongKind", { kind: found.kind });
    if (found.newer && found.kind !== "map") return no("newer", { version: found.version });
    if (found.kind === "save" && fatalIssues(value).length) return no("saveBroken", { path: fatalIssues(value)[0].path });
    return { ok: true, kind: found.kind, value, version: found.version };
  }
  const LISTS = {
    campaign: ["starts", "focus", "crises", "endings", "events", "decisions", "articles", "resources", "facilities", "tech", "units", "trades"],
    challenge: ["goals", "failures", "events", "decisions", "scripts"]
  };
  const INNER = {
    focus: ["prereq*", "any*", "exclusive*", "effects"],
    tech: ["prereq*", "any*", "exclusive*", "effects"],
    events: ["options", "immediate", "effects"],
    decisions: ["effects"],
    options: ["effects"],
    crises: ["meters", "missions", "outcomes", "events", "decisions", "onStart"],
    missions: ["success", "fail"],
    outcomes: ["effects"]
  };
  function structureIssues(kind, value) {
    const out = [];
    if (!isRow$2(value)) return [{ path: "", code: "unknown", level: "error" }];
    const list = (owner, spec, base) => {
      const strings2 = spec.endsWith("*");
      const key = strings2 ? spec.slice(0, -1) : spec;
      const v = owner[key];
      const path = base ? `${base}.${key}` : key;
      if (v == null) return;
      if (!Array.isArray(v)) {
        out.push({ path, code: "notList", level: "error" });
        return;
      }
      v.forEach((item, i) => {
        if (strings2 ? typeof item !== "string" : !isRow$2(item)) out.push({ path: `${path}.${i}`, code: "badItem", level: "error" });
        else if (isRow$2(item)) for (const inner of INNER[key] ?? []) list(item, inner, `${path}.${i}`);
      });
    };
    for (const key of LISTS[kind] ?? []) list(value, key, "");
    if (value.variables != null && !isRow$2(value.variables)) out.push({ path: "variables", code: "notObject", level: "error" });
    if (kind === "challenge" && value.start != null && !isRow$2(value.start)) out.push({ path: "start", code: "notObject", level: "error" });
    return out;
  }
  function dateShape(text2) {
    const m = /^-?\d{1,5}(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/.exec(text2.trim());
    if (!m) return "bad";
    const month = Number(m[1] ?? 1);
    const day = Number(m[2] ?? 1);
    return day >= 1 && day <= ([31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0) ? "ok" : "odd";
  }
  function inspectChallenge(value) {
    const out = structureIssues("challenge", value);
    if (out.length || !isRow$2(value)) return out;
    const d = value;
    const text2 = (v) => typeof v === "string" && v.trim() !== "";
    if (!text2(d.title)) out.push({ path: "title", code: "noTitle", level: "warning" });
    const start = isRow$2(d.start) ? d.start : {};
    if (start.kind === "save") {
      if (!isRow$2(start.state)) out.push({ path: "start", code: "noStartSave", level: "error" });
      else if (fatalIssues(start.state).length) out.push({ path: "start", code: "saveBroken", level: "error", values: { path: fatalIssues(start.state)[0].path } });
    } else if (!text2(start.preset)) out.push({ path: "start", code: "noStart", level: "error" });
    const deadline = d.deadline == null ? "" : String(d.deadline);
    const date = deadline.trim() ? dateShape(deadline) : "ok";
    if (date !== "ok") out.push({ path: "deadline", code: date === "bad" ? "badDate" : "oddDate", level: date === "bad" ? "error" : "warning", values: { value: deadline } });
    if (d.surviveToDeadline && !deadline.trim()) out.push({ path: "deadline", code: "noDeadline", level: "error" });
    const goals = rows$1(d.goals);
    if (!goals.length) out.push({ path: "goals", code: "noGoals", level: "warning" });
    for (const key of ["goals", "failures"]) {
      const first = /* @__PURE__ */ new Map();
      rows$1(d[key]).forEach((g, i) => {
        const id = String(g.id ?? "");
        if (id && first.has(id)) out.push({ path: `${key}.${i}`, code: "duplicateId", level: "error", values: { id, n: (first.get(id) ?? 0) + 1 } });
        else if (id) first.set(id, i);
        if (g.condition == null) out.push({ path: `${key}.${i}`, code: "badCondition", level: "error" });
        else if (isRow$2(g.condition) && !Object.keys(g.condition).length) out.push({ path: `${key}.${i}`, code: "emptyCondition", level: "warning" });
      });
    }
    return out;
  }
  const rows$1 = (v) => Array.isArray(v) ? v.filter(isRow$2) : [];
  const isRow$1 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const rows = (v) => Array.isArray(v) ? v.filter(isRow$1) : [];
  const MAX_ENTRIES = 5e3;
  const MAX_ISSUES = 200;
  const reserved = (name) => name in Object.prototype;
  const number = (v) => v !== "" && v != null && typeof v !== "boolean" && Number.isFinite(Number(v));
  function inspectScript(data) {
    if (!isRow$1(data)) return [{ path: "", code: "unknown", level: "error" }];
    const out = [];
    const add = (path, code, values, level = "warning") => {
      if (out.length < MAX_ISSUES) out.push({ path, code, level, ...values ? { values } : {} });
    };
    const ids = { events: /* @__PURE__ */ new Set(), decisions: /* @__PURE__ */ new Set() };
    for (const key of ["events", "decisions"]) {
      const list = data[key];
      if (list == null) continue;
      if (!Array.isArray(list)) {
        add(key, "notList");
        continue;
      }
      if (list.length > MAX_ENTRIES) return [{ path: key, code: "tooMany", level: "error", values: { n: list.length, max: MAX_ENTRIES } }];
      const first = /* @__PURE__ */ new Map();
      list.forEach((item, i) => {
        if (!isRow$1(item) || item.id == null || item.id === "") return;
        const id = String(item.id);
        const path = `${key}.${i}`;
        const before = first.get(id);
        if (reserved(id)) add(path, "reservedName", { id });
        else if (before !== void 0) add(path, "duplicateId", { id, n: before + 1 });
        else first.set(id, i);
        ids[key].add(id);
        for (const k of ["chance", "cooldown_days"])
          if (item[k] != null && !(number(item[k]) && Number(item[k]) >= 0 && (k !== "chance" || Number(item[k]) <= 100)))
            add(`${path}.${k}`, "badNumber", { value: String(item[k]).slice(0, 40) });
        if (key === "events" && item.check != null && !["date", "election", "world", "any"].includes(String(item.check)))
          add(`${path}.check`, "badCheck", { value: String(item.check).slice(0, 40) });
      });
    }
    if (data.variables != null && !isRow$1(data.variables)) add("variables", "notObject");
    else
      for (const [name, v] of Object.entries(data.variables ?? {})) {
        if (reserved(name)) add(`variables.${name}`, "reservedName", { id: name });
        else if (!number(v)) add(`variables.${name}`, "badNumber", { value: String(v).slice(0, 40) });
      }
    const calls = /* @__PURE__ */ new Map();
    const hidden = new Set(rows(data.events).filter((e) => e.hidden).map((e) => String(e.id)));
    for (const key of ["events", "decisions"])
      (Array.isArray(data[key]) ? data[key] : []).forEach((item, i) => {
        if (!isRow$1(item)) return;
        const todo = [[item, `${key}.${i}`]];
        while (todo.length) {
          const [v, path] = todo.pop();
          if (!v || typeof v !== "object") continue;
          for (const [k, x] of Object.entries(v)) {
            const at = `${path}.${k}`;
            if (k === "fire_event") {
              const id = isRow$1(x) ? x.id : x;
              if (typeof id === "string" && !ids.events.has(id)) add(at, "noEvent", { id });
              else if (key === "events" && item.hidden && hidden.has(String(id))) {
                const from = String(item.id);
                calls.set(from, (calls.get(from) ?? /* @__PURE__ */ new Set()).add(String(id)));
              }
            } else if (k === "event_fired" && typeof x === "string" && !ids.events.has(x)) add(at, "noEvent", { id: x });
            else if (k === "decision_taken" && typeof x === "string" && !ids.decisions.has(x)) add(at, "noDecision", { id: x });
            else if ((k === "date_after" || k === "date_before") && dateShape(String(x)) === "bad") add(at, "badDate", { value: String(x).slice(0, 40) });
            else if ((k === "set_flag" || k === "flag" || k === "has_flag" || k === "not_flag") && typeof x === "string" && reserved(x)) add(at, "reservedName", { id: x });
            todo.push([x, at]);
          }
        }
      });
    const loop = findLoop(calls);
    if (loop) add("events", "hiddenLoop", { ids: loop.join(" → ") });
    return out;
  }
  function findLoop(edges) {
    const done = /* @__PURE__ */ new Set();
    for (const start of edges.keys()) {
      const trail = [];
      const stack = [];
      const enter = (id) => {
        trail.push(id);
        stack.push({ id, next: [...edges.get(id) ?? []] });
      };
      if (!done.has(start)) enter(start);
      while (stack.length) {
        const top = stack[stack.length - 1];
        const to = top.next.pop();
        if (to === void 0) {
          done.add(top.id);
          trail.pop();
          stack.pop();
        } else if (trail.includes(to)) return [...trail.slice(trail.indexOf(to)), to];
        else if (!done.has(to)) enter(to);
      }
    }
    return null;
  }
  const slots = (v) => {
    const all = typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v) : [];
    return new Set(all.flatMap((s) => [...String(s).matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((m) => m[1])));
  };
  const LIST = 3;
  function inspectLanguage(raw, source) {
    const keys = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const unknown = [], broken = [], unread = [];
    let known = 0;
    for (const [key, value] of Object.entries(keys)) {
      if (!Object.hasOwn(source, key)) {
        unknown.push(key);
        continue;
      }
      const text2 = typeof value === "string" || !!value && typeof value === "object" && typeof value.other === "string";
      if (!text2) {
        unread.push(key);
        continue;
      }
      known++;
      const has = slots(source[key]);
      if ([...slots(value)].some((name) => !has.has(name))) broken.push(key);
    }
    const total = Object.keys(source).length;
    const out = [];
    const add = (code, list) => {
      if (list.length) out.push({ path: "keys", code, level: "warning", values: { n: list.length, keys: list.slice(0, LIST).join(", ") + (list.length > LIST ? " …" : "") } });
    };
    add("langSlots", broken);
    add("langUnread", unread);
    add("langUnknown", unknown);
    if (known < total) out.push({ path: "keys", code: "langMissing", level: "warning", values: { n: total - known, total } });
    return out;
  }
  const sections = ["eras", "calendars", "governments", "bodies", "actors", "institutions", "classes", "groups", "economies", "goods", "methods", "powers", "techs", "paths", "features", "units", "starts"];
  const isRow = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  function contentNeeds(file, start) {
    const issues = [];
    const f = isRow(file) ? file : {};
    const own = readRequirements((key) => f[key], issues);
    const mods = new Map(own.dependencies.map((d) => [d.id, { ...d, name: d.id }]));
    const content = new Set(own.requiresContent.map((r) => r.id));
    const starts = start !== void 0 ? [start] : [f.start, ...Array.isArray(f.starts) ? f.starts : []];
    for (const s of starts) {
      const use = isRow(s) && isRow(s.state) ? s.state.contentUse : null;
      for (const m of readUse(use).mods) if (!mods.has(m.id)) mods.set(m.id, { id: m.id, range: "", name: m.name });
      for (const c of readUsedContent(use)) content.add(c.id);
    }
    const era = isRow(f.era) ? f.era : {};
    for (const section of sections)
      for (const e of Array.isArray(era[section]) ? era[section] : [])
        if (isRow(e) && typeof e.content === "string" && e.content) content.add(e.content);
    return { needs: { gameVersion: own.gameVersion, mods: [...mods.values()], content: [...content] }, issues };
  }
  function unmetNeeds(needs, env) {
    const out = [];
    if (env.gameVersion && !satisfies(env.gameVersion, needs.gameVersion))
      out.push({ code: "game-version", range: needs.gameVersion, current: env.gameVersion });
    for (const m of needs.mods) {
      const have = env.mods.get(m.id);
      if (!have) out.push({ code: "dependency-missing", id: m.name === m.id ? m.id : `${m.name} (${m.id})`, range: m.range });
      else if (!have.on) out.push({ code: "dependency-off", id: m.id, name: have.name });
      else if (!satisfies(have.version, m.range))
        out.push({ code: "dependency-version", id: m.id, name: have.name, range: m.range, current: have.version });
    }
    for (const id of needs.content) if (!env.hasContent(id)) out.push({ code: "content", id });
    return out;
  }
  const index = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    LIMITS,
    MAX_DEPTH,
    MAX_ENTRIES,
    contentNeeds,
    decodeText,
    findLoop,
    identify,
    inspectChallenge,
    inspectLanguage,
    inspectScript,
    jsonErrorAt,
    megabytes,
    messageKey,
    readContent,
    structureIssues,
    tooDeep,
    unmetNeeds
  }, Symbol.toStringTag, { value: "Module" }));
  exports2.compareVersions = compareVersions;
  exports2.dlc = index$1;
  exports2.files = index;
  exports2.mods = index$2;
  exports2.parseRange = parseRange;
  exports2.parseVersion = parseVersion;
  Object.defineProperty(exports2, Symbol.toStringTag, { value: "Module" });
}));
