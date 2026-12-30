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
  function readModMeta(data, item, { trusted = false } = {}) {
    const issues = [];
    const d = isObject(data) ? data : {};
    const m = isObject(item) ? item : {};
    const pick = (key) => d[key] ?? m[key];
    const id = text(pick("id"), 200).trim();
    if (!validModId(id)) return { meta: null, issues: [{ code: "bad-id" }] };
    if (!trusted && reservedModId(id))
      return { meta: null, issues: [{ code: "reserved-id", id }] };
    const gameVersion = pick("gameVersion");
    const range = gameVersion == null ? "" : gameVersion;
    const rangeOk = typeof range === "string" && !!parseRange(range);
    if (!rangeOk)
      issues.push({
        code: "bad-field",
        field: "gameVersion",
        value: shown(gameVersion)
      });
    const refs = (field) => readRefs(pick(field), field, issues).filter((r) => r.id !== id);
    return {
      meta: {
        id,
        name: text(pick("name") ?? m.title, 120).trim() || id,
        description: text(pick("description") ?? d.desc, 4e3),
        author: text(pick("author"), 120),
        version: text(pick("version"), 40).trim(),
        gameVersion: rangeOk ? range.trim() : "",
        dependencies: refs("dependencies"),
        conflicts: refs("conflicts"),
        loadAfter: refs("loadAfter").map((r) => r.id),
        requiresContent: refs("requiresContent").map((r) => r.id)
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
  function compareUse(use, installed) {
    return use.mods.flatMap((m) => {
      const now = installed.get(m.id);
      if (!now) return [{ ...m, kind: "missing" }];
      if (!now.active) return [{ ...m, kind: "inactive" }];
      return now.version === m.version ? [] : [{ ...m, kind: "version", current: now.version }];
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
  const index$1 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    collectMods,
    compareUse,
    issueVars,
    moveMod,
    noWorkshop,
    readModMeta,
    readUse,
    reservedModId,
    resolveMods,
    satisfies,
    sortByOrder,
    validModId,
    workshopSource,
    writeUse
  }, Symbol.toStringTag, { value: "Module" }));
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
  function steamOwnership(client, products) {
    return {
      platform: "steam",
      async read() {
        const owned = await Promise.all(
          Object.entries(products).map(
            async ([id, appId]) => await client.isDlcInstalled(appId) ? id : null
          )
        );
        return { status: "ok", owned: owned.filter((id) => id !== null) };
      }
    };
  }
  function stoveOwnership(client, products) {
    return {
      platform: "stove",
      async read() {
        if (!client.isOnline()) return { status: "offline" };
        const has = new Set(await client.ownedProducts());
        return {
          status: "ok",
          owned: Object.keys(products).filter((id) => has.has(products[id]))
        };
      }
    };
  }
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
  const OWNED = "hemicycleDlcOwned";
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
    const cached = load(OWNED);
    let known = cached?.platform === provider.platform;
    let owned = known ? strings(cached.owned) : [];
    let source = known ? "last-check" : "none";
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
        return await Promise.race([
          provider.read(),
          new Promise((resolve) => {
            timer = setTimeout(() => resolve({ status: "offline" }), timeoutMs);
          })
        ]);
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
        source = "store";
        save(OWNED, { platform: provider.platform, owned });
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
      /** DLC 목록 화면용. 지금은 등록된 DLC가 없다. */
      list: () => [...catalog.dlcs.values()].map((d) => ({
        ...d,
        owned: state().owned.has(d.id),
        off: off.has(d.id)
      })),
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
  const index = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    CURRENT,
    EXPANSIONS_PER_PACK,
    checkCatalog,
    contentAccess,
    createCatalog,
    createDlc,
    expandOwned,
    noStore,
    readUsedContent,
    requiredDlcs,
    steamOwnership,
    stoveOwnership,
    testOwnership
  }, Symbol.toStringTag, { value: "Module" }));
  exports2.compareVersions = compareVersions;
  exports2.dlc = index;
  exports2.mods = index$1;
  exports2.parseRange = parseRange;
  exports2.parseVersion = parseVersion;
  Object.defineProperty(exports2, Symbol.toStringTag, { value: "Module" });
}));
