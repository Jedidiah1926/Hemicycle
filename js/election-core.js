var HemiElection = (function(exports) {
  "use strict";
  function empty(weights) {
    return Object.fromEntries(weights.map(({ id }) => [id, 0]));
  }
  function largestRemainderAlloc(weights, total) {
    const result = empty(weights);
    const eligible = weights.filter((p) => p.w > 0);
    const sum2 = eligible.reduce((n, p) => n + p.w, 0);
    if (!sum2 || total <= 0) return result;
    let left = total;
    const order = eligible.map(({ id, w }) => {
      const quota = w / sum2 * total;
      result[id] = Math.floor(quota);
      left -= result[id];
      return { id, remainder: quota - result[id] };
    }).sort((a, b) => b.remainder - a.remainder);
    for (const { id } of order) {
      if (left <= 0) break;
      result[id]++;
      left--;
    }
    return result;
  }
  function computeListSeats(weights, districtWins, pool, total, compensationPct = 100) {
    const result = empty(weights);
    const eligible = weights.filter((p) => p.w > 0);
    if (!eligible.length || !Number.isSafeInteger(pool) || pool <= 0) return result;
    const parallel = largestRemainderAlloc(eligible, pool);
    const target = largestRemainderAlloc(eligible, total);
    const rate2 = Math.max(0, Math.min(100, compensationPct ?? 100)) / 100;
    let left = pool;
    const order = eligible.map(({ id }) => {
      const shortfall = Math.max(0, target[id] - (districtWins[id] ?? 0));
      const quota = parallel[id] + (shortfall - parallel[id]) * rate2;
      result[id] = Math.floor(quota);
      left -= result[id];
      return { id, remainder: quota - result[id] };
    });
    const step2 = left < 0 ? -1 : 1;
    order.sort((a, b) => step2 * (b.remainder - a.remainder));
    while (left !== 0) {
      for (const { id } of order) {
        if (!left) break;
        if (step2 < 0 && result[id] === 0) continue;
        result[id] += step2;
        left -= step2;
      }
    }
    return result;
  }
  function districtWinners(running, seats2, noise, random = Math.random, retain) {
    if (!Number.isSafeInteger(seats2) || seats2 <= 0 || !running.length) return [];
    const supported = running.filter((p) => p.w > 0);
    const pool = supported.length ? supported : running;
    const scored = pool.map(({ id, w }) => ({ id, w: Math.max(0, w + noise()) }));
    if (!scored.some((p) => p.w > 0)) {
      const winner = pool[Math.floor(random() * pool.length)].id;
      retain?.([]);
      return Array(seats2).fill(winner);
    }
    retain?.(scored);
    const counts = largestRemainderAlloc(scored, seats2);
    return scored.flatMap(({ id }) => Array(counts[id]).fill(id));
  }
  function countWins(results) {
    const wins = /* @__PURE__ */ Object.create(null);
    for (const { partyId } of results) wins[partyId] = (wins[partyId] ?? 0) + 1;
    return wins;
  }
  function districtBreakdown(results) {
    const map = /* @__PURE__ */ Object.create(null);
    for (const { key, partyId } of results) {
      const counts = map[key] ??= /* @__PURE__ */ Object.create(null);
      counts[partyId] = (counts[partyId] ?? 0) + 1;
    }
    return map;
  }
  function excludedParties(sys, weights, results) {
    const threshold = parseFloat(String(sys.threshold)) || 0;
    const exemption = parseInt(String(sys.thresholdSeats)) || 0;
    const total = weights.reduce((n, p) => n + Math.max(0, p.w), 0);
    const wins = countWins(results);
    return new Set(weights.filter((p) => p.w > 0 && p.w / total * 100 < threshold && !(exemption > 0 && wins[p.id] >= exemption)).map((p) => p.id));
  }
  function allocateLists(sys, weights, results, pool, total, regions) {
    const excluded2 = new Set([...excludedParties(sys, weights, results)].map(String));
    const allowed = (votes) => votes.map((p) => excluded2.has(String(p.id)) ? { ...p, w: 0 } : p);
    if (!regions.length) return computeListSeats(allowed(weights), countWins(results), pool, total, sys.compensationPct);
    const pools = largestRemainderAlloc(regions.map((r) => ({ id: r.id, w: r.keys.length })), pool);
    const seats2 = empty(weights);
    for (const region of regions) {
      const keys = new Set(region.keys);
      const wins = countWins(results.filter((d) => keys.has(d.key)));
      const size = pools[region.id];
      const local = computeListSeats(allowed(region.weights), wins, size, region.keys.length + size, sys.compensationPct);
      for (const [id, n] of Object.entries(local)) seats2[id] = (seats2[id] ?? 0) + n;
    }
    return seats2;
  }
  function percentages(weights, even) {
    const sum2 = weights.reduce((n, p) => n + p.w, 0);
    return weights.map(({ id, w }) => ({ partyId: id, pct: sum2 ? w / sum2 * 100 : even ? 100 / weights.length : 0 })).sort((a, b) => b.pct - a.pct);
  }
  function electionRounds(mode, candidates, electors, random = Math.random) {
    let round1, round2 = null;
    if (mode === "electoral") {
      const counts = new Map(candidates.map((p) => [p.id, 0]));
      let total = 0;
      for (const id of electors) if (counts.has(id)) {
        counts.set(id, counts.get(id) + 1);
        total++;
      }
      round1 = Array.from(counts, ([partyId, n]) => ({ partyId, electors: n, pct: total ? n / total * 100 : 0 })).sort((a, b) => b.electors - a.electors);
    } else {
      round1 = percentages(candidates.map(({ id, w, err }) => ({ id, w: Math.max(0, w + (random() * 2 - 1) * err) })), true);
      if (mode === "runoff" && round1.length > 1 && round1[0].pct < 50) {
        const finalists = new Map(round1.slice(0, 2).map((v) => [v.partyId, v.pct]));
        round2 = percentages(candidates.filter((c) => finalists.has(c.id)).map(({ id }) => ({ id, w: Math.max(0, finalists.get(id) + (random() * 20 - 10)) })), false);
      }
    }
    return { round1, round2, winnerPartyId: (round2 ?? round1)[0]?.partyId ?? null };
  }
  function listWeights(parties2, polls, effective, separate, random = Math.random) {
    const sample2 = (prob, err = 0) => Math.max(0, prob + (random() * 2 - 1) * err);
    const weights = parties2.map(({ id, runs }) => {
      const poll = effective[id] ?? { prob: 0 };
      const origProb = separate ? (Number(separate[id]) || 0) + (poll.prob - (polls[id]?.prob || 0)) : poll.prob;
      return { id, w: runs ? sample2(origProb, poll.err) : 0, origProb };
    });
    const swing = polls.__swing__ ?? { prob: 0 };
    const votes = sample2(swing.prob, swing.err);
    const ratio = random();
    const accepts = parties2.map((p) => p.runs && (!p.independent || swing.includeInd));
    const uniform = accepts.map((ok) => ok ? random() : 0);
    const affinity = weights.map((p, i) => {
      const factor2 = 0.5 + random();
      return accepts[i] ? p.w * factor2 : 0;
    });
    const sumA = uniform.reduce((a, b) => a + b, 0);
    const sumB = affinity.reduce((a, b) => a + b, 0);
    return weights.map((p, i) => {
      const a = sumA > 0 ? votes * ratio * (uniform[i] / sumA) : 0;
      const b = sumB > 0 ? votes * (1 - ratio) * (affinity[i] / sumB) : 0;
      return { ...p, w: p.w + (a + b) };
    });
  }
  function finalizeSeats(weights, districts, lists, budget, random = Math.random) {
    const wins = countWins(districts);
    const listSeatMap = { ...lists };
    const seatMap = weights.map(({ id, origProb }) => ({ id, origProb, n: (wins[id] || 0) + (lists[id] || 0) }));
    const dropped = /* @__PURE__ */ new Set();
    if (budget != null && seatMap.reduce((n, p) => n + p.n, 0) > budget) {
      const capped = largestRemainderAlloc(seatMap.map((p) => ({ id: p.id, w: p.n })), Math.max(0, budget));
      for (const p of seatMap) {
        p.n = capped[p.id];
        const count2 = wins[p.id] || 0;
        listSeatMap[p.id] = Math.max(0, p.n - count2);
        if (count2 <= p.n) continue;
        const mine = districts.flatMap((d, i) => d.partyId === p.id ? [i] : []);
        for (let i = mine.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1));
          [mine[i], mine[j]] = [mine[j], mine[i]];
        }
        for (const i of mine.slice(0, count2 - p.n)) dropped.add(i);
      }
    }
    return {
      seatMap,
      listSeatMap,
      districtResults: districts.filter((_, i) => !dropped.has(i)),
      droppedDistrictKeys: Array.from(dropped, (i) => districts[i].key)
    };
  }
  function applyChamberSeats(parties2, ch, results, reserved, split2) {
    const key = { house: "seatsHouse", senate: "seatsSenate", third: "seatsThird" }[ch];
    const totals = new Map(results.map((p) => [p.id, p.n]));
    let hadSplit = false, hadFactions = false;
    for (const p of parties2) {
      const previous = p[key] || 0;
      const factions = p.factions ?? [];
      p[key] = (totals.get(p.id) || 0) + (reserved[p.id] || 0);
      if (!factions.length) continue;
      if (p.factionElection === "split") {
        const seats2 = split2(p, ch, p[key], previous, factions.map((f) => f[key] || 0));
        for (const f of factions) f[key] = seats2[f.id] || 0;
        hadSplit = true;
      } else {
        for (const f of factions) f[key] = 0;
        hadFactions = true;
      }
    }
    return { hadSplit, hadFactions };
  }
  function recountMandates(record) {
    const data = record.review.returns;
    let altered = 0;
    const totals = /* @__PURE__ */ Object.create(null);
    let listChanges = 0;
    if (data) {
      const districts = [];
      for (const { key, votes, declared, tie } of data.districts) {
        const counts = votes.length ? largestRemainderAlloc(votes, declared.length) : { [tie]: declared.length };
        const remaining = { ...counts };
        for (const id of declared) {
          if (remaining[id] > 0) remaining[id]--;
          else altered++;
        }
        const ids = votes.length ? votes.map((p) => p.id) : [tie];
        for (const id of ids) for (let i = 0; i < counts[id]; i++) districts.push({ key, partyId: id });
      }
      const lists = allocateLists(data.sys, data.weights, districts, data.pool, data.total, data.groups);
      const wins = countWins(districts);
      const seats2 = data.weights.map(({ id }) => ({ id, w: (wins[id] || 0) + (lists[id] || 0) }));
      const budget = data.budget;
      const capped = budget !== null && seats2.reduce((n, p) => n + p.w, 0) > budget ? largestRemainderAlloc(seats2, Math.max(0, budget)) : null;
      for (const { id, w } of seats2) {
        totals[id] = capped?.[id] ?? w;
        listChanges += Math.abs(Math.max(0, totals[id] - (wins[id] || 0)) - (record.review.lists[id] || 0));
      }
    } else {
      Object.assign(totals, record.review.lists);
      for (const d of record.districtResults) {
        const winner = d.originalWinner ?? d.partyId;
        if (winner !== d.partyId) altered++;
        totals[winner] = (totals[winner] || 0) + 1;
      }
    }
    const changes = record.parties.map((p) => ({ id: p.id, seats: totals[p.id] || 0, delta: (totals[p.id] || 0) - p.seats }));
    return { changes, altered, fromVotes: !!data, listChanges, mismatch: altered > 0 || listChanges > 0 || changes.some((p) => p.delta !== 0) };
  }
  const chambers = ["house", "senate", "third"];
  function thresholdFor(bill, ch) {
    const c = bill?.chamberThresholds?.[ch];
    if (c?.numer && c.denom) return { threshold: c.numer / c.denom, numer: c.numer, denom: c.denom };
    return { threshold: bill?.threshold || 0.5, numer: bill?.numer, denom: bill?.denom };
  }
  function requiredSeats(total, threshold) {
    return threshold >= 1 ? total : Math.floor(total * threshold) + 1;
  }
  function status(b, active2, veto) {
    if (b.committeeStatus === "fail" && (b.tabledTo || "parliament") === "parliament") return "failed";
    if (active2.some((c) => b[`${c}Status`] === "fail" || c !== "house" && b[`${c}Status`] === "skip")) return "failed";
    if (!active2.every((c) => b[`${c}Status`] === "pass")) return "pending";
    if (veto !== "none" && !(b.isNoConfidence && veto === "pm")) {
      if (b.vetoStatus === "vetoed") return "vetoed";
      if (b.vetoStatus !== "signed") return "awaiting_veto";
    }
    return "passed";
  }
  function blocked(b, ch, active2) {
    const i = active2.indexOf(ch);
    if (i < 0) return "inactive";
    const prior = active2.slice(0, i).map((c) => b[`${c}Status`]);
    if (prior.includes("fail") || prior.includes("skip")) return "failed";
    if (prior.includes("pending")) return "waiting";
    const current = b[`${ch}Status`];
    return current && current !== "pending" ? "recorded" : null;
  }
  function vacant(d) {
    return d.partyId == null && d.partyName === "Vacant";
  }
  function tally$2(rows2, eligible, vote) {
    const counts = { yea: 0, nay: 0, abs: 0, total: 0 };
    rows2.forEach((d, i) => {
      if (!eligible(d)) return;
      counts.total++;
      const v = vote(d, i);
      if (v === "yea" || v === "nay" || v === "abs") counts[v]++;
    });
    return counts;
  }
  function chamberCount(seats2, votes, cast) {
    return tally$2(
      seats2,
      (d) => !vacant(d) && d.partyStatus !== "banned",
      (_, i) => !cast || cast.has(i) ? votes[i] : void 0
    );
  }
  function council(rows2, votes, threshold) {
    const counts = tally$2(rows2, (d) => !d.vacant, (d) => votes[d.voteKey]);
    const required2 = requiredSeats(counts.total, threshold);
    return { ...counts, required: required2, result: counts.yea >= required2 ? "pass" : "fail" };
  }
  function resolve(b, ch, active2, counts, at) {
    const error = blocked(b, ch, active2);
    if (error) throw Error(error);
    const rule = thresholdFor(b, ch);
    const required2 = requiredSeats(counts.total, rule.threshold);
    const result = counts.yea >= required2 ? "pass" : "fail";
    const vote = { ...counts, required: required2 };
    const patch = {};
    patch[`${ch}Status`] = result;
    patch[`${ch}Vote`] = vote;
    const skipped = result === "fail" ? active2.slice(active2.indexOf(ch) + 1) : [];
    for (const c of skipped) {
      patch[`${c}Status`] = "skip";
      patch[`${c}Vote`] = null;
    }
    return { patch, history: [
      { chamber: ch, result, date: b.voteDate || "", ...vote, ...rule, at },
      ...skipped.map((chamber) => ({ chamber, result: "skip", date: "", at }))
    ] };
  }
  function committeeTally(seats2) {
    return tally$2(seats2, () => true, (seat) => seat.v);
  }
  function committee(seats2, composition) {
    const { yea, nay, abs } = committeeTally(seats2);
    const stances = Object.fromEntries(composition.map((p) => {
      const t = committeeTally(seats2.filter((s) => String(s.pid) === String(p.id)));
      const options = ["yea", "nay", "abs"];
      return [p.id, options.reduce((a, k) => t[k] > t[a] ? k : a)];
    }));
    const total = composition.reduce((sum2, p) => sum2 + p.n, 0);
    const required2 = requiredSeats(total, 0.5);
    return { yea, nay, abs, total, required: required2, stances, result: yea >= required2 ? "pass" : "fail" };
  }
  function suggest(tags, committees) {
    const keys = tags.map((t) => t.trim());
    return committees.find((c) => c.tags?.some((t) => keys.includes(t))) ?? null;
  }
  function propose(draft, parent, councilMode, committees) {
    const selected = councilMode ? null : suggest(draft.tags, committees);
    return {
      ...draft,
      version: parent ? (parent.version || 1) + 1 : 1,
      parentBillId: parent?.id ?? null,
      isAmendment: !!parent,
      voteHistory: [],
      houseStatus: "pending",
      senateStatus: "pending",
      thirdStatus: "pending",
      houseVote: null,
      senateVote: null,
      thirdVote: null,
      tabledTo: councilMode ? "council" : "parliament",
      committeeId: selected?.id ?? null,
      committeeStatus: selected ? "pending" : null,
      committeeVote: null
    };
  }
  function reviewBlock(b, hasCommittee) {
    if (!hasCommittee || (b.tabledTo || "parliament") !== "parliament" || b.committeeStatus === "pass") return null;
    return b.committeeStatus === "fail" ? "failed" : "waiting";
  }
  const legislation = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    blocked,
    chamberCount,
    chambers,
    committee,
    committeeTally,
    council,
    propose,
    requiredSeats,
    resolve,
    reviewBlock,
    status,
    suggest,
    tally: tally$2,
    thresholdFor,
    vacant
  }, Symbol.toStringTag, { value: "Module" }));
  function restoreBills(current, legacy) {
    const source = Array.isArray(current) ? current : Array.isArray(legacy) ? legacy : [];
    return source.map((b) => ({
      tags: [],
      threshold: 0.5,
      numer: null,
      denom: null,
      thirdStatus: "pending",
      thirdVote: null,
      voteDate: "",
      version: 1,
      parentBillId: null,
      isAmendment: false,
      voteHistory: [],
      vetoStatus: "pending",
      tabledTo: "parliament",
      ...b
    }));
  }
  function validateSave(s) {
    const p = s?.parliament ?? s?.data;
    if (!p || !["parties", "ideologies", "coalitions"].every((k) => Array.isArray(p[k])))
      throw Error("Invalid parliament data");
    const c = s.simulationClock;
    if (c != null && (c.version !== 1 || !Number.isInteger(c.cursor) || c.cursor < 0 || c.cursor > 4294967295))
      throw Error("Invalid simulation cursor");
  }
  function createTimeline() {
    let cursor = null;
    let recording = false;
    let restoring = false;
    let pending = false;
    let epoch = 0;
    let size = 0;
    let sequence2 = 0;
    let events = [];
    const frames = [];
    let read;
    let write;
    function seed(value) {
      if (!Number.isInteger(value) || value < 0 || value > 4294967295)
        throw Error("Invalid seed");
      cursor = value;
    }
    function random() {
      if (cursor === null) return Math.random();
      cursor = cursor + 1831565813 >>> 0;
      let t = Math.imul(cursor ^ cursor >>> 15, 1 | cursor);
      t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
    function snapshot() {
      const s = read();
      if (cursor !== null) s.simulationClock = { version: 1, cursor };
      else delete s.simulationClock;
      return s;
    }
    function stop() {
      recording = false;
      pending = false;
      events = [];
      epoch++;
    }
    function applySave(s) {
      validateSave(s);
      if (restoring) throw Error("Nested restore");
      stop();
      restoring = true;
      const previous = cursor;
      try {
        const input = structuredClone(s);
        cursor = input.simulationClock?.cursor ?? null;
        write(input);
        cursor = s.simulationClock?.cursor ?? null;
      } catch (error) {
        cursor = previous;
        throw error;
      } finally {
        restoring = false;
      }
    }
    function capture(label = "change") {
      if (!recording || restoring) return;
      pending = false;
      const json = JSON.stringify(snapshot());
      frames.push({ index: sequence2++, label, events, json });
      events = [];
      size += json.length;
      while (frames.length > 1 && (frames.length > 64 || size > 16 * 1024 * 1024))
        size -= frames.shift().json.length;
    }
    function touch(event) {
      if (!recording || restoring) return;
      if (event !== void 0) events.push(structuredClone(event));
      if (pending) return;
      pending = true;
      const token = epoch;
      queueMicrotask(() => {
        if (token === epoch && pending) capture();
      });
    }
    return {
      random,
      seed,
      /** 지금 난수 위치 (시드가 없으면 null). 실행 취소 기준점이 낡았는지 확인할 때 씁니다. */
      get cursor() {
        return cursor;
      },
      /** 열린 게임에 시드가 없으면 새로 정합니다. 그 뒤의 게임 난수는 세이브에 남습니다. */
      ensureSeed() {
        if (cursor === null) cursor = Math.floor(Math.random() * 4294967296) >>> 0;
      },
      /** 화면 표시용 계산. 같은 난수를 읽되 게임의 난수 위치는 움직이지 않습니다. */
      peek(fn) {
        const before = cursor;
        try {
          return fn();
        } finally {
          cursor = before;
        }
      },
      stop() {
        if (pending) capture();
        stop();
      },
      snapshot,
      restore(s) {
        applySave(s);
        frames.length = 0;
        size = sequence2 = 0;
      },
      capture,
      touch,
      bind(get2, set) {
        read = get2;
        write = set;
      },
      start(value = cursor ?? Math.floor(Math.random() * 4294967296)) {
        if (!read || restoring) throw Error("Session not ready");
        seed(value);
        stop();
        frames.length = 0;
        size = sequence2 = 0;
        recording = true;
        capture("baseline");
      },
      list() {
        return frames.map(({ index: index2, label, events: events2 }) => ({
          index: index2,
          label,
          events: structuredClone(events2)
        }));
      },
      replay(index2) {
        const frame = frames.find((f) => f.index === index2);
        if (!frame) throw Error("Unknown checkpoint");
        const before = JSON.stringify(snapshot());
        try {
          applySave(JSON.parse(frame.json));
        } catch (error) {
          applySave(JSON.parse(before));
          throw error;
        }
      },
      clear() {
        stop();
        frames.length = 0;
        size = sequence2 = 0;
      },
      get recording() {
        return recording;
      }
    };
  }
  const seatKeys = { house: "seatsHouse", senate: "seatsSenate", third: "seatsThird" };
  function emptyRoster() {
    return { listMembers: { house: {}, senate: {}, third: {} }, districtMembers: { house: {}, senate: {}, third: {} }, independents: [] };
  }
  const same$4 = (a, b) => a != null && b != null && String(a) === String(b);
  const independent = (p) => same$4(p.ideologyId, 9999);
  function party$1(s, id) {
    const p = s.parties.find((p2) => same$4(p2.id, id));
    if (!p) throw Error("unknown-party");
    return p;
  }
  function lookup(s, r) {
    if (r.type !== "independent" && !chambers.includes(r.chamber)) throw Error("invalid-chamber");
    let m;
    if (r.type === "list") {
      const lists = s.listMembers[r.chamber];
      if (Object.hasOwn(lists, r.partyId)) m = lists[r.partyId].find((x) => same$4(x.id, r.memberId));
    } else if (r.type === "district") {
      const districts = s.districtMembers[r.chamber];
      if (Object.hasOwn(districts, r.key)) m = districts[r.key];
    } else if (r.type === "independent") m = s.independents.find((x) => same$4(x.id, r.memberId));
    if (!m) throw Error("unknown-member");
    if (m.vacant) throw Error("vacant");
    return m;
  }
  function decideRoster(s, c) {
    const m = lookup(s, c.ref);
    if (c.type === "member.change") {
      const { ref: ref22, field, value } = c;
      const id = value === null || typeof value === "string" || Number.isSafeInteger(value);
      const valid2 = (field === "name" || field === "photo") && typeof value === "string" || (ref22.type === "independent" ? field === "status" && (value === "active" || value === "banned") || field === "ideologyId" && id : field === "factionId" && id);
      if (!valid2) throw Error("invalid-member-field");
      return { type: "member.changed", ref: ref22, field, value };
    }
    const ref2 = c.ref;
    const source = ref2.type === "list" ? ref2.partyId : m.partyId;
    if (source == null) throw Error("missing-affiliation");
    const from = party$1(s, source);
    const key = seatKeys[ref2.chamber];
    const n = Number(from[key] ?? 0);
    if (!Number.isSafeInteger(n) || n < 1) throw Error("invalid-seats");
    if (c.type === "member.vacate") return { type: "member.vacated", ref: c.ref, from: from.id };
    const to = party$1(s, c.to);
    if (same$4(from.id, to.id)) throw Error("same-party");
    const flag = ref2.chamber === "house" ? "inHouse" : ref2.chamber === "senate" ? "inSenate" : "inThird";
    if (to.status === "dissolved" || to[flag] === false) throw Error("inactive-party");
    const next = Number(to[key] ?? 0) + 1;
    if (!Number.isSafeInteger(next) || next < 1) throw Error("invalid-seats");
    return { type: "member.transferred", ref: ref2, from: from.id, to: to.id };
  }
  function offices(s) {
    return [s.president, s.pm, s.pmNominee, s.collectiveChair, ...s.deputyPms ?? [], ...s.cabinetMembers ?? []].filter((p) => !!p);
  }
  function applyRoster(s, e) {
    const m = lookup(s, e.ref);
    if (e.type === "member.changed") {
      Object.assign(m, { [e.field]: e.value });
      return;
    }
    const ref2 = e.ref, ch = ref2.chamber, key = seatKeys[ch];
    const from = party$1(s, e.from);
    if (e.type === "member.vacated") {
      from[key] = Number(from[key]) - 1;
      m.vacant = true;
      return;
    }
    const to = party$1(s, e.to);
    if (ref2.type === "list") {
      const lists = s.listMembers[ch], source = lists[ref2.partyId];
      const listed = m;
      source.splice(source.indexOf(listed), 1);
      listed.factionId = null;
      if (independent(to)) {
        const seatIndex = s.independents.filter((x) => x.chamber === ch).length + 1;
        s.independents.push({ ...listed, chamber: ch, seatIndex, ideologyId: null, districtKey: null });
      } else {
        if (!Object.hasOwn(lists, to.id)) Object.defineProperty(lists, to.id, { value: [], writable: true, enumerable: true, configurable: true });
        lists[to.id].push(listed);
      }
      for (const post of offices(s)) {
        const link = post.linkedSeat;
        if (link?.type === "list" && link.chamber === ch && same$4(link.partyId, from.id) && same$4(link.memberId, ref2.memberId)) {
          post.linkedSeat = independent(to) ? { type: "independent", memberId: listed.id } : { ...ref2, partyId: to.id };
        }
      }
    } else {
      const district = m;
      district.partyId = to.id;
      district.factionId = null;
      const old = s.independents.find((x) => x.chamber === ch && x.districtKey === ref2.key);
      if (old) {
        district.name = old.name;
        district.photo = old.photo;
        s.independents.splice(s.independents.indexOf(old), 1);
      }
      if (independent(to)) {
        const id = "ind_district_" + ch + "_" + Array.from(ref2.key, (c) => c.codePointAt(0).toString(16)).join("_");
        s.independents.push({
          id,
          name: m.name,
          photo: m.photo,
          personId: m.personId,
          chamber: ch,
          seatIndex: 1e5,
          ideologyId: null,
          districtKey: ref2.key
        });
      }
    }
    from[key] = Number(from[key]) - 1;
    to[key] = Number(to[key] ?? 0) + 1;
  }
  function districtCount(s, ch, id) {
    return Object.values(s.districtMembers[ch] ?? {}).filter((m) => !m.vacant && same$4(m.partyId, id)).length;
  }
  function syncLists(s, active2, stamp) {
    for (const ch of chambers) {
      if (!active2.includes(ch)) {
        s.listMembers[ch] = {};
        continue;
      }
      const lists = s.listMembers[ch] ??= {};
      const counts = /* @__PURE__ */ new Map();
      for (const m of Object.values(s.districtMembers[ch] ?? {})) {
        if (m.vacant || m.partyId == null) continue;
        const id = String(m.partyId);
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      for (const p of s.parties) {
        if (independent(p)) continue;
        const n = Math.max(0, Number(p[seatKeys[ch]] ?? 0) - (counts.get(String(p.id)) ?? 0));
        if (!Number.isSafeInteger(n)) throw Error("invalid-seats");
        const list2 = Object.hasOwn(lists, p.id) ? lists[p.id] : [];
        if (list2.length > n) list2.length = n;
        while (list2.length < n) list2.push({ id: "lm_" + ch + "_" + p.id + "_" + stamp + "_" + list2.length, name: "", factionId: null, vacant: false, photo: "" });
        if (!Object.hasOwn(lists, p.id)) Object.defineProperty(lists, p.id, { value: list2, writable: true, enumerable: true, configurable: true });
      }
      for (const id of Object.keys(lists)) if (!s.parties.some((p) => same$4(p.id, id))) delete lists[id];
    }
  }
  function newIndependent(chamber, seatIndex, stamp, districtKey) {
    return { id: "ind_" + chamber + "_" + stamp + "_" + seatIndex, chamber, seatIndex, name: "", photo: "", ideologyId: null, districtKey };
  }
  function ensureIndependent(s, ch, key, stamp) {
    const seats2 = s.independents.filter((x) => x.chamber === ch);
    const linked = seats2.find((x) => x.districtKey === key);
    if (linked) return linked;
    const spare = seats2.find((x) => !x.districtKey);
    if (spare) {
      spare.districtKey = key;
      return spare;
    }
    const index2 = seats2.reduce((max, x) => Math.max(max, x.seatIndex || 0), 0) + 1;
    const member = newIndependent(ch, index2, stamp, key);
    s.independents.push(member);
    return member;
  }
  function linkIndependents(s, active2, id, order, stamp) {
    for (const ch of active2) {
      const districts = s.districtMembers[ch] ?? {};
      const keys = new Set(Object.keys(districts).filter((k) => !districts[k].vacant && same$4(districts[k].partyId, id)));
      for (const m of s.independents) {
        if (m.chamber !== ch || !m.districtKey || keys.has(m.districtKey)) continue;
        const seat = districts[m.districtKey];
        if (seat && !seat.name && m.name) seat.name = m.name;
        m.districtKey = null;
      }
      for (const key of keys) {
        const m = ensureIndependent(s, ch, key, stamp);
        if (!m.name && districts[key].name) m.name = districts[key].name;
        if (!m.photo && districts[key].photo) m.photo = districts[key].photo;
        m.seatIndex = 1e5 + Math.max(0, (order[ch] ?? []).indexOf(key));
      }
    }
  }
  function syncIndependents(s, active2, stamp) {
    const group = s.parties.find(independent);
    if (!group) {
      s.independents = [];
      return;
    }
    for (const ch of active2) {
      const total = Number(group[seatKeys[ch]] ?? 0);
      if (!Number.isSafeInteger(total) || total < 0) throw Error("invalid-seats");
      const seats2 = s.independents.filter((x) => x.chamber === ch).sort((a, b) => a.seatIndex - b.seatIndex);
      for (let i = seats2.length + 1; i <= total; i++) s.independents.push(newIndependent(ch, i, stamp, null));
      if (seats2.length > total) {
        seats2.sort((a, b) => Number(!!a.districtKey) - Number(!!b.districtKey));
        const removed = new Set(seats2.slice(0, seats2.length - total));
        s.independents = s.independents.filter((x) => !removed.has(x));
      }
      s.independents.filter((x) => x.chamber === ch).sort((a, b) => a.seatIndex - b.seatIndex).forEach((x, i) => {
        x.seatIndex = i + 1;
      });
    }
    s.independents = s.independents.filter((x) => active2.includes(x.chamber));
  }
  function removeParty(s, id) {
    const target = party$1(s, id);
    s.parties.splice(s.parties.indexOf(target), 1);
    const keep = (x) => !same$4(x, id) && !String(x).startsWith(id + "__");
    const drop = (obj) => {
      if (obj) delete obj[id];
    };
    for (const c of s.coalitions ?? []) {
      c.members = (c.members ?? []).filter(keep);
      if (c.leadPartyId != null && !keep(c.leadPartyId)) c.leadPartyId = null;
      if (c.externalSupporters) c.externalSupporters = c.externalSupporters.filter(keep);
    }
    for (const ch of chambers) {
      drop(s.listMembers[ch]);
      for (const m of Object.values(s.districtMembers[ch] ?? {})) {
        if (same$4(m.partyId, id)) {
          m.partyId = null;
          m.factionId = null;
          m.vacant = true;
        }
      }
      drop(s.elecStore?.[ch]);
      drop(s.elecListVote?.[ch]);
      for (const table of [s.districtSeatResults, s.regionVoteStore, s.regionTendency])
        Object.values(table?.[ch] ?? {}).forEach(drop);
    }
    drop(s.tendencyData);
    for (const byCh of Object.values(s.districtSvgTendency ?? {})) Object.values(byCh ?? {}).forEach(drop);
    for (const post of offices(s)) {
      if (same$4(post.partyId, id)) post.partyId = null;
      if (post.linkedSeat?.type === "list" && same$4(post.linkedSeat.partyId, id)) post.linkedSeat = null;
    }
    drop(s.presElectionCandidateOverrides);
    if (s.candidateUnions) {
      for (const u of s.candidateUnions) u.partyIds = (u.partyIds ?? []).filter(keep);
      s.candidateUnions = s.candidateUnions.filter((u) => u.partyIds.length >= 2);
    }
    for (const r of [...Object.values(s.elecLastResults ?? {}), s.elecLastResult]) {
      if (!r || r.applied) continue;
      if (r.seatMap) r.seatMap = r.seatMap.filter((x) => keep(x.id));
      if (r.weighted) r.weighted = r.weighted.filter((x) => keep(x.id));
      if (r.districtResults) r.districtResults = r.districtResults.filter((x) => keep(x.partyId));
    }
  }
  const roster = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    applyRoster,
    decideRoster,
    districtCount,
    emptyRoster,
    ensureIndependent,
    linkIndependents,
    lookup,
    offices,
    removeParty,
    syncIndependents,
    syncLists
  }, Symbol.toStringTag, { value: "Module" }));
  const seats = { house: "seatsHouse", senate: "seatsSenate", third: "seatsThird" };
  const active = { house: "inHouse", senate: "inSenate", third: "inThird" };
  const same$3 = (a, b) => String(a) === String(b);
  const valid$1 = (v) => Number.isFinite(v) && v >= 0 && v <= 100;
  const r1$3 = (n) => Math.round(n * 10) / 10;
  function get(s, id) {
    const party2 = s.parties.find((p) => same$3(p.id, id)), record = s.partyPolitics?.parties[id];
    if (!party2 || !record) throw Error("unknown-party-record");
    return { party: party2, record };
  }
  function ref(p, m) {
    return m.kind === "list" ? { type: "list", chamber: m.ch, partyId: p.id, memberId: m.id } : { type: "district", chamber: m.ch, key: String(m.id) };
  }
  function decideAction(s, c) {
    const { party: p, record: x } = get(s, c.party), a = c.action;
    switch (a.kind) {
      case "discipline": {
        const d = x.dissents.find((d2) => same$3(d2.id, a.id));
        const allowed = d?.status === "pending" ? ["warn", "none", "suspend", "expel"] : d?.status === "warn" ? ["suspend", "expel"] : d?.status === "expel" ? ["back"] : [];
        if (a.what === "back" && d && !readmission(s, p, d)) throw Error("member-gone");
        if (!allowed.includes(a.what)) throw Error("invalid-sanction");
        break;
      }
      case "term":
      case "appoint":
        if (a.post !== "leader" && !chambers.some((ch) => a.post === "floor:" + ch)) throw Error("invalid-post");
        break;
      case "depart":
        if (!valid$1(a.share)) throw Error("invalid-share");
        break;
      case "split": {
        const target = a.found ?? s.parties.find((p2) => same$3(p2.id, a.to));
        if (!target || !same$3(target.id, a.to) || a.found && s.parties.some((p2) => same$3(p2.id, a.to))) throw Error("invalid-target");
        if (target === p || target.status === "dissolved" || !valid$1(a.mshare) || !valid$1(a.fshare)) throw Error("invalid-split");
        const seen = /* @__PURE__ */ new Set(), counts = { house: 0, senate: 0, third: 0 };
        for (const m of a.picks) {
          const member = lookup(s, ref(p, m));
          if (seen.has(member) || ++counts[m.ch] > Number(p[seats[m.ch]] || 0)) throw Error("invalid-split-seats");
          if (m.kind === "district" && !same$3(s.districtMembers[m.ch][m.id].partyId ?? "", p.id)) throw Error("wrong-party");
          seen.add(member);
        }
        break;
      }
      case "cleanup":
        break;
      default:
        throw Error("unknown-politics-action");
    }
    return { type: "politics.changed", party: p.id, action: a };
  }
  function expire(dissents, today) {
    for (const d of dissents) if (d.status === "suspend" && d.until && d.until <= today) d.status = "ended";
  }
  function discipline(x, a) {
    const d = x.dissents.find((d2) => same$3(d2.id, a.id));
    if (a.what === "expel") d.memberId = a.memberId;
    d.status = a.what;
    if (a.what === "suspend") d.until = a.until ?? null;
    const delta = { warn: 0.2, none: 0, suspend: 0.5, expel: 1, back: -0.5 }[a.what];
    x.cohesion = r1$3(Math.min(100, Math.max(0, x.cohesion + delta)));
    if (d.fid && (a.what === "suspend" || a.what === "expel")) {
      const key = "|" + d.fid;
      x.tension[key] = Math.round(Math.min(100, (x.tension[key] ?? 15) + (a.what === "expel" ? 8 : 3)));
    }
  }
  function split(s, p, x, a) {
    if (a.found) s.parties.splice(s.parties.indexOf(p) + 1, 0, a.found);
    s.partyPolitics.parties[a.to] ??= a.destination;
    const { party: to, record: y } = get(s, a.to);
    if (a.found) Object.assign(y, { members: 0, funds: 0, cohesion: 80, org: Math.round(x.org * 0.6), dues: x.dues, payRate: x.payRate });
    const members = Math.round(x.members * a.mshare / 100);
    const funds = x.funds > 0 ? Math.round(x.funds * a.fshare / 100) : 0;
    x.members -= members;
    y.members += members;
    x.funds -= funds;
    y.funds += funds;
    const moved = /* @__PURE__ */ new Map();
    for (const m of a.picks) {
      const key = seats[m.ch], link = ref(p, m), member = lookup(s, link);
      const old = p.factions?.find((f) => same$3(f.id, m.eff));
      let next = moved.get(m.eff);
      if (a.keep && old && m.eff && !next) {
        next = {
          ...old,
          id: a.factionIds[m.eff] ?? old.id,
          ideologyId: old.ideologyId || p.ideologyId,
          seatsHouse: 0,
          seatsSenate: 0,
          seatsThird: 0
        };
        moved.set(m.eff, next);
        (to.factions ??= []).push(next);
      }
      if (old) old[key] = Math.max(0, (old[key] || 0) - 1);
      if (next) next[key] = (next[key] || 0) + 1;
      to[active[m.ch]] = true;
      for (const post of offices(s)) {
        const r = post.linkedSeat;
        if (r?.type === "list" && link.type === "list" && r.chamber === m.ch && same$3(r.partyId, p.id) && same$3(r.memberId, m.id)) post.partyId = to.id;
        if (r?.type === "district" && link.type === "district" && r.chamber === m.ch && r.key === link.key) post.partyId = to.id;
      }
      applyRoster(s, { type: "member.transferred", ref: link, from: p.id, to: to.id });
      member.factionId = next?.id ?? null;
    }
    if (a.found && a.joinCoalition) {
      for (const c of s.coalitions)
        if (c.members.some((id) => same$3(id, p.id)) && !c.members.some((id) => same$3(id, to.id))) c.members.push(to.id);
    }
  }
  function applyAction(s, e) {
    const { party: p, record: x } = get(s, e.party), a = e.action;
    switch (a.kind) {
      case "discipline":
        if (a.what === "back") restoreMember(s, p, x.dissents.find((d) => same$3(d.id, a.id)));
        discipline(x, a);
        break;
      case "term": {
        const leader = a.post === "leader", terms = leader ? x.leader.terms : x.floor.terms;
        const key = leader ? "leader" : a.post.slice(6);
        if (a.term) terms[key] = a.term;
        else delete terms[key];
        break;
      }
      case "appoint":
        if (a.post === "leader") Object.assign(p, { leaderName: a.name, leaderPhoto: a.photo, leaderPersonId: null });
        else if (a.post === "floor:house") Object.assign(p, { floorLeaderName: a.name, floorLeaderPhoto: a.photo, floorLeaderPersonId: null });
        else {
          const row = (p.floorLeaders ??= {})[a.post.slice(6)] ??= { name: "", photo: "" };
          Object.assign(row, { name: a.name, photo: a.photo, personId: null });
        }
        break;
      case "depart":
        x.members = Math.round(x.members * (1 - a.share / 100));
        break;
      case "split":
        split(s, p, x, a);
        break;
      case "cleanup": {
        const gone = new Set((p.factions ?? []).filter((f) => a.fids.includes(String(f.id)) && chambers.every((ch) => !Number(f[seats[ch]]))).map((f) => String(f.id)));
        p.factions = (p.factions ?? []).filter((f) => !gone.has(String(f.id)));
        const keys = new Set([...gone].map((id) => p.id + "__" + id));
        for (const c of s.coalitions) {
          c.members = c.members.filter((id) => !keys.has(String(id)));
          if (c.externalSupporters) c.externalSupporters = c.externalSupporters.filter((id) => !keys.has(String(id)));
        }
        x.posts = x.posts.filter((q) => !gone.has(q.fid));
        for (const id of gone) {
          delete x.shares.m[id];
          delete x.shares.d[id];
        }
        for (const k of Object.keys(x.tension)) if (k.split("|").some((id) => gone.has(id))) delete x.tension[k];
        x.cohesion = r1$3(Math.min(100, x.cohesion + 3));
        break;
      }
    }
  }
  function moveSupport(s, from, to, ratio) {
    function shift2(row) {
      if (!row || !Object.hasOwn(row, from)) return;
      const source = row[from], dest = row[to];
      const v = Number(typeof source === "object" ? source.prob : source) || 0;
      const base = Number(typeof dest === "object" ? dest.prob : dest) || 0;
      if (typeof source === "object") {
        row[to] = { ...typeof dest === "object" ? dest : source, prob: r1$3(base + v * ratio) };
        row[from] = { ...source, prob: r1$3(v - v * ratio) };
      } else {
        row[to] = r1$3(Math.min(100, base + v * ratio));
        row[from] = r1$3(Math.min(100, v - v * ratio));
      }
    }
    for (const ch of chambers) {
      shift2(s.prob?.[ch]);
      Object.values(s.regionVoteStore?.[ch] ?? {}).forEach(shift2);
      Object.values(s.regionTendency?.[ch] ?? {}).forEach(shift2);
    }
    for (const byCh of Object.values(s.svgTendency ?? {})) Object.values(byCh).forEach(shift2);
    const td = s.tendencyData;
    if (!td?.[from]) return;
    const target = td[to] ??= {};
    for (const [key, value] of Object.entries(td[from])) {
      const v = Number(value) || 0;
      target[key] = r1$3(Math.min(100, (Number(target[key]) || 0) + v * ratio));
      td[from][key] = r1$3(v - v * ratio);
    }
  }
  function readmission(s, p, d) {
    const ind = s.parties.find((q) => String(q.ideologyId) === "9999");
    if (!ind || !ind[seats[d.ch]] || p.status === "dissolved") return null;
    const prefix = d.ch + "/d:";
    if (d.mkey?.startsWith(prefix)) {
      const key = d.mkey.slice(prefix.length), m = s.districtMembers[d.ch][key];
      if (m && !m.vacant && m.partyId != null && same$3(m.partyId, ind.id) && (m.name || "") === d.name)
        return { ind, kind: "district", key, member: m };
      return null;
    }
    const choices = s.independents.filter((m) => m.chamber === d.ch && !m.districtKey && (d.memberId != null ? same$3(m.id, d.memberId) : !!d.name && m.name === d.name));
    const member = choices[0];
    if (choices.length !== 1 || s.listMembers[d.ch][p.id]?.some((m) => same$3(m.id, member.id))) return null;
    return { ind, kind: "list", member };
  }
  function restoreMember(s, p, d) {
    const target = readmission(s, p, d);
    const ch = d.ch, key = seats[ch], ind = target.ind;
    const faction = p.factions?.find((f) => String(f.id) === d.fid);
    p[active[ch]] = true;
    if (target.kind === "district") {
      applyRoster(s, { type: "member.transferred", from: ind.id, to: p.id, ref: { type: "district", key: target.key, chamber: ch } });
      target.member.factionId = faction?.id ?? null;
    } else {
      const m = target.member;
      s.independents.splice(s.independents.indexOf(m), 1);
      ind[key] = Number(ind[key]) - 1;
      p[key] = Number(p[key] || 0) + 1;
      const list2 = s.listMembers[ch][p.id] ??= [];
      list2.push({ id: m.id, name: m.name, photo: m.photo, personId: m.personId, factionId: faction?.id ?? null });
      for (const post of offices(s)) {
        const link = post.linkedSeat;
        if (link?.type === "independent" && same$3(link.memberId, m.id)) {
          post.linkedSeat = { type: "list", chamber: ch, partyId: p.id, memberId: m.id };
          post.partyId = p.id;
        }
      }
    }
    if (faction) faction[key] = (faction[key] || 0) + 1;
  }
  const partyActions = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    applyAction,
    decideAction,
    expire,
    moveSupport,
    readmission
  }, Symbol.toStringTag, { value: "Module" }));
  const power$1 = () => ({ holder: "none", active: false });
  function initialPowers() {
    return {
      stateOfEmergency: power$1(),
      martialLaw: { ...power$1(), suspendParliament: false },
      dissolution: { ...power$1(), scope: "all" },
      dissolutionHouse: power$1(),
      dissolutionSenate: power$1()
    };
  }
  function scope(p, active2) {
    const ch = p.dissolution.scope;
    return ch && ch !== "all" && active2.length > 1 && active2.includes(ch) ? ch : "all";
  }
  function suspended(p) {
    return p.martialLaw.active && p.martialLaw.suspendParliament;
  }
  function splitBlocked(p, enabled) {
    return enabled ? p.dissolution.active : p.dissolutionHouse.active || p.dissolutionSenate.active;
  }
  function resetSplit(s) {
    s.splitDissolutionHolders = false;
    s.emergencyPowers.dissolutionHouse = power$1();
    s.emergencyPowers.dissolutionSenate = power$1();
  }
  function decideEmergency(s, a) {
    const p = s.emergencyPowers;
    if ("key" in a && !Object.hasOwn(p, a.key)) throw Error("unknown-power");
    switch (a.kind) {
      case "holder":
        if (!["none", "president", "pm", "cabinet"].includes(a.holder)) throw Error("invalid-holder");
        break;
      case "scope":
        if (p.dissolution.active || a.scope !== "all" && !chambers.includes(a.scope)) throw Error("invalid-scope");
        break;
      case "split":
        if (splitBlocked(p, a.enabled)) throw Error("dissolution-active");
        break;
      case "suspend":
        break;
      case "activate": {
        const current = p[a.key];
        if (current.holder === "none" || current.active === a.active) throw Error("inactive-authority");
        if (a.key.startsWith("dissolution") && !a.active) throw Error("election-required");
        if (!a.chambers.length || a.chambers.some((ch) => !chambers.includes(ch))) throw Error("invalid-chamber");
        break;
      }
      default:
        throw Error("unknown-emergency-action");
    }
    return { type: "emergency.changed", action: a };
  }
  function clearChamber(s, ch) {
    const field = { house: "seatsHouse", senate: "seatsSenate", third: "seatsThird" }[ch];
    for (const member of Object.values(s.districtMembers[ch] || {})) if (member) member.vacant = true;
    s.listMembers[ch] = {};
    s.independents = s.independents.filter((m) => m.chamber !== ch || !!m.districtKey);
    for (const party2 of s.parties) party2[field] = 0;
  }
  function applyEmergency(s, a) {
    const p = s.emergencyPowers;
    switch (a.kind) {
      case "holder":
        p[a.key].holder = a.holder;
        break;
      case "scope":
        p.dissolution.scope = a.scope;
        break;
      case "suspend":
        p.martialLaw.suspendParliament = a.enabled;
        break;
      case "split":
        s.splitDissolutionHolders = a.enabled;
        if (a.enabled) p.dissolution.holder = "none";
        p.dissolutionSenate.holder = a.enabled ? "president" : "none";
        p.dissolutionHouse.holder = a.enabled ? "pm" : "none";
        break;
      case "activate": {
        p[a.key].active = a.active;
        if (a.key === "dissolution") {
          const target = scope(p, a.chambers);
          for (const ch of a.chambers) if (target === "all" || target === ch) clearChamber(s, ch);
        } else if (a.key === "dissolutionHouse") clearChamber(s, "house");
        else if (a.key === "dissolutionSenate") clearChamber(s, "senate");
      }
    }
  }
  function release$2(p, active2, pending) {
    const target = scope(p, active2);
    const wasDissolved = p.dissolution.active && (target === "all" ? pending.length > 0 : pending.includes(target));
    const releasedSenate = p.dissolutionSenate.active && pending.includes("senate");
    const releasedHouse = p.dissolutionHouse.active && pending.includes("house");
    if (wasDissolved) p.dissolution.active = false;
    if (releasedSenate) p.dissolutionSenate.active = false;
    if (releasedHouse) p.dissolutionHouse.active = false;
    return { wasDissolved, releasedSenate, releasedHouse };
  }
  function lift(p, b) {
    if (!b.isMartialLawLift || b.martialLawLiftApplied) return false;
    b.martialLawLiftApplied = true;
    p.martialLaw.active = false;
    return true;
  }
  const emergency = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    applyEmergency,
    clearChamber,
    decideEmergency,
    initialPowers,
    lift,
    release: release$2,
    resetSplit,
    scope,
    splitBlocked,
    suspended
  }, Symbol.toStringTag, { value: "Module" }));
  const same$2 = (a, b) => a != null && b != null && String(a) === String(b);
  function coalition(s, id) {
    const c = s.coalitions.find((c2) => same$2(c2.id, id));
    if (!c) throw Error("unknown-coalition");
    return c;
  }
  const party = (s, id) => s.parties.find((p) => same$2(p.id, id));
  function decideCoalition(s, a) {
    switch (a.kind) {
      case "vacateMinisters":
        if (!party(s, a.party)) throw Error("unknown-party");
        break;
      case "settle":
        if (a.posts?.some((post) => !a.ids.some((id) => same$2(id, post.pid)))) throw Error("unknown-partner");
        if (!a.ids.some((id) => same$2(id, a.lead)) || a.ids.some((id) => !party(s, id)) || new Set(a.ids.map(String)).size !== a.ids.length || a.ids.length < 2) throw Error("invalid-agreement");
        break;
      case "add":
        if (s.coalitions.some((c) => same$2(c.id, a.id))) throw Error("duplicate-coalition");
        break;
      case "move": {
        const target = s.coalitions.indexOf(coalition(s, a.id)) + a.delta;
        if (Math.abs(a.delta) !== 1 || !s.coalitions[target]) throw Error("invalid-move");
        break;
      }
      case "lead": {
        const c = coalition(s, a.id);
        if (a.party != null && (!party(s, a.party) || !c.members.some((id) => same$2(id, a.party)))) throw Error("not-member");
        break;
      }
      case "edit":
        if (!["name", "color", "externalSupportLabel"].includes(a.field) || typeof a.value !== "string") throw Error("invalid-field");
        coalition(s, a.id);
        break;
      case "assign":
      case "detach":
        if (a.role !== "member" && a.role !== "external") throw Error("invalid-role");
        if (a.id != null) coalition(s, a.id);
        break;
      case "remove":
        coalition(s, a.id);
        break;
      case "rule":
        if (a.target === "coalition") coalition(s, a.id);
        else if (a.target !== "party" || !party(s, a.id)) throw Error("unknown-party");
        break;
      case "clear":
        break;
      default:
        throw Error("unknown-coalition-action");
    }
    return { type: "coalition.changed", action: a };
  }
  function detach(c, id, role) {
    if (role !== "external") {
      c.members = c.members.filter((x) => !same$2(x, id));
      if (same$2(c.leadPartyId, id)) c.leadPartyId = null;
    }
    if (role !== "member" && c.externalSupporters) c.externalSupporters = c.externalSupporters.filter((x) => !same$2(x, id));
  }
  function applyCoalition(s, a) {
    switch (a.kind) {
      case "vacateMinisters":
        for (const post of s.cabinetMembers ?? []) if (same$2(post.partyId, a.party)) {
          Object.assign(post, { partyId: null, name: "", photo: "", linkedSeat: null });
          delete post.personId;
        }
        break;
      case "settle":
        settle(s, a);
        break;
      case "add":
        s.coalitions.push({
          id: a.id,
          name: a.name,
          color: "#ffffff",
          members: [],
          isRuling: false,
          leadPartyId: null,
          externalSupporters: [],
          externalSupportLabel: a.label
        });
        break;
      case "remove": {
        const c = coalition(s, a.id);
        if (c.isRuling) for (const id of c.members) {
          const p = party(s, id);
          if (p) p.isRuling = false;
        }
        s.coalitions.splice(s.coalitions.indexOf(c), 1);
        break;
      }
      case "move": {
        const c = coalition(s, a.id), i = s.coalitions.indexOf(c);
        s.coalitions.splice(i, 1);
        s.coalitions.splice(i + a.delta, 0, c);
        break;
      }
      case "edit":
        coalition(s, a.id)[a.field] = a.value;
        break;
      case "lead":
        coalition(s, a.id).leadPartyId = a.party == null ? null : party(s, a.party).id;
        break;
      case "detach": {
        const c = coalition(s, a.id), p = party(s, a.member);
        if (c.isRuling && a.role === "member" && p && c.members.some((x) => same$2(x, p.id))) p.isRuling = false;
        detach(c, a.member, a.role);
        break;
      }
      case "assign": {
        const p = party(s, a.member), id = p?.id ?? a.member;
        const c = a.id == null ? null : coalition(s, a.id);
        const lead = same$2(c?.leadPartyId, id);
        if (p) p.isRuling = false;
        for (const group of s.coalitions) detach(group, id);
        if (c) {
          if (a.role === "external") (c.externalSupporters ??= []).push(id);
          else {
            c.members.push(id);
            if (lead) c.leadPartyId = id;
          }
        }
        break;
      }
      case "rule":
      case "clear":
        for (const c of s.coalitions) c.isRuling = a.kind === "rule" && a.target === "coalition" && same$2(c.id, a.id);
        for (const p of s.parties) p.isRuling = a.kind === "rule" && a.target === "party" && same$2(p.id, a.id);
        if (a.kind === "rule" && a.target === "party") for (const c of s.coalitions) detach(c, a.id);
        break;
    }
  }
  const owns = (key, pid) => same$2(key, pid) || String(key).startsWith(String(pid) + "__");
  function settlementTarget(s, a) {
    return s.coalitions.find((c) => c.members.some((x) => owns(x, a.lead)) && c.members.every((x) => a.ids.some((id) => owns(x, id))))?.id ?? a.id;
  }
  function settle(s, a) {
    let c = s.coalitions.find((x) => same$2(x.id, a.id));
    const lead = party(s, a.lead);
    if (!c) {
      c = {
        id: a.id,
        name: a.name,
        color: lead.color || "#888888",
        members: [],
        isRuling: false,
        externalSupporters: [],
        externalSupportLabel: a.label
      };
      s.coalitions.push(c);
    }
    for (const id of a.ids) {
      const p = party(s, id);
      if (a.confidence && !same$2(id, a.lead)) {
        applyCoalition(s, { kind: "assign", id: c.id, member: p.id, role: "external" });
        continue;
      }
      const keys = new Set(s.coalitions.flatMap((group) => group.members.filter((x) => owns(x, id))));
      if (!keys.size) keys.add(p.id);
      for (const group of s.coalitions) detach(group, p.id);
      p.isRuling = false;
      for (const member of keys) applyCoalition(s, { kind: "assign", id: c.id, member, role: "member" });
    }
    for (const appointment of a.posts ?? []) {
      const p = party(s, appointment.pid);
      const pm = appointment.id === "pm";
      const ministers = s.cabinetMembers ??= [];
      let post = pm ? s.pm ??= {} : ministers.find((m) => (m.position || "").trim() === appointment.title.trim());
      if (!post) {
        post = { id: appointment.id, position: appointment.title };
        ministers.push(post);
      }
      if (!same$2(post.partyId, p.id) || appointment.name && post.name !== appointment.name) {
        post.linkedSeat = null;
        delete post.personId;
        post.partyId = p.id;
        post.name = appointment.name || (pm ? p.leaderName : "") || "";
        if (!pm) post.photo = "";
      }
    }
    c.leadPartyId = lead.id;
    if (a.rule) applyCoalition(s, { kind: "rule", target: "coalition", id: c.id });
  }
  const coalitions = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    applyCoalition,
    decideCoalition,
    settlementTarget
  }, Symbol.toStringTag, { value: "Module" }));
  function decideElection(s, c) {
    if (c.office !== "president" && c.office !== "pm") throw Error("invalid-office");
    if (c.type === "election.finish") {
      const r = c.result;
      let expected = (r.round2 ?? r.round1)[0]?.partyId;
      if (r.contingent?.how === "parliament") {
        const picks = r.contingent.top3;
        const total = r.round1.reduce((n, row) => n + (row.electors ?? 0), 0);
        if (r.mode !== "electoral" || r.round2 || !picks.length || picks.length !== Math.min(3, r.round1.length) || (r.round1[0]?.electors ?? 0) > total / 2 || picks.some((p, i) => p.partyId !== r.round1[i].partyId || !Number.isSafeInteger(p.seats) || p.seats < 0)) throw Error("invalid-contingent");
        expected = picks.reduce((a, b) => b.seats > a.seats ? b : a).partyId;
      }
      if (r.winnerPartyId == null || expected !== r.winnerPartyId) throw Error("invalid-winner");
      return { type: "election.finished", office: c.office, result: r };
    }
    const result = c.office === "pm" ? s.pmElectionLastResult : s.presElectionLastResult;
    if (!result || result.winnerPartyId == null || !s.parties.some((p) => p.id === result.winnerPartyId)) throw Error("unknown-winner");
    if (result.perception?.voided) throw Error("void-election");
    if (s.presElectionRecords?.some((r) => r.id === c.id)) throw Error("duplicate-record");
    const { mode, chamber, title, year, gameDate, winnerPartyId } = result;
    return { type: "election.applied", photo: c.photo, record: {
      office: c.office,
      id: c.id,
      date: c.date,
      ...result.perception ? { perception: result.perception } : {},
      mode,
      chamber,
      title,
      year,
      gameDate: gameDate || "",
      winnerPartyId,
      winnerName: c.name
    } };
  }
  function applyElection(s, e) {
    if (e.type === "election.finished") {
      if (e.office === "pm") s.pmElectionLastResult = e.result;
      else s.presElectionLastResult = e.result;
      return;
    }
    const r = e.record;
    Object.assign(s[r.office] ??= {}, { linkedSeat: null, partyId: r.winnerPartyId, name: r.winnerName, photo: e.photo });
    (s.presElectionRecords ??= []).push(r);
  }
  function selection(s) {
    return s.pmDirectElectionEnabled ? "direct" : s.govType === "presidential" ? "appoint" : "majority";
  }
  function leadingParty(s, ch, independent2) {
    const [active2, seats2] = {
      house: ["inHouse", "seatsHouse"],
      senate: ["inSenate", "seatsSenate"],
      third: ["inThird", "seatsThird"]
    }[ch];
    const eligible = s.parties.filter((p) => p[active2] && p.status !== "banned" && p.status !== "dissolved" && p.ideologyId !== independent2);
    return eligible.length ? eligible.reduce((a, b) => Number(b[seats2] || 0) > Number(a[seats2] || 0) ? b : a) : null;
  }
  function list(s, g) {
    if (g === "cm") return s.cabinetMembers ?? [];
    if (g === "dpm") return s.deputyPms ?? [];
    throw Error("invalid-group");
  }
  function office(s, key) {
    const post = key === "chair" ? s.collectiveChair : key === "president" ? s.president : key === "pm" ? s.pm : key === "nominee" ? s.pmNominee : list(s, key.split(":")[0]).find((p) => String(p.id) === key.slice(key.indexOf(":") + 1));
    if (!post) throw Error("unknown-office");
    return post;
  }
  function linkedMember(s, post) {
    const link = post.linkedSeat;
    if (!link) throw Error("missing-link");
    const member = lookup(s, link);
    if (link.type === "district") {
      const id = s.districtMembers[link.chamber][link.key].partyId;
      if (s.parties.find((p) => p.id === id)?.ideologyId === 9999) {
        return s.independents.find((x) => x.chamber === link.chamber && x.districtKey === link.key);
      }
    }
    return member;
  }
  function decideGovernment(s, a) {
    switch (a.kind) {
      case "add":
      case "remove": {
        const exists = list(s, a.group).some((p) => String(p.id) === a.id);
        if (!a.id || exists === (a.kind === "add")) throw Error("invalid-office");
        if (a.kind === "add" && a.link) lookup(s, a.link);
        break;
      }
      case "order": {
        const ids = new Set(a.ids);
        const posts = list(s, a.group);
        if (ids.size !== a.ids.length || ids.size !== posts.length || posts.some((p) => !ids.has(String(p.id)))) throw Error("invalid-order");
        break;
      }
      case "link":
        office(s, a.post);
        if (a.link) lookup(s, a.link);
        break;
      case "edit": {
        const post = office(s, a.post);
        if (!["name", "position", "photo", "partyId"].includes(a.field) || (a.field === "partyId" ? a.value !== null && !s.parties.some((p) => p.id === a.value) : typeof a.value !== "string"))
          throw Error("invalid-office-field");
        if (a.sync) {
          if (a.detach !== void 0 || !post.linkedSeat || !["photo", "name"].includes(a.field)) throw Error("invalid-sync");
          linkedMember(s, post);
        }
        break;
      }
      case "system":
        if (!["presidential", "semi", "parliamentary", "monarchy", "collective"].includes(a.value)) throw Error("invalid-system");
        break;
      case "veto":
        if (!["none", "president", "pm", "cabinet"].includes(a.value)) throw Error("invalid-veto");
        break;
      case "lock":
        office(s, "pm");
        break;
      case "vote":
        if (!["yea", "nay", "abs"].includes(a.vote) || a.keys.some((k) => !k || k in Object.prototype)) throw Error("invalid-vote");
        break;
      case "direct":
      case "clear":
        break;
      default:
        throw Error("unknown-government-action");
    }
    return { type: "government.changed", action: a };
  }
  function copyIdentity(post, r) {
    if (r) {
      post.name = r.name;
      post.photo = r.photo;
      post.partyId = r.partyId;
    }
  }
  function applyGovernment(s, a) {
    switch (a.kind) {
      case "system":
        s.govType = a.value;
        break;
      case "direct":
        s.pmDirectElectionEnabled = a.value;
        break;
      case "veto":
        s.vetoHolder = a.value;
        break;
      case "lock":
        s.pmMajorityLocked = a.value;
        copyIdentity(office(s, "pm"), a.identity);
        break;
      case "add": {
        const posts = a.group === "cm" ? s.cabinetMembers ??= [] : s.deputyPms ??= [];
        posts.push({ id: a.id, name: "", position: "", photo: "", partyId: null, linkedSeat: a.link ?? null });
        break;
      }
      case "remove": {
        const posts = list(s, a.group);
        const index2 = posts.findIndex((p) => String(p.id) === a.id);
        if (index2 < 0) throw Error("unknown-office");
        posts.splice(index2, 1);
        delete s.cabinetCouncilVote[(a.group === "cm" ? "cm_" : "deputyPm_") + a.id];
        break;
      }
      case "order":
        list(s, a.group).sort((x, y) => a.ids.indexOf(String(x.id)) - a.ids.indexOf(String(y.id)));
        break;
      case "link": {
        const post = office(s, a.post);
        copyIdentity(post, a.identity);
        post.linkedSeat = a.link;
        break;
      }
      case "edit": {
        const post = office(s, a.post);
        if (a.detach !== void 0) {
          copyIdentity(post, a.detach);
          post.linkedSeat = null;
        }
        if (a.field === "partyId") post.partyId = a.value;
        else {
          post[a.field] = String(a.value);
          const member = a.sync ? linkedMember(s, post) : null;
          if (member && a.field !== "position") member[a.field] = String(a.value);
        }
        break;
      }
      case "vote":
        for (const k of a.keys) {
          if (a.toggle && s.cabinetCouncilVote[k] === a.vote) delete s.cabinetCouncilVote[k];
          else s.cabinetCouncilVote[k] = a.vote;
        }
        break;
      case "clear":
        s.cabinetCouncilVote = {};
        break;
    }
  }
  function incumbent(person) {
    return { name: person?.name || "", photo: person?.photo || "", partyId: person?.partyId ?? null, linkedSeat: null };
  }
  function confirmNominee(s, b) {
    if (!b.isPmConfirmation || b.pmApplied) return;
    b.pmApplied = true;
    Object.assign(s.pm ??= {}, incumbent(b.pmNomineeSnapshot));
    s.pmNominee = incumbent();
    if (s.pmNomineeBillId === b.id) s.pmNomineeBillId = null;
  }
  function dismissCabinet(s, b) {
    if (!b.isNoConfidence || b.noConfidenceApplied) return;
    b.noConfidenceApplied = true;
    s.pm = incumbent(b.constructiveSuccessor);
    s.pmMajorityLocked = true;
    for (const post of [...list(s, "cm"), ...list(s, "dpm")]) Object.assign(post, incumbent());
  }
  const government = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    applyGovernment,
    confirmNominee,
    decideGovernment,
    dismissCabinet,
    leadingParty,
    selection
  }, Symbol.toStringTag, { value: "Module" }));
  const seatKeyFor = (ch) => ch === "house" ? "seatsHouse" : ch === "senate" ? "seatsSenate" : "seatsThird";
  const inKeyFor = (ch) => ch === "house" ? "inHouse" : ch === "senate" ? "inSenate" : "inThird";
  function freeId(factions, base, target) {
    let id = base, i = 0;
    while (factions.some((x) => String(x.id) === String(id))) id = base + "_" + target + "_" + ++i;
    return id;
  }
  function mergePartiesInto(simState, target, sources, keepAsFaction, isNewParty, stamp) {
    const srcIds = new Set(sources.map((p) => p.id));
    const sourceKeys = new Set(sources.map((p) => String(p.id)));
    const mapId = (id) => srcIds.has(id) ? target.id : id;
    const dedupe = (arr) => arr.filter((v, i) => arr.indexOf(v) === i);
    if (!target.factions) target.factions = [];
    const homeCoalition = simState.coalitions.find((c) => !isNewParty && (c.members || []).includes(target.id)) || simState.coalitions.find((c) => (c.members || []).some((m) => srcIds.has(m)));
    sources.forEach((src) => {
      const factionRemap = /* @__PURE__ */ Object.create(null);
      (src.factions || []).forEach((f) => {
        let fid = f.id;
        if (target.factions.some((x) => x.id === fid)) {
          fid = freeId(target.factions, f.id, target.id);
          factionRemap[f.id] = fid;
        }
        target.factions.push({ ...f, id: fid });
      });
      let asFactionId = null;
      if (keepAsFaction) {
        asFactionId = freeId(target.factions, `f${stamp}_${src.id}`, target.id);
        const fac = {
          id: asFactionId,
          name: src.name,
          color: src.color,
          ideologyId: src.ideologyId,
          seatsHouse: 0,
          seatsSenate: 0,
          seatsThird: 0,
          leaderName: src.leaderName || "",
          leaderPhoto: src.leaderPhoto || "",
          logoPhoto: src.logoPhoto || "",
          usePartyColor: false
        };
        chambers.forEach((ch) => {
          const k = seatKeyFor(ch);
          const inFactions = (src.factions || []).reduce((a, f) => a + (f[k] || 0), 0);
          fac[k] = Math.max(0, (src[k] || 0) - inFactions);
        });
        target.factions.push(fac);
      }
      const remapFaction = (fid) => fid == null ? asFactionId : factionRemap[fid] || fid;
      chambers.forEach((ch) => {
        const lm = simState.listMembers[ch] || (simState.listMembers[ch] = {});
        const moved = (lm[src.id] || []).map((m) => ({ ...m, factionId: remapFaction(m.factionId) }));
        lm[target.id] = [...lm[target.id] || [], ...moved];
        delete lm[src.id];
        Object.values(simState.districtMembers[ch] || {}).forEach((m) => {
          if (m && String(m.partyId) === String(src.id)) {
            m.partyId = target.id;
            m.factionId = remapFaction(m.factionId);
          }
        });
      });
    });
    chambers.forEach((ch) => {
      const k = seatKeyFor(ch), ik = inKeyFor(ch);
      target[k] = (target[k] || 0) + sources.reduce((a, p) => a + (p[k] || 0), 0);
      target[ik] = !!target[ik] || sources.some((p) => p[ik]);
    });
    target.isRuling = !!target.isRuling || sources.some((p) => p.isRuling);
    simState.coalitions.forEach((c) => {
      let members = dedupe((c.members || []).map(mapId));
      if (c !== homeCoalition) members = members.filter((m) => m !== target.id);
      c.members = members;
      if (c.leadPartyId != null) {
        c.leadPartyId = mapId(c.leadPartyId);
        if (!members.includes(c.leadPartyId)) c.leadPartyId = null;
      }
      c.externalSupporters = dedupe((c.externalSupporters || []).map(mapId)).filter((x) => !members.includes(x));
    });
    chambers.forEach((ch) => {
      const st = simState.elecStore[ch] || {};
      let prob = st[target.id]?.prob || 0, err = st[target.id]?.err || 0, had = !!st[target.id];
      sources.forEach((p) => {
        if (st[p.id]) {
          prob += st[p.id].prob || 0;
          err = Math.max(err, st[p.id].err || 0);
          had = true;
          delete st[p.id];
        }
      });
      if (had) st[target.id] = { ...st[target.id] || {}, prob, err };
      Object.values(simState.regionVoteStore[ch] || {}).forEach((byParty) => {
        let p2 = byParty[target.id]?.prob || 0, had2 = !!byParty[target.id];
        sources.forEach((p) => {
          if (byParty[p.id]) {
            p2 += byParty[p.id].prob || 0;
            had2 = true;
            delete byParty[p.id];
          }
        });
        if (had2) byParty[target.id] = { ...byParty[target.id] || {}, prob: p2 };
      });
    });
    Object.values(simState.districtSvgTendency).forEach((byCh) => Object.values(byCh || {}).forEach((byParty) => {
      let v = byParty[target.id] || 0, had = target.id in byParty;
      sources.forEach((p) => {
        if (p.id in byParty) {
          v += Number(byParty[p.id]) || 0;
          had = true;
          delete byParty[p.id];
        }
      });
      if (had) byParty[target.id] = Math.min(100, v);
    }));
    const mergedTendency = { ...simState.tendencyData[target.id] || {} };
    let hadTendency = !!simState.tendencyData[target.id];
    sources.forEach((p) => {
      Object.entries(simState.tendencyData[p.id] || {}).forEach(([key, v]) => {
        mergedTendency[key] = Math.min(100, (mergedTendency[key] || 0) + (Number(v) || 0));
        hadTendency = true;
      });
      delete simState.tendencyData[p.id];
    });
    if (hadTendency) simState.tendencyData[target.id] = mergedTendency;
    for (const o of offices(simState)) {
      if (o.partyId != null && srcIds.has(o.partyId)) o.partyId = target.id;
      const link = o.linkedSeat;
      if (link?.type === "list" && sourceKeys.has(String(link.partyId))) o.linkedSeat = { ...link, partyId: target.id };
    }
    sources.forEach((p) => {
      if (simState.presElectionCandidateOverrides[p.id] && !simState.presElectionCandidateOverrides[target.id]) simState.presElectionCandidateOverrides[target.id] = simState.presElectionCandidateOverrides[p.id];
      delete simState.presElectionCandidateOverrides[p.id];
    });
    simState.candidateUnions.forEach((u) => {
      if (!u.partyIds.some((id) => srcIds.has(id))) return;
      u.partyIds = u.partyIds.filter((id) => !srcIds.has(id) && id !== target.id);
      u.partyIds.push(target.id);
    });
    const firstIdx = simState.parties.findIndex((p) => srcIds.has(p.id));
    for (let i = simState.parties.length - 1; i >= 0; i--) if (srcIds.has(simState.parties[i].id)) simState.parties.splice(i, 1);
    if (isNewParty) simState.parties.splice(firstIdx < 0 ? simState.parties.length : Math.min(firstIdx, simState.parties.length), 0, target);
  }
  function moveFactionsToParty(simState, src, factions, target) {
    if (!target.factions) target.factions = [];
    const ids = new Set(factions.map((f) => f.id));
    const remap = /* @__PURE__ */ Object.create(null);
    factions.forEach((f) => {
      let fid = f.id;
      if (target.factions.some((x) => x.id === fid)) {
        fid = freeId(target.factions, f.id, target.id);
      }
      remap[f.id] = fid;
      target.factions.push({ ...f, id: fid, ideologyId: f.ideologyId || src.ideologyId });
    });
    chambers.forEach((ch) => {
      const k = seatKeyFor(ch), ik = inKeyFor(ch);
      const moved = factions.reduce((a, f) => a + (f[k] || 0), 0);
      src[k] = Math.max(0, (src[k] || 0) - moved);
      target[k] = (target[k] || 0) + moved;
      if (moved > 0) target[ik] = true;
      const lm = simState.listMembers[ch] || (simState.listMembers[ch] = {});
      const stay = [], go = [];
      (lm[src.id] || []).forEach((m) => (m.factionId != null && ids.has(m.factionId) ? go : stay).push(m));
      if (lm[src.id]) lm[src.id] = stay;
      if (go.length) lm[target.id] = [...lm[target.id] || [], ...go.map((m) => ({ ...m, factionId: remap[m.factionId] }))];
      Object.values(simState.districtMembers[ch] || {}).forEach((m) => {
        if (m && String(m.partyId) === String(src.id) && m.factionId != null && ids.has(m.factionId)) {
          m.partyId = target.id;
          m.factionId = remap[m.factionId];
        }
      });
    });
    for (const post of offices(simState)) {
      const link = post.linkedSeat;
      if (link?.type !== "list" || String(link.partyId) !== String(src.id)) continue;
      const moved = simState.listMembers[link.chamber]?.[target.id]?.some((m) => String(m.id) === String(link.memberId));
      if (moved) post.linkedSeat = { ...link, partyId: target.id };
    }
    src.factions = (src.factions || []).filter((f) => !ids.has(f.id));
  }
  function duplicateParty(src, id, suffix) {
    const clone = structuredClone(src);
    clone.id = id;
    clone.name = src.name + " " + suffix;
    clone.seatsHouse = clone.seatsSenate = clone.seatsThird = 0;
    clone.isRuling = false;
    clone.factions?.forEach((f, i) => {
      f.id = "f" + id + "_" + i;
      f.seatsHouse = f.seatsSenate = f.seatsThird = 0;
    });
    return clone;
  }
  function dropPartyFromGovernment(p, coalitions2) {
    const keep = (x) => String(x) !== String(p.id) && !String(x).startsWith(p.id + "__");
    p.isRuling = false;
    for (const c of coalitions2) {
      c.members = (c.members || []).filter(keep);
      if (c.externalSupporters) c.externalSupporters = c.externalSupporters.filter(keep);
      if (c.leadPartyId != null && !keep(c.leadPartyId)) c.leadPartyId = null;
    }
  }
  function changeStatus(p, coalitions2, status2, label) {
    if (p.status === "dissolved") {
      p.name = p._nameBeforeDissolution ?? p.name;
      p.abbr = p._abbrBeforeDissolution ?? p.abbr;
      delete p._nameBeforeDissolution;
      delete p._abbrBeforeDissolution;
      delete p._collapsed;
    }
    if (status2 === "dissolved") {
      p._nameBeforeDissolution = p.name;
      p._abbrBeforeDissolution = p.abbr;
      p.name = p.abbr = label;
      for (const group of [p, ...p.factions ?? []])
        group.seatsHouse = group.seatsSenate = group.seatsThird = 0;
      delete p._collapsed;
      dropPartyFromGovernment(p, coalitions2);
    }
    p.status = status2;
  }
  const parties = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    changeStatus,
    dropPartyFromGovernment,
    duplicateParty,
    mergePartiesInto,
    moveFactionsToParty
  }, Symbol.toStringTag, { value: "Module" }));
  function createStream(state, decide2, apply2, beforeCommit = () => {
  }) {
    let revision = 0;
    let busy = false;
    const seen = /* @__PURE__ */ new Set();
    const listeners = /* @__PURE__ */ new Set();
    function commit(entry, live) {
      const record = structuredClone(entry);
      const payload = structuredClone(record.event);
      if (live) beforeCommit();
      apply2(state, payload);
      revision = record.revision;
      seen.add(record.id);
      for (const listener of [...listeners]) {
        try {
          listener(structuredClone(record));
        } catch (error) {
          console.error("Command observer failed", error);
        }
      }
      return record;
    }
    function check(id, expected) {
      if (busy) throw Error("reentrant");
      if (typeof id !== "string" || !id.trim()) throw Error("invalid-id");
      if (seen.has(id)) throw Error("duplicate");
      if (expected !== revision) throw Error("stale");
    }
    return {
      get revision() {
        return revision;
      },
      subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      dispatch({ id, expectedRevision, command }) {
        check(id, expectedRevision);
        busy = true;
        try {
          return commit({ id, revision: revision + 1, event: decide2(state, command) }, true);
        } finally {
          busy = false;
        }
      },
      // The caller supplies a trusted, ordered journal from the same baseline.
      replay(entry) {
        check(entry.id, entry.revision - 1);
        busy = true;
        try {
          return commit(entry, false);
        } finally {
          busy = false;
        }
      },
      // Save switches and undo/redo replace the baseline. Never reuse old revisions.
      reset() {
        if (busy) throw Error("reentrant");
        seen.clear();
        revision++;
      }
    };
  }
  const partyFields = [
    "name",
    "abbr",
    "description",
    "founded",
    "ideologyId",
    "color",
    "seatsHouse",
    "seatsSenate",
    "seatsThird"
  ];
  const emptyVotes = () => ({ house: {}, senate: {}, third: {} });
  function unique(list2, id) {
    if (!(typeof id === "string" && id.trim()) && !Number.isSafeInteger(id)) throw Error("invalid-entity");
    if (list2.some((x) => String(x.id) === String(id))) throw Error("duplicate-entity");
  }
  function find(s, id) {
    const bill = s.bills.find((b) => b.id === id);
    if (!bill) throw Error("unknown-bill");
    return bill;
  }
  function decide(s, c) {
    if (c.type === "politics.change") return decideAction(s, c);
    if (c.type === "emergency.change") return decideEmergency(s, c.action);
    if (c.type === "coalition.change") return decideCoalition(s, c.action);
    if (c.type === "election.finish" || c.type === "election.apply") return decideElection(s, c);
    if (c.type === "government.change") return decideGovernment(s, c.action);
    if (c.type === "member.change" || c.type === "member.transfer" || c.type === "member.vacate") return decideRoster(s, c);
    if (c.type === "party.status") {
      if (!s.parties.some((p) => p.id === c.id)) throw Error("unknown-party");
      if (!["active", "banned", "dissolved"].includes(c.status)) throw Error("invalid-status");
      return { type: "party.statusChanged", id: c.id, status: c.status, label: c.label };
    }
    if (c.type === "party.remove") {
      if (!s.parties.some((p) => p.id === c.id)) throw Error("unknown-party");
      return { type: "party.removed", id: c.id };
    }
    if (c.type === "party.add") {
      unique(s.parties, c.party.id);
      if (!c.party.name?.trim()) throw Error("invalid-party");
      return { type: "party.added", party: c.party };
    }
    if (c.type === "bill.add") {
      unique(s.bills, c.bill.id);
      if (!c.bill.title?.trim()) throw Error("invalid-bill");
      return { type: "bill.added", bill: c.bill };
    }
    if (c.type === "party.change") {
      if (!s.parties.some((p) => p.id === c.id)) throw Error("unknown-party");
      if (!partyFields.includes(c.field)) throw Error("invalid-field");
      if (c.field.startsWith("seats")) {
        if (typeof c.value !== "number" || !Number.isSafeInteger(c.value) || c.value < 0) throw Error("invalid-seats");
      } else if (typeof c.value !== "string" && !(c.field === "ideologyId" && Number.isSafeInteger(c.value))) {
        throw Error("invalid-value");
      }
      return { type: "party.changed", id: c.id, field: c.field, value: c.value };
    }
    if (c.type === "party.move") {
      const target = c.index + c.delta;
      if (!Number.isInteger(c.index) || Math.abs(c.delta) !== 1 || !s.parties[c.index] || !s.parties[target])
        throw Error("invalid-position");
      return { type: "party.moved", index: c.index, target };
    }
    const bill = find(s, c.id);
    const date = "date" in c && (!bill.voteDate || bill.voteDateAuto) && c.date ? { voteDate: c.date, voteDateAuto: true } : {};
    switch (c.type) {
      case "bill.remove":
        return { type: "bill.removed", id: c.id };
      case "bill.route":
        if (!["parliament", "council"].includes(c.destination)) throw Error("invalid-route");
        return { type: "bill.routed", id: c.id, destination: c.destination };
      case "bill.decide":
        if (!["signed", "vetoed"].includes(c.decision)) throw Error("invalid-decision");
        return { type: "bill.decided", id: c.id, decision: c.decision };
      case "committee.finish": {
        if (bill.committeeStatus === "pass" || bill.committeeStatus === "fail") throw Error("recorded");
        const { result, stances, ...counts } = committee(c.seats, c.composition);
        if (!counts.total || counts.total !== c.seats.length) throw Error("invalid-count");
        const committeeVote = { ...counts, stances, seats: c.seats.map((x) => x.v) };
        return {
          type: "vote.finished",
          id: c.id,
          chamber: "committee",
          patch: { ...date, committeeStatus: result, committeeVote },
          history: [{
            ...counts,
            result,
            chamber: "committee",
            committeeId: c.committeeId,
            committeeName: c.committeeName,
            threshold: 0.5,
            date: date.voteDate || bill.voteDate || "",
            at: c.at
          }]
        };
      }
      case "council.finish":
      case "vote.finish": {
        const { total, yea, nay, abs } = c.counts;
        if (![total, yea, nay, abs].every((v) => Number.isSafeInteger(v) && v >= 0) || yea + nay + abs > total)
          throw Error("invalid-count");
        if (!["house", "house,senate", "house,senate,third"].includes(c.active.join(","))) throw Error("invalid-chambers");
        if (c.type === "council.finish") {
          if (yea + nay + abs === 0 || !Number.isFinite(c.threshold)) throw Error("invalid-count");
          const required2 = requiredSeats(total, c.threshold);
          const result = yea >= required2 ? "pass" : "fail";
          const patch2 = { ...date };
          for (const ch of c.active) patch2[`${ch}Status`] = result;
          return {
            type: "vote.finished",
            id: c.id,
            chamber: "cabinetCouncil",
            patch: patch2,
            history: [{
              chamber: "cabinetCouncil",
              result,
              yea,
              nay,
              abs,
              total,
              required: required2,
              threshold: c.threshold,
              numer: c.numer,
              denom: c.denom,
              date: date.voteDate || bill.voteDate || "",
              at: c.at
            }]
          };
        }
        const { patch, history } = resolve({ ...bill, ...date }, c.chamber, c.active, c.counts, c.at);
        return { type: "vote.finished", id: c.id, chamber: c.chamber, patch: { ...patch, ...date }, history };
      }
      default:
        throw Error("unknown-command");
    }
  }
  function apply(s, e) {
    if (e.type === "politics.changed") return applyAction(s, e);
    if (e.type === "emergency.changed") return applyEmergency(s, e.action);
    if (e.type === "coalition.changed") return applyCoalition(s, e.action);
    if (e.type === "election.finished" || e.type === "election.applied") return applyElection(s, e);
    if (e.type === "government.changed") return applyGovernment(s, e.action);
    switch (e.type) {
      case "member.changed":
      case "member.transferred":
      case "member.vacated":
        return applyRoster(s, e);
      case "party.statusChanged": {
        const p = s.parties.find((p2) => p2.id === e.id);
        if (!p) throw Error("resync-required");
        changeStatus(p, s.coalitions, e.status, e.label);
        break;
      }
      case "party.removed":
        return removeParty(s, e.id);
      case "party.added":
        s.parties.push(e.party);
        break;
      case "party.changed": {
        const party2 = s.parties.find((p) => p.id === e.id);
        if (!party2 || !partyFields.includes(e.field)) throw Error("resync-required");
        Object.assign(party2, { [e.field]: e.value });
        break;
      }
      case "party.moved": {
        const { index: index2, target } = e;
        const party2 = s.parties[index2];
        s.parties[index2] = s.parties[target];
        s.parties[target] = party2;
        s.manualSort = true;
        break;
      }
      case "bill.added":
        s.bills.push(e.bill);
        break;
      case "bill.removed":
      case "bill.routed": {
        const destination = e.type === "bill.routed" ? e.destination : null;
        if (destination) find(s, e.id).tabledTo = destination;
        else s.bills = s.bills.filter((b) => b.id !== e.id);
        if (s.activeBillId === e.id && destination !== "parliament") {
          s.activeBillId = null;
          s.voteState = emptyVotes();
        }
        if (s.activeCouncilBillId === e.id && destination !== "council") {
          s.activeCouncilBillId = null;
          s.cabinetCouncilVote = {};
        }
        break;
      }
      case "bill.decided":
        find(s, e.id).vetoStatus = e.decision;
        break;
      case "vote.finished": {
        const b = find(s, e.id);
        const voteHistory = [...b.voteHistory ?? [], ...e.history];
        Object.assign(b, e.patch, { voteHistory });
        if (e.chamber === "committee") delete b.committeeSeatVotes;
        else if (e.chamber === "cabinetCouncil") s.cabinetCouncilVote = {};
        else s.voteState[e.chamber] = {};
        break;
      }
      default:
        throw Error("unknown-event");
    }
  }
  function createGame(beforeCommit) {
    const simState = {
      emergencyPowers: initialPowers(),
      ...emptyRoster(),
      coalitions: [],
      parties: [],
      bills: [],
      manualSort: false,
      voteState: emptyVotes(),
      activeBillId: null,
      activeCouncilBillId: null,
      cabinetCouncilVote: {}
    };
    const viewState = /* @__PURE__ */ Object.create(null);
    const localState = /* @__PURE__ */ Object.create(null);
    const commands = createStream(simState, decide, apply, beforeCommit);
    function send(command) {
      const expectedRevision = commands.revision;
      return commands.dispatch({ id: "local:" + expectedRevision, expectedRevision, command });
    }
    const timeline = createTimeline();
    commands.subscribe((entry) => timeline.touch(entry));
    return { simState, viewState, localState, commands, send, timeline, random: timeline.random };
  }
  function splitAssign(members, units, weights, tendOf) {
    if (!members.length) return {};
    let w = weights.map((x) => Math.max(0, Number(x) || 0));
    if (!w.some((x) => x > 0)) w = members.map((p) => units.reduce((a, k) => a + (tendOf(k, p.id) || 0), 0));
    if (!w.some((x) => x > 0)) w = members.map(() => 1);
    const quota = largestRemainderAlloc(w.map((value, id) => ({ id, w: value })), units.length);
    const pairs = [];
    units.forEach((k) => {
      const vals = members.map((p) => tendOf(k, p.id) || 0);
      const sum2 = vals.reduce((a, b) => a + b, 0);
      members.forEach((p, i) => pairs.push([sum2 > 0 ? vals[i] / sum2 : 1 / members.length, k, i]));
    });
    pairs.sort((a, b) => b[0] - a[0]);
    const map = /* @__PURE__ */ Object.create(null);
    pairs.forEach(([, k, i]) => {
      if (map[k] != null || quota[i] <= 0) return;
      map[k] = members[i].id;
      quota[i]--;
    });
    return map;
  }
  function transfer$1(u, method) {
    return Math.min(100, (u.transfer ?? 100) + (method.kind === "primary" ? 5 : 0)) / 100;
  }
  function primaryScores(members, localShare, chamber, mix, unionNationalSupport, random = Math.random) {
    const m = Math.max(0, Math.min(100, Number(mix ?? 50))) / 100;
    const appeal = members.map((p) => Math.max(0.1, unionNationalSupport(p.id, chamber)) * (0.5 + random()));
    const as = appeal.reduce((a, b) => a + b, 0) || 1;
    const raw = members.map((p, i) => Math.max(0, ((1 - m) * localShare(p) + m * appeal[i] / as) * 100 + (random() * 6 - 3)));
    const rs = raw.reduce((a, b) => a + b, 0) || 1;
    return Object.fromEntries(members.map((p, i) => [p.id, Math.round(raw[i] / rs * 1e3) / 10]));
  }
  function leadFor(u, members, out, scope2, ctx, M, assignment, support2, random = Math.random) {
    const top = () => members.reduce((best, p) => (out[p.id] || 0) > (out[best.id] || 0) ? p : best, members[0]);
    const byId = (id) => members.find((p) => String(p.id) === String(id)) || null;
    if (M.kind === "top") return top();
    if (scope2 === "pres") return byId(u.nominee) || top();
    const ch = ctx?.chamber || "house";
    if (M.kind === "split") return ctx?.key != null && byId(assignment()[ctx.key]) || top();
    if (M.kind === "pick") return M.pick && M.pick(members, (p) => out[p.id] || 0, { ...ctx, chamber: ch }) || top();
    const total = members.reduce((a, p) => a + (out[p.id] || 0), 0);
    if (total <= 0) return top();
    const sc = primaryScores(members, (p) => (out[p.id] || 0) / total, ch, u.mix, support2, random);
    return members.reduce((best, p) => sc[p.id] > sc[best.id] ? p : best, members[0]);
  }
  function nominate(u, members, ch, M, unionNationalSupport, date, random = Math.random) {
    if (members.length < 2) return null;
    const sup = members.map((p) => unionNationalSupport(p.id, ch));
    const total = sup.reduce((a, b) => a + b, 0);
    let scores = {}, winner;
    if (M.kind === "split") {
      let w = (M.weights ? M.weights(members, ch) : members.map(() => 1)).map((x) => Math.max(0, Number(x) || 0));
      if (!w.some((x) => x > 0)) w = members.map(() => 1);
      const ws = w.reduce((a, b) => a + b, 0);
      scores = Object.fromEntries(members.map((p, i) => [p.id, Math.round(w[i] / ws * 1e3) / 10]));
      let r = random() * ws;
      winner = members.find((p, i) => (r -= w[i]) < 0) || members[members.length - 1];
    } else if (M.kind === "pick") {
      winner = M.pickPres && M.pickPres(members, ch) || members[Math.floor(random() * members.length)];
    } else {
      scores = primaryScores(members, (p) => total > 0 ? unionNationalSupport(p.id, ch) / total : 1 / members.length, ch, u.mix, unionNationalSupport, random);
      winner = members.reduce((best, p) => scores[p.id] > scores[best.id] ? p : best, members[0]);
    }
    return { nominee: winner.id, primaryResult: { method: u.method, scores, date } };
  }
  function combine(scores, scope2, ctx, groups, support2, random = Math.random) {
    const out = { ...scores };
    const withdrawn = /* @__PURE__ */ new Set();
    groups.forEach(({ union: u, members: all, method, assignment }) => {
      const members = all.filter((p) => Object.hasOwn(out, p.id));
      if (members.length < 2) return;
      const lead = leadFor(u, members, out, scope2, ctx, method, assignment, support2, random);
      const others = members.reduce((sum2, p) => sum2 + (p !== lead ? out[p.id] || 0 : 0), 0);
      const t = transfer$1(u, method);
      members.forEach((p) => {
        if (p !== lead) {
          out[p.id] = 0;
          withdrawn.add(String(p.id));
        }
      });
      out[lead.id] = (out[lead.id] || 0) + others * t;
      if (t < 1 && scope2 === "district") {
        const memberIds = new Set(members.map((p) => String(p.id)));
        const rest = Object.keys(out).filter((id) => !memberIds.has(String(id)));
        const rs = rest.reduce((a, id) => a + (out[id] || 0), 0);
        if (rs > 0) rest.forEach((id) => {
          out[id] += others * (1 - t) * (out[id] || 0) / rs;
        });
      }
    });
    return { scores: out, withdrawn };
  }
  function nomineeSupport(id, store, members, rate2) {
    const others = members.filter((p) => String(p.id) !== String(id)).reduce((sum2, p) => sum2 + (store[p.id]?.prob || 0), 0);
    return (store[id]?.prob || 0) + others * rate2;
  }
  const unions = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    combine,
    nominate,
    nomineeSupport,
    primaryScores,
    splitAssign,
    transfer: transfer$1
  }, Symbol.toStringTag, { value: "Module" }));
  function shares$1(fs, votes, prevTotal, prevF, grid) {
    const newTotal = 1;
    const all = Object.keys(votes);
    const allVotes = all.reduce((sum2, k) => sum2 + votes[k], 0);
    const items = [];
    let homeSum = 0;
    fs.forEach((f) => {
      const keys = (f.homeDistricts || []).filter((k) => Object.hasOwn(votes, k) && (!grid || grid[k]));
      if (!keys.length || allVotes <= 0) return;
      const share = keys.reduce((sum2, k) => sum2 + votes[k], 0) / allVotes;
      items.push({ id: f.id, exact: share * newTotal });
      homeSum += share * newTotal;
    });
    if (homeSum > newTotal) {
      items.forEach((it) => {
        it.exact *= newTotal / homeSum;
      });
      homeSum = newTotal;
    }
    const rest = newTotal - homeSum;
    const others = fs.map((f, i) => ({ id: f.id, w: prevF[i] || 0 })).filter((o) => !items.some((it) => it.id === o.id));
    const coreW = Math.max(0, prevTotal - prevF.reduce((a, b) => a + (b || 0), 0));
    const sumW = others.reduce((a, o) => a + o.w, 0) + coreW;
    others.forEach((o) => items.push({ id: o.id, exact: sumW > 0 ? rest * o.w / sumW : 0 }));
    items.push({ id: null, exact: sumW > 0 ? rest * coreW / sumW : rest });
    return items;
  }
  function splitSeats(fs, newTotal, parts) {
    const out = {};
    fs.forEach((f) => {
      out[f.id] = 0;
    });
    if (!fs.length || newTotal <= 0) return out;
    const items = parts.map((it) => ({ id: it.id, exact: it.exact * newTotal, n: 0 }));
    let given = 0;
    items.forEach((it) => {
      it.n = Math.floor(it.exact + 1e-9);
      given += it.n;
    });
    items.slice().sort((a, b) => b.exact - b.n - (a.exact - a.n)).forEach((it) => {
      if (given < newTotal) {
        it.n++;
        given++;
      }
    });
    items.forEach((it) => {
      if (it.id != null) out[it.id] = it.n;
    });
    return out;
  }
  function fillVacancies(state, ch, vacancies, results) {
    const counts = districtBreakdown(results);
    const seats2 = { house: "seatsHouse", senate: "seatsSenate", third: "seatsThird" }[ch];
    const districts = state.districtMembers[ch];
    const grouped = /* @__PURE__ */ new Map();
    for (const { key, base } of vacancies) {
      if (!districts[key]?.vacant) continue;
      if (!grouped.has(base)) grouped.set(base, /* @__PURE__ */ new Set());
      grouped.get(base).add(key);
    }
    const filled = [];
    for (const [base, keys] of grouped) {
      const wins = counts[base];
      if (!wins) continue;
      const ranked = Object.keys(wins).sort((a, b) => wins[b] - wins[a]).flatMap((id) => Array(wins[id]).fill(id));
      let index2 = 0;
      for (const key of keys) {
        if (!districts[key]?.vacant) continue;
        const id = ranked[index2++ % ranked.length];
        const party2 = state.parties.find((p) => String(p.id) === id);
        if (!party2) continue;
        party2[seats2] = (party2[seats2] || 0) + 1;
        districts[key] = { name: "", partyId: party2.id, factionId: null, vacant: false };
        filled.push({ base, key, party: party2 });
      }
    }
    return filled;
  }
  const constituencies = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    fillVacancies,
    shares: shares$1,
    splitSeats
  }, Symbol.toStringTag, { value: "Module" }));
  const bodies = ["m", "d", "c"];
  const clamp$3 = (x, min = 0, max = 100) => Math.max(min, Math.min(max, x));
  const r1$2 = (x) => Math.round(x * 10) / 10;
  function normalize(values) {
    const sum2 = values.reduce((a, b) => a + b, 0);
    return values.map((x) => sum2 > 0 ? x / sum2 * 100 : 100 / values.length);
  }
  function round100(values) {
    const out = normalize(values).map(r1$2);
    const i = out.indexOf(Math.max(...out));
    if (i >= 0) out[i] = r1$2(out[i] + 100 - out.reduce((a, b) => a + b, 0));
    return out;
  }
  function gaussian(random) {
    let u = 0;
    while (!u) u = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  }
  function percent(value, fallback) {
    return value == null || value === "" || !Number.isFinite(Number(value)) ? fallback : clamp$3(Number(value));
  }
  function shares(blocs, configured) {
    const total = blocs.reduce((s, b) => s + b.seats, 0);
    const base = (b) => total ? b.seats / total * 100 : 100 / blocs.length;
    if (!configured) return Object.fromEntries(blocs.map((b) => [b.id, base(b)]));
    const out = {};
    let sum2 = 0;
    for (const b of blocs) if (b.id) {
      out[b.id] = configured[b.id] == null ? base(b) : percent(configured[b.id], 0);
      sum2 += out[b.id];
    }
    if (sum2 > 100) for (const id of Object.keys(out)) out[id] = out[id] / sum2 * 100;
    out[""] = Math.max(0, 100 - sum2);
    return out;
  }
  function autoSupport(blocs, candidates, sharesOf, tension) {
    for (const body of bodies) {
      const sh = sharesOf(body), values = candidates.map(() => 0);
      for (const b of blocs) {
        const mine = candidates.map((c) => Number(!!b.id && String(c.fid) === b.id));
        const count2 = mine.reduce((a, x) => a + x, 0);
        const near = normalize(candidates.map((c) => 105 - tension(b.id, c.fid)));
        candidates.forEach((_, i) => {
          values[i] += sh[b.id] / 100 * (count2 ? mine[i] / count2 * 80 + near[i] * 0.2 : near[i]);
        });
      }
      round100(values).forEach((x, i) => {
        candidates[i][body] = x;
      });
    }
  }
  function contest(ct, weights, turnout, tension, random = Math.random) {
    const sum2 = bodies.reduce((s, b) => s + weights[b], 0) || 1;
    function round(candidates) {
      const rows2 = candidates.map(({ id }) => ({ id, total: 0, m: 0, d: 0, c: 0 }));
      for (const body of bodies) {
        const sd = !ct.noise ? 0 : body === "m" ? 1.5 + (100 - turnout) / 25 : body === "d" ? 2.5 : 1.5;
        const values = round100(candidates.map((c) => Math.max(0, c[body] + (c[body] > 0 ? gaussian(random) * sd : 0))));
        rows2.forEach((row, i) => {
          row[body] = values[i];
          row.total += values[i] * weights[body] / sum2;
        });
      }
      round100(rows2.map((r) => r.total)).forEach((x, i) => {
        rows2[i].total = x;
      });
      rows2.sort((a, b) => b.total - a.total);
      return { turnout, rows: rows2 };
    }
    if (!ct.cands.length) return null;
    const base = Object.fromEntries(ct.cands.map((c) => [c.id, c]));
    const first = round(ct.cands), rounds = [first];
    if (ct.runoff && first.rows.length > 2 && first.rows[0].total <= 50) {
      const [a, b] = first.rows.slice(0, 2).map((row) => ({ ...base[row.id], ...row }));
      for (const body of bodies) for (const other of first.rows.slice(2)) {
        const fid = base[other.id].fid;
        const [ta, tb] = normalize([105 - tension(fid, a.fid), 105 - tension(fid, b.fid)]);
        a[body] += other[body] * ta / 100;
        b[body] += other[body] * tb / 100;
      }
      rounds.push(round([a, b]));
    }
    const [winner, second] = rounds[rounds.length - 1].rows;
    const gap = second ? r1$2(winner.total - second.total) : 100;
    const rival = second ? base[second.id].fid : "";
    return {
      rounds,
      winner: winner.id,
      gap,
      rival,
      cohesion: second ? -r1$2(clamp$3((25 - gap) / 3, -3, 8)) : 2,
      tension: second && String(base[winner.id].fid) !== String(rival) ? Math.round(clamp$3((40 - gap) / 4, 0, 10)) : 0
    };
  }
  function motionYes(blocs, weights, sharesOf, positions) {
    const sum2 = bodies.reduce((s, b) => s + weights[b], 0) || 1;
    return bodies.reduce((s, body) => {
      const sh = sharesOf(body);
      return s + weights[body] / sum2 * blocs.reduce((n, b) => n + sh[b.id] / 100 * percent(positions[b.id], 50), 0);
    }, 0);
  }
  function decideMotion(appointed, support2, random = Math.random) {
    const yes = appointed ? 100 : r1$2(clamp$3(support2 + gaussian(random) * 2));
    return { yes, passed: yes > 50, cohesion: appointed || Math.abs(yes - 50) < 5 ? -2 : yes > 70 ? 1.5 : 0 };
  }
  function dissentChance(position, cohesion, binding) {
    return (1 - percent(position, 80) / 100) * (1 - cohesion / 100 * (binding ? 0.85 : 0.45));
  }
  function splitPlan(picks, s, shares2, total) {
    const auto = r1$2(s.fids.length ? s.fids.reduce((n, id) => n + (shares2[id] || 0), 0) * s.follow / 100 : picks.length / (total || 1) * 50);
    return { picks, share: s.share ?? auto, mshare: s.mshare ?? auto, fshare: s.fshare ?? 0, auto };
  }
  const partyPolitics = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    autoSupport,
    contest,
    decideMotion,
    dissentChance,
    motionYes,
    shares,
    splitPlan
  }, Symbol.toStringTag, { value: "Module" }));
  const clamp$2 = (n, min = 0, max = 100) => Math.max(min, Math.min(max, n));
  const same$1 = (a, b) => String(a) === String(b);
  const weight = (p) => p.id === "pm" ? 3 : 1;
  function satisfaction(t, m, seats2) {
    const total = t.members.reduce((s, x) => s + seats2(x.pid), 0) || 1;
    const fair = seats2(m.pid) / total;
    const mine = t.posts.length ? t.posts.reduce((s, p) => s + (same$1(p.pid, m.pid) ? weight(p) : 0), 0) / t.posts.reduce((s, p) => s + weight(p), 0) : fair;
    let score2 = 50 + clamp$2((mine - fair) * 120, -35, 35) - (m.ask - 50) * 0.4;
    for (const i of t.items) {
      const sign = i.status === "agreed" ? 1 : i.status === "dropped" ? -1 : 0;
      const own = same$1(i.by, m.pid);
      if (own || i.pos[m.pid] === "yes") score2 += sign * (own ? 12 : 5);
      if (i.pos[m.pid] === "no") score2 -= sign * 12;
    }
    return clamp$2(score2);
  }
  function negotiate$1(t, seats2, random = Math.random) {
    const events = [];
    t.round++;
    for (const i of t.items) {
      if (i.status !== "open") continue;
      let yes = 0, no = 0;
      for (const m of t.members) {
        const pos = same$1(i.by, m.pid) ? "yes" : i.pos[m.pid];
        const w = Math.sqrt(seats2(m.pid) || 1);
        if (pos === "yes") yes += w;
        if (pos === "no") no += w;
      }
      const roll = random();
      if (roll < (yes + 0.5) / (yes + no + 1) * 0.7) {
        i.status = "agreed";
        events.push({ kind: "hAgree", text: i.text });
      } else if (no > yes && roll > 0.85) {
        i.status = "dropped";
        events.push({ kind: "hDrop", text: i.text });
      }
    }
    for (const m of t.members) {
      m.ask = clamp$2(m.ask + (satisfaction(t, m, seats2) < 40 ? -4 : -2) + (random() - 0.5) * 4, 10, 90);
      m.sat = Math.round(satisfaction(t, m, seats2) * 10) / 10;
    }
    const unhappy = t.members.find((m) => m.sat < 22 && !same$1(m.pid, t.lead));
    if (unhappy && t.round > 2 && random() < 0.35) {
      t.members = t.members.filter((m) => m !== unhappy);
      for (const post of t.posts) if (same$1(post.pid, unhappy.pid)) post.pid = "";
      events.push({ kind: "hLeave", pid: unhappy.pid });
    }
    return events;
  }
  function distribute(t, seats2) {
    const weights = Object.fromEntries(t.members.map((m) => [m.pid, seats2(m.pid) || 0.1]));
    const rest = t.posts.filter((p) => p.id !== "pm");
    const counts = largestRemainderAlloc(Object.entries(weights).map(([id, w]) => ({ id, w })), rest.length);
    const order = Object.entries(counts).flatMap(([pid, n]) => Array.from({ length: n }, (_, i) => ({ pid, at: (i + 0.5) / n })));
    order.sort((a, b) => a.at - b.at);
    rest.forEach((p, i) => {
      p.pid = order[i]?.pid ?? "";
    });
    for (const post of t.posts) if (post.id === "pm") post.pid = t.lead;
  }
  function promise(trust, author, status2) {
    const delta = status2 === "kept" ? 8 : status2 === "broken" ? -15 : 0;
    for (const id of Object.keys(trust)) trust[id] = clamp$2(trust[id] + delta * (same$1(author, id) ? 1.5 : 0.8));
  }
  function monthlyTrust(value, approval, months, random = Math.random) {
    const trend = approval < 30 ? -1.2 : approval > 55 ? 0.4 : -0.2;
    return clamp$2(value + (trend + (random() - 0.5) * 2) * months);
  }
  const negotiations = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    distribute,
    monthlyTrust,
    negotiate: negotiate$1,
    promise,
    satisfaction
  }, Symbol.toStringTag, { value: "Module" }));
  const same = (a, b) => String(a) === String(b);
  const bench = (court) => court.judges.filter((j) => j.status === "on");
  function required(all, pct) {
    return pct === 51 ? Math.floor(all / 2) + 1 : Math.ceil(all * (pct === 67 ? 2 / 3 : pct / 100) - 1e-9);
  }
  function passes(k, pct) {
    return k.all > 0 && k.y >= required(k.all, pct);
  }
  function count(rows2) {
    const result = { y: 0, n: 0, all: 0 };
    for (const row of rows2) {
      const seats2 = Number(row.n) || 0;
      result.all += seats2;
      if (row.v === "yes") result.y += seats2;
      if (row.v === "no") result.n += seats2;
    }
    return result;
  }
  function ballots(court, merit, against, old = {}, regime2 = false, random = Math.random) {
    const votes = { ...old }, k = court.indep / 100;
    for (const j of bench(court)) {
      if (votes[j.id]?.set) continue;
      const bias = against ? 100 - j.lean : j.lean;
      const score2 = k * merit + (1 - k) * bias + (regime2 ? against ? -25 : 25 : 0);
      votes[j.id] = { v: random() < Math.max(2, Math.min(98, score2)) / 100 ? "yes" : "no", set: false, note: votes[j.id]?.note || "" };
    }
    return votes;
  }
  function tally$1(court, votes) {
    const k = count(bench(court).map((j) => ({ n: 1, v: votes[j.id]?.v })));
    return { ...k, pass: passes(k, court.need) };
  }
  function retire(court, now) {
    const expired = court.judges.filter((j) => j.end && j.end <= now);
    if (expired.length) {
      court.judges = court.judges.filter((j) => !expired.includes(j));
      if (court.judges.length && !court.judges.some((j) => j.chief)) court.judges[0].chief = true;
    }
    return expired;
  }
  function confirm(court, lean, k) {
    if (court.confirm && k.y <= k.n) return false;
    court.indep = Math.max(0, Math.min(100, court.indep - Math.max(0, Math.abs(lean - 50) - 25) * 0.15));
    return true;
  }
  function review(court, c, struck, now) {
    const t = tally$1(court, c.votes);
    c.status = "done";
    c.done = now;
    c.y = t.y;
    c.n = t.n;
    c.who = bench(court).map(({ id, name }) => ({ id, name }));
    if (c.kind === "law") {
      c.result = t.pass ? "struck" : "upheld";
      if (t.pass) struck[c.ref] = now || 1;
    } else c.result = t.pass ? "dissolved" : "keep";
    return t;
  }
  function motion(c, k, rule, court, now) {
    const ok = passes(k, rule.quorum);
    c.y = k.y;
    c.n = k.n;
    c.at = now;
    c.status = ok ? "court" : "failed";
    if (ok && rule.suspend && c.kind === "judge") {
      const judge = court.judges.find((j) => same(j.id, c.ref));
      if (judge) judge.status = "susp";
    }
    return ok;
  }
  function verdict(c, ok, now, court, offices2) {
    c.status = ok ? "removed" : "dismissed";
    c.done = now;
    if (c.kind === "judge") {
      if (ok) court.judges = court.judges.filter((j) => !same(j.id, c.ref));
      else {
        const j = court.judges.find((j2) => same(j2.id, c.ref));
        if (j) j.status = "on";
      }
    } else if (ok) {
      const post = c.kind === "president" ? offices2.president : c.kind === "pm" ? offices2.pm : offices2.cabinetMembers.find((m) => m.id != null && same(m.id, c.ref));
      if (post) {
        post.name = "";
        post.photo = "";
        post.linkedSeat = null;
        delete post.personId;
        if (c.kind !== "minister") post.partyId = null;
      }
    }
  }
  const judiciary = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    ballots,
    bench,
    confirm,
    count,
    motion,
    passes,
    required,
    retire,
    review,
    tally: tally$1,
    verdict
  }, Symbol.toStringTag, { value: "Module" }));
  const clamp$1 = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
  const r1$1 = (v) => Math.round(v * 10) / 10;
  const support = { yes: 0.85, neutral: 0.5, no: 0.15 };
  function referendumArea(r, area, shares2, random = Math.random) {
    const entries = Object.entries(shares2);
    const base = entries.length ? entries.reduce((n, [id, w]) => n + w * (support[r.stances[id]] ?? 0.5), 0) : 0.5;
    const local = area.key !== null;
    const yesShare = clamp$1(base + (random() * 2 - 1) * (local ? 0.06 : 0.04), 0.01, 0.99);
    const voters = Math.round(area.electorate * (clamp$1(r.turnout + (random() * 2 - 1) * (local ? 6 : 4), 5, 100) / 100));
    const yes = Math.round(voters * yesShare);
    return { ...area, voters, yes, no: voters - yes };
  }
  function referendumResult(r, parts) {
    const electorate = parts.reduce((n, p) => n + p.electorate, 0);
    const voters = parts.reduce((n, p) => n + p.voters, 0);
    const yes = parts.reduce((n, p) => n + p.yes, 0), no = voters - yes;
    const quorumFail = r.quorumOn && (electorate ? voters / electorate * 100 : 0) < r.quorum;
    return { electorate, voters, yes, no, quorumFail, passed: !quorumFail && yes > no };
  }
  const methods = {
    phone: { dk: 1, err: 1 },
    ars: { dk: 0.5, err: 1.15 },
    online: { dk: 0.7, err: 1.25 },
    face: { dk: 1.2, err: 1 },
    mixed: { dk: 0.85, err: 1.05 }
  };
  const margin = (n) => r1$1(98 / Math.sqrt(Math.max(1, n)));
  function fit(rows2, values) {
    const sum2 = values.reduce((a, b) => a + b, 0) || 1;
    const out = values.map((x) => r1$1(x / sum2 * 100));
    const big = out.indexOf(Math.max(...out));
    if (big >= 0) out[big] = r1$1(out[big] + 100 - out.reduce((a, b) => a + b, 0));
    rows2.forEach((row, i) => {
      row.value = out[i] || 0;
    });
  }
  function sample(p, bias = {}, random = Math.random) {
    const fx = methods[p.method];
    const values = p.rows.map((row) => {
      const t = (row.actual ?? row.value) * (row.key === "dk" ? fx.dk : 1);
      const sd = Math.sqrt(clamp$1(t) * (100 - clamp$1(t)) / p.n) * fx.err;
      const b = Number(bias[p.kind === "approval" ? "gov" : row.key]);
      const shift2 = row.key === "dk" || !Number.isFinite(b) ? 0 : clamp$1(b, -20, 20) * (row.key === "no" ? -1 : 1);
      let u = 0;
      while (!u) u = random();
      const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
      return Math.max(0, t + z * sd + shift2);
    });
    fit(p.rows, values);
  }
  function power(o) {
    const reach = clamp$1(o.reach) / 100;
    const exposure = reach / (0.18 + 0.4 * reach);
    return clamp$1(o.influence / 50 * (0.5 + o.trust / 100) * exposure, 0, 4);
  }
  function factor(o, preference, delta, government2, freedom) {
    const s = preference / 100;
    const k = power(o) * (delta > 0 ? 1 + 0.5 * s : 1 - 0.5 * s);
    return delta > 0 && government2 ? k * Math.min(1, 0.5 + freedom / 140) : k;
  }
  function censorship(a, c, government2, exists) {
    if (!c.on) return null;
    if (c.types.includes(a.type)) return { kind: "type" };
    if (c.gov && a.effects?.some((e) => Number(e.delta) < 0 && government2(e))) return { kind: "government" };
    const ids = new Set((a.links?.parties || []).map(String));
    for (const ef of a.effects || []) if (ef.target === "party") ids.add(String(ef.partyId));
    const id = c.parties.find((id2) => exists(id2) && ids.has(String(id2)));
    return id == null ? null : { kind: "party", id };
  }
  function shift(state, key, dc, dm, two) {
    const c = Number(state.approval[key]) || 0, m = two ? Number(state.approvalMig[key]) || 0 : c;
    state.approval[key] = r1$1(clamp$1(c + dc));
    state.approvalMig[key] = two ? r1$1(clamp$1(m + dm)) : state.approval[key];
    return { d: state.approval[key] - c, m: state.approvalMig[key] - m };
  }
  function partyEffect(store, districts, pid, delta, active2, ch, keys) {
    const log = [];
    if (!keys) {
      for (const chamber of active2) {
        const st = store[chamber];
        if (!st) continue;
        const cur = st[pid] ??= { prob: 0, err: 0 };
        const before = Number(cur.prob) || 0;
        cur.prob = r1$1(clamp$1(before + delta));
        log.push({ k: "prob", ch: chamber, pid, d: cur.prob - before });
      }
    } else for (const key of keys) {
      const t = districts[key] ??= { house: {}, senate: {}, third: {} };
      const row = t[ch] ??= {};
      const before = Number(row[pid]) || 0;
      row[pid] = r1$1(clamp$1(before + delta));
      log.push({ k: "tend", key, ch, pid, d: row[pid] - before });
    }
    return log;
  }
  function revert(store, districts, l) {
    if (l.k === "prob") {
      const cur = store[l.ch]?.[l.pid];
      if (cur) cur.prob = r1$1(clamp$1((Number(cur.prob) || 0) - l.d));
    } else if (l.k === "tend") {
      const row = districts[l.key]?.[l.ch];
      if (row && Object.hasOwn(row, l.pid)) row[l.pid] = r1$1(clamp$1((Number(row[l.pid]) || 0) - l.d));
    }
  }
  function economicEffect(e, scale2) {
    const g = Number(e.growth), u = Number(e.unemp), i = Number(e.infl);
    let change = 0;
    if (Number.isFinite(g)) change += (g - 2) * 0.3;
    if (Number.isFinite(u)) change -= (u - 5) * 0.2;
    if (Number.isFinite(i)) change -= Math.max(0, i - 3) * 0.25;
    return change * (Number(scale2) || 0);
  }
  const opinion = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    censorship,
    economicEffect,
    factor,
    fit,
    margin,
    partyEffect,
    power,
    referendumArea,
    referendumResult,
    revert,
    sample,
    shift
  }, Symbol.toStringTag, { value: "Module" }));
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
  const r1 = (v) => Math.round(v * 10) / 10;
  const sum = (values) => values.reduce((a, b) => a + b, 0);
  const labor = (d) => d.pop * (d.age?.[1] ?? 0.66);
  function nationalFromDist(S2, keys) {
    let L = 0, P = 0, gdp = 0, un = 0, mood = 0, old = 0, manuf = 0, agri = 0, income = 0;
    for (const k of keys) {
      const d = S2.dist[k];
      if (!d) continue;
      const lab = labor(d);
      L += lab;
      P += d.pop;
      gdp += d.gdp;
      un += d.unemp * lab;
      mood += d.mood * d.pop;
      old += (d.age?.[2] ?? 0.17) * d.pop;
      manuf += d.ind[1] * d.gdp;
      agri += d.ind[0] * d.gdp;
      income += d.income * d.pop;
    }
    L = L || 1;
    P = P || 1;
    return {
      gdp,
      unemp: un / L,
      mood: mood / P,
      old: old / P,
      manuf: manuf / (gdp || 1),
      agri: agri / (gdp || 1),
      income: income / P
    };
  }
  const taxRevenue = (t, rate2) => Math.max(0, t.base * rate2 * (1 - Math.pow(rate2 / t.L, 2)));
  function effTaxes(S2) {
    const out = { ...S2.taxes };
    (S2.temps || []).forEach((tp) => {
      if (tp.type === "taxcut") {
        out.income = (out.income || 0) - 3;
        out.vat = (out.vat || 0) - 2;
      }
      if (tp.type === "taxhike") {
        out.income = (out.income || 0) + 3;
        out.vat = (out.vat || 0) + 2;
      }
    });
    Object.keys(out).forEach((k) => {
      out[k] = Math.max(0, out[k]);
    });
    return out;
  }
  function effSpend(S2, items) {
    const out = {};
    items.forEach((d) => {
      out[d.id] = Math.max(0, S2.spend[d.id] ?? d.s0);
    });
    return out;
  }
  function budgetOf(S2, nat, keys, defs, items, vp, zoneCost) {
    const taxes = effTaxes(S2), spend = effSpend(S2, items);
    const rev = {}, tide = 1 + 0.012 * clamp(S2.nat.gap || 0, -10, 10);
    defs.forEach((t) => {
      rev[t.id] = taxRevenue(t, taxes[t.id] ?? t.rate0) * tide;
    });
    rev._other = 1;
    if (vp != null) {
      const hp = sum(keys.map((k) => S2.dist[k]?.pop || 0)) || 1;
      rev._tribute = Math.min(5, (S2.tribute || 0) / 100 * (vp / hp) * 30);
    }
    const N = nationalFromDist(S2, keys);
    const aging = S2.ageFrom == null || !Number(S2.settings.cycle ?? 1) ? 0 : clamp((S2.clock || 0) - S2.ageFrom, 0, 40) * 0.02;
    const mand = {
      interest: S2.nat.debt * S2.nat.yield / 100,
      pension: N.old * 25 * (1 + aging),
      unemp: nat.unemp * 0.15
    };
    if (zoneCost) mand.zones = zoneCost;
    return {
      rev,
      spend,
      mand,
      totalRev: sum(Object.values(rev)),
      totalSpend: sum(Object.values(spend)) + sum(Object.values(mand))
    };
  }
  function revolutionTarget(kind) {
    if (kind === "communist") return 0.35;
    if (kind === "democratic") return 0.65;
    return null;
  }
  const fiscal = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    budgetOf,
    effSpend,
    effTaxes,
    labor,
    nationalFromDist,
    revolutionTarget,
    taxRevenue
  }, Symbol.toStringTag, { value: "Module" }));
  function councilSize(pop) {
    const n = clamp(Math.round(Math.cbrt(pop) / 2.2), 15, 201);
    return n % 2 ? n : n + 1;
  }
  function elect(base, head, seats2, noise, threshold, direct, allot, random) {
    const votes = {};
    Object.entries(base).forEach(([pid, v]) => {
      const home = String(head.pid) === pid ? (head.fav - 50) * 0.12 : 0;
      votes[pid] = v > 0 ? Math.max(
        0,
        v + home + (random() - 0.5) * 2 * noise * Math.min(1, v / 10)
      ) : 0;
    });
    const all = sum(Object.values(votes)) || 1;
    Object.keys(votes).forEach((k) => {
      votes[k] = votes[k] / all * 100;
    });
    const pass = Object.fromEntries(
      Object.entries(votes).filter(([, v]) => v >= threshold)
    ), use = Object.keys(pass).length ? pass : votes;
    const comp = allot(use, seats2);
    const best = Object.entries(direct ? votes : comp).sort(
      (x, y) => y[1] - x[1]
    )[0];
    return { votes, comp, winner: best?.[0] };
  }
  function tally(sides) {
    const count2 = (vote) => sum(sides.filter((x) => x.v === vote).map((x) => x.n));
    const y = count2("yes"), n = count2("no");
    return { y, n, ok: y > n };
  }
  function effect(u, o, s) {
    let growth = 0;
    const sp = u.budget.spend;
    if (o.kind === "welfare") {
      sp.welfare = r1(clamp(sp.welfare + 0.3 * s, 0, 20));
      u.head.fav = clamp(u.head.fav + 2 * s);
    }
    if (o.kind === "business") {
      u.budget.tax = r1(clamp(u.budget.tax - 0.2 * s, 0, 30));
      growth = 0.02 * s;
    }
    if (o.kind === "environment") {
      sp.admin = r1(clamp(sp.admin + 0.1 * s, 0, 20));
      u.head.fav = clamp(u.head.fav + s);
    }
    if (o.kind === "order") {
      sp.safety = r1(clamp(sp.safety + 0.2 * s, 0, 20));
    }
    if (o.kind === "tax") {
      u.budget.tax = r1(clamp(u.budget.tax + 0.5 * s, 0, 30));
      u.head.fav = clamp(u.head.fav - 2 * s);
    }
    return growth;
  }
  function month(u, balance, months, m, random) {
    const b = u.budget;
    b.debt = Math.max(
      0,
      Math.round(
        (b.debt - balance / months * m + b.debt * 0.02 / months * m) * 100
      ) / 100
    );
    const want = 50 + (b.spend.welfare - 1.8) * 5 + (b.spend.edu - 2.2) * 3 - (b.tax - 4) * 4 - Math.max(0, b.debt - 40) * 0.3;
    u.head.fav = r1(
      clamp(
        u.head.fav + (want - u.head.fav) * Math.min(1, 0.06 * m) + (random() - 0.5) * 2
      )
    );
  }
  function central(unit, action, federal) {
    unit.status = {
      suspend: "suspended",
      dissolve: "dissolved",
      restore: "normal"
    }[action];
    if (action === "restore") return 0;
    if (action === "dissolve") unit.comp = {};
    unit.head.fav = clamp(unit.head.fav + 6);
    return federal ? -3 : -1.5;
  }
  const localGovernment = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    central,
    councilSize,
    effect,
    elect,
    month,
    tally
  }, Symbol.toStringTag, { value: "Module" }));
  function conflicts(posts, key, chamber, id, chamberOf, holder) {
    return posts.filter(
      (o) => o.key !== key && ["district", "list", "independent"].includes(o.kind) && chamberOf(o) === chamber && holder(o) === id
    );
  }
  function lineage(events, id, all = false) {
    if (all) return events.slice().reverse();
    const linked = /* @__PURE__ */ new Set([String(id)]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const g of events) {
        const ids = [...g.from, ...g.to].map((r) => r.id).filter((i) => i != null).map(String);
        if (ids.some((i) => linked.has(i))) {
          for (const i of ids)
            if (!linked.has(i)) {
              linked.add(i);
              grew = true;
            }
        }
      }
    }
    return events.filter((g) => [...g.from, ...g.to].some((r) => linked.has(String(r.id)))).reverse();
  }
  function damage(e, sev, k) {
    e.trust = clamp(e.trust - sev * 3 * k);
    e.favor = clamp(e.favor - sev * 2 * k);
    e.fame = clamp(e.fame + sev);
    return -r1(sev * 0.15 * k * (0.5 + e.fame / 100));
  }
  function advanceCase(status2, sev, random) {
    if (status2 === "rumour" && random() < 0.3)
      return random() < 0.55 ? "probe" : "cleared";
    if (status2 === "probe" && random() < 0.25)
      return random() < 0.4 + sev * 0.08 ? "trial" : "cleared";
    return status2;
  }
  function rate(e, key, k, base, random) {
    e.fame = Math.round(
      clamp(
        (key.includes("c:president") ? 92 : key.includes("c:pm") ? 86 : [70, 62, 68, 58, 45, 28, 22, 24, 40, 15][k] ?? 15) + (random() - 0.5) * 14
      )
    );
    e.favor = Math.round(clamp(30 + base * 0.35 + (random() - 0.5) * 26));
    e.trust = Math.round(clamp(28 + base * 0.35 + (random() - 0.5) * 26));
  }
  function updateTerms(profile, previous, posts, partyId, now, first, nextId, onCabinet) {
    const current = Object.fromEntries(posts.map((s) => [s.key, s.label]));
    for (const k of Object.keys(previous)) {
      if (k in current) continue;
      const term = profile.career.find((x) => x.k === k && !x.to);
      if (term) term.to = now || 1;
    }
    for (const k of Object.keys(current)) {
      if (k in previous) continue;
      const post = posts.find((s) => s.key === k);
      profile.career.unshift({
        id: nextId(),
        k,
        title: current[k],
        from: first ? null : now,
        to: null,
        kind: post.kind,
        pid: String(post.partyId ?? partyId ?? "")
      });
      profile.career = profile.career.slice(0, 80);
      if (!first && post.kind === "cabinet") {
        profile.fame = clamp(profile.fame + 6);
        onCabinet(current[k]);
      }
    }
    return current;
  }
  const careers = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    advanceCase,
    conflicts,
    damage,
    lineage,
    rate,
    updateTerms
  }, Symbol.toStringTag, { value: "Module" }));
  function risk(total, pop, approval, tension, regime2) {
    const participation = pop > 0 ? clamp(total / pop, 0, 1) : 0;
    const sensitivity = 50 * (0.5 + clamp(tension) / 100);
    const pressure = 100 * (Math.expm1(-sensitivity * participation) / Math.expm1(-sensitivity));
    return clamp(
      pressure + (50 - approval) * 0.5 + tension * 0.5 + (regime2 ? 10 : 0)
    );
  }
  function step$1(p, key, a, size, random) {
    const rough = { watch: 0, talk: -0.02, restrict: 0.01, disperse: 0.05 }[p.stance];
    p.force = clamp(
      p.force * (1 + (a - 1) * 0.035 + rough * 0.6 - 0.012 + (random() - 0.5) * 0.08),
      0,
      3
    );
    p.mood = clamp(
      p.mood + { watch: -0.25, talk: -0.9, restrict: 0.35, disperse: 0.8 }[p.stance] + (random() - 0.5) * 2,
      0,
      100
    );
    const n = size();
    p.size = n;
    p.peak = Math.max(p.peak, n);
    p.hist.push([key, n]);
    if (p.hist.length > 240)
      p.hist = p.hist.filter((_, i) => i % 2 === 0 || i > p.hist.length - 60);
    const chance = { watch: 0.02, talk: 8e-3, restrict: 0.09, disperse: 0.4 }[p.stance] * (0.5 + a / 2) * (p.kind === "march" || p.kind === "sitin" ? 1.4 : 1);
    if (n > 50 && random() < chance)
      return p.stance === "disperse" ? 1 : p.stance === "restrict" ? 0.4 : 0.15;
    return 0;
  }
  const disloyal = (m) => (100 - clamp(Number(m.loyalty) || 0, 0, 100)) / 100;
  function disloyalty(military, exceptId) {
    const list2 = military.filter((m) => m.id !== exceptId);
    if (!list2.length) return 0.4;
    return list2.reduce((a, m) => a + disloyal(m), 0) / list2.length;
  }
  const isTopRole = (m) => /장관|의장|총장|사령관/.test(m.role || "");
  function coupChance(type, opts, ctx) {
    const {
      military,
      president,
      seatShare,
      martial,
      i18n,
      partyById,
      isGovParty,
      support: support2
    } = ctx;
    const militaryDisloyalty = (id) => disloyalty(military, id);
    const f = [];
    const add = (label, v) => {
      f.push({ label, v: Math.round(v) });
    };
    if (type === "military" || type === "counter") {
      const leader = military.find((m) => m.id === opts.leaderId);
      add(i18n("sim.coup.10"), type === "counter" ? 20 : 15);
      if (leader) {
        add(
          i18n("sim.coup.11", {
            role: leader.name || leader.role,
            loyalty: leader.loyalty
          }),
          25 * disloyal(leader)
        );
        if (isTopRole(leader)) add(i18n("sim.coup.12", { role: leader.role }), 10);
      }
      add(i18n("sim.coup.13"), 40 * militaryDisloyalty(leader && leader.id));
      if (type === "military") {
        add(i18n("sim.coup.14"), -25 * seatShare(isGovParty));
        if (martial) add(i18n("sim.coup.15"), -10);
      }
    } else if (type === "party") {
      const p = partyById(opts.partyId);
      add(i18n("sim.coup.10"), 5);
      if (p) {
        add(
          i18n("sim.coup.16", { name: p.name, support: support2(p.id) }),
          0.5 * support2(p.id)
        );
        add(i18n("sim.coup.17", { name: p.name }), 20 * seatShare((x) => x === p));
        const aligned = military.filter((m) => String(m.partyId) === String(p.id));
        if (aligned.length)
          add(
            i18n("sim.coup.18", { aligned: aligned.length }),
            Math.min(25, 8 * aligned.length)
          );
        if (isGovParty(p)) add(i18n("sim.coup.19"), 10);
      }
      add(i18n("sim.coup.20"), 20 * militaryDisloyalty());
      add(
        i18n("sim.coup.14"),
        -20 * seatShare((x) => isGovParty(x) && (!p || x !== p))
      );
    } else if (type === "self") {
      const pp = partyById(president.partyId);
      add(i18n("sim.coup.10"), 20);
      add(i18n("sim.coup.14"), 35 * seatShare(isGovParty));
      if (pp)
        add(
          i18n("sim.coup.21", { name: pp.name, pp: support2(pp.id) }),
          0.3 * support2(pp.id)
        );
      add(i18n("sim.coup.22"), 30 * (1 - militaryDisloyalty()));
      if (martial) add(i18n("sim.coup.23"), 10);
    }
    if (ctx.governanceModifier && ["self", "party", "counter", "military"].includes(type)) {
      const direction = type === "self" ? -1 : 1;
      add(i18n("sim.power.control"), direction * ctx.governanceModifier);
    }
    const total = clamp(Math.round(f.reduce((a, x) => a + x.v, 0)), 5, 95);
    return { factors: f, chance: total };
  }
  function revChance(kind, partyId, partners2, ctx) {
    const {
      parties: parties2,
      partyState,
      junta,
      military,
      isCouncil,
      pname,
      namesOf,
      popShareLed,
      martial,
      i18n,
      partyById,
      isGovParty,
      support: support2
    } = ctx;
    const f = [];
    const add = (label, v) => f.push({ label, v: Math.round(v) });
    add(i18n("sim.revolution.3"), 10);
    if (junta) add(i18n("sim.revolution.4"), 20);
    else if (partyState && kind === "democratic")
      add(isCouncil() ? i18n("sim.revolution.5") : i18n("sim.revolution.6"), 15);
    else {
      const gov = Math.min(
        100,
        parties2.filter(isGovParty).reduce((a, p2) => a + support2(p2.id), 0)
      );
      add(i18n("sim.revolution.7", { gov: Math.round(gov) }), (100 - gov) * 0.3);
    }
    if (martial && !junta) add(i18n("sim.core.46"), 10);
    const bannedN = parties2.filter((p2) => p2.status === "banned").length;
    if (bannedN)
      add(i18n("sim.revolution.8", { bannedN }), Math.min(20, bannedN * 4));
    const p = partyById(partyId);
    if (p)
      add(
        i18n("sim.revolution.9", { pname: pname(p), support: support2(p.id) }),
        support2(p.id) * 0.4
      );
    else if (kind === "communist") add(i18n("sim.revolution.10"), -30);
    if (partners2.length) {
      const s = partners2.reduce((a, x) => a + support2(x.id), 0);
      add(
        i18n("sim.revolution.11", {
          partners: namesOf(partners2),
          s: Math.round(s * 10) / 10
        }),
        s * 0.3
      );
    }
    const bloc = p ? [p, ...partners2] : partners2;
    const share = popShareLed(bloc.length ? bloc.map((x) => x.id) : null);
    const who = bloc.length > 1 ? i18n("sim.revolution.12") : p ? pname(p) + i18n("sim.revolution.13") : bloc.length ? pname(bloc[0]) + i18n("sim.revolution.13") : i18n("sim.revolution.14");
    if (share != null)
      add(
        i18n("sim.revolution.15", { who, share: Math.round(share * 100) }),
        share * 20
      );
    if (military && military.length) {
      const loyal = military.reduce((a, m) => a + (Number(m.loyalty) || 0), 0) / military.length;
      add(
        i18n("sim.revolution.16", { loyal: Math.round(loyal) }),
        -(loyal - 50) * 0.4
      );
    }
    return {
      factors: f,
      chance: clamp(Math.round(f.reduce((a, x) => a + x.v, 0)), 5, 90)
    };
  }
  const unrest = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    coupChance,
    disloyalty,
    revChance,
    risk,
    step: step$1
  }, Symbol.toStringTag, { value: "Module" }));
  const samples = {
    "center": [
      3.7997495978740625,
      3.4298112484278156,
      6.575597258485956,
      12.987549999999999,
      6.8508700000000005,
      5.74076
    ],
    "scale": [
      2.4122963474041725,
      2.8871832183779382,
      4.6958908047411425,
      6.158238555000002,
      7.523327679000001,
      4.220702745
    ],
    "rows": [
      [
        -2.0052669412374904,
        2.606304620847222,
        0.6856788296178448,
        0.4535687048768908,
        0.5418331498057473,
        0.4247338290333067,
        -0.04909073488891137
      ],
      [
        -1.2134229485497547,
        -0.8382950815997743,
        0.6822110419138141,
        -1.564333089748882,
        -0.5190802953787111,
        0.02555671749688874,
        -0.15372985355448227
      ],
      [
        -0.9776884016200886,
        -0.6660783105768765,
        -0.03310308359812315,
        0.6714136745427,
        -0.72267027150583,
        2.7308762573017256,
        -0.20731199936799466
      ],
      [
        -1.207226781320404,
        -0.24203273973121175,
        1.1559990387795995,
        -0.0219857085570854,
        -0.5014100356853538,
        2.717318127157835,
        -0.2609790632985643
      ],
      [
        -0.08045672250613108,
        2.671291189691464,
        1.19109361373564,
        0.22657461598031362,
        0.7328237278702592,
        -0.1865989194243935,
        -0.0994253534064533
      ],
      [
        0.1924498523989952,
        -0.0528280703899484,
        0.7754570736163374,
        0.8014954355064915,
        -0.5070270634879176,
        2.2770540111710624,
        -0.2161038937048555
      ],
      [
        -0.2819818155552556,
        -0.3403954312660121,
        -0.4267243191210602,
        -0.08398100098737367,
        0.2769924393048868,
        -0.43030032691685477,
        -0.0784455892869561
      ],
      [
        0.3864304092664873,
        2.7244083735548794,
        0.11240734153132305,
        1.1793099754147713,
        0.3323355734701942,
        0.8664630893201848,
        -0.12654147828021578
      ],
      [
        0.02862885857117007,
        -0.11822263715135718,
        1.3653111627100778,
        0.40776957046543644,
        -0.014950541380264491,
        0.0034716427956425055,
        -0.15472842496362554
      ],
      [
        0.15232822554885483,
        1.6605869961297288,
        1.714017771259136,
        0.33265200208136225,
        0.030386231555643555,
        2.0998901488345907,
        -0.28077351490142083
      ],
      [
        -1.0767075491159914,
        -0.5946906627851745,
        -0.2876785468653477,
        -0.832028981791442,
        2.0714757896660165,
        -0.6447655824282322,
        -0.033007798009491066
      ],
      [
        -0.6412928379832608,
        1.3722182077524703,
        -0.6444045637631265,
        -0.43294427897384274,
        2.1562672346739604,
        -0.47480915453258066,
        -0.02543809403454285
      ],
      [
        -0.2543274666027558,
        -0.32851549059865404,
        -0.3211614103638958,
        -0.4669859301177508,
        -0.6412611197451964,
        1.850458180999106,
        -0.22387029726445717
      ],
      [
        -0.1655432407151289,
        1.059847871239944,
        -0.10549915302963982,
        0.03347968514195831,
        -0.12291600507562717,
        0.25718809202264936,
        -0.14247911580380423
      ],
      [
        0.4871964205837471,
        1.1246591123222212,
        -0.23391376581257967,
        0.7908294241128175,
        0.9520301666294273,
        -0.29041087582424163,
        -0.08392174426152074
      ],
      [
        -0.23554466971292337,
        0.4278277906524958,
        2.7553610231390597,
        -0.5922854085846103,
        -0.3400593048454352,
        -0.08305305520029366,
        -0.08197538664846885
      ],
      [
        0.4215033832541178,
        -0.4832627034175416,
        -0.8266279713167397,
        2.1302857318869686,
        0.504090643492107,
        -0.01140519895708846,
        -0.07883587933923757
      ],
      [
        0.6229422360169002,
        -0.21096366800777422,
        -0.9707064065404254,
        -0.5850446119514257,
        2.5740900319418634,
        -0.6708560248410051,
        -0.009030741323922509
      ],
      [
        1.0231922906838469,
        2.6796356954892766,
        -0.6411653839042146,
        -0.48592590269767116,
        2.5104207182350735,
        -0.6069130283033193,
        -0.05796778100533695
      ],
      [
        0.20354293717322858,
        0.5109465648014154,
        1.0407010068254325,
        -1.0655984777175664,
        2.2030862990133215,
        -0.28603507171308246,
        -0.03626022407751229
      ],
      [
        2.224791881219278,
        -0.046654881633836486,
        -0.9378810134155657,
        0.3465267945708328,
        2.724974013094115,
        -0.5602813424379167,
        -0.005699721813074224
      ],
      [
        1.7659399931131299,
        -0.29893845074442527,
        0.3118686960359617,
        -0.9882165775520895,
        0.030094623542412074,
        -0.2821458044727979,
        -0.038519979774756685
      ],
      [
        1.941479478425141,
        2.135674504457275,
        0.11260204638496446,
        -0.8777567397801779,
        0.24337866678709363,
        -0.4177545880473837,
        -0.02471471644008496
      ],
      [
        1.0911401863990775,
        -0.3995454488801461,
        -0.4343530658625294,
        1.641768181076647,
        -0.6427693850662001,
        0.7646425295770058,
        -0.11291931927132545
      ]
    ]
  };
  const dependencies = {
    presidential: {
      citizens: 40,
      legislature: 25,
      ruling: 15,
      court: 10,
      army: 10
    },
    parliamentary: {
      legislature: 40,
      ruling: 30,
      citizens: 15,
      local: 10,
      army: 5
    },
    semi: { citizens: 30, legislature: 30, ruling: 20, local: 10, army: 10 },
    party: { ruling: 55, bureau: 20, intel: 15, army: 10 },
    junta: { army: 60, intel: 20, police: 10, ruling: 10 },
    personal: { insiders: 40, intel: 30, army: 20, ruling: 10 },
    theocracy: { religion: 50, court: 15, ruling: 15, citizens: 10, army: 10 },
    absolute: { royal: 45, army: 30, religion: 15, local: 10 },
    constitutional: {
      legislature: 35,
      ruling: 25,
      citizens: 20,
      royal: 10,
      local: 10
    }
  };
  function resolveModel(x) {
    if (typeof x.model === "string" && Object.hasOwn(dependencies, x.model))
      return x.model;
    if (x.regime !== "civil") return x.regime;
    if (x.monarchy || x.government === "monarchy") return "constitutional";
    if (x.government === "presidential" || x.government === "semi")
      return x.government;
    return "parliamentary";
  }
  const phases = ["stable", "contest", "plot", "war", "vacant"];
  const integer = (n, max, base = 0) => typeof n === "number" && Number.isFinite(n) ? Math.floor(clamp(n, 0, max)) : base;
  const text = (s) => typeof s === "string" ? s.slice(0, 100) : "";
  function restoreTransition(raw) {
    const leaders = {};
    for (const [id, l] of Object.entries(raw?.leaders || {})) {
      if (!/^[a-z]+$/.test(id) || !l || id === "constructor") continue;
      leaders[id] = {
        name: text(l.name),
        ageDays: integer(l.ageDays, 36500, 50 * 365),
        generation: integer(l.generation, 9999, 1) || 1,
        term: integer(l.term, 36500),
        bias: clamp(Number(l.bias) || 0, -15, 15)
      };
    }
    return {
      leaders,
      phase: phases.find((p) => p === raw?.phase) ?? "stable",
      days: integer(raw?.days, 365),
      stress: integer(raw?.stress, 100),
      balance: integer(raw?.balance, 100, 50),
      nominee: text(raw?.nominee),
      incumbent: text(raw?.incumbent),
      cooldown: integer(raw?.cooldown, 365),
      history: Array.isArray(raw?.history) ? raw.history.filter(
        (e) => e && Number.isFinite(e.key) && typeof e.kind === "string" && typeof e.actor === "string"
      ).slice(0, 40) : []
    };
  }
  function leaderFor(s, g) {
    const seed = Array.from(g.id).reduce((n, c) => n + c.charCodeAt(0), 0);
    return s.leaders[g.id] ?? {
      name: "",
      ageDays: (45 + seed % 23) * 365,
      generation: 1,
      term: 0,
      bias: 0
    };
  }
  function replaceLeader(s, g) {
    const prev = leaderFor(s, g);
    s.leaders[g.id] = {
      name: "",
      generation: prev.generation + 1,
      term: 0,
      ageDays: (35 + (prev.generation * 7 + g.id.length) % 16) * 365,
      bias: g.politics.hard >= 50 ? -12 : g.satisfaction >= 50 ? 8 : -5
    };
  }
  const successionRules = {
    party: ["ruling", "bureau", "intel"],
    junta: ["army", "police", "intel"],
    personal: ["insiders", "intel", "ruling", "army"],
    theocracy: ["religion", "court", "ruling"],
    absolute: ["royal", "army", "religion"]
  };
  function maintenance(model, pillars) {
    const rule = successionRules[model];
    if (!rule) return { anchor: "", deficit: 0 };
    const backing = (id) => pillars.find((p) => p.id === id)?.backing ?? 50;
    const anchor = rule[0];
    const base = backing(anchor);
    const strength = model === "personal" ? Math.min(base, backing("intel")) : model === "junta" ? 0.75 * base + 0.25 * backing("police") : model === "party" ? 0.6 * base + 0.4 * backing("bureau") : model === "theocracy" ? 0.7 * base + 0.3 * backing("court") : 0.65 * base + 0.35 * backing("army");
    return { anchor, deficit: Math.max(0, 50 - strength) };
  }
  function contenders(s, g) {
    const rule = successionRules[g.model];
    if (!rule) return [];
    return g.groups.filter((a) => a.active && rule.some((id) => id === a.id)).map((a) => {
      const l = leaderFor(s, a);
      const nomination = s.nominee === a.id ? g.model === "personal" ? 24 : 12 : 0;
      const strength = a.influence * 0.25 + a.organization * 0.3 + a.legitimacy * 0.2 + a.loyalty * 0.15 + Math.min(10, l.term / 365) + (a.id === rule[0] ? 12 : 0) + nomination;
      return { id: a.id, score: Math.round(strength) };
    }).sort((a, b) => b.score - a.score);
  }
  function advanceTransition(s, g, days2, emit) {
    const active2 = g.groups.filter((a) => a.active);
    const army = active2.find((a) => a.id === "army");
    const rebels = active2.filter((a) => a.politics.result === "revolt");
    const risk2 = g.maintenance.deficit + g.costs.succession;
    for (let day = 1; day <= integer(days2, 36500); day++) {
      for (const a of active2) {
        const l = s.leaders[a.id] ??= leaderFor(s, a);
        l.ageDays++;
        l.term++;
        if (l.ageDays >= 75 * 365 || l.term >= 12 * 365) {
          replaceLeader(s, a);
          if (s.nominee === a.id) s.nominee = "";
          emit("retire", a.id, day);
        }
      }
      if (s.phase === "vacant") continue;
      if (s.cooldown > 0) {
        s.cooldown--;
        continue;
      }
      if (s.phase === "stable") {
        const armedSplit = rebels.length >= 2 || army.loyalty < 22 && g.legitimacy < 38 && army.organization >= 50;
        const danger = armedSplit || g.maintenance.anchor !== "" && (g.control < 28 || risk2 >= 30);
        s.stress = clamp(s.stress + (danger ? 1 : -2));
        if (s.stress < 45) continue;
        s.phase = armedSplit ? "plot" : "contest";
        s.balance = 50;
        s.days = s.phase === "plot" ? 10 : 30;
        emit(s.phase, "", day);
        continue;
      }
      s.days = Math.max(0, s.days - 1);
      if (s.phase === "war") {
        s.balance = clamp(
          s.balance + Math.round(
            (g.coercion + g.legitimacy + g.administration - 135 - rebels.length * 12) / 30
          )
        );
        if (s.days % 15 === 0) emit("attrition", "", day);
        if (s.days && s.balance > 0 && s.balance < 100) continue;
      } else if (s.days) continue;
      let outcome = "survived", winner = "";
      if (s.phase === "contest") {
        const ranks = contenders(s, g);
        if (!ranks.length) outcome = "cancelled";
        else if (ranks[1] && ranks[0].score - ranks[1].score < 8 + g.costs.succession / 3 && g.control < 50) {
          s.phase = "plot";
          s.days = 10;
          emit("plot", "", day);
          continue;
        } else {
          outcome = "transfer";
          winner = ranks[0].id;
        }
      } else if (s.phase === "plot") {
        const force = army.organization * 0.45 + (100 - army.loyalty) * 0.55;
        const defence = g.control * 0.5 + g.legitimacy * 0.3 + g.administration * 0.2;
        if (force > defence + 25 && rebels.length < 2) {
          outcome = "takeover";
          winner = "army";
        } else if (force >= defence - 10 || rebels.length >= 2) {
          s.phase = "war";
          s.days = 90;
          s.balance = 50;
          emit("war", "", day);
          continue;
        } else outcome = "foiled";
      } else if (s.balance < 50) outcome = "collapse";
      s.phase = outcome === "collapse" ? "vacant" : "stable";
      s.days = 0;
      s.cooldown = 180;
      s.stress = 0;
      s.nominee = "";
      emit(outcome, winner, day);
    }
  }
  const agencies = [
    "cabinet",
    "assembly",
    "election",
    "audit",
    "court",
    "police",
    "intel",
    "army",
    "local",
    "treasury",
    "statistics",
    "press"
  ];
  const durations = { investigation: 21, indictment: 7, trial: 30, conviction: 7 };
  const partners = {
    cabinet: "treasury",
    treasury: "cabinet",
    assembly: "local",
    local: "assembly",
    election: "statistics",
    statistics: "election",
    audit: "court",
    court: "audit",
    police: "intel",
    intel: "police",
    army: "press",
    press: "army"
  };
  const score$1 = (v, fallback = 0) => typeof v === "number" && Number.isFinite(v) ? clamp(v) : fallback;
  function restoreIntegrity(data) {
    return Object.fromEntries(
      agencies.map((id) => {
        const a = data?.[id];
        return [
          id,
          {
            ties: Math.floor(score$1(a?.ties)),
            tip: Math.floor(score$1(a?.tip)),
            budget: score$1(a?.budget, 100),
            staff: score$1(a?.staff, 100),
            expertise: score$1(a?.expertise, 100),
            cases: Array.isArray(a?.cases) ? a.cases.filter((c) => c && Object.hasOwn(durations, c.stage)).map((c) => ({
              stage: c.stage,
              proof: score$1(c.proof),
              days: Math.max(1, Math.min(durations[c.stage], Math.ceil(score$1(c.days))))
            })) : a?.finding === "breach" ? [{ stage: "investigation", days: 21, proof: score$1(a.evidence) }] : [],
            level: score$1(a?.level, 15),
            roll: a?.roll === true,
            burden: score$1(a?.burden),
            disruption: Math.ceil(score$1(a?.disruption)),
            pending: Math.min(14, Math.ceil(score$1(a?.pending))),
            evidence: score$1(a?.evidence),
            finding: a && ["clean", "blocked", "breach", "fixed"].includes(a.finding) ? a.finding : "none",
            checked: Math.ceil(score$1(a?.checked)),
            crisis: a?.crisis === true,
            published: a?.published === true
          }
        ];
      })
    );
  }
  function auditOffice(s, id) {
    const a = s[id];
    if (a.pending || a.finding === "breach") return;
    a.pending = 14;
    a.evidence = a.roll ? 100 : a.level;
  }
  function remedyOffice(s, id) {
    const a = s[id];
    if (a.pending || a.finding !== "breach") return false;
    a.level = clamp(a.level - 35);
    a.roll = false;
    a.burden = 0;
    a.disruption = 0;
    a.crisis = false;
    a.published = false;
    a.finding = "fixed";
    a.checked = 90;
    return true;
  }
  function advanceCases(a, police, justice, emit) {
    if (!a.cases.length) return;
    a.cases = a.cases.filter((c) => {
      if (--c.days > 0) return true;
      switch (c.stage) {
        case "investigation":
          c.proof = c.proof * 0.75 + police * 0.25;
          if (c.proof < 60) {
            emit("declined");
            return false;
          }
          c.stage = "indictment";
          break;
        case "indictment":
          c.stage = "trial";
          break;
        case "trial":
          if (c.proof * 0.75 + justice * 0.25 < 70) {
            emit("acquitted");
            return false;
          }
          c.stage = "conviction";
          break;
        case "conviction": {
          const severe = c.proof >= 85;
          a.level = clamp(a.level - (severe ? 20 : 10));
          if (severe) a.staff = clamp(a.staff - 5);
          else a.disruption = Math.max(a.disruption, 14);
          emit(severe ? "dismissal" : "suspension");
          return false;
        }
      }
      c.days = durations[c.stage];
      emit(c.stage);
      return true;
    });
  }
  function reviewIntegrity(s, ctx, days2) {
    const events = [];
    const freedom = ctx.censored ? 0 : score$1(ctx.freedom, 50);
    const courts = score$1(ctx.independence, 50);
    const total = Number.isFinite(days2) ? clamp(Math.floor(days2), 0, 36500) : 0;
    let offset = 0;
    do {
      const step2 = offset < total ? 1 : 0;
      const quality = clamp(0.55 * (100 - s.audit.level) + 0.45 * courts);
      const police = efficiency(s.police);
      const justice = (courts + efficiency(s.court)) / 2;
      const investigation = ctx.independent && freedom >= 50 && s.press.level < 60;
      if (step2) for (const id of agencies) {
        const other = partners[id];
        if (id > other) continue;
        const a = s[id], b = s[other];
        const prev = a.ties;
        a.ties = b.ties = Math.min(60, clamp(prev + (Math.min(a.level, b.level) >= 55 ? 1 : -2)));
        if (a.ties < 30) {
          a.tip = b.tip = 0;
          continue;
        }
        if (prev < 30) events.push({ id, kind: "collusion", offset: offset + 1 });
        a.level = clamp(a.level + 0.05);
        b.level = clamp(b.level + 0.05);
        a.tip = b.tip = clamp(a.tip + (investigation ? 3 : courts >= 60 ? 1 : 0));
        if (a.tip >= 100) {
          for (const target of [id, other]) {
            const office2 = s[target];
            office2.ties = office2.tip = 0;
            auditOffice(s, target);
            if (office2.pending) office2.evidence = clamp(Math.max(office2.level, office2.evidence) + 15);
            events.push({ id: target, kind: "whistle", offset: offset + 1 });
          }
        }
      }
      for (const id of agencies) {
        const a = s[id];
        const emit = (kind) => events.push({ id, kind, offset });
        if (a.level >= 70 && !a.crisis) {
          a.crisis = true;
          a.published = false;
          if (!a.pending && a.finding !== "breach") auditOffice(s, id);
          a.evidence = Math.max(a.evidence, a.level);
          emit("opened");
        }
        if (a.crisis && !a.published && investigation && id !== "press") {
          a.published = true;
          emit("report");
        }
        if (!step2) continue;
        a.disruption = Math.max(0, a.disruption - step2);
        if (id !== "election") {
          a.burden = clamp(a.burden + step2 * (a.level + shortage(a) * 0.5 - 50) / 30);
          if (a.burden >= 100) {
            a.burden = 0;
            a.disruption = 60;
            if (id === "audit") {
              for (const other of agencies) {
                if (s[other].pending)
                  s[other].pending = Math.min(14, s[other].pending + 5);
              }
            }
            emit("failure");
          }
        }
        a.checked = Math.max(0, a.checked - step2);
        advanceCases(a, police, justice, (kind) => events.push({ id, kind, offset: offset + 1 }));
        if (a.pending) {
          a.pending = Math.max(0, a.pending - step2);
          if (!a.pending) {
            const independentReview = id === "audit" ? courts : Math.max(quality, courts * 0.8);
            a.finding = independentReview - (a.ties >= 30 ? 25 : 0) < 35 ? "blocked" : a.evidence >= 50 ? "breach" : "clean";
            a.checked = a.finding === "blocked" ? 0 : 90;
            events.push({ id, kind: a.finding, offset: offset + step2 });
            if (a.finding === "breach") {
              a.cases.push({ stage: "investigation", days: durations.investigation, proof: a.evidence });
              events.push({ id, kind: "investigation", offset: offset + step2 });
            }
            if (a.roll && a.finding === "breach")
              events.push({ id, kind: "confirmed", offset: offset + step2 });
          }
        }
        const oversight = (id === "audit" ? courts : quality) * 0.65 + freedom * 0.35;
        const drift = (50 - oversight) / 60 + (ctx.censored ? 0.25 : 0);
        a.level = clamp(a.level + step2 * drift / 30);
      }
      if (!step2) break;
      offset += step2;
    } while (offset <= total);
    return events;
  }
  function institutionalEffects(s) {
    const risk2 = (id) => s ? (100 - efficiency(s[id])) / 100 : 0;
    const hidden = (id) => s?.[id].checked || s?.[id].published ? 0 : risk2(id);
    return {
      administration: 6 * risk2("cabinet") + 5 * risk2("treasury") + 4 * risk2("local"),
      legitimacy: 4 * risk2("assembly") + 3 * risk2("election") + 4 * risk2("court") + (s?.election.crisis ? 6 : 0),
      coercion: 5 * risk2("police") + 5 * risk2("army"),
      information: 6 * risk2("intel") + 6 * risk2("statistics") + 4 * risk2("press") + 4 * risk2("audit"),
      bias: hidden("cabinet") * 10,
      military: hidden("army") * 18,
      growth: hidden("statistics") * 3,
      verified: (id) => !!(s?.[id].checked || s?.[id].published)
    };
  }
  function shortage(a) {
    return (100 - (a.coverage ?? a.budget)) * 0.3 + (100 - a.staff) * 0.4 + (100 - a.expertise) * 0.3;
  }
  function efficiency(a) {
    return clamp(100 - shortage(a) - Math.max(0, a.level - 15) - (a.disruption ? 15 : 0));
  }
  function electionIncident(a, random, independence = 75) {
    if (a.level < 40 && shortage(a) < 25) return;
    const risk2 = (100 - efficiency(a)) / 100;
    if (random() >= risk2) return;
    const kind = a.level >= 70 && random() < risk2 * (0.5 + (75 - independence) / 200) ? "roll" : "shortage";
    const loss = Math.max(1, Math.round(risk2 * (kind === "roll" ? 4 : 8)));
    return { kind, loss };
  }
  const profiles$1 = {
    purge: [5, 0, 7, 2, 6],
    crackdown: [0, 6, 1, 7, 3],
    fraud: [3, 0, 2, 8, 4],
    exposed: [0, 0, 3, 12, 6],
    patronage: [4, 0, 6, 2, 5]
  };
  function ageCosts(entries, elapsed, now, between) {
    if (!Array.isArray(entries)) return [];
    const days2 = Number.isFinite(elapsed) ? Math.max(0, Math.floor(elapsed)) : 0;
    return entries.filter(
      (e) => e && typeof e.kind === "string" && Object.hasOwn(profiles$1, e.kind) && (e.key == null || Number.isSafeInteger(e.key)) && Number.isFinite(e.age) && e.age >= 0
    ).map((e) => ({
      ...e,
      age: e.age + (now && e.key && between ? clamp(between(e.key, now) - e.age, 0, days2) : days2)
    })).filter((e) => e.age < 1080).slice(0, 128);
  }
  function politicalCosts(entries = []) {
    let loyalty = 0, coercion = 0, administration = 0, legitimacy = 0, succession = 0;
    for (const { kind, age } of entries) {
      const [l, c, a, g, s] = profiles$1[kind];
      const early = Math.max(0, 1 - age / 90);
      const late = Math.max(0, Math.min((age - 30) / 150, 1, (1080 - age) / 720));
      loyalty += l * early;
      coercion += c * early;
      administration += a * late;
      legitimacy += g * (kind === "exposed" ? Math.max(early, late) : late);
      succession += s * late;
    }
    return {
      loyalty: clamp(loyalty, 0, 15),
      coercion: clamp(coercion, 0, 15),
      administration: clamp(administration, 0, 35),
      legitimacy: clamp(legitimacy, 0, 40),
      succession: clamp(succession, 0, 30)
    };
  }
  function externalSources(rows2 = []) {
    const sources = {
      suzerain: [],
      ally: [],
      enemy: [],
      org: [],
      capital: []
    };
    if (!Array.isArray(rows2)) return sources;
    const home = rows2.find((r) => r?.self);
    if (!home) return sources;
    if (typeof home.memberships === "string")
      sources.org = [
        ...new Set(
          home.memberships.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean)
        )
      ];
    for (const r of rows2) {
      if (!r || r.self || r.id == null || String(r.id) === String(home.id))
        continue;
      const name = typeof r.name === "string" && r.name.trim() || String(r.id);
      if (r.relation === "overlord") sources.suzerain.push(name);
      else if (r.relation === "war" || r.relation === "hostile")
        sources.enemy.push(name);
      else if (r.relation === "ally" || !r.relation && home.bloc && home.defenseBloc === home.bloc && r.bloc === home.bloc)
        sources.ally.push(name);
      if (r.investor === true) sources.capital.push(name);
    }
    return sources;
  }
  const duration = {
    deal: 90,
    partial: 45,
    walkout: 60,
    strike: 30,
    purge: 90,
    revolt: 90
  };
  const days = (v, max) => Number.isFinite(v) ? Math.trunc(clamp(v, 0, max)) : 0;
  function readPolitics(s) {
    const result = s?.result && Object.hasOwn(duration, s.result) ? s.result : void 0;
    const remaining = result ? days(s.remaining, duration[result]) : 0;
    const waiting = remaining ? 0 : days(s?.waiting ?? 0, 14);
    return {
      hard: Number.isFinite(s?.hard) ? clamp(s.hard, 5, 95) : 40,
      waiting,
      counter: !!waiting && s?.counter === true,
      remaining,
      result: remaining ? result : void 0
    };
  }
  function politicalEffects(s) {
    const win = s.result === "deal" ? 1 : s.result === "partial" ? 0.5 : 0;
    const exit = s.result === "walkout", revolt = s.result === "revolt", purge = s.result === "purge";
    return {
      relief: 30 * win,
      loyalty: (40 - s.hard) * 0.4 + 12 * win - (exit || revolt ? 45 : s.result === "strike" ? 15 : 0),
      autonomy: 15 * win,
      organization: purge ? -35 : 0,
      control: win ? win === 1 ? -0.8 : -0.2 : exit ? -2 : revolt ? -5 : purge ? -2 : s.result === "strike" ? -1 : 0
    };
  }
  function consequence(id) {
    if (["labor", "bureau", "academia"].includes(id)) return "strike";
    if (["army", "militia", "underground"].includes(id)) return "revolt";
    if (["intel", "ruling", "insiders", "royal"].includes(id)) return "purge";
    return "walkout";
  }
  function finish(a, s, accepted) {
    const result = accepted ?? (s.hard >= 50 ? consequence(a.id) : "walkout");
    const shift2 = result === "purge" ? -40 : accepted ? -15 : 15;
    return {
      ...s,
      hard: clamp(s.hard + shift2, 5, 95),
      waiting: 0,
      counter: false,
      result,
      remaining: duration[result]
    };
  }
  function negotiate(a, saved, choice) {
    const s = readPolitics(saved);
    if (!a.active || !s.waiting) return;
    if (choice === "accept") return finish(a, s, "deal");
    if (choice === "reject") return finish(a, s);
    if (choice !== "offer" || s.counter) return;
    if (s.hard < 50) return finish(a, s, "partial");
    return { ...s, counter: true, waiting: Math.min(s.waiting, 7) };
  }
  function advanceGroup(a, saved, elapsed) {
    const s = readPolitics(saved);
    const n = days(elapsed, 366);
    if (!a.active || !n) return s;
    const target = clamp(
      40 + (50 - a.satisfaction) * 0.8 + (50 - a.loyalty) * 0.4 + (a.organization + a.autonomy - 100) * 0.15,
      5,
      95
    );
    s.hard += (target - s.hard) * (1 - Math.exp(-n / 21));
    if (s.remaining) {
      s.remaining = Math.max(0, s.remaining - n);
      if (!s.remaining) s.result = void 0;
      else return s;
    }
    if (s.waiting) {
      if (a.satisfaction >= 60) return { ...s, waiting: 0, counter: false };
      if (n >= s.waiting) return finish(a, s);
      s.waiting -= n;
    } else if (a.satisfaction < 40 && s.hard >= 45) {
      s.waiting = 14;
    }
    return s;
  }
  function delegatedGroup(a, saved, elapsed) {
    const respond = (s) => {
      if (!s.waiting) return s;
      const choice = s.counter || s.hard >= 50 ? "accept" : "offer";
      return negotiate(a, s, choice) ?? s;
    };
    if (!a.active || elapsed <= 0) return readPolitics(saved);
    if (saved.waiting) return respond(saved);
    return respond(advanceGroup(a, saved, elapsed));
  }
  const profiles = [
    ["ruling", "base", "cohesion", "approval", "bureau", 85],
    ["opposition", "base", "speech", "independence", "press", 65],
    ["army", "base", "military", "order", "police", 90],
    ["police", "base", "order", "local", "army", 70],
    ["intel", "base", "-speech", "emergency", "police", 60],
    ["bureau", "base", "independence", "local", "court", 75],
    ["court", "base", "independence", "-emergency", "bureau", 70],
    ["business", "base", "growth", "prices", "capital", 75],
    ["labor", "base", "jobs", "prices", "citizens", 65],
    ["religion", "base", "speech", "order", "local", 45],
    ["press", "base", "speech", "independence", "court", 65],
    ["local", "base", "local", "-emergency", "bureau", 70],
    ["citizens", "base", "jobs", "order", "labor", 90],
    ["royal", "conditional", "crown", "military", "army", 65],
    ["ethnic", "conditional", "local", "speech", "local", 55],
    ["militia", "conditional", "-military", "local", "local", 60],
    ["crime", "conditional", "-independence", "-order", "insiders", 40],
    ["insiders", "conditional", "emergency", "-independence", "intel", 65],
    ["academia", "conditional", "speech", "-emergency", "press", 40],
    ["civic", "conditional", "speech", "local", "citizens", 50],
    ["underground", "conditional", "-emergency", "speech", "opposition", 50],
    ["suzerain", "external", "dependence", "cohesion", "ruling", 85],
    ["ally", "external", "cooperation", "military", "army", 60],
    ["enemy", "external", "concession", "-military", "opposition", 65],
    ["org", "external", "independence", "speech", "court", 50],
    ["capital", "external", "growth", "independence", "business", 65]
  ];
  const index = (value, fallback = 50) => typeof value === "number" && Number.isFinite(value) ? clamp(value) : fallback;
  const scale = (n, base, slope) => typeof n === "number" ? index(50 + (n - base) * slope) : 50;
  function powerGroups(x) {
    const model = resolveModel(x);
    const monarchy = !!x.monarchy || x.regime === "absolute" || model === "absolute" || model === "constitutional";
    const signals = {
      approval: index(x.approval),
      cohesion: index(x.cohesion),
      local: index(x.local),
      military: index(x.military),
      order: 100 - index(x.tension),
      independence: index(x.independence),
      speech: clamp(index(x.freedom) - (x.censorship ? 30 : 0)),
      emergency: x.martial ? 100 : 0,
      crown: monarchy ? 100 : 0,
      growth: scale(x.growth, 2, 8),
      jobs: scale(x.unemployment, 5, -6),
      prices: scale(x.inflation, 2, -6)
    };
    const read = (k) => k.startsWith("-") ? 100 - index(signals[k.slice(1)]) : index(signals[k]);
    const loyalties = {
      army: x.military,
      ruling: x.cohesion,
      local: x.local,
      citizens: x.approval,
      opposition: 30,
      underground: 15,
      enemy: 10,
      insiders: 80,
      ally: 65
    };
    const external = externalSources(x.countries);
    const groups = profiles.map(
      ([id, category, primary, secondary, link, weight2]) => {
        const fixed = category === "base" || id === "royal" && monarchy || id === "insiders" && model === "personal";
        const sources = external[id] ?? [];
        const active2 = fixed || sources.length > 0 || x.active?.[id] === true;
        const t = x.traits?.[id] ?? {};
        const politics = readPolitics(x.politics?.[id]);
        const effect2 = politicalEffects(politics);
        const satisfaction2 = clamp(
          effect2.relief + Math.round(
            0.65 * index(t.priority, read(primary)) + 0.35 * index(t.secondary, read(secondary))
          )
        );
        const loyalty = clamp(
          index(t.loyalty, index(loyalties[id])) + effect2.loyalty + (x.leaders?.[id]?.bias ?? 0)
        );
        const organization = index(
          t.organization,
          id === "citizens" ? 30 : Math.round(weight2 * 0.85)
        );
        const autonomy = index(
          t.autonomy,
          category === "external" ? 95 : id === "court" ? index(x.independence) : 50
        );
        const legitimacy = index(t.legitimacy, id === "crime" ? 10 : 50);
        const influence = index(t.influence, weight2);
        const stance = 0.7 * satisfaction2 + 0.3 * loyalty - 50;
        return {
          id,
          category,
          fixed,
          sources,
          active: active2,
          satisfaction: satisfaction2,
          loyalty,
          politics,
          organization: clamp(organization + effect2.organization),
          autonomy: clamp(autonomy + effect2.autonomy),
          legitimacy,
          influence,
          link,
          stance
        };
      }
    );
    const positions = new Map(
      groups.filter((g) => g.active).map((g) => [g.id, g.stance])
    );
    const pairs = new Set(groups.map((g) => [g.id, g.link].sort().join("/")));
    pairs.add("opposition/ruling");
    pairs.add("business/labor");
    let pressure = 0;
    const actors = groups.map((g) => {
      const stance = g.stance + 0.15 * (positions.get(g.link) ?? 0);
      const position = stance >= 10 ? "support" : stance <= -10 ? "resist" : "neutral";
      const allies = [], rivals = [];
      let backing = 0;
      for (const peer of groups) {
        if (!g.active || !peer.active || peer === g || !pairs.has([g.id, peer.id].sort().join("/"))) continue;
        const align = g.stance * peer.stance;
        if (Math.min(Math.abs(g.stance), Math.abs(peer.stance)) < 10) continue;
        const force = peer.influence * peer.organization / 500;
        if (align > 0) {
          allies.push(peer.id);
          backing += force;
        } else {
          rivals.push(peer.id);
          backing -= force;
        }
      }
      const organization = clamp(g.organization + Math.round(clamp(backing, -25, 25)));
      const leverage = g.influence / 100 * (organization + g.legitimacy + g.autonomy) / 300;
      const impact = g.active ? stance * leverage / 20 + politicalEffects(g.politics).control : 0;
      pressure += impact;
      return { ...g, organization, allies, rivals, stance, position, impact };
    });
    return {
      groups: actors,
      groupImpact: Math.round(clamp(pressure, -10, 10) * 10) / 10
    };
  }
  const score = (v = 50) => Number.isFinite(v) ? clamp(v) : 50;
  function governance(x) {
    const military = score(x.military);
    const local = score(x.local), tension = score(x.tension);
    const freedom = score(x.freedom), courts = score(x.independence);
    const approval = score(x.approval);
    const authority = x.martial ? 95 : { civil: 55, party: 85, junta: 90, absolute: 95 }[x.regime];
    const model = resolveModel(x);
    const groups = powerGroups(x);
    const pillars = Object.entries(dependencies[model]).map(([id, weight2]) => {
      const actor = groups.groups.find((g) => g.id === id);
      const backing = id === "legislature" ? score(x.legislature) : actor?.active ? 0.7 * actor.loyalty + 0.3 * actor.satisfaction : 50;
      return { id, weight: weight2, backing };
    });
    const losses = institutionalEffects(x.integrity);
    const costs = politicalCosts(x.costs);
    const loyalty = clamp(
      costs.loyalty + pillars.reduce((sum2, p) => sum2 + p.weight * p.backing / 100, 0)
    );
    const legitimacy = clamp(
      0.7 * approval + 0.3 * (100 - tension) - costs.legitimacy - losses.legitimacy - clamp(x.electionPenalty ?? 0, 0, 20)
    );
    const information = clamp(
      0.7 * freedom + 0.3 * courts - (x.censorship ? 20 : 0) - losses.information
    );
    const administration = clamp(
      0.45 * local + 0.35 * information + 0.2 * (100 - tension) - costs.administration - losses.administration
    );
    const coercion = clamp(
      0.7 * military + 0.3 * administration + costs.coercion - losses.coercion
    );
    const upkeep = maintenance(model, pillars);
    const control = clamp(
      0.45 * loyalty + 0.3 * administration + 0.25 * legitimacy + groups.groupImpact - upkeep.deficit * 0.25
    );
    const elitePressure = pillars.reduce((acc, { id, weight: weight2, backing }) => {
      const actor = groups.groups.find((g) => g.id === id);
      if (!actor?.active || !["army", "intel", "insiders", "ruling", "royal"].includes(id)) return acc;
      return acc + weight2 / 100 * Math.max(0, 50 - backing) * actor.organization / 100 * actor.autonomy / 100;
    }, 0);
    const delivery = 0.45 * control + 0.35 * coercion + 0.2 * administration;
    const crowdFactor = x.martial ? 1 - 0.75 * delivery / 100 : 1;
    const error = x.uncertain ? Math.round((100 - information) * 0.2) : 0;
    const reports = [
      { id: "cabinet", actual: approval, bias: losses.bias, unit: "%" },
      { id: "army", actual: x.military, bias: losses.military, unit: "" },
      { id: "statistics", actual: x.growth, bias: losses.growth, unit: "%" },
      { id: "food", actual: x.foodIndex, bias: losses.growth, unit: "" }
    ].filter((row) => Number.isFinite(row.actual)).map((row) => {
      const actual = row.actual;
      const verified = losses.verified(row.id === "food" ? "statistics" : row.id);
      const margin2 = x.uncertain && !verified ? error + row.bias : 0;
      const reported = row.id === "food" ? actual * (1 + margin2 / 100) : row.id === "statistics" ? actual + margin2 / 10 : clamp(actual + margin2 * (100 - actual) / 100);
      return { ...row, verified, actual, reported };
    });
    return {
      reports,
      ...groups,
      costs,
      model,
      pillars,
      maintenance: upkeep,
      models: Object.keys(dependencies),
      authority,
      control,
      legitimacy,
      coercion,
      administration,
      loyalty,
      information,
      crowdFactor,
      error,
      reportedApproval: Math.round(reports[0].reported),
      elitePressure,
      coupModifier: Math.round(
        clamp((50 - control + elitePressure) * 0.24 + costs.succession * 0.2, -12, 12)
      )
    };
  }
  const lines = {
    cabinet: ["admin", 0.15],
    assembly: ["admin", 0.09],
    election: ["admin", 0.07],
    audit: ["admin", 0.06],
    court: ["admin", 0.15],
    local: ["admin", 0.25],
    treasury: ["admin", 0.1],
    statistics: ["admin", 0.07],
    press: ["admin", 0.06],
    police: ["police", 0.8],
    intel: ["police", 0.2],
    army: ["army", 1]
  };
  function agencyFunding(s, spend) {
    const baseline = { admin: 3, police: 1.2, army: 1.4 };
    return agencies.map((id) => {
      const [line, share] = lines[id];
      const ratio = s[id].budget / 100;
      const amount = spend ? Math.max(0, spend[line] ?? 0) * share * ratio : null;
      s[id].coverage = amount === null ? void 0 : clamp(100 * amount / (baseline[line] * share));
      return { id, line, amount };
    });
  }
  const valid = (x, base) => typeof x === "number" && Number.isFinite(x) ? clamp(x) : base;
  function commission(x) {
    return {
      independence: valid(x?.independence, 75),
      trust: valid(x?.trust, 70)
    };
  }
  function accountability(c, kind) {
    const impacts = {
      fraud: [-6, 0],
      exposed: [-10, -12],
      purge: [-2, 0],
      clean: [1, 3],
      breach: [0, -6],
      confirmed: [0, -8],
      fixed: [5, 6],
      blocked: [-2, -4],
      upheld: [0, 3],
      voided: [0, -10],
      refused: [0, -3],
      accepted: [0, 1]
    };
    const [autonomy, trust] = impacts[kind] ?? [0, 0];
    c.independence = clamp(c.independence + autonomy);
    c.trust = clamp(c.trust + trust);
  }
  function confidenceDay(c, efficiency2, days2) {
    const target = 0.6 * c.independence + 0.4 * efficiency2;
    c.trust = clamp(
      target + (c.trust - target) * Math.exp(-Math.max(0, days2) / 180)
    );
  }
  function resistance(c, score2, incident, margin2) {
    const doubts = 1 - clamp(c.trust) * clamp(c.independence) / 1e4;
    return Math.round(
      clamp(
        (100 - c.trust) * 0.45 + (100 - c.independence) * 0.2 + clamp(score2, 0, 40) * 0.55 * doubts + (incident ? 20 : 0) + Math.max(0, 12 - margin2)
      )
    );
  }
  function progressDispute(d, days2) {
    const effects = [];
    d.age = Math.min(90, d.age + Math.max(0, days2));
    if (d.state === "open" && d.age >= 7)
      effects.push(d.state = d.risk >= 65 ? "refused" : "accepted");
    if (d.state === "refused" && d.age >= 14) effects.push(d.state = "protest");
    if ((d.state === "protest" || d.state === "refused") && d.age >= 60)
      effects.push(d.state = "settled");
    return effects;
  }
  const ceilings = {
    pain: 3,
    jobs: 0.9,
    purse: 0.45,
    heads: 0.15,
    coat: 0.4,
    slump: 1.5,
    rift: 1.8,
    org: 0.3,
    charm: 0.18,
    head: 0.3,
    mirror: 1.2,
    judge: 0.6,
    unrest: 1.5,
    camp: 0.1,
    shaky: 0.7
  };
  function monthly(id, raw, power2) {
    const cap = ceilings[id];
    return power2 * (cap ? cap * Math.tanh(raw / cap) : raw);
  }
  const neutral = [2, 2, 6];
  function economicState(n) {
    const current = [n.growth, n.infl, n.unemp];
    return ["trendGrowth", "trendPrices", "trendJobs"].map((key, i) => Number.isFinite(n[key]) ? n[key] : Number.isFinite(current[i]) ? current[i] : neutral[i]);
  }
  function unemploymentResponse(x) {
    const z = samples.center.map((center, j) => Number.isFinite(x[j]) ? clamp((x[j] - center) / samples.scale[j], -3, 3) : 0);
    let mass = 0, effect2 = 0;
    for (const row of samples.rows) {
      let distance = 0;
      for (let j = 0; j < z.length; j++) distance += (z[j] - row[j]) ** 2;
      const w = Math.exp(-distance / 2);
      mass += w;
      effect2 += w * row[z.length];
    }
    return effect2 / mass;
  }
  function laborResponse(n, mix) {
    return unemploymentResponse([...economicState(n), 100 * mix.manuf, 100 * mix.agri, 100 * mix.old]);
  }
  function economicVote(growth, inflation, unemployment, reference = neutral) {
    const [trend, prices, jobs] = reference;
    const gap = growth - trend;
    return 2 * (gap * (gap < 0 ? 0.1 : 0.06) - Math.max(0, inflation - prices - 2) * 0.045 - Math.max(0, unemployment - jobs) * 0.075);
  }
  function hazard(probability, months, power2) {
    return 1 - Math.pow(1 - clamp(probability, 0, 1), months * power2);
  }
  function eventWeight(power2, repeats, depth) {
    return power2 * Math.pow(0.65, depth) / (1 + repeats * 0.6);
  }
  function transfers(raw, support2) {
    const result = {};
    const groups = [1, -1].map((sign) => {
      const rows2 = Object.entries(raw).filter(([, v]) => sign * v > 0).map(([id, v]) => {
        const base = support2[id] ?? 0;
        const room = sign > 0 ? 100 - base : base;
        const limit = Math.max(
          0,
          Math.min(3, room, sign < 0 ? base * 0.4 : 100)
        );
        return {
          id,
          amount: Math.min(Math.abs(v), Math.floor(limit * 100 + 1e-9) / 100)
        };
      });
      return { sign, rows: rows2, total: rows2.reduce((a, x) => a + x.amount, 0) };
    });
    const cents = Math.round(Math.min(...groups.map((g) => g.total)) * 100);
    if (!cents) return result;
    for (const { rows: rows2, total, sign } of groups) {
      const shares2 = rows2.map(({ id, amount }) => {
        const exact = cents * amount / total;
        return { id, n: Math.floor(exact), fraction: exact - Math.floor(exact) };
      });
      const left = cents - shares2.reduce((a, x) => a + x.n, 0);
      shares2.sort((a, b) => b.fraction - a.fraction).forEach(({ id, n }, i) => {
        const value = n + Number(i < left);
        if (value) result[id] = sign * value / 100;
      });
    }
    return result;
  }
  function standingEffect(previous, impulse, months) {
    return previous + (4 * impulse - previous) * (1 - Math.pow(0.75, months));
  }
  function politicalContext(structure, rulingSeats, total) {
    const model = resolveModel(structure);
    const pillars = dependencies[model];
    const seats2 = rulingSeats.reduce((n, x) => n + x, 0);
    const concentration = seats2 > 0 ? Math.max(...rulingSeats) / seats2 : 1;
    const shortfall = seats2 > 0 && total > 0 ? clamp(1 - 2 * seats2 / total, 0, 1) : 0;
    const cabinet = model === "parliamentary" || model === "constitutional" ? 1 : model === "semi" ? 0.5 : 0;
    const fragmented = 1 - concentration;
    const legislature = (pillars.legislature ?? 0) / 100;
    const responsibility = 1 - cabinet * (0.3 * fragmented + 0.1 * shortfall);
    const contrast = ((pillars.citizens ?? 0) / 100 - legislature) * 0.25;
    return {
      model,
      responsibility,
      leader: 1 + contrast * (1 - 0.5 * cabinet),
      legislative: (1 - contrast) * (1 + 0.2 * cabinet)
    };
  }
  const spillovers = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    accountability,
    advanceGroup,
    advanceTransition,
    ageCosts,
    agencies,
    agencyFunding,
    auditOffice,
    commission,
    confidenceDay,
    consequence,
    contenders,
    delegatedGroup,
    economicState,
    economicVote,
    efficiency,
    electionIncident,
    eventWeight,
    externalSources,
    governance,
    hazard,
    laborResponse,
    leaderFor,
    maintenance,
    monthly,
    negotiate,
    partners,
    politicalContext,
    progressDispute,
    readPolitics,
    remedyOffice,
    replaceLeader,
    resistance,
    restoreIntegrity,
    restoreTransition,
    reviewIntegrity,
    standingEffect,
    successionRules,
    transfers,
    unemploymentResponse
  }, Symbol.toStringTag, { value: "Module" }));
  function release$1(stock, impulse, years, meanMonths) {
    const [start, pending] = stock ?? [0, 0];
    const first = start + impulse;
    const t = years * 24 / meanMonths;
    const survival = Math.exp(-t);
    const next = [first * survival, (pending + first * t) * survival];
    return { next, realized: first + pending - next[0] - next[1] };
  }
  function policyStep(previous, years, spendingChange, taxBase, confidence, rateTarget) {
    const multiplier = 0.7 + 2e-3 * Math.max(0, Math.min(100, confidence));
    const spend = release$1(
      previous?.spending,
      spendingChange * multiplier,
      years,
      6
    );
    const tax = release$1(
      previous?.taxation,
      ((previous?.taxBase ?? taxBase) - taxBase) * 0.8,
      years,
      12
    );
    const gap = (previous?.rate ?? 0) - rateTarget;
    const decay = Math.exp(-years / 0.75);
    const monetary = rateTarget * years + gap * 0.75 * (1 - decay);
    const state = {
      spending: spend.next,
      taxation: tax.next,
      taxBase,
      rate: rateTarget + gap * decay
    };
    return { state, fiscal: spend.realized + tax.realized, monetary };
  }
  function step(S2, r, opts, inputs) {
    const o = opts || {};
    const {
      DT,
      distList,
      schedEffects,
      ruleValue,
      ruleK,
      r2,
      effSpend: effSpend2,
      budgetOf: budgetOf2,
      zoneFx,
      assetEffect,
      taxDefs,
      gauss,
      itemDefs,
      RATE_SENS,
      FX_SENS,
      assetDefs,
      growthTrend,
      inflSafeExtra
    } = inputs;
    const dt = DT[S2.unit] || 0.25, N = S2.nat;
    const keys = o.keys || distList();
    if (S2.ageFrom == null) S2.ageFrom = S2.clock || 0;
    const ev = schedEffects(S2);
    if (ev.conf) N.conf = clamp(N.conf + ev.conf, 0, 100);
    if (ev.cur) N.cur = clamp(N.cur * (1 + ev.cur / 100), 2, 400);
    if (ev.debtCut)
      N.debt = Math.max(0, N.debt * (1 - Math.min(100, ev.debtCut) / 100));
    const evG = ev.g * dt + ev.lvl;
    let print = N.print, rateAdj = 0, premAdj = 0, qeDemand = 0;
    (S2.temps || []).forEach((tp) => {
      if (tp.type === "qe") {
        print += 3;
        rateAdj -= 0.5;
        premAdj -= 1;
        qeDemand += 0.3;
      }
      if (tp.type === "qt") {
        print -= 2;
        rateAdj += 0.5;
      }
    });
    const sys = S2.sys ?? 0.65;
    if (S2.settings.indep && !(S2.rules["nat.rate"] && ruleValue(S2.rules["nat.rate"], ruleK(S2) + 1) != null))
      N.rate = r2(clamp(2 + N.infl + 0.5 * (N.infl - 2) + 0.5 * N.gap, 0, 40));
    const rate2 = N.rate + rateAdj;
    const NN = nationalFromDist(S2, keys);
    const spend = effSpend2(S2), G = sum(Object.values(spend));
    const b0 = budgetOf2(S2, N, keys);
    const zf = zoneFx(), zoneG = (k2) => zf ? (zf.all + (zf.by[k2] || 0)) * dt : 0, zNat = zf ? zf.nat * dt : 0;
    const pot = 1.6 + assetEffect(S2, "growth") + 0.8 * (sys - 0.5) - (N.conf < 25 ? 1 : 0);
    const realRate = rate2 - N.inflE;
    const taxBase = sum(taxDefs().map((t) => b0.rev[t.id] ?? 0)) / (1 + 0.012 * clamp(N.gap || 0, -10, 10));
    const { state, fiscal: fiscal2, monetary } = policyStep(
      S2.policyMemory,
      dt,
      G - (S2.prevG ?? G),
      taxBase,
      N.conf,
      clamp(-0.5 * (realRate - 2), -6, 6) + qeDemand
    );
    S2.policyMemory = state;
    const hyperDrag = -Math.min(15, 0.04 * Math.max(0, N.infl - 30)) * dt;
    const m = print * 4;
    const money = clamp(0.08 * (m - (pot + 2)), -3, 6) * dt;
    const fx = -0.06 * (N.cur - (S2.prevCur ?? N.cur)) * NN.manuf * 2;
    const taxes = effTaxes(S2);
    const taxSide = sum(
      taxDefs().map(
        (t) => ((taxes[t.id] ?? t.rate0) - t.rate0) * ((t.side || {}).growth || 0)
      )
    ) * dt;
    const noise = r ? gauss(r) * (0.5 + 0.8 * sys) * Math.sqrt(dt) : 0;
    const lvl = clamp(Number(S2.settings.cycle ?? 1) || 0, 0, 2);
    S2.wave = (Number(S2.wave) || 0) * Math.exp(-0.9 * dt);
    S2.cost = (Number(S2.cost) || 0) * Math.exp(-1.1 * dt);
    if (r && lvl) {
      S2.wave += gauss(r) * 1.5 * (0.5 + 0.7 * sys) * lvl * Math.sqrt(dt);
      S2.cost += gauss(r) * 0.9 * lvl * Math.sqrt(dt);
      if (r() < 0.05 * lvl * dt) {
        S2.wave -= 3 + 3 * r();
        if (r() < 0.4) S2.cost += 1 + 2 * r();
      }
    }
    S2.wave = clamp(S2.wave, -9, 6);
    S2.cost = clamp(S2.cost, -3, 6);
    const wave = S2.wave * dt;
    const jobsBy = {};
    itemDefs().forEach((d) => {
      jobsBy[d.id] = ((spend[d.id] ?? d.s0) - d.s0) * (d.jobs || 0);
    });
    const jobs = sum(Object.values(jobsBy));
    const agriJobs = jobsBy.agri || 0;
    const un = 3 + 4 * sys + assetEffect(S2, "unemp");
    const previousState = economicState(N);
    const response = laborResponse(N, NN);
    const agriculture = () => sum(keys.map((k2) => S2.dist[k2].gdp * S2.dist[k2].ind[0]));
    const previousAgriculture = agriculture();
    const before = sum(keys.map((k2) => S2.dist[k2].gdp));
    const dlnBy = {}, uPart = { cyc: 0, pull: 0, w: 0 };
    keys.forEach((k2) => {
      const d = S2.dist[k2];
      const rs = (d.ind[0] * RATE_SENS[0] + d.ind[1] * RATE_SENS[1] + d.ind[2] * RATE_SENS[2]) / 0.65;
      const fs = (d.ind[0] * FX_SENS[0] + d.ind[1] * FX_SENS[1] + d.ind[2] * FX_SENS[2]) / 0.7;
      const fis = 1 + 0.1 * (3 - d.income);
      const local = r ? gauss(r) * 0.15 * Math.sqrt(dt) : 0;
      const dln = pot * dt + fiscal2 * fis + monetary * rs + money + fx * fs + taxSide + noise + wave + local + hyperDrag + evG + zoneG(k2);
      dlnBy[k2] = dln;
      d.gdp *= Math.exp(dln / 100);
      const unK = un + jobs - agriJobs + agriJobs * d.ind[0] * 8 + (d.uBase || 0) * 0.8 + ev.u;
      const uc = response * (dln - pot * dt - 0.8 * zoneG(k2)), up = (unK - d.unemp) * (1 - Math.exp(-0.8 * dt)), uw = d.pop || 1;
      uPart.cyc += uc * uw;
      uPart.pull += up * uw;
      uPart.w += uw;
      d.unemp = clamp(d.unemp + uc + up, 0.5, 60);
    });
    if (previousAgriculture > 0) {
      N.foodIndex = (N.foodIndex ?? 100) * (agriculture() / previousAgriculture);
    } else delete N.foodIndex;
    const after = sum(keys.map((k2) => S2.dist[k2].gdp));
    const dlnNat = Math.log(after / before) * 100;
    N.growthQ = dlnNat / dt;
    const c0 = S2.clock || 0, buf = S2.gbuf && S2.gbuf.length ? S2.gbuf : S2.gbuf = [
      { y: c0 - 1, L: -(N.growth || 0) },
      { y: c0, L: 0 }
    ];
    S2.clock = c0 + dt;
    const Lnow = buf[buf.length - 1].L + dlnNat;
    buf.push({ y: S2.clock, L: Lnow });
    const yAgo = S2.clock - 1;
    while (buf.length > 2 && buf[1].y <= yAgo + 1e-9) buf.shift();
    const [p0, p1] = buf, Lthen = p0.y >= yAgo - 1e-9 || p1.y === p0.y ? p0.L : p0.L + (p1.L - p0.L) * (yAgo - p0.y) / (p1.y - p0.y);
    N.growth = p0.y > yAgo + 1e-9 ? (Lnow - p0.L) / (S2.clock - p0.y) : Lnow - Lthen;
    N.gap = clamp(
      N.gap * Math.exp(-1.2 * dt) + (dlnNat - pot * dt - 0.8 * zNat),
      -15,
      15
    );
    N.gTrend = Number.isFinite(N.gTrend) ? N.gTrend + (N.growth - N.gTrend) * (1 - Math.exp(-dt / 3)) : N.growth;
    const N2 = nationalFromDist(S2, keys);
    N.unemp = N2.unemp;
    N.gdp = after;
    const w = clamp(N.conf / 100 + (S2.settings.indep ? 0.15 : 0), 0, 1);
    const inflE = w * 2 + (1 - w) * (0.6 * N.infl + 0.4 * Math.max(-2, m - pot));
    const dCur = N.cur - (S2.prevCur ?? N.cur);
    const pGap = 0.35 * N.gap + 0.06 * Math.max(0, N.gap) ** 2, pMoney = 0.45 * (m - pot - 2), pImport = clamp(-0.3 * dCur / dt * 0.25, -10, 30);
    const pTax = sum(
      taxDefs().map(
        (t) => ((taxes[t.id] ?? t.rate0) - t.rate0) * ((t.side || {}).infl || 0)
      )
    ) + assetEffect(S2, "infl");
    let target = inflE + pGap + pMoney + pImport + pTax + S2.cost + ev.i + (zf ? zf.infl : 0);
    if (m > 40) target *= 1 + (m - 40) / 40;
    const k = 1 - Math.exp(-2.5 * dt);
    const inflPrev = N.infl;
    N.infl = clamp(N.infl + (target - N.infl) * k, -15, 5e3);
    if (r)
      N.infl = clamp(
        N.infl + gauss(r) * (0.3 + 0.35 * Math.max(0, growthTrend(N) - 3) + 0.15 * Math.max(0, N.gap)) * Math.sqrt(dt),
        -15,
        5e3
      );
    N.inflE = inflE;
    S2.prevCur = N.cur;
    const dcur = (0.5 * (rate2 - N.infl - 1) - 0.35 * (N.infl - 2.5) + 0.05 * (N.conf - 60) - 0.25 * Math.max(0, m - 8)) * dt;
    N.cur = clamp(N.cur * (1 + dcur / 100), 2, 400);
    const b = budgetOf2(S2, N, keys);
    let disc = sum(Object.values(b.spend)), mand = sum(Object.values(b.mand)), rev = b.totalRev;
    let balance = rev - disc - mand, shutdown = false;
    if (S2.ceiling != null && N.debt >= S2.ceiling && balance < 0) {
      disc = Math.max(0, disc + balance);
      balance = rev - disc - mand;
      if (balance < 0) balance = 0;
      shutdown = true;
    }
    const nominal = (N.growth + N.infl) / 100;
    if (balance > 0) {
      if (S2.autoRepay) N.debt = Math.max(0, N.debt - balance * dt);
      else N.reserves += balance * dt;
    } else N.debt += -balance * dt;
    N.debt = Math.max(0, N.debt / (1 + nominal * dt));
    N.reserves = Math.max(0, N.reserves / (1 + nominal * dt));
    N.balance = balance;
    N.rev = rev;
    N.spend = disc + mand;
    S2.prevG = G;
    S2.prevRev = rev;
    const ad = assetDefs(), cyc = new Set(S2._cyc || []);
    ad.forEach((a) => {
      const items = itemDefs().filter((d) => d.asset === a.id);
      let gain = 0;
      items.forEach((d) => {
        const c = 50 * a.decay / Math.pow(Math.max(d.s0, 0.1), d.eff || 0.6) / Math.max(1, items.length);
        gain += c * Math.pow(Math.max(0, spend[d.id] ?? d.s0), d.eff || 0.6);
      });
      const cross = sum(
        ad.filter(
          (x) => x.id !== a.id && (x.effects || {})[a.id] && !(cyc.has(x.id) && cyc.has(a.id))
        ).map((x) => ((S2.assets[x.id] ?? 50) - 50) * x.effects[a.id])
      );
      const A = S2.assets[a.id] ?? 50;
      S2.assets[a.id] = clamp(
        A * (1 - a.decay * dt) + (items.length ? gain : a.decay * 50) * dt + cross * dt,
        0,
        200
      );
    });
    const safeX = inflSafeExtra(growthTrend(N));
    const Cstar = 77 - 0.25 * Math.max(0, N.debt - 60) - 1.2 * Math.max(0, N.infl - 4 - safeX) - 1.5 * Math.max(0, -balance - 3) + 0.12 * (N.mood - 50) - 0.6 * Math.max(0, m - 10) + (S2.settings.indep ? 5 : 0) + assetEffect(S2, "conf") - (shutdown ? 10 : 0) + ev.cs;
    N.conf = clamp(N.conf + (Cstar - N.conf) * (1 - Math.exp(-1.4 * dt)), 0, 100);
    N.yield = Math.max(
      0,
      rate2 + Math.max(0, (65 - N.conf) / 6) + Math.max(0, (N.debt - 90) / 20) + premAdj
    );
    const welfareGap = sum(
      itemDefs().filter((d) => d.welfare).map((d) => (spend[d.id] ?? d.s0) - d.s0)
    );
    const moodItems = sum(
      itemDefs().filter((d) => !d.welfare).map((d) => ((spend[d.id] ?? d.s0) - d.s0) * (d.mood || 0))
    );
    const moodWelfare = sum(
      itemDefs().filter((d) => d.welfare).map((d) => ((spend[d.id] ?? d.s0) - d.s0) * (d.mood || 0))
    );
    const assetMood = assetEffect(S2, "mood");
    const taxList = taxDefs();
    keys.forEach((kk) => {
      const d = S2.dist[kk];
      const gA = dlnBy[kk] / dt;
      const incW = 1 + 0.25 * (3 - d.income);
      let tax = 0;
      taxList.forEach((t) => {
        const dlt = (taxes[t.id] ?? t.rate0) - t.rate0, s = t.side || {};
        if (s.moodHigh)
          tax += dlt * s.moodHigh * Math.max(0, (d.income - 2.5) / 2);
        if (s.moodLow) tax += dlt * s.moodLow * Math.max(0, (3.5 - d.income) / 2);
      });
      const Mstar = 55 - 1.5 * (d.unemp - 5) - 0.8 * Math.max(0, N.infl - 3 - safeX) - 0.1 * Math.max(0, N.infl - 15 - 2 * safeX) + 0.8 * clamp(gA, -10, 10) + moodItems + moodWelfare * incW + assetMood + tax + (zf ? zf.moodAll + (zf.mood[kk] || 0) : 0) - (shutdown ? 5 : 0);
      d.mood = clamp(
        d.mood + (clamp(Mstar, 0, 100) - d.mood) * (1 - Math.exp(-1.6 * dt)),
        0,
        100
      );
      d.income = clamp(
        d.income + (0.03 * (gA - 1.5) - 0.02 * Math.max(0, d.unemp - 7) + (welfareGap > 0 ? 0.01 * welfareGap : 0)) * dt,
        1,
        5
      );
    });
    const update = 1 - Math.exp(-dt / 3);
    N.trendGrowth = previousState[0] + update * (N.growth - previousState[0]);
    N.trendPrices = previousState[1] + update * (N.infl - previousState[1]);
    N.trendJobs = previousState[2] + update * (N.unemp - previousState[2]);
    N.mood = nationalFromDist(S2, keys).mood;
    const moodPart = {
      unemp: -1.5 * (N.unemp - 5),
      infl: -0.8 * Math.max(0, N.infl - 3 - safeX) - 0.1 * Math.max(0, N.infl - 15 - 2 * safeX),
      growth: 0.8 * clamp(dlnNat / dt, -10, 10),
      spend: moodItems + moodWelfare + assetMood,
      tax: sum(
        taxList.map((t) => {
          const s = t.side || {};
          return ((taxes[t.id] ?? t.rate0) - t.rate0) * ((s.moodHigh || 0) * 0.35 + (s.moodLow || 0) * 0.3);
        })
      ),
      other: (zf ? zf.moodAll : 0) - (shutdown ? 5 : 0)
    };
    S2.temps = (S2.temps || []).map((tp) => ({ ...tp, left: tp.left - 1 })).filter((tp) => tp.left > 0);
    S2.pkgUsed = 0;
    return {
      dec: {
        g: {
          pot: pot + hyperDrag / dt + zNat / dt,
          fiscal: fiscal2 / dt,
          monetary: monetary / dt,
          money: money / dt,
          fx: fx / dt,
          tax: taxSide / dt,
          noise: noise / dt,
          cycle: S2.wave,
          event: evG / dt
        },
        p: {
          exp: inflE,
          gap: pGap,
          money: pMoney,
          imp: pImport,
          cost: S2.cost,
          other: pTax + ev.i + (zf ? zf.infl : 0),
          adj: N.infl - target,
          prev: inflPrev
        },
        u: { cyc: uPart.cyc / (uPart.w || 1), pull: uPart.pull / (uPart.w || 1) },
        m: moodPart
      },
      bud: { rev: b.rev, spend: b.spend, mand: b.mand, disc, shutdown },
      realRate,
      m,
      dlnBy
    };
  }
  const macroeconomy = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    step
  }, Symbol.toStringTag, { value: "Module" }));
  function transfer(map, known, changes, accept = () => true) {
    if (!Array.isArray(changes) || changes.some(
      (c) => !c || !known.has(c.key) || typeof c.to !== "string" || c.to && !accept(c.to)
    ))
      return [];
    const final = new Map(changes.map(({ key, to }) => [key, to]));
    const keys = [];
    for (const [key, to] of final) {
      if ((Object.hasOwn(map, key) ? map[key] : "") === to) continue;
      if (to)
        Object.defineProperty(map, key, {
          value: to,
          writable: true,
          enumerable: true,
          configurable: true
        });
      else delete map[key];
      keys.push(key);
    }
    return keys;
  }
  function assign(subjects, independent2, key, id) {
    if (!id) {
      delete subjects[key];
      return;
    }
    transfer(subjects, /* @__PURE__ */ new Set([key]), [{ key, to: id }]);
    delete independent2[key];
  }
  function release(country, keys, subjects, independent2, free) {
    const { id, name, color, kind } = country;
    free.push({ id, name, color, kind });
    for (const key of keys) {
      delete subjects[key];
      independent2[key] = id;
    }
  }
  function restore(country, keys, subjects, independent2, parliament) {
    for (const key of keys) assign(subjects, independent2, key, country.id);
    const { id, name, color, kind } = country;
    return { id, name, color, kind, parliament };
  }
  function excluded(subject, independent2) {
    return independent2 || !!(subject && !subject.homeVote);
  }
  function recognize(rows2, country, id) {
    if (rows2.some((r) => r.name === country.name)) return;
    rows2.push({
      id: id(),
      name: country.name,
      flag: "",
      flagKey: "",
      flagImg: "",
      bloc: "nonaligned",
      ideo: "",
      score: 20,
      prevRank: null,
      self: false
    });
  }
  const territory = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    assign,
    excluded,
    recognize,
    release,
    restore,
    transfer
  }, Symbol.toStringTag, { value: "Module" }));
  function setGovernment(parties2, coalitions2, leader) {
    parties2.forEach((p) => p.isRuling = p === leader);
    coalitions2.forEach((c) => c.isRuling = false);
  }
  function clearOffices(...offices2) {
    for (const office2 of offices2)
      Object.assign(office2, {
        name: "",
        photo: "",
        partyId: null,
        linkedSeat: null
      });
  }
  function revolution(p, partners2, parties2, coalitions2, ui, active2, isInd) {
    const council2 = ui.regime === "council" && partners2.length > 0;
    const bloc = council2 ? [String(p.id), ...partners2.map((x) => String(x.id))] : [];
    const allies = council2 ? [] : [
      .../* @__PURE__ */ new Set([
        ...Object.keys(ui.allies).filter(
          (id) => ui.allies[id] && String(id) !== String(p.id) && active2(id)
        ),
        ...partners2.map((x) => String(x.id))
      ])
    ];
    const banned = [];
    parties2.forEach((x) => {
      if (x === p || allies.includes(String(x.id)) || bloc.includes(String(x.id)) || isInd(x) || x.status === "banned" || x.status === "dissolved")
        return;
      x.status = "banned";
      banned.push(x.id);
    });
    setGovernment(parties2, coalitions2, p);
    return { council: council2, bloc, allies, banned };
  }
  function largestRemainder(weights, total) {
    const sum2 = weights.reduce((a, b) => a + b, 0);
    if (!sum2 || total <= 0) return weights.map(() => 0);
    const raw = weights.map((w) => w / sum2 * total);
    const out = raw.map(Math.floor);
    let left = total - out.reduce((a, b) => a + b, 0);
    raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => {
      if (left > 0) {
        out[i]++;
        left--;
      }
    });
    return out;
  }
  function councilSeats(bloc, { parties: parties2, partyById, support: support2, chamberList, seatKeyFor: seatKeyFor2 }) {
    const list2 = bloc.map(partyById).filter((x) => x !== void 0);
    if (!list2.length) return;
    chamberList().forEach((ch) => {
      const key = seatKeyFor2(ch);
      const total = parties2.reduce((a, x) => a + (x[key] || 0), 0);
      if (!total) return;
      parties2.forEach((x) => {
        x[key] = 0;
      });
      const n = largestRemainder(
        list2.map((x) => Math.max(1, support2(x.id))),
        total
      );
      list2.forEach((x, i) => {
        x[key] = n[i];
        (x.factions || []).forEach((f) => {
          f[key] = 0;
        });
      });
    });
  }
  function partyStateSeats(p, allies, { parties: parties2, partyById, support: support2, chamberList, seatKeyFor: seatKeyFor2 }) {
    chamberList().forEach((ch) => {
      const key = seatKeyFor2(ch);
      const total = parties2.reduce((a, x) => a + (x[key] || 0), 0);
      if (!total) return;
      const allyList = allies.map(partyById).filter((x) => x !== void 0);
      const allyTotal = allyList.length ? Math.round(total * 0.15) : 0;
      parties2.forEach((x) => {
        x[key] = 0;
      });
      p[key] = total - allyTotal;
      const w = allyList.map((a) => Math.max(1, support2(a.id)));
      const sw = w.reduce((a, b) => a + b, 0) || 1;
      let given = 0;
      allyList.forEach((a, i) => {
        const n = i === allyList.length - 1 ? allyTotal - given : Math.round(allyTotal * w[i] / sw);
        a[key] = n;
        given += n;
      });
      (p.factions || []).forEach((f) => {
        f[key] = 0;
      });
    });
  }
  function installJunta(junta, m, president, pm, emergencyPowers) {
    junta.chairId = m.id;
    junta.chairName = m.name || m.role;
    junta.chairRole = m.role;
    Object.assign(president, {
      name: m.name || m.role,
      photo: m.photo || "",
      partyId: null,
      linkedSeat: null
    });
    Object.assign(pm, {
      name: m.name || m.role,
      photo: m.photo || "",
      partyId: null,
      linkedSeat: null
    });
    Object.keys(emergencyPowers).forEach((k) => {
      emergencyPowers[k].holder = "president";
    });
    m.loyalty = 100;
  }
  const regime = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    clearOffices,
    councilSeats,
    installJunta,
    largestRemainder,
    partyStateSeats,
    revolution,
    setGovernment
  }, Symbol.toStringTag, { value: "Module" }));
  const SAVE_SCHEMA = 1;
  const APP_ID = "HEMICYCLE";
  const SEATS = ["seatsHouse", "seatsSenate", "seatsThird"];
  const CHAMBERS$1 = ["house", "senate", "third"];
  const isRow$1 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const rows$1 = (v) => Array.isArray(v) ? v.filter(isRow$1) : [];
  const okSeats = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 || typeof v === "string" && /^\d+$/.test(v);
  function schemaOf(state) {
    const n = isRow$1(state) && isRow$1(state.meta) ? state.meta.schema : void 0;
    return typeof n === "number" && Number.isInteger(n) && n > 0 ? n : 0;
  }
  const STEPS = [
    // 0 → 1: 봉투 정리 — 예전 앱 식별자(DATANET)와 예전 의회 칸 이름(data)
    (s) => {
      s.meta = { ...isRow$1(s.meta) ? s.meta : {}, app: APP_ID };
      if (!s.parliament && isRow$1(s.data)) s.parliament = s.data;
    }
  ];
  function fatalIssues(state) {
    if (!isRow$1(state)) return [{ code: "notObject", path: "" }];
    const p = state.parliament || state.data;
    if (!isRow$1(p)) return [{ code: "noParliament", path: "parliament" }];
    return ["parties", "ideologies", "coalitions"].filter((k) => !Array.isArray(p[k])).map((k) => ({ code: "noList", path: "parliament." + k }));
  }
  function liveIssues(p) {
    const out = [];
    for (const k of ["parties", "ideologies", "coalitions"]) {
      const v = p[k];
      if (!Array.isArray(v)) out.push({ code: "noList", path: k });
      else if (!v.every(isRow$1)) out.push({ code: "badEntry", path: k });
    }
    return out;
  }
  function inspectSave(state) {
    const out = fatalIssues(state);
    if (out.length) return out;
    const s = state;
    const p = s.parliament || s.data;
    const leg = isRow$1(s.legislation) ? s.legislation : {};
    const cfg = isRow$1(s.config) ? s.config : {};
    const ids = (list2, kind) => {
      const seen = /* @__PURE__ */ new Set();
      for (const r of rows$1(list2)) {
        if (r.id == null) continue;
        const id = String(r.id);
        if (seen.has(id)) out.push({ code: "duplicateId", path: `${kind}:${id}` });
        seen.add(id);
      }
      return seen;
    };
    const parties2 = ids(p.parties, "party");
    const ideologies = ids(p.ideologies, "ideology");
    for (const i of rows$1(p.ideologies)) for (const sub of rows$1(i.subs)) ideologies.add(String(sub.id));
    ids(p.coalitions, "coalition");
    const independents = ids(p.independents, "member");
    const bills = ids(leg.bills, "bill");
    for (const a of rows$1(p.parties)) {
      if (a.ideologyId != null && a.ideologyId !== "" && String(a.ideologyId) !== "9999" && !ideologies.has(String(a.ideologyId)))
        out.push({ code: "danglingRef", path: `party:${a.id}.ideologyId` });
      for (const k of SEATS)
        if (a[k] !== void 0 && !okSeats(a[k])) out.push({ code: "badNumber", path: `party:${a.id}.${k}` });
    }
    const known = (m) => parties2.has(String(m).split("__")[0]) || independents.has(String(m));
    for (const c of rows$1(p.coalitions))
      for (const k of ["members", "externalSupporters"])
        if (Array.isArray(c[k])) {
          for (const m of c[k])
            if (!known(m)) out.push({ code: "danglingRef", path: `coalition:${c.id}.${k}:${String(m)}` });
        }
    const lists = isRow$1(p.listMembers) ? p.listMembers : {};
    for (const c of CHAMBERS$1)
      for (const key of Object.keys(isRow$1(lists[c]) ? lists[c] : {}))
        if (!parties2.has(key)) out.push({ code: "danglingRef", path: `listMembers.${c}.${key}` });
    for (const b of rows$1(leg.bills))
      if (b.parentBillId != null && !bills.has(String(b.parentBillId)))
        out.push({ code: "danglingRef", path: `bill:${b.id}.parentBillId` });
    for (const post of [cfg.president, cfg.pm, ...rows$1(cfg.deputyPms), ...rows$1(cfg.cabinetMembers)])
      if (isRow$1(post) && post.partyId != null && post.partyId !== "" && !known(post.partyId) && String(post.partyId) !== "9999")
        out.push({ code: "danglingRef", path: `cabinet.partyId:${String(post.partyId)}` });
    walkNumbers(s, "", (path) => out.push({ code: "notFinite", path }));
    return out;
  }
  function walkNumbers(v, path, found) {
    if (typeof v === "number") {
      if (!Number.isFinite(v)) found(path);
      return;
    }
    if (!v || typeof v !== "object") return;
    for (const k in v) walkNumbers(v[k], path ? path + "." + k : k, found);
  }
  function needsRepair(s) {
    const p = s.parliament || s.data;
    const lists = [p.parties, p.ideologies, p.coalitions, p.independents, isRow$1(s.legislation) ? s.legislation.bills : void 0];
    if (lists.some((l) => Array.isArray(l) && !l.every(isRow$1))) return true;
    const seated = (r) => SEATS.some((k) => r[k] !== void 0 && !okSeats(r[k]));
    if (rows$1(p.parties).some((a) => seated(a) || rows$1(a.factions).some(seated))) return true;
    let bad = false;
    walkNumbers(s, "", () => bad = true);
    return bad;
  }
  function repair(state, notes) {
    const s = structuredClone(state);
    const p = s.parliament || s.data;
    const clean = (owner, key, path) => {
      const list2 = owner[key];
      if (!Array.isArray(list2) || list2.every(isRow$1)) return;
      notes.push({ code: "removedEmpty", path });
      owner[key] = list2.filter(isRow$1);
    };
    for (const k of ["parties", "ideologies", "coalitions", "independents"]) clean(p, k, "parliament." + k);
    if (isRow$1(s.legislation)) clean(s.legislation, "bills", "legislation.bills");
    for (const a of rows$1(p.parties))
      for (const r of [a, ...rows$1(a.factions)])
        for (const k of SEATS)
          if (r[k] !== void 0 && !okSeats(r[k])) {
            notes.push({ code: "fixedSeats", path: `party:${a.id}.${k}` });
            r[k] = 0;
          }
    const finite = (v, path) => {
      if (!v || typeof v !== "object") return;
      for (const k in v) {
        const x = v[k];
        const at = path ? path + "." + k : k;
        if (typeof x === "number" && !Number.isFinite(x)) {
          v[k] = null;
          notes.push({ code: "notFinite", path: at });
        } else finite(x, at);
      }
    };
    finite(s, "");
    return s;
  }
  function prepareSave(input) {
    if (fatalIssues(input).length) throw Error("Invalid parliament data");
    const source = input;
    const from = schemaOf(source);
    const repairs = [];
    let state = needsRepair(source) ? repair(source, repairs) : source;
    if (from < SAVE_SCHEMA) {
      state = { ...state };
      for (let v = from; v < SAVE_SCHEMA; v++) STEPS[v](state);
      state.meta = { ...state.meta, schema: SAVE_SCHEMA };
    }
    return { state, from, newer: from > SAVE_SCHEMA, repairs };
  }
  const saveGuard = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    SAVE_SCHEMA,
    fatalIssues,
    inspectSave,
    liveIssues,
    prepareSave,
    schemaOf
  }, Symbol.toStringTag, { value: "Module" }));
  const BACKUP_GAP_MS = 10 * 60 * 1e3;
  const BACKUP_KEEP_OPTIONS = [0, 1, 3, 5, 10];
  const BACKUP_KEEP_DEFAULT = 3;
  const backupDue = (last, now, force = false) => force || last === void 0 || now - last >= BACKUP_GAP_MS;
  const otherSchema = (json) => !new RegExp(`"schema":${SAVE_SCHEMA}[,}]`).test(json.slice(0, 400));
  const pruneList = (list2, keep) => list2.filter((b) => b.kind === "auto").sort((a, b) => b.at - a.at).slice(Math.max(0, keep)).map((b) => b.id);
  const zip = () => globalThis.HemiSlotStore;
  let opening = null;
  function db() {
    opening ??= new Promise((resolve2, reject) => {
      const req = indexedDB.open("hemicycleBackups", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("b", { keyPath: "id" }).createIndex("owner", "owner");
      req.onsuccess = () => resolve2(req.result);
      req.onerror = () => {
        opening = null;
        reject(req.error);
      };
    });
    return opening;
  }
  async function run(mode, work) {
    const tx = (await db()).transaction("b", mode);
    return new Promise((resolve2, reject) => {
      const req = work(tx.objectStore("b"));
      tx.oncomplete = () => resolve2(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  const rowsOf = (owner) => run("readonly", (s) => s.index("owner").getAll(owner));
  const taken = /* @__PURE__ */ new Map();
  let queue = Promise.resolve();
  let sequence = 0;
  const webBackups = {
    /** 덮어쓰기 직전의 내용을 백업한다. 저장을 기다리게 하지 않는다. 돌려주는 약속은 백업이 끝났는지 (실패해도 저장은 계속) */
    capture(owner, previous, keep, force = false) {
      if (!previous || typeof indexedDB === "undefined") return Promise.resolve(false);
      const upgrade = otherSchema(previous);
      const now = Date.now();
      if (!upgrade && (keep <= 0 || !backupDue(taken.get(owner), now, force))) return Promise.resolve(false);
      const before = taken.get(owner);
      taken.set(owner, now);
      const job = queue.then(async () => {
        try {
          const have = await rowsOf(owner);
          const kind = upgrade && !have.some((r) => r.kind === "upgrade") ? "upgrade" : "auto";
          if (kind === "auto" && keep <= 0) return false;
          let text2 = previous;
          let packed = false;
          const z = zip();
          if (z && typeof CompressionStream === "function") {
            text2 = await z.zipText(previous);
            packed = true;
          }
          const id = `${owner}|${now}-${sequence++}`;
          await run("readwrite", (s) => s.put({ id, owner, at: now, kind, packed, text: text2 }));
          for (const old of pruneList([...have, { id, at: now, kind }], keep)) await run("readwrite", (s) => s.delete(old));
          return true;
        } catch (error) {
          console.warn("[세이브 백업] 실패:", error);
          if (before === void 0) taken.delete(owner);
          else taken.set(owner, before);
          return false;
        }
      });
      queue = job;
      return job;
    },
    /** 새것부터 */
    async list(owner) {
      await queue;
      return (await rowsOf(owner)).map(({ id, at, kind }) => ({ id, at, kind })).sort((a, b) => b.at - a.at);
    },
    async read(id) {
      await queue;
      const row = await run("readonly", (s) => s.get(id));
      if (!row) return null;
      return row.packed ? zip()?.unzipText(row.text) ?? null : row.text;
    }
  };
  const saveBackups = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    BACKUP_GAP_MS,
    BACKUP_KEEP_DEFAULT,
    BACKUP_KEEP_OPTIONS,
    backupDue,
    otherSchema,
    pruneList,
    webBackups
  }, Symbol.toStringTag, { value: "Module" }));
  const isRow = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const CHAMBERS = ["house", "senate", "third"];
  const FORMATS = {
    "hemicycle-campaign": { kind: "campaign", latest: 1 },
    "hemicycle-challenge": { kind: "challenge", latest: 1 },
    "hemicycle-scenario": { kind: "challenge", latest: 1 },
    // 챌린지의 첫 이름
    "hemicycle-districts": { kind: "map", latest: 1 },
    // 번호를 version 칸에 적는다
    "hemicycle-map-project": { kind: "mapProject", latest: 1 },
    "hemicycle-script": { kind: "script", latest: 1 },
    "hemicycle-theme": { kind: "theme", latest: 1 },
    "hemicycle-lang": { kind: "language", latest: 2 },
    "dno-lang-pack": { kind: "language", latest: 2 }
  };
  function identify(value) {
    if (!isRow(value)) return null;
    if (typeof value.format === "string") {
      const [, name, tail] = /^([a-z-]+)(?:@(\d+))?$/.exec(value.format) ?? [];
      const known = name && Object.hasOwn(FORMATS, name) ? FORMATS[name] : void 0;
      if (known) {
        const version = Number(tail ?? value.version ?? 1) || 1;
        return { kind: known.kind, version, newer: version > known.latest };
      }
    }
    if (isRow(value.parliament) || isRow(value.data) && Array.isArray(value.data.parties))
      return { kind: "save", version: isRow(value.meta) ? Number(value.meta.schema) || 0 : 0, newer: false };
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
    if (!isRow(value)) return no("unknown");
    if (value.__hemiFiles) return no("folder");
    const found = identify(value);
    if (!found) return no("unknown");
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
    if (!isRow(value)) return [{ path: "", code: "unknown", level: "error" }];
    const list2 = (owner, spec, base) => {
      const strings = spec.endsWith("*");
      const key = strings ? spec.slice(0, -1) : spec;
      const v = owner[key];
      const path = base ? `${base}.${key}` : key;
      if (v == null) return;
      if (!Array.isArray(v)) {
        out.push({ path, code: "notList", level: "error" });
        return;
      }
      v.forEach((item, i) => {
        if (strings ? typeof item !== "string" : !isRow(item)) out.push({ path: `${path}.${i}`, code: "badItem", level: "error" });
        else if (isRow(item)) for (const inner of INNER[key] ?? []) list2(item, inner, `${path}.${i}`);
      });
    };
    for (const key of LISTS[kind] ?? []) list2(value, key, "");
    if (value.variables != null && !isRow(value.variables)) out.push({ path: "variables", code: "notObject", level: "error" });
    if (kind === "challenge" && value.start != null && !isRow(value.start)) out.push({ path: "start", code: "notObject", level: "error" });
    return out;
  }
  function dateShape(text2) {
    const m = /^-?\d{1,5}(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/.exec(text2.trim());
    if (!m) return "bad";
    const month2 = Number(m[1] ?? 1);
    const day = Number(m[2] ?? 1);
    return day >= 1 && day <= ([31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month2 - 1] ?? 0) ? "ok" : "odd";
  }
  function inspectChallenge(value) {
    const out = structureIssues("challenge", value);
    if (out.length || !isRow(value)) return out;
    const d = value;
    const text2 = (v) => typeof v === "string" && v.trim() !== "";
    if (!text2(d.title)) out.push({ path: "title", code: "noTitle", level: "warning" });
    const start = isRow(d.start) ? d.start : {};
    if (start.kind === "save") {
      if (!isRow(start.state)) out.push({ path: "start", code: "noStartSave", level: "error" });
      else if (fatalIssues(start.state).length) out.push({ path: "start", code: "saveBroken", level: "error", values: { path: fatalIssues(start.state)[0].path } });
    } else if (!text2(start.preset)) out.push({ path: "start", code: "noStart", level: "error" });
    const deadline = d.deadline == null ? "" : String(d.deadline);
    const date = deadline.trim() ? dateShape(deadline) : "ok";
    if (date !== "ok") out.push({ path: "deadline", code: date === "bad" ? "badDate" : "oddDate", level: date === "bad" ? "error" : "warning", values: { value: deadline } });
    if (d.surviveToDeadline && !deadline.trim()) out.push({ path: "deadline", code: "noDeadline", level: "error" });
    const goals = rows(d.goals);
    if (!goals.length) out.push({ path: "goals", code: "noGoals", level: "warning" });
    for (const key of ["goals", "failures"]) {
      const first = /* @__PURE__ */ new Map();
      rows(d[key]).forEach((g, i) => {
        const id = String(g.id ?? "");
        if (id && first.has(id)) out.push({ path: `${key}.${i}`, code: "duplicateId", level: "error", values: { id, n: (first.get(id) ?? 0) + 1 } });
        else if (id) first.set(id, i);
        if (g.condition == null) out.push({ path: `${key}.${i}`, code: "badCondition", level: "error" });
        else if (isRow(g.condition) && !Object.keys(g.condition).length) out.push({ path: `${key}.${i}`, code: "emptyCondition", level: "warning" });
      });
    }
    return out;
  }
  function inspectMap(value) {
    if (!isRow(value) || !isRow(value.district)) return [{ path: "district", code: "noDistrict", level: "error" }];
    const out = [];
    const d = value.district;
    const keys = /* @__PURE__ */ new Set();
    if (d.mapMode === "svg" || isRow(d.svgMap)) {
      const map = isRow(d.svgMap) ? d.svgMap : {};
      if (!Array.isArray(map.shapes) || !map.shapes.length) return [{ path: "district.svgMap.shapes", code: "noShapes", level: "error" }];
      const first = /* @__PURE__ */ new Map();
      map.shapes.forEach((s, i) => {
        const path = `district.svgMap.shapes.${i}`;
        const key = isRow(s) && (typeof s.key === "string" || typeof s.key === "number") ? String(s.key) : "";
        if (!isRow(s) || !key.trim()) out.push({ path, code: "noKey", level: "error", values: { n: i + 1 } });
        else if (first.has(key)) out.push({ path, code: "duplicateKey", level: "error", values: { id: key, n: (first.get(key) ?? 0) + 1, m: i + 1 } });
        else if (s.attrs != null && !isRow(s.attrs)) out.push({ path: `${path}.attrs`, code: "badShape", level: "error", values: { id: key } });
        first.set(key, first.get(key) ?? i);
        keys.add(key);
      });
      if (map.viewBox != null) {
        const box = String(map.viewBox).trim().split(/[\s,]+/).map(Number);
        if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) out.push({ path: "district.svgMap.viewBox", code: "badViewBox", level: "error" });
      }
    } else {
      const grid = isRow(d.grid) ? d.grid : {};
      for (const c of CHAMBERS) for (const k of Object.keys(isRow(grid[c]) ? grid[c] : {})) keys.add(k);
      if (!keys.size) return [{ path: "district.grid", code: "noShapes", level: "error" }];
    }
    for (const [key, seats2] of Object.entries(isRow(d.seatCounts) ? d.seatCounts : {}))
      for (const c of CHAMBERS) {
        const n = isRow(seats2) ? seats2[c] : void 0;
        if (n != null && !(typeof n === "number" && Number.isInteger(n) && n >= 0)) out.push({ path: `district.seatCounts.${key}.${c}`, code: "badSeats", level: "error", values: { id: key } });
      }
    const regions = isRow(value.regions) ? value.regions : {};
    for (const c of CHAMBERS) {
      const known = new Set(rows(isRow(regions.regions) ? regions.regions[c] : []).map((r) => String(r.id)));
      const map = isRow(regions.districtRegionMap) ? regions.districtRegionMap[c] : {};
      for (const [key, id] of Object.entries(isRow(map) ? map : {}))
        if (id != null && id !== "" && !known.has(String(id))) out.push({ path: `regions.districtRegionMap.${c}.${key}`, code: "missingRegion", level: "warning", values: { id: key, region: String(id) } });
    }
    return out;
  }
  const rows = (v) => Array.isArray(v) ? v.filter(isRow) : [];
  function unknownFields(from, known) {
    if (!isRow(from)) return {};
    return Object.fromEntries(Object.entries(from).filter(([k]) => !known.includes(k) && k !== "__proto__"));
  }
  const DISTRICT = ["mapMode", "view", "grid", "names", "abbr", "population", "order", "seatCounts", "svgMap", "svgSplit", "svgMaps"];
  const SVG = ["viewBox", "strokeColor", "abbrStrokeColor", "strokeMode", "strokeRel", "abbrStrokeMode", "abbrStrokeRel", "shapes"];
  function keepMapExtras(opened, next) {
    if (!isRow(opened)) return next;
    const was = isRow(opened.district) ? opened.district : {};
    const now = isRow(next.district) ? next.district : {};
    const oldSvg = isRow(was.svgMap) ? was.svgMap : {};
    const svg = isRow(now.svgMap) ? now.svgMap : {};
    const extras = new Map(rows(oldSvg.shapes).map((s) => [String(s.key), unknownFields(s, ["key", "tag", "attrs"])]));
    return {
      ...unknownFields(opened, ["format", "version", "meta", "district", "regions", "worldMap", "economicRegions"]),
      ...next,
      meta: { ...unknownFields(opened.meta, []), ...isRow(next.meta) ? next.meta : {} },
      district: {
        ...unknownFields(was, DISTRICT),
        ...now,
        svgMap: {
          ...unknownFields(oldSvg, SVG),
          ...svg,
          shapes: rows(svg.shapes).map((s) => ({ ...extras.get(String(s.key)), ...s }))
        }
      },
      regions: { ...unknownFields(opened.regions, ["regions", "districtRegionMap"]), ...isRow(next.regions) ? next.regions : {} }
    };
  }
  const toJsxAttr = (text2) => String(text2 ?? "").replace(/&(?=(?:amp|lt|gt|quot);)/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/`/g, "\\`");
  const fromJsxAttr = (text2) => text2.replace(/\\`/g, "`").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const SHAPE_TAGS = ["path", "polygon", "polyline", "rect", "circle", "ellipse"];
  const SHAPE_ATTRS = /* @__PURE__ */ new Set(["d", "points", "cx", "cy", "r", "x", "y", "width", "height", "rx", "ry", "transform", "fill-rule"]);
  const shapeTag = (tag) => String(tag ?? "path").replace(/^[\w-]+:/, "").toLowerCase();
  function drawable(shape) {
    const tag = shapeTag(shape.tag);
    if (!SHAPE_TAGS.includes(tag)) return { tag: "path", attrs: {} };
    const attrs = {};
    for (const [k, v] of Object.entries(isRow(shape.attrs) ? shape.attrs : {}))
      if (SHAPE_ATTRS.has(k) && (typeof v === "string" || typeof v === "number")) attrs[k] = String(v);
    return { tag, attrs };
  }
  const contentFormat = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    SHAPE_TAGS,
    dateShape,
    drawable,
    fromJsxAttr,
    identify,
    inspectChallenge,
    inspectMap,
    jsonErrorAt,
    keepMapExtras,
    readContent,
    shapeTag,
    structureIssues,
    toJsxAttr
  }, Symbol.toStringTag, { value: "Module" }));
  exports.allocateLists = allocateLists;
  exports.applyChamberSeats = applyChamberSeats;
  exports.careers = careers;
  exports.coalitionRules = coalitions;
  exports.computeListSeats = computeListSeats;
  exports.constituencies = constituencies;
  exports.contentFormat = contentFormat;
  exports.createGame = createGame;
  exports.districtBreakdown = districtBreakdown;
  exports.districtWinners = districtWinners;
  exports.electionRounds = electionRounds;
  exports.emergency = emergency;
  exports.excludedParties = excludedParties;
  exports.finalizeSeats = finalizeSeats;
  exports.fiscal = fiscal;
  exports.government = government;
  exports.judiciary = judiciary;
  exports.largestRemainderAlloc = largestRemainderAlloc;
  exports.legislation = legislation;
  exports.listWeights = listWeights;
  exports.localGovernment = localGovernment;
  exports.macroeconomy = macroeconomy;
  exports.negotiations = negotiations;
  exports.opinion = opinion;
  exports.partyActions = partyActions;
  exports.partyPolitics = partyPolitics;
  exports.partyRules = parties;
  exports.recountMandates = recountMandates;
  exports.regime = regime;
  exports.restoreBills = restoreBills;
  exports.roster = roster;
  exports.saveBackups = saveBackups;
  exports.saveGuard = saveGuard;
  exports.spillovers = spillovers;
  exports.territory = territory;
  exports.unions = unions;
  exports.unrest = unrest;
  Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
  return exports;
})({});
