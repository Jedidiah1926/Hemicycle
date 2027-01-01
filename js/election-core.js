var HemiElection = (function(exports) {
  "use strict";
  function empty(weights) {
    return Object.fromEntries(weights.map(({ id }) => [id, 0]));
  }
  function largestRemainderAlloc(weights, total2) {
    const result = empty(weights);
    const eligible = weights.filter((p) => p.w > 0);
    const sum2 = eligible.reduce((n, p) => n + p.w, 0);
    if (!sum2 || total2 <= 0) return result;
    let left = total2;
    const order = eligible.map(({ id, w }) => {
      const quota = w / sum2 * total2;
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
  function computeListSeats(weights, districtWins, pool, total2, compensationPct = 100) {
    const result = empty(weights);
    const eligible = weights.filter((p) => p.w > 0);
    if (!eligible.length || !Number.isSafeInteger(pool) || pool <= 0) return result;
    const parallel = largestRemainderAlloc(eligible, pool);
    const target2 = largestRemainderAlloc(eligible, total2);
    const rate2 = Math.max(0, Math.min(100, compensationPct ?? 100)) / 100;
    let left = pool;
    const order = eligible.map(({ id }) => {
      const shortfall = Math.max(0, target2[id] - (districtWins[id] ?? 0));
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
    for (const { key: key2, partyId } of results) {
      const counts = map[key2] ??= /* @__PURE__ */ Object.create(null);
      counts[partyId] = (counts[partyId] ?? 0) + 1;
    }
    return map;
  }
  function excludedParties(sys, weights, results) {
    const threshold = parseFloat(String(sys.threshold)) || 0;
    const exemption = parseInt(String(sys.thresholdSeats)) || 0;
    const total2 = weights.reduce((n, p) => n + Math.max(0, p.w), 0);
    const wins = countWins(results);
    return new Set(weights.filter((p) => p.w > 0 && p.w / total2 * 100 < threshold && !(exemption > 0 && wins[p.id] >= exemption)).map((p) => p.id));
  }
  function allocateLists(sys, weights, results, pool, total2, regions) {
    const excluded2 = new Set([...excludedParties(sys, weights, results)].map(String));
    const allowed = (votes) => votes.map((p) => excluded2.has(String(p.id)) ? { ...p, w: 0 } : p);
    if (!regions.length) return computeListSeats(allowed(weights), countWins(results), pool, total2, sys.compensationPct);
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
      let total2 = 0;
      for (const id of electors) if (counts.has(id)) {
        counts.set(id, counts.get(id) + 1);
        total2++;
      }
      round1 = Array.from(counts, ([partyId, n]) => ({ partyId, electors: n, pct: total2 ? n / total2 * 100 : 0 })).sort((a, b) => b.electors - a.electors);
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
      const poll2 = effective[id] ?? { prob: 0 };
      const origProb = separate ? (Number(separate[id]) || 0) + (poll2.prob - (polls[id]?.prob || 0)) : poll2.prob;
      return { id, w: runs ? sample2(origProb, poll2.err) : 0, origProb };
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
    const key2 = { house: "seatsHouse", senate: "seatsSenate", third: "seatsThird" }[ch];
    const totals2 = new Map(results.map((p) => [p.id, p.n]));
    let hadSplit = false, hadFactions = false;
    for (const p of parties2) {
      const previous = p[key2] || 0;
      const factions = p.factions ?? [];
      p[key2] = (totals2.get(p.id) || 0) + (reserved[p.id] || 0);
      if (!factions.length) continue;
      if (p.factionElection === "split") {
        const seats2 = split2(p, ch, p[key2], previous, factions.map((f) => f[key2] || 0));
        for (const f of factions) f[key2] = seats2[f.id] || 0;
        hadSplit = true;
      } else {
        for (const f of factions) f[key2] = 0;
        hadFactions = true;
      }
    }
    return { hadSplit, hadFactions };
  }
  function recountMandates(record2) {
    const data = record2.review.returns;
    let altered = 0;
    const totals2 = /* @__PURE__ */ Object.create(null);
    let listChanges = 0;
    if (data) {
      const districts = [];
      for (const { key: key2, votes, declared, tie } of data.districts) {
        const counts = votes.length ? largestRemainderAlloc(votes, declared.length) : { [tie]: declared.length };
        const remaining = { ...counts };
        for (const id of declared) {
          if (remaining[id] > 0) remaining[id]--;
          else altered++;
        }
        const ids = votes.length ? votes.map((p) => p.id) : [tie];
        for (const id of ids) for (let i = 0; i < counts[id]; i++) districts.push({ key: key2, partyId: id });
      }
      const lists = allocateLists(data.sys, data.weights, districts, data.pool, data.total, data.groups);
      const wins = countWins(districts);
      const seats2 = data.weights.map(({ id }) => ({ id, w: (wins[id] || 0) + (lists[id] || 0) }));
      const budget = data.budget;
      const capped = budget !== null && seats2.reduce((n, p) => n + p.w, 0) > budget ? largestRemainderAlloc(seats2, Math.max(0, budget)) : null;
      for (const { id, w } of seats2) {
        totals2[id] = capped?.[id] ?? w;
        listChanges += Math.abs(Math.max(0, totals2[id] - (wins[id] || 0)) - (record2.review.lists[id] || 0));
      }
    } else {
      Object.assign(totals2, record2.review.lists);
      for (const d of record2.districtResults) {
        const winner = d.originalWinner ?? d.partyId;
        if (winner !== d.partyId) altered++;
        totals2[winner] = (totals2[winner] || 0) + 1;
      }
    }
    const changes = record2.parties.map((p) => ({ id: p.id, seats: totals2[p.id] || 0, delta: (totals2[p.id] || 0) - p.seats }));
    return { changes, altered, fromVotes: !!data, listChanges, mismatch: altered > 0 || listChanges > 0 || changes.some((p) => p.delta !== 0) };
  }
  const chambers = ["house", "senate", "third"];
  function thresholdFor(bill, ch) {
    const c = bill?.chamberThresholds?.[ch];
    if (c?.numer && c.denom) return { threshold: c.numer / c.denom, numer: c.numer, denom: c.denom };
    return { threshold: bill?.threshold || 0.5, numer: bill?.numer, denom: bill?.denom };
  }
  function requiredSeats(total2, threshold) {
    return threshold >= 1 ? total2 : Math.floor(total2 * threshold) + 1;
  }
  function status$2(b, active2, veto) {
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
  function tally$4(rows2, eligible, vote) {
    const counts = { yea: 0, nay: 0, abs: 0, total: 0 };
    rows2.forEach((d, i) => {
      if (!eligible(d)) return;
      counts.total++;
      const v = vote(d, i);
      if (v === "yea" || v === "nay" || v === "abs") counts[v]++;
    });
    return counts;
  }
  function chamberCount(seats2, votes, cast2) {
    return tally$4(
      seats2,
      (d) => !vacant(d) && d.partyStatus !== "banned",
      (_, i) => !cast2 || cast2.has(i) ? votes[i] : void 0
    );
  }
  function council$1(rows2, votes, threshold) {
    const counts = tally$4(rows2, (d) => !d.vacant, (d) => votes[d.voteKey]);
    const required2 = requiredSeats(counts.total, threshold);
    return { ...counts, required: required2, result: counts.yea >= required2 ? "pass" : "fail" };
  }
  function resolve$1(b, ch, active2, counts, at) {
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
    return tally$4(seats2, () => true, (seat) => seat.v);
  }
  function committee(seats2, composition) {
    const { yea, nay, abs } = committeeTally(seats2);
    const stances = Object.fromEntries(composition.map((p) => {
      const t = committeeTally(seats2.filter((s) => String(s.pid) === String(p.id)));
      const options = ["yea", "nay", "abs"];
      return [p.id, options.reduce((a, k) => t[k] > t[a] ? k : a)];
    }));
    const total2 = composition.reduce((sum2, p) => sum2 + p.n, 0);
    const required2 = requiredSeats(total2, 0.5);
    return { yea, nay, abs, total: total2, required: required2, stances, result: yea >= required2 ? "pass" : "fail" };
  }
  function suggest(tags, committees) {
    const keys = tags.map((t) => t.trim());
    return committees.find((c) => c.tags?.some((t) => keys.includes(t))) ?? null;
  }
  function propose$1(draft, parent, councilMode, committees) {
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
    council: council$1,
    propose: propose$1,
    requiredSeats,
    resolve: resolve$1,
    reviewBlock,
    status: status$2,
    suggest,
    tally: tally$4,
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
    let pending2 = false;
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
      pending2 = false;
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
      pending2 = false;
      const json = JSON.stringify(snapshot());
      frames.push({ index: sequence2++, label, events, json });
      events = [];
      size += json.length;
      while (frames.length > 1 && (frames.length > 64 || size > 16 * 1024 * 1024))
        size -= frames.shift().json.length;
    }
    function touch2(event) {
      if (!recording || restoring) return;
      if (event !== void 0) events.push(structuredClone(event));
      if (pending2) return;
      pending2 = true;
      const token = epoch;
      queueMicrotask(() => {
        if (token === epoch && pending2) capture();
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
        if (pending2) capture();
        stop();
      },
      snapshot,
      restore(s) {
        applySave(s);
        frames.length = 0;
        size = sequence2 = 0;
      },
      capture,
      touch: touch2,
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
  function party$2(s, id) {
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
    const from = party$2(s, source);
    const key2 = seatKeys[ref2.chamber];
    const n = Number(from[key2] ?? 0);
    if (!Number.isSafeInteger(n) || n < 1) throw Error("invalid-seats");
    if (c.type === "member.vacate") return { type: "member.vacated", ref: c.ref, from: from.id };
    const to = party$2(s, c.to);
    if (same$4(from.id, to.id)) throw Error("same-party");
    const flag = ref2.chamber === "house" ? "inHouse" : ref2.chamber === "senate" ? "inSenate" : "inThird";
    if (to.status === "dissolved" || to[flag] === false) throw Error("inactive-party");
    const next = Number(to[key2] ?? 0) + 1;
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
    const ref2 = e.ref, ch = ref2.chamber, key2 = seatKeys[ch];
    const from = party$2(s, e.from);
    if (e.type === "member.vacated") {
      from[key2] = Number(from[key2]) - 1;
      m.vacant = true;
      return;
    }
    const to = party$2(s, e.to);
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
        const link2 = post.linkedSeat;
        if (link2?.type === "list" && link2.chamber === ch && same$4(link2.partyId, from.id) && same$4(link2.memberId, ref2.memberId)) {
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
    from[key2] = Number(from[key2]) - 1;
    to[key2] = Number(to[key2] ?? 0) + 1;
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
  function ensureIndependent(s, ch, key2, stamp) {
    const seats2 = s.independents.filter((x) => x.chamber === ch);
    const linked = seats2.find((x) => x.districtKey === key2);
    if (linked) return linked;
    const spare = seats2.find((x) => !x.districtKey);
    if (spare) {
      spare.districtKey = key2;
      return spare;
    }
    const index2 = seats2.reduce((max, x) => Math.max(max, x.seatIndex || 0), 0) + 1;
    const member = newIndependent(ch, index2, stamp, key2);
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
      for (const key2 of keys) {
        const m = ensureIndependent(s, ch, key2, stamp);
        if (!m.name && districts[key2].name) m.name = districts[key2].name;
        if (!m.photo && districts[key2].photo) m.photo = districts[key2].photo;
        m.seatIndex = 1e5 + Math.max(0, (order[ch] ?? []).indexOf(key2));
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
      const total2 = Number(group[seatKeys[ch]] ?? 0);
      if (!Number.isSafeInteger(total2) || total2 < 0) throw Error("invalid-seats");
      const seats2 = s.independents.filter((x) => x.chamber === ch).sort((a, b) => a.seatIndex - b.seatIndex);
      for (let i = seats2.length + 1; i <= total2; i++) s.independents.push(newIndependent(ch, i, stamp, null));
      if (seats2.length > total2) {
        seats2.sort((a, b) => Number(!!a.districtKey) - Number(!!b.districtKey));
        const removed = new Set(seats2.slice(0, seats2.length - total2));
        s.independents = s.independents.filter((x) => !removed.has(x));
      }
      s.independents.filter((x) => x.chamber === ch).sort((a, b) => a.seatIndex - b.seatIndex).forEach((x, i) => {
        x.seatIndex = i + 1;
      });
    }
    s.independents = s.independents.filter((x) => active2.includes(x.chamber));
  }
  function removeParty(s, id) {
    const target2 = party$2(s, id);
    s.parties.splice(s.parties.indexOf(target2), 1);
    const keep = (x) => !same$4(x, id) && !String(x).startsWith(id + "__");
    const drop = (obj2) => {
      if (obj2) delete obj2[id];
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
  const active$1 = { house: "inHouse", senate: "inSenate", third: "inThird" };
  const same$3 = (a, b) => String(a) === String(b);
  const valid$1 = (v) => Number.isFinite(v) && v >= 0 && v <= 100;
  const r1$3 = (n) => Math.round(n * 10) / 10;
  function get(s, id) {
    const party2 = s.parties.find((p) => same$3(p.id, id)), record2 = s.partyPolitics?.parties[id];
    if (!party2 || !record2) throw Error("unknown-party-record");
    return { party: party2, record: record2 };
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
        const target2 = a.found ?? s.parties.find((p2) => same$3(p2.id, a.to));
        if (!target2 || !same$3(target2.id, a.to) || a.found && s.parties.some((p2) => same$3(p2.id, a.to))) throw Error("invalid-target");
        if (target2 === p || target2.status === "dissolved" || !valid$1(a.mshare) || !valid$1(a.fshare)) throw Error("invalid-split");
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
  function expire$1(dissents, today) {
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
      const key2 = "|" + d.fid;
      x.tension[key2] = Math.round(Math.min(100, (x.tension[key2] ?? 15) + (a.what === "expel" ? 8 : 3)));
    }
  }
  function split$1(s, p, x, a) {
    if (a.found) s.parties.splice(s.parties.indexOf(p) + 1, 0, a.found);
    s.partyPolitics.parties[a.to] ??= a.destination;
    const { party: to, record: y } = get(s, a.to);
    if (a.found) Object.assign(y, { members: 0, funds: 0, cohesion: 80, org: Math.round(x.org * 0.6), dues: x.dues, payRate: x.payRate });
    const members2 = Math.round(x.members * a.mshare / 100);
    const funds = x.funds > 0 ? Math.round(x.funds * a.fshare / 100) : 0;
    x.members -= members2;
    y.members += members2;
    x.funds -= funds;
    y.funds += funds;
    const moved = /* @__PURE__ */ new Map();
    for (const m of a.picks) {
      const key2 = seats[m.ch], link2 = ref(p, m), member = lookup(s, link2);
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
      if (old) old[key2] = Math.max(0, (old[key2] || 0) - 1);
      if (next) next[key2] = (next[key2] || 0) + 1;
      to[active$1[m.ch]] = true;
      for (const post of offices(s)) {
        const r = post.linkedSeat;
        if (r?.type === "list" && link2.type === "list" && r.chamber === m.ch && same$3(r.partyId, p.id) && same$3(r.memberId, m.id)) post.partyId = to.id;
        if (r?.type === "district" && link2.type === "district" && r.chamber === m.ch && r.key === link2.key) post.partyId = to.id;
      }
      applyRoster(s, { type: "member.transferred", ref: link2, from: p.id, to: to.id });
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
        const key2 = leader ? "leader" : a.post.slice(6);
        if (a.term) terms[key2] = a.term;
        else delete terms[key2];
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
        split$1(s, p, x, a);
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
    const target2 = td[to] ??= {};
    for (const [key2, value] of Object.entries(td[from])) {
      const v = Number(value) || 0;
      target2[key2] = r1$3(Math.min(100, (Number(target2[key2]) || 0) + v * ratio));
      td[from][key2] = r1$3(v - v * ratio);
    }
  }
  function readmission(s, p, d) {
    const ind = s.parties.find((q) => String(q.ideologyId) === "9999");
    if (!ind || !ind[seats[d.ch]] || p.status === "dissolved") return null;
    const prefix = d.ch + "/d:";
    if (d.mkey?.startsWith(prefix)) {
      const key2 = d.mkey.slice(prefix.length), m = s.districtMembers[d.ch][key2];
      if (m && !m.vacant && m.partyId != null && same$3(m.partyId, ind.id) && (m.name || "") === d.name)
        return { ind, kind: "district", key: key2, member: m };
      return null;
    }
    const choices = s.independents.filter((m) => m.chamber === d.ch && !m.districtKey && (d.memberId != null ? same$3(m.id, d.memberId) : !!d.name && m.name === d.name));
    const member = choices[0];
    if (choices.length !== 1 || s.listMembers[d.ch][p.id]?.some((m) => same$3(m.id, member.id))) return null;
    return { ind, kind: "list", member };
  }
  function restoreMember(s, p, d) {
    const target2 = readmission(s, p, d);
    const ch = d.ch, key2 = seats[ch], ind = target2.ind;
    const faction = p.factions?.find((f) => String(f.id) === d.fid);
    p[active$1[ch]] = true;
    if (target2.kind === "district") {
      applyRoster(s, { type: "member.transferred", from: ind.id, to: p.id, ref: { type: "district", key: target2.key, chamber: ch } });
      target2.member.factionId = faction?.id ?? null;
    } else {
      const m = target2.member;
      s.independents.splice(s.independents.indexOf(m), 1);
      ind[key2] = Number(ind[key2]) - 1;
      p[key2] = Number(p[key2] || 0) + 1;
      const list2 = s.listMembers[ch][p.id] ??= [];
      list2.push({ id: m.id, name: m.name, photo: m.photo, personId: m.personId, factionId: faction?.id ?? null });
      for (const post of offices(s)) {
        const link2 = post.linkedSeat;
        if (link2?.type === "independent" && same$3(link2.memberId, m.id)) {
          post.linkedSeat = { type: "list", chamber: ch, partyId: p.id, memberId: m.id };
          post.partyId = p.id;
        }
      }
    }
    if (faction) faction[key2] = (faction[key2] || 0) + 1;
  }
  const partyActions = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    applyAction,
    decideAction,
    expire: expire$1,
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
          const target2 = scope(p, a.chambers);
          for (const ch of a.chambers) if (target2 === "all" || target2 === ch) clearChamber(s, ch);
        } else if (a.key === "dissolutionHouse") clearChamber(s, "house");
        else if (a.key === "dissolutionSenate") clearChamber(s, "senate");
      }
    }
  }
  function release$2(p, active2, pending2) {
    const target2 = scope(p, active2);
    const wasDissolved = p.dissolution.active && (target2 === "all" ? pending2.length > 0 : pending2.includes(target2));
    const releasedSenate = p.dissolutionSenate.active && pending2.includes("senate");
    const releasedHouse = p.dissolutionHouse.active && pending2.includes("house");
    if (wasDissolved) p.dissolution.active = false;
    if (releasedSenate) p.dissolutionSenate.active = false;
    if (releasedHouse) p.dissolutionHouse.active = false;
    return { wasDissolved, releasedSenate, releasedHouse };
  }
  function lift$1(p, b) {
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
    lift: lift$1,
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
  const party$1 = (s, id) => s.parties.find((p) => same$2(p.id, id));
  function decideCoalition(s, a) {
    switch (a.kind) {
      case "vacateMinisters":
        if (!party$1(s, a.party)) throw Error("unknown-party");
        break;
      case "settle":
        if (a.posts?.some((post) => !a.ids.some((id) => same$2(id, post.pid)))) throw Error("unknown-partner");
        if (!a.ids.some((id) => same$2(id, a.lead)) || a.ids.some((id) => !party$1(s, id)) || new Set(a.ids.map(String)).size !== a.ids.length || a.ids.length < 2) throw Error("invalid-agreement");
        break;
      case "add":
        if (s.coalitions.some((c) => same$2(c.id, a.id))) throw Error("duplicate-coalition");
        break;
      case "move": {
        const target2 = s.coalitions.indexOf(coalition(s, a.id)) + a.delta;
        if (Math.abs(a.delta) !== 1 || !s.coalitions[target2]) throw Error("invalid-move");
        break;
      }
      case "lead": {
        const c = coalition(s, a.id);
        if (a.party != null && (!party$1(s, a.party) || !c.members.some((id) => same$2(id, a.party)))) throw Error("not-member");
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
        else if (a.target !== "party" || !party$1(s, a.id)) throw Error("unknown-party");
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
        settle$1(s, a);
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
          const p = party$1(s, id);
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
        coalition(s, a.id).leadPartyId = a.party == null ? null : party$1(s, a.party).id;
        break;
      case "detach": {
        const c = coalition(s, a.id), p = party$1(s, a.member);
        if (c.isRuling && a.role === "member" && p && c.members.some((x) => same$2(x, p.id))) p.isRuling = false;
        detach(c, a.member, a.role);
        break;
      }
      case "assign": {
        const p = party$1(s, a.member), id = p?.id ?? a.member;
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
  const owns = (key2, pid) => same$2(key2, pid) || String(key2).startsWith(String(pid) + "__");
  function settlementTarget(s, a) {
    return s.coalitions.find((c) => c.members.some((x) => owns(x, a.lead)) && c.members.every((x) => a.ids.some((id) => owns(x, id))))?.id ?? a.id;
  }
  function settle$1(s, a) {
    let c = s.coalitions.find((x) => same$2(x.id, a.id));
    const lead = party$1(s, a.lead);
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
      const p = party$1(s, id);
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
      const p = party$1(s, appointment.pid);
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
        const total2 = r.round1.reduce((n, row) => n + (row.electors ?? 0), 0);
        if (r.mode !== "electoral" || r.round2 || !picks.length || picks.length !== Math.min(3, r.round1.length) || (r.round1[0]?.electors ?? 0) > total2 / 2 || picks.some((p, i) => p.partyId !== r.round1[i].partyId || !Number.isSafeInteger(p.seats) || p.seats < 0)) throw Error("invalid-contingent");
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
  function list(s, g2) {
    if (g2 === "cm") return s.cabinetMembers ?? [];
    if (g2 === "dpm") return s.deputyPms ?? [];
    throw Error("invalid-group");
  }
  function office(s, key2) {
    const post = key2 === "chair" ? s.collectiveChair : key2 === "president" ? s.president : key2 === "pm" ? s.pm : key2 === "nominee" ? s.pmNominee : list(s, key2.split(":")[0]).find((p) => String(p.id) === key2.slice(key2.indexOf(":") + 1));
    if (!post) throw Error("unknown-office");
    return post;
  }
  function linkedMember(s, post) {
    const link2 = post.linkedSeat;
    if (!link2) throw Error("missing-link");
    const member = lookup(s, link2);
    if (link2.type === "district") {
      const id = s.districtMembers[link2.chamber][link2.key].partyId;
      if (s.parties.find((p) => p.id === id)?.ideologyId === 9999) {
        return s.independents.find((x) => x.chamber === link2.chamber && x.districtKey === link2.key);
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
  function freeId(factions, base, target2) {
    let id = base, i = 0;
    while (factions.some((x) => String(x.id) === String(id))) id = base + "_" + target2 + "_" + ++i;
    return id;
  }
  function mergePartiesInto(simState, target2, sources2, keepAsFaction, isNewParty, stamp) {
    const srcIds = new Set(sources2.map((p) => p.id));
    const sourceKeys = new Set(sources2.map((p) => String(p.id)));
    const mapId = (id) => srcIds.has(id) ? target2.id : id;
    const dedupe = (arr2) => arr2.filter((v, i) => arr2.indexOf(v) === i);
    if (!target2.factions) target2.factions = [];
    const homeCoalition = simState.coalitions.find((c) => !isNewParty && (c.members || []).includes(target2.id)) || simState.coalitions.find((c) => (c.members || []).some((m) => srcIds.has(m)));
    sources2.forEach((src) => {
      const factionRemap = /* @__PURE__ */ Object.create(null);
      (src.factions || []).forEach((f) => {
        let fid = f.id;
        if (target2.factions.some((x) => x.id === fid)) {
          fid = freeId(target2.factions, f.id, target2.id);
          factionRemap[f.id] = fid;
        }
        target2.factions.push({ ...f, id: fid });
      });
      let asFactionId = null;
      if (keepAsFaction) {
        asFactionId = freeId(target2.factions, `f${stamp}_${src.id}`, target2.id);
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
        target2.factions.push(fac);
      }
      const remapFaction = (fid) => fid == null ? asFactionId : factionRemap[fid] || fid;
      chambers.forEach((ch) => {
        const lm = simState.listMembers[ch] || (simState.listMembers[ch] = {});
        const moved = (lm[src.id] || []).map((m) => ({ ...m, factionId: remapFaction(m.factionId) }));
        lm[target2.id] = [...lm[target2.id] || [], ...moved];
        delete lm[src.id];
        Object.values(simState.districtMembers[ch] || {}).forEach((m) => {
          if (m && String(m.partyId) === String(src.id)) {
            m.partyId = target2.id;
            m.factionId = remapFaction(m.factionId);
          }
        });
      });
    });
    chambers.forEach((ch) => {
      const k = seatKeyFor(ch), ik = inKeyFor(ch);
      target2[k] = (target2[k] || 0) + sources2.reduce((a, p) => a + (p[k] || 0), 0);
      target2[ik] = !!target2[ik] || sources2.some((p) => p[ik]);
    });
    target2.isRuling = !!target2.isRuling || sources2.some((p) => p.isRuling);
    simState.coalitions.forEach((c) => {
      let members2 = dedupe((c.members || []).map(mapId));
      if (c !== homeCoalition) members2 = members2.filter((m) => m !== target2.id);
      c.members = members2;
      if (c.leadPartyId != null) {
        c.leadPartyId = mapId(c.leadPartyId);
        if (!members2.includes(c.leadPartyId)) c.leadPartyId = null;
      }
      c.externalSupporters = dedupe((c.externalSupporters || []).map(mapId)).filter((x) => !members2.includes(x));
    });
    chambers.forEach((ch) => {
      const st = simState.elecStore[ch] || {};
      let prob = st[target2.id]?.prob || 0, err = st[target2.id]?.err || 0, had = !!st[target2.id];
      sources2.forEach((p) => {
        if (st[p.id]) {
          prob += st[p.id].prob || 0;
          err = Math.max(err, st[p.id].err || 0);
          had = true;
          delete st[p.id];
        }
      });
      if (had) st[target2.id] = { ...st[target2.id] || {}, prob, err };
      Object.values(simState.regionVoteStore[ch] || {}).forEach((byParty) => {
        let p2 = byParty[target2.id]?.prob || 0, had2 = !!byParty[target2.id];
        sources2.forEach((p) => {
          if (byParty[p.id]) {
            p2 += byParty[p.id].prob || 0;
            had2 = true;
            delete byParty[p.id];
          }
        });
        if (had2) byParty[target2.id] = { ...byParty[target2.id] || {}, prob: p2 };
      });
    });
    Object.values(simState.districtSvgTendency).forEach((byCh) => Object.values(byCh || {}).forEach((byParty) => {
      let v = byParty[target2.id] || 0, had = target2.id in byParty;
      sources2.forEach((p) => {
        if (p.id in byParty) {
          v += Number(byParty[p.id]) || 0;
          had = true;
          delete byParty[p.id];
        }
      });
      if (had) byParty[target2.id] = Math.min(100, v);
    }));
    const mergedTendency = { ...simState.tendencyData[target2.id] || {} };
    let hadTendency = !!simState.tendencyData[target2.id];
    sources2.forEach((p) => {
      Object.entries(simState.tendencyData[p.id] || {}).forEach(([key2, v]) => {
        mergedTendency[key2] = Math.min(100, (mergedTendency[key2] || 0) + (Number(v) || 0));
        hadTendency = true;
      });
      delete simState.tendencyData[p.id];
    });
    if (hadTendency) simState.tendencyData[target2.id] = mergedTendency;
    for (const o of offices(simState)) {
      if (o.partyId != null && srcIds.has(o.partyId)) o.partyId = target2.id;
      const link2 = o.linkedSeat;
      if (link2?.type === "list" && sourceKeys.has(String(link2.partyId))) o.linkedSeat = { ...link2, partyId: target2.id };
    }
    sources2.forEach((p) => {
      if (simState.presElectionCandidateOverrides[p.id] && !simState.presElectionCandidateOverrides[target2.id]) simState.presElectionCandidateOverrides[target2.id] = simState.presElectionCandidateOverrides[p.id];
      delete simState.presElectionCandidateOverrides[p.id];
    });
    simState.candidateUnions.forEach((u) => {
      if (!u.partyIds.some((id) => srcIds.has(id))) return;
      u.partyIds = u.partyIds.filter((id) => !srcIds.has(id) && id !== target2.id);
      u.partyIds.push(target2.id);
    });
    const firstIdx = simState.parties.findIndex((p) => srcIds.has(p.id));
    for (let i = simState.parties.length - 1; i >= 0; i--) if (srcIds.has(simState.parties[i].id)) simState.parties.splice(i, 1);
    if (isNewParty) simState.parties.splice(firstIdx < 0 ? simState.parties.length : Math.min(firstIdx, simState.parties.length), 0, target2);
  }
  function moveFactionsToParty(simState, src, factions, target2) {
    if (!target2.factions) target2.factions = [];
    const ids = new Set(factions.map((f) => f.id));
    const remap = /* @__PURE__ */ Object.create(null);
    factions.forEach((f) => {
      let fid = f.id;
      if (target2.factions.some((x) => x.id === fid)) {
        fid = freeId(target2.factions, f.id, target2.id);
      }
      remap[f.id] = fid;
      target2.factions.push({ ...f, id: fid, ideologyId: f.ideologyId || src.ideologyId });
    });
    chambers.forEach((ch) => {
      const k = seatKeyFor(ch), ik = inKeyFor(ch);
      const moved = factions.reduce((a, f) => a + (f[k] || 0), 0);
      src[k] = Math.max(0, (src[k] || 0) - moved);
      target2[k] = (target2[k] || 0) + moved;
      if (moved > 0) target2[ik] = true;
      const lm = simState.listMembers[ch] || (simState.listMembers[ch] = {});
      const stay = [], go = [];
      (lm[src.id] || []).forEach((m) => (m.factionId != null && ids.has(m.factionId) ? go : stay).push(m));
      if (lm[src.id]) lm[src.id] = stay;
      if (go.length) lm[target2.id] = [...lm[target2.id] || [], ...go.map((m) => ({ ...m, factionId: remap[m.factionId] }))];
      Object.values(simState.districtMembers[ch] || {}).forEach((m) => {
        if (m && String(m.partyId) === String(src.id) && m.factionId != null && ids.has(m.factionId)) {
          m.partyId = target2.id;
          m.factionId = remap[m.factionId];
        }
      });
    });
    for (const post of offices(simState)) {
      const link2 = post.linkedSeat;
      if (link2?.type !== "list" || String(link2.partyId) !== String(src.id)) continue;
      const moved = simState.listMembers[link2.chamber]?.[target2.id]?.some((m) => String(m.id) === String(link2.memberId));
      if (moved) post.linkedSeat = { ...link2, partyId: target2.id };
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
      const record2 = structuredClone(entry);
      const payload = structuredClone(record2.event);
      if (live) beforeCommit();
      apply2(state, payload);
      revision = record2.revision;
      seen.add(record2.id);
      for (const listener of [...listeners]) {
        try {
          listener(structuredClone(record2));
        } catch (error) {
          console.error("Command observer failed", error);
        }
      }
      return record2;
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
  function decide$1(s, c) {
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
      const target2 = c.index + c.delta;
      if (!Number.isInteger(c.index) || Math.abs(c.delta) !== 1 || !s.parties[c.index] || !s.parties[target2])
        throw Error("invalid-position");
      return { type: "party.moved", index: c.index, target: target2 };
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
        const { total: total2, yea, nay, abs } = c.counts;
        if (![total2, yea, nay, abs].every((v) => Number.isSafeInteger(v) && v >= 0) || yea + nay + abs > total2)
          throw Error("invalid-count");
        if (!["house", "house,senate", "house,senate,third"].includes(c.active.join(","))) throw Error("invalid-chambers");
        if (c.type === "council.finish") {
          if (yea + nay + abs === 0 || !Number.isFinite(c.threshold)) throw Error("invalid-count");
          const required2 = requiredSeats(total2, c.threshold);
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
              total: total2,
              required: required2,
              threshold: c.threshold,
              numer: c.numer,
              denom: c.denom,
              date: date.voteDate || bill.voteDate || "",
              at: c.at
            }]
          };
        }
        const { patch, history } = resolve$1({ ...bill, ...date }, c.chamber, c.active, c.counts, c.at);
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
        const { index: index2, target: target2 } = e;
        const party2 = s.parties[index2];
        s.parties[index2] = s.parties[target2];
        s.parties[target2] = party2;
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
    const commands = createStream(simState, decide$1, apply, beforeCommit);
    function send(command) {
      const expectedRevision = commands.revision;
      return commands.dispatch({ id: "local:" + expectedRevision, expectedRevision, command });
    }
    const timeline = createTimeline();
    commands.subscribe((entry) => timeline.touch(entry));
    return { simState, viewState, localState, commands, send, timeline, random: timeline.random };
  }
  function splitAssign(members2, units, weights, tendOf) {
    if (!members2.length) return {};
    let w = weights.map((x) => Math.max(0, Number(x) || 0));
    if (!w.some((x) => x > 0)) w = members2.map((p) => units.reduce((a, k) => a + (tendOf(k, p.id) || 0), 0));
    if (!w.some((x) => x > 0)) w = members2.map(() => 1);
    const quota = largestRemainderAlloc(w.map((value, id) => ({ id, w: value })), units.length);
    const pairs = [];
    units.forEach((k) => {
      const vals = members2.map((p) => tendOf(k, p.id) || 0);
      const sum2 = vals.reduce((a, b) => a + b, 0);
      members2.forEach((p, i) => pairs.push([sum2 > 0 ? vals[i] / sum2 : 1 / members2.length, k, i]));
    });
    pairs.sort((a, b) => b[0] - a[0]);
    const map = /* @__PURE__ */ Object.create(null);
    pairs.forEach(([, k, i]) => {
      if (map[k] != null || quota[i] <= 0) return;
      map[k] = members2[i].id;
      quota[i]--;
    });
    return map;
  }
  function transfer$1(u, method) {
    return Math.min(100, (u.transfer ?? 100) + (method.kind === "primary" ? 5 : 0)) / 100;
  }
  function primaryScores(members2, localShare, chamber, mix, unionNationalSupport, random = Math.random) {
    const m = Math.max(0, Math.min(100, Number(mix ?? 50))) / 100;
    const appeal = members2.map((p) => Math.max(0.1, unionNationalSupport(p.id, chamber)) * (0.5 + random()));
    const as = appeal.reduce((a, b) => a + b, 0) || 1;
    const raw = members2.map((p, i) => Math.max(0, ((1 - m) * localShare(p) + m * appeal[i] / as) * 100 + (random() * 6 - 3)));
    const rs = raw.reduce((a, b) => a + b, 0) || 1;
    return Object.fromEntries(members2.map((p, i) => [p.id, Math.round(raw[i] / rs * 1e3) / 10]));
  }
  function leadFor(u, members2, out, scope2, ctx, M, assignment, support2, random = Math.random) {
    const top = () => members2.reduce((best, p) => (out[p.id] || 0) > (out[best.id] || 0) ? p : best, members2[0]);
    const byId = (id) => members2.find((p) => String(p.id) === String(id)) || null;
    if (M.kind === "top") return top();
    if (scope2 === "pres") return byId(u.nominee) || top();
    const ch = ctx?.chamber || "house";
    if (M.kind === "split") return ctx?.key != null && byId(assignment()[ctx.key]) || top();
    if (M.kind === "pick") return M.pick && M.pick(members2, (p) => out[p.id] || 0, { ...ctx, chamber: ch }) || top();
    const total2 = members2.reduce((a, p) => a + (out[p.id] || 0), 0);
    if (total2 <= 0) return top();
    const sc = primaryScores(members2, (p) => (out[p.id] || 0) / total2, ch, u.mix, support2, random);
    return members2.reduce((best, p) => sc[p.id] > sc[best.id] ? p : best, members2[0]);
  }
  function nominate(u, members2, ch, M, unionNationalSupport, date, random = Math.random) {
    if (members2.length < 2) return null;
    const sup = members2.map((p) => unionNationalSupport(p.id, ch));
    const total2 = sup.reduce((a, b) => a + b, 0);
    let scores = {}, winner;
    if (M.kind === "split") {
      let w = (M.weights ? M.weights(members2, ch) : members2.map(() => 1)).map((x) => Math.max(0, Number(x) || 0));
      if (!w.some((x) => x > 0)) w = members2.map(() => 1);
      const ws = w.reduce((a, b) => a + b, 0);
      scores = Object.fromEntries(members2.map((p, i) => [p.id, Math.round(w[i] / ws * 1e3) / 10]));
      let r = random() * ws;
      winner = members2.find((p, i) => (r -= w[i]) < 0) || members2[members2.length - 1];
    } else if (M.kind === "pick") {
      winner = M.pickPres && M.pickPres(members2, ch) || members2[Math.floor(random() * members2.length)];
    } else {
      scores = primaryScores(members2, (p) => total2 > 0 ? unionNationalSupport(p.id, ch) / total2 : 1 / members2.length, ch, u.mix, unionNationalSupport, random);
      winner = members2.reduce((best, p) => scores[p.id] > scores[best.id] ? p : best, members2[0]);
    }
    return { nominee: winner.id, primaryResult: { method: u.method, scores, date } };
  }
  function combine(scores, scope2, ctx, groups, support2, random = Math.random) {
    const out = { ...scores };
    const withdrawn = /* @__PURE__ */ new Set();
    groups.forEach(({ union: u, members: all, method, assignment }) => {
      const members2 = all.filter((p) => Object.hasOwn(out, p.id));
      if (members2.length < 2) return;
      const lead = leadFor(u, members2, out, scope2, ctx, method, assignment, support2, random);
      const others = members2.reduce((sum2, p) => sum2 + (p !== lead ? out[p.id] || 0 : 0), 0);
      const t = transfer$1(u, method);
      members2.forEach((p) => {
        if (p !== lead) {
          out[p.id] = 0;
          withdrawn.add(String(p.id));
        }
      });
      out[lead.id] = (out[lead.id] || 0) + others * t;
      if (t < 1 && scope2 === "district") {
        const memberIds = new Set(members2.map((p) => String(p.id)));
        const rest = Object.keys(out).filter((id) => !memberIds.has(String(id)));
        const rs = rest.reduce((a, id) => a + (out[id] || 0), 0);
        if (rs > 0) rest.forEach((id) => {
          out[id] += others * (1 - t) * (out[id] || 0) / rs;
        });
      }
    });
    return { scores: out, withdrawn };
  }
  function nomineeSupport(id, store2, members2, rate2) {
    const others = members2.filter((p) => String(p.id) !== String(id)).reduce((sum2, p) => sum2 + (store2[p.id]?.prob || 0), 0);
    return (store2[id]?.prob || 0) + others * rate2;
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
      const share2 = keys.reduce((sum2, k) => sum2 + votes[k], 0) / allVotes;
      items.push({ id: f.id, exact: share2 * newTotal });
      homeSum += share2 * newTotal;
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
    for (const { key: key2, base } of vacancies) {
      if (!districts[key2]?.vacant) continue;
      if (!grouped.has(base)) grouped.set(base, /* @__PURE__ */ new Set());
      grouped.get(base).add(key2);
    }
    const filled = [];
    for (const [base, keys] of grouped) {
      const wins = counts[base];
      if (!wins) continue;
      const ranked = Object.keys(wins).sort((a, b) => wins[b] - wins[a]).flatMap((id) => Array(wins[id]).fill(id));
      let index2 = 0;
      for (const key2 of keys) {
        if (!districts[key2]?.vacant) continue;
        const id = ranked[index2++ % ranked.length];
        const party2 = state.parties.find((p) => String(p.id) === id);
        if (!party2) continue;
        party2[seats2] = (party2[seats2] || 0) + 1;
        districts[key2] = { name: "", partyId: party2.id, factionId: null, vacant: false };
        filled.push({ base, key: key2, party: party2 });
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
  function normalize$2(values) {
    const sum2 = values.reduce((a, b) => a + b, 0);
    return values.map((x) => sum2 > 0 ? x / sum2 * 100 : 100 / values.length);
  }
  function round100(values) {
    const out = normalize$2(values).map(r1$2);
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
    const total2 = blocs.reduce((s, b) => s + b.seats, 0);
    const base = (b) => total2 ? b.seats / total2 * 100 : 100 / blocs.length;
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
        const near = normalize$2(candidates.map((c) => 105 - tension(b.id, c.fid)));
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
    function round2(candidates) {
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
    const first = round2(ct.cands), rounds = [first];
    if (ct.runoff && first.rows.length > 2 && first.rows[0].total <= 50) {
      const [a, b] = first.rows.slice(0, 2).map((row) => ({ ...base[row.id], ...row }));
      for (const body of bodies) for (const other of first.rows.slice(2)) {
        const fid = base[other.id].fid;
        const [ta, tb] = normalize$2([105 - tension(fid, a.fid), 105 - tension(fid, b.fid)]);
        a[body] += other[body] * ta / 100;
        b[body] += other[body] * tb / 100;
      }
      rounds.push(round2([a, b]));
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
  function dissentChance(position2, cohesion, binding) {
    return (1 - percent(position2, 80) / 100) * (1 - cohesion / 100 * (binding ? 0.85 : 0.45));
  }
  function splitPlan(picks, s, shares2, total2) {
    const auto = r1$2(s.fids.length ? s.fids.reduce((n, id) => n + (shares2[id] || 0), 0) * s.follow / 100 : picks.length / (total2 || 1) * 50);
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
  const weight$1 = (p) => p.id === "pm" ? 3 : 1;
  function satisfaction(t, m, seats2) {
    const total2 = t.members.reduce((s, x) => s + seats2(x.pid), 0) || 1;
    const fair = seats2(m.pid) / total2;
    const mine = t.posts.length ? t.posts.reduce((s, p) => s + (same$1(p.pid, m.pid) ? weight$1(p) : 0), 0) / t.posts.reduce((s, p) => s + weight$1(p), 0) : fair;
    let score2 = 50 + clamp$2((mine - fair) * 120, -35, 35) - (m.ask - 50) * 0.4;
    for (const i of t.items) {
      const sign2 = i.status === "agreed" ? 1 : i.status === "dropped" ? -1 : 0;
      const own = same$1(i.by, m.pid);
      if (own || i.pos[m.pid] === "yes") score2 += sign2 * (own ? 12 : 5);
      if (i.pos[m.pid] === "no") score2 -= sign2 * 12;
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
        const pos2 = same$1(i.by, m.pid) ? "yes" : i.pos[m.pid];
        const w = Math.sqrt(seats2(m.pid) || 1);
        if (pos2 === "yes") yes += w;
        if (pos2 === "no") no += w;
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
  function passes$2(k, pct) {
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
  function tally$3(court, votes) {
    const k = count(bench(court).map((j) => ({ n: 1, v: votes[j.id]?.v })));
    return { ...k, pass: passes$2(k, court.need) };
  }
  function retire(court, now) {
    const expired = court.judges.filter((j) => j.end && j.end <= now);
    if (expired.length) {
      court.judges = court.judges.filter((j) => !expired.includes(j));
      if (court.judges.length && !court.judges.some((j) => j.chief)) court.judges[0].chief = true;
    }
    return expired;
  }
  function confirm(court, lean2, k) {
    if (court.confirm && k.y <= k.n) return false;
    court.indep = Math.max(0, Math.min(100, court.indep - Math.max(0, Math.abs(lean2 - 50) - 25) * 0.15));
    return true;
  }
  function review(court, c, struck, now) {
    const t = tally$3(court, c.votes);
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
  function motion$1(c, k, rule, court, now) {
    const ok = passes$2(k, rule.quorum);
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
    motion: motion$1,
    passes: passes$2,
    required,
    retire,
    review,
    tally: tally$3,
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
    const voters2 = Math.round(area.electorate * (clamp$1(r.turnout + (random() * 2 - 1) * (local ? 6 : 4), 5, 100) / 100));
    const yes = Math.round(voters2 * yesShare);
    return { ...area, voters: voters2, yes, no: voters2 - yes };
  }
  function referendumResult(r, parts) {
    const electorate = parts.reduce((n, p) => n + p.electorate, 0);
    const voters2 = parts.reduce((n, p) => n + p.voters, 0);
    const yes = parts.reduce((n, p) => n + p.yes, 0), no = voters2 - yes;
    const quorumFail = r.quorumOn && (electorate ? voters2 / electorate * 100 : 0) < r.quorum;
    return { electorate, voters: voters2, yes, no, quorumFail, passed: !quorumFail && yes > no };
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
    const reach2 = clamp$1(o.reach) / 100;
    const exposure2 = reach2 / (0.18 + 0.4 * reach2);
    return clamp$1(o.influence / 50 * (0.5 + o.trust / 100) * exposure2, 0, 4);
  }
  function factor$1(o, preference, delta, government2, freedom, regime2 = 1) {
    const s = preference / 100;
    const k = regime2 * power(o) * (delta > 0 ? 1 + 0.5 * s : 1 - 0.5 * s);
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
  function shift$1(state, key2, dc, dm, two) {
    const c = Number(state.approval[key2]) || 0, m = two ? Number(state.approvalMig[key2]) || 0 : c;
    state.approval[key2] = r1$1(clamp$1(c + dc));
    state.approvalMig[key2] = two ? r1$1(clamp$1(m + dm)) : state.approval[key2];
    return { d: state.approval[key2] - c, m: state.approvalMig[key2] - m };
  }
  function partyEffect(store2, districts, pid, delta, active2, ch, keys) {
    const log = [];
    if (!keys) {
      for (const chamber of active2) {
        const st = store2[chamber];
        if (!st) continue;
        const cur = st[pid] ??= { prob: 0, err: 0 };
        const before = Number(cur.prob) || 0;
        cur.prob = r1$1(clamp$1(before + delta));
        log.push({ k: "prob", ch: chamber, pid, d: cur.prob - before });
      }
    } else for (const key2 of keys) {
      const t = districts[key2] ??= { house: {}, senate: {}, third: {} };
      const row = t[ch] ??= {};
      const before = Number(row[pid]) || 0;
      row[pid] = r1$1(clamp$1(before + delta));
      log.push({ k: "tend", key: key2, ch, pid, d: row[pid] - before });
    }
    return log;
  }
  function revert(store2, districts, l) {
    if (l.k === "prob") {
      const cur = store2[l.ch]?.[l.pid];
      if (cur) cur.prob = r1$1(clamp$1((Number(cur.prob) || 0) - l.d));
    } else if (l.k === "tend") {
      const row = districts[l.key]?.[l.ch];
      if (row && Object.hasOwn(row, l.pid)) row[l.pid] = r1$1(clamp$1((Number(row[l.pid]) || 0) - l.d));
    }
  }
  function economicEffect(e, scale2) {
    const g2 = Number(e.growth), u = Number(e.unemp), i = Number(e.infl);
    let change = 0;
    if (Number.isFinite(g2)) change += (g2 - 2) * 0.3;
    if (Number.isFinite(u)) change -= (u - 5) * 0.2;
    if (Number.isFinite(i)) change -= Math.max(0, i - 3) * 0.25;
    return change * (Number(scale2) || 0);
  }
  const opinion = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    censorship,
    economicEffect,
    factor: factor$1,
    fit,
    margin,
    partyEffect,
    power,
    referendumArea,
    referendumResult,
    revert,
    sample,
    shift: shift$1
  }, Symbol.toStringTag, { value: "Module" }));
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
  const r1 = (v) => Math.round(v * 10) / 10;
  const sum$1 = (values) => values.reduce((a, b) => a + b, 0);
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
  function budgetOf(S2, nat, keys, defs, items, vp, zoneCost, worldCost = 0) {
    const taxes = effTaxes(S2), spend = effSpend(S2, items);
    const rev = {}, tide = 1 + 0.012 * clamp(S2.nat.gap || 0, -10, 10);
    defs.forEach((t) => {
      rev[t.id] = taxRevenue(t, taxes[t.id] ?? t.rate0) * tide;
    });
    rev._other = 1;
    if (worldCost < 0) rev._world = -worldCost;
    if (vp != null) {
      const hp = sum$1(keys.map((k) => S2.dist[k]?.pop || 0)) || 1;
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
    if (worldCost > 0) mand.world = worldCost;
    return {
      rev,
      spend,
      mand,
      totalRev: sum$1(Object.values(rev)),
      totalSpend: sum$1(Object.values(spend)) + sum$1(Object.values(mand))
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
    const all = sum$1(Object.values(votes)) || 1;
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
  function tally$2(sides) {
    const count2 = (vote) => sum$1(sides.filter((x) => x.v === vote).map((x) => x.n));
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
  function month$1(u, balance, months, m, random) {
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
    month: month$1,
    tally: tally$2
  }, Symbol.toStringTag, { value: "Module" }));
  function conflicts(posts, key2, chamber, id, chamberOf, holder) {
    return posts.filter(
      (o) => o.key !== key2 && ["district", "list", "independent"].includes(o.kind) && chamberOf(o) === chamber && holder(o) === id
    );
  }
  function lineage(events, id, all = false) {
    if (all) return events.slice().reverse();
    const linked = /* @__PURE__ */ new Set([String(id)]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const g2 of events) {
        const ids = [...g2.from, ...g2.to].map((r) => r.id).filter((i) => i != null).map(String);
        if (ids.some((i) => linked.has(i))) {
          for (const i of ids)
            if (!linked.has(i)) {
              linked.add(i);
              grew = true;
            }
        }
      }
    }
    return events.filter((g2) => [...g2.from, ...g2.to].some((r) => linked.has(String(r.id)))).reverse();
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
  function rate(e, key2, k, base, random) {
    e.fame = Math.round(
      clamp(
        (key2.includes("c:president") ? 92 : key2.includes("c:pm") ? 86 : [70, 62, 68, 58, 45, 28, 22, 24, 40, 15][k] ?? 15) + (random() - 0.5) * 14
      )
    );
    e.favor = Math.round(clamp(30 + base * 0.35 + (random() - 0.5) * 26));
    e.trust = Math.round(clamp(28 + base * 0.35 + (random() - 0.5) * 26));
  }
  function updateTerms(profile2, previous, posts, partyId, now, first, nextId2, onCabinet) {
    const current = Object.fromEntries(posts.map((s) => [s.key, s.label]));
    for (const k of Object.keys(previous)) {
      if (k in current) continue;
      const term = profile2.career.find((x) => x.k === k && !x.to);
      if (term) term.to = now || 1;
    }
    for (const k of Object.keys(current)) {
      if (k in previous) continue;
      const post = posts.find((s) => s.key === k);
      profile2.career.unshift({
        id: nextId2(),
        k,
        title: current[k],
        from: first ? null : now,
        to: null,
        kind: post.kind,
        pid: String(post.partyId ?? partyId ?? "")
      });
      profile2.career = profile2.career.slice(0, 80);
      if (!first && post.kind === "cabinet") {
        profile2.fame = clamp(profile2.fame + 6);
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
  function risk(total2, pop, approval, tension, regime2) {
    const participation = pop > 0 ? clamp(total2 / pop, 0, 1) : 0;
    const sensitivity = 50 * (0.5 + clamp(tension) / 100);
    const pressure2 = 100 * (Math.expm1(-sensitivity * participation) / Math.expm1(-sensitivity));
    return clamp(
      pressure2 + (50 - approval) * 0.5 + tension * 0.5 + (regime2 ? 10 : 0)
    );
  }
  function step$1(p, key2, a, size, random) {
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
    p.hist.push([key2, n]);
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
    const total2 = clamp(Math.round(f.reduce((a, x) => a + x.v, 0)), 5, 95);
    return { factors: f, chance: total2 };
  }
  function revChance(kind, partyId, partners2, ctx) {
    const {
      parties: parties2,
      partyState,
      junta: junta2,
      military,
      isCouncil,
      pname,
      namesOf,
      popShareLed,
      martial,
      i18n,
      partyById,
      isGovParty,
      support: support2,
      clergy
    } = ctx;
    const f = [];
    const add = (label, v) => f.push({ label, v: Math.round(v) });
    add(i18n("sim.revolution.3"), 10);
    if (kind === "clerical")
      add(i18n("sim.theocracy.clergy"), clergy ? -(clergy.stance * clergy.organization) / 125 : 0);
    if (junta2) add(i18n("sim.revolution.4"), 20);
    else if (partyState && kind === "democratic")
      add(isCouncil() ? i18n("sim.revolution.5") : i18n("sim.revolution.6"), 15);
    else {
      const gov = Math.min(
        100,
        parties2.filter(isGovParty).reduce((a, p2) => a + support2(p2.id), 0)
      );
      add(i18n("sim.revolution.7", { gov: Math.round(gov) }), (100 - gov) * 0.3);
    }
    if (martial && !junta2) add(i18n("sim.core.46"), 10);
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
    const share2 = popShareLed(bloc.length ? bloc.map((x) => x.id) : null);
    const who = bloc.length > 1 ? i18n("sim.revolution.12") : p ? pname(p) + i18n("sim.revolution.13") : bloc.length ? pname(bloc[0]) + i18n("sim.revolution.13") : i18n("sim.revolution.14");
    if (share2 != null)
      add(
        i18n("sim.revolution.15", { who, share: Math.round(share2 * 100) }),
        share2 * 20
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
    // Elected workers' councils: unions and the supreme council, not a single party
    council: { labor: 35, legislature: 25, citizens: 15, local: 15, ruling: 10 },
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
  function leaderFor(s, g2) {
    const seed = Array.from(g2.id).reduce((n, c) => n + c.charCodeAt(0), 0);
    return s.leaders[g2.id] ?? {
      name: "",
      ageDays: (45 + seed % 23) * 365,
      generation: 1,
      term: 0,
      bias: 0
    };
  }
  function replaceLeader(s, g2) {
    const prev = leaderFor(s, g2);
    s.leaders[g2.id] = {
      name: "",
      generation: prev.generation + 1,
      term: 0,
      ageDays: (35 + (prev.generation * 7 + g2.id.length) % 16) * 365,
      bias: g2.politics.hard >= 50 ? -12 : g2.satisfaction >= 50 ? 8 : -5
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
  function contenders(s, g2) {
    const rule = successionRules[g2.model];
    if (!rule) return [];
    return g2.groups.filter((a) => a.active && rule.some((id) => id === a.id)).map((a) => {
      const l = leaderFor(s, a);
      const nomination = s.nominee === a.id ? g2.model === "personal" ? 24 : 12 : 0;
      const strength = a.influence * 0.25 + a.organization * 0.3 + a.legitimacy * 0.2 + a.loyalty * 0.15 + Math.min(10, l.term / 365) + (a.id === rule[0] ? 12 : 0) + nomination;
      return { id: a.id, score: Math.round(strength) };
    }).sort((a, b) => b.score - a.score);
  }
  function advanceTransition(s, g2, days2, emit2) {
    const active2 = g2.groups.filter((a) => a.active);
    const army = active2.find((a) => a.id === "army");
    const rebels = active2.filter((a) => a.politics.result === "revolt");
    const risk2 = g2.maintenance.deficit + g2.costs.succession;
    for (let day = 1; day <= integer(days2, 36500); day++) {
      for (const a of active2) {
        const l = s.leaders[a.id] ??= leaderFor(s, a);
        l.ageDays++;
        l.term++;
        if (l.ageDays >= 75 * 365 || l.term >= 12 * 365) {
          replaceLeader(s, a);
          if (s.nominee === a.id) s.nominee = "";
          emit2("retire", a.id, day);
        }
      }
      if (s.phase === "vacant") continue;
      if (s.cooldown > 0) {
        s.cooldown--;
        continue;
      }
      if (s.phase === "stable") {
        const armedSplit = rebels.length >= 2 || army.loyalty < 22 && g2.legitimacy < 38 && army.organization >= 50;
        const danger = armedSplit || g2.maintenance.anchor !== "" && (g2.control < 28 || risk2 >= 30);
        s.stress = clamp(s.stress + (danger ? 1 : -2));
        if (s.stress < 45) continue;
        s.phase = armedSplit ? "plot" : "contest";
        s.balance = 50;
        s.days = s.phase === "plot" ? 10 : 30;
        emit2(s.phase, "", day);
        continue;
      }
      s.days = Math.max(0, s.days - 1);
      if (s.phase === "war") {
        s.balance = clamp(
          s.balance + Math.round(
            (g2.coercion + g2.legitimacy + g2.administration - 135 - rebels.length * 12) / 30
          )
        );
        if (s.days % 15 === 0) emit2("attrition", "", day);
        if (s.days && s.balance > 0 && s.balance < 100) continue;
      } else if (s.days) continue;
      let outcome = "survived", winner = "";
      if (s.phase === "contest") {
        const ranks = contenders(s, g2);
        if (!ranks.length) outcome = "cancelled";
        else if (ranks[1] && ranks[0].score - ranks[1].score < 8 + g2.costs.succession / 3 && g2.control < 50) {
          s.phase = "plot";
          s.days = 10;
          emit2("plot", "", day);
          continue;
        } else {
          outcome = "transfer";
          winner = ranks[0].id;
        }
      } else if (s.phase === "plot") {
        const force = army.organization * 0.45 + (100 - army.loyalty) * 0.55;
        const defence = g2.control * 0.5 + g2.legitimacy * 0.3 + g2.administration * 0.2;
        if (force > defence + 25 && rebels.length < 2) {
          outcome = "takeover";
          winner = "army";
        } else if (force >= defence - 10 || rebels.length >= 2) {
          s.phase = "war";
          s.days = 90;
          s.balance = 50;
          emit2("war", "", day);
          continue;
        } else outcome = "foiled";
      } else if (s.balance < 50) outcome = "collapse";
      s.phase = outcome === "collapse" ? "vacant" : "stable";
      s.days = 0;
      s.cooldown = 180;
      s.stress = 0;
      s.nominee = "";
      emit2(outcome, winner, day);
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
  const partners$1 = {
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
  function advanceCases(a, police, justice, emit2) {
    if (!a.cases.length) return;
    a.cases = a.cases.filter((c) => {
      if (--c.days > 0) return true;
      switch (c.stage) {
        case "investigation":
          c.proof = c.proof * 0.75 + police * 0.25;
          if (c.proof < 60) {
            emit2("declined");
            return false;
          }
          c.stage = "indictment";
          break;
        case "indictment":
          c.stage = "trial";
          break;
        case "trial":
          if (c.proof * 0.75 + justice * 0.25 < 70) {
            emit2("acquitted");
            return false;
          }
          c.stage = "conviction";
          break;
        case "conviction": {
          const severe = c.proof >= 85;
          a.level = clamp(a.level - (severe ? 20 : 10));
          if (severe) a.staff = clamp(a.staff - 5);
          else a.disruption = Math.max(a.disruption, 14);
          emit2(severe ? "dismissal" : "suspension");
          return false;
        }
      }
      c.days = durations[c.stage];
      emit2(c.stage);
      return true;
    });
  }
  function reviewIntegrity(s, ctx, days2) {
    const events = [];
    const freedom = ctx.censored ? 0 : score$1(ctx.freedom, 50);
    const courts = score$1(ctx.independence, 50);
    const total2 = Number.isFinite(days2) ? clamp(Math.floor(days2), 0, 36500) : 0;
    let offset = 0;
    do {
      const step2 = offset < total2 ? 1 : 0;
      const quality = clamp(0.55 * (100 - s.audit.level) + 0.45 * courts);
      const police = efficiency(s.police);
      const justice = (courts + efficiency(s.court)) / 2;
      const investigation = ctx.independent && freedom >= 50 && s.press.level < 60;
      if (step2) for (const id of agencies) {
        const other = partners$1[id];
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
          for (const target2 of [id, other]) {
            const office2 = s[target2];
            office2.ties = office2.tip = 0;
            auditOffice(s, target2);
            if (office2.pending) office2.evidence = clamp(Math.max(office2.level, office2.evidence) + 15);
            events.push({ id: target2, kind: "whistle", offset: offset + 1 });
          }
        }
      }
      for (const id of agencies) {
        const a = s[id];
        const emit2 = (kind) => events.push({ id, kind, offset });
        if (a.level >= 70 && !a.crisis) {
          a.crisis = true;
          a.published = false;
          if (!a.pending && a.finding !== "breach") auditOffice(s, id);
          a.evidence = Math.max(a.evidence, a.level);
          emit2("opened");
        }
        if (a.crisis && !a.published && investigation && id !== "press") {
          a.published = true;
          emit2("report");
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
            emit2("failure");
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
        const drift2 = (50 - oversight) / 60 + (ctx.censored ? 0.25 : 0);
        a.level = clamp(a.level + step2 * drift2 / 30);
      }
      if (!step2) break;
      offset += step2;
    } while (offset <= total2);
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
  const profiles$2 = {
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
      (e) => e && typeof e.kind === "string" && Object.hasOwn(profiles$2, e.kind) && (e.key == null || Number.isSafeInteger(e.key)) && Number.isFinite(e.age) && e.age >= 0
    ).map((e) => ({
      ...e,
      age: e.age + (now && e.key && between ? clamp(between(e.key, now) - e.age, 0, days2) : days2)
    })).filter((e) => e.age < 1080).slice(0, 128);
  }
  function politicalCosts(entries = []) {
    let loyalty = 0, coercion = 0, administration = 0, legitimacy = 0, succession = 0;
    for (const { kind, age } of entries) {
      const [l, c, a, g2, s] = profiles$2[kind];
      const early = Math.max(0, 1 - age / 90);
      const late = Math.max(0, Math.min((age - 30) / 150, 1, (1080 - age) / 720));
      loyalty += l * early;
      coercion += c * early;
      administration += a * late;
      legitimacy += g2 * (kind === "exposed" ? Math.max(early, late) : late);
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
    const sources2 = {
      suzerain: [],
      ally: [],
      enemy: [],
      org: [],
      capital: []
    };
    if (!Array.isArray(rows2)) return sources2;
    const home = rows2.find((r) => r?.self);
    if (!home) return sources2;
    if (typeof home.memberships === "string")
      sources2.org = [
        ...new Set(
          home.memberships.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean)
        )
      ];
    for (const r of rows2) {
      if (!r || r.self || r.id == null || String(r.id) === String(home.id))
        continue;
      const name = typeof r.name === "string" && r.name.trim() || String(r.id);
      if (r.relation === "overlord") sources2.suzerain.push(name);
      else if (r.relation === "war" || r.relation === "hostile")
        sources2.enemy.push(name);
      else if (r.relation === "ally" || !r.relation && home.bloc && home.defenseBloc === home.bloc && r.bloc === home.bloc)
        sources2.ally.push(name);
      if (r.investor === true) sources2.capital.push(name);
    }
    return sources2;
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
  function negotiate(a, saved2, choice) {
    const s = readPolitics(saved2);
    if (!a.active || !s.waiting) return;
    if (choice === "accept") return finish(a, s, "deal");
    if (choice === "reject") return finish(a, s);
    if (choice !== "offer" || s.counter) return;
    if (s.hard < 50) return finish(a, s, "partial");
    return { ...s, counter: true, waiting: Math.min(s.waiting, 7) };
  }
  function advanceGroup(a, saved2, elapsed) {
    const s = readPolitics(saved2);
    const n = days(elapsed, 366);
    if (!a.active || !n) return s;
    const target2 = clamp(
      40 + (50 - a.satisfaction) * 0.8 + (50 - a.loyalty) * 0.4 + (a.organization + a.autonomy - 100) * 0.15,
      5,
      95
    );
    s.hard += (target2 - s.hard) * (1 - Math.exp(-n / 21));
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
  function delegatedGroup(a, saved2, elapsed) {
    const respond = (s) => {
      if (!s.waiting) return s;
      const choice = s.counter || s.hard >= 50 ? "accept" : "offer";
      return negotiate(a, s, choice) ?? s;
    };
    if (!a.active || elapsed <= 0) return readPolitics(saved2);
    if (saved2.waiting) return respond(saved2);
    return respond(advanceGroup(a, saved2, elapsed));
  }
  const profiles$1 = [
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
  const index$3 = (value, fallback = 50) => typeof value === "number" && Number.isFinite(value) ? clamp(value) : fallback;
  const scale$1 = (n, base, slope) => typeof n === "number" ? index$3(50 + (n - base) * slope) : 50;
  function powerGroups(x) {
    const model = resolveModel(x);
    const monarchy = !!x.monarchy || x.regime === "absolute" || model === "absolute" || model === "constitutional";
    const signals = {
      approval: index$3(x.approval),
      cohesion: index$3(x.cohesion),
      local: index$3(x.local),
      military: index$3(x.military),
      order: 100 - index$3(x.tension),
      independence: index$3(x.independence),
      speech: clamp(index$3(x.freedom) - (x.censorship ? 30 : 0)),
      emergency: x.martial ? 100 : 0,
      crown: monarchy ? 100 : 0,
      growth: scale$1(x.growth, 2, 8),
      jobs: scale$1(x.unemployment, 5, -6),
      prices: scale$1(x.inflation, 2, -6)
    };
    const read = (k) => k.startsWith("-") ? 100 - index$3(signals[k.slice(1)]) : index$3(signals[k]);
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
    const groups = profiles$1.map(
      ([id, category, primary, secondary, link2, weight2]) => {
        const fixed = category === "base" || id === "royal" && monarchy || id === "insiders" && model === "personal";
        const sources2 = external[id] ?? [];
        const active2 = fixed || sources2.length > 0 || x.active?.[id] === true;
        const t = x.traits?.[id] ?? {};
        const politics = readPolitics(x.politics?.[id]);
        const effect2 = politicalEffects(politics);
        const satisfaction2 = clamp(
          effect2.relief + (x.regimeShift?.[id] ?? 0) + Math.round(
            0.65 * index$3(t.priority, read(primary)) + 0.35 * index$3(t.secondary, read(secondary))
          )
        );
        const loyalty = clamp(
          index$3(t.loyalty, index$3(loyalties[id])) + effect2.loyalty + (x.leaders?.[id]?.bias ?? 0)
        );
        const organization = index$3(
          t.organization,
          id === "citizens" ? 30 : Math.round(weight2 * 0.85)
        );
        const autonomy2 = index$3(
          t.autonomy,
          category === "external" ? 95 : id === "court" ? index$3(x.independence) : 50
        );
        const legitimacy = index$3(t.legitimacy, id === "crime" ? 10 : 50);
        const influence = index$3(t.influence, weight2);
        const stance = 0.7 * satisfaction2 + 0.3 * loyalty - 50;
        return {
          id,
          category,
          fixed,
          sources: sources2,
          active: active2,
          satisfaction: satisfaction2,
          loyalty,
          politics,
          organization: clamp(organization + effect2.organization),
          autonomy: clamp(autonomy2 + effect2.autonomy),
          legitimacy,
          influence,
          link: link2,
          stance
        };
      }
    );
    const positions = new Map(
      groups.filter((g2) => g2.active).map((g2) => [g2.id, g2.stance])
    );
    const pairs = new Set(groups.map((g2) => [g2.id, g2.link].sort().join("/")));
    pairs.add("opposition/ruling");
    pairs.add("business/labor");
    let pressure2 = 0;
    const actors = groups.map((g2) => {
      const stance = g2.stance + 0.15 * (positions.get(g2.link) ?? 0);
      const position2 = stance >= 10 ? "support" : stance <= -10 ? "resist" : "neutral";
      const allies = [], rivals = [];
      let backing = 0;
      for (const peer of groups) {
        if (!g2.active || !peer.active || peer === g2 || !pairs.has([g2.id, peer.id].sort().join("/"))) continue;
        const align = g2.stance * peer.stance;
        if (Math.min(Math.abs(g2.stance), Math.abs(peer.stance)) < 10) continue;
        const force = peer.influence * peer.organization / 500;
        if (align > 0) {
          allies.push(peer.id);
          backing += force;
        } else {
          rivals.push(peer.id);
          backing -= force;
        }
      }
      const organization = clamp(g2.organization + Math.round(clamp(backing, -25, 25)));
      const leverage = g2.influence / 100 * (organization + g2.legitimacy + g2.autonomy) / 300;
      const impact = g2.active ? stance * leverage / 20 + politicalEffects(g2.politics).control : 0;
      pressure2 += impact;
      return { ...g2, organization, allies, rivals, stance, position: position2, impact };
    });
    return {
      groups: actors,
      groupImpact: Math.round(clamp(pressure2, -10, 10) * 10) / 10
    };
  }
  const score = (v = 50) => Number.isFinite(v) ? clamp(v) : 50;
  function governance(x) {
    const military = score(x.military);
    const local = score(x.local), tension = score(x.tension);
    const freedom = score(x.freedom), courts = score(x.independence);
    const approval = score(x.approval);
    const authority = x.martial ? 95 : { civil: 55, council: 60, personal: 90, theocracy: 85, party: 85, junta: 90, absolute: 95 }[x.regime];
    const model = resolveModel(x);
    const groups = powerGroups(x);
    const pillars = Object.entries(dependencies[model]).map(([id, weight2]) => {
      const actor = groups.groups.find((g2) => g2.id === id);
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
      const actor = groups.groups.find((g2) => g2.id === id);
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
      const [line, share2] = lines[id];
      const ratio = s[id].budget / 100;
      const amount = spend ? Math.max(0, spend[line] ?? 0) * share2 * ratio : null;
      s[id].coverage = amount === null ? void 0 : clamp(100 * amount / (baseline[line] * share2));
      return { id, line, amount };
    });
  }
  const valid = (x, base) => typeof x === "number" && Number.isFinite(x) ? clamp(x) : base;
  function commission$1(x) {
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
    const [autonomy2, trust] = impacts[kind] ?? [0, 0];
    c.independence = clamp(c.independence + autonomy2);
    c.trust = clamp(c.trust + trust);
  }
  function confidenceDay(c, efficiency2, days2) {
    const target2 = 0.6 * c.independence + 0.4 * efficiency2;
    c.trust = clamp(
      target2 + (c.trust - target2) * Math.exp(-Math.max(0, days2) / 180)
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
  const neutral$1 = [2, 2, 6];
  function economicState(n) {
    const current = [n.growth, n.infl, n.unemp];
    return ["trendGrowth", "trendPrices", "trendJobs"].map((key2, i) => Number.isFinite(n[key2]) ? n[key2] : Number.isFinite(current[i]) ? current[i] : neutral$1[i]);
  }
  function unemploymentResponse(x) {
    const z = samples.center.map((center, j) => Number.isFinite(x[j]) ? clamp((x[j] - center) / samples.scale[j], -3, 3) : 0);
    let mass = 0, effect2 = 0;
    for (const row of samples.rows) {
      let distance2 = 0;
      for (let j = 0; j < z.length; j++) distance2 += (z[j] - row[j]) ** 2;
      const w = Math.exp(-distance2 / 2);
      mass += w;
      effect2 += w * row[z.length];
    }
    return effect2 / mass;
  }
  function laborResponse(n, mix) {
    return unemploymentResponse([...economicState(n), 100 * mix.manuf, 100 * mix.agri, 100 * mix.old]);
  }
  function economicVote(growth, inflation, unemployment, reference = neutral$1) {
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
    const groups = [1, -1].map((sign2) => {
      const rows2 = Object.entries(raw).filter(([, v]) => sign2 * v > 0).map(([id, v]) => {
        const base = support2[id] ?? 0;
        const room = sign2 > 0 ? 100 - base : base;
        const limit = Math.max(
          0,
          Math.min(3, room, sign2 < 0 ? base * 0.4 : 100)
        );
        return {
          id,
          amount: Math.min(Math.abs(v), Math.floor(limit * 100 + 1e-9) / 100)
        };
      });
      return { sign: sign2, rows: rows2, total: rows2.reduce((a, x) => a + x.amount, 0) };
    });
    const cents = Math.round(Math.min(...groups.map((g2) => g2.total)) * 100);
    if (!cents) return result;
    for (const { rows: rows2, total: total2, sign: sign2 } of groups) {
      const shares2 = rows2.map(({ id, amount }) => {
        const exact = cents * amount / total2;
        return { id, n: Math.floor(exact), fraction: exact - Math.floor(exact) };
      });
      const left = cents - shares2.reduce((a, x) => a + x.n, 0);
      shares2.sort((a, b) => b.fraction - a.fraction).forEach(({ id, n }, i) => {
        const value = n + Number(i < left);
        if (value) result[id] = sign2 * value / 100;
      });
    }
    return result;
  }
  function standingEffect(previous, impulse, months) {
    return previous + (4 * impulse - previous) * (1 - Math.pow(0.75, months));
  }
  function politicalContext(structure, rulingSeats, total2) {
    const model = resolveModel(structure);
    const pillars = dependencies[model];
    const seats2 = rulingSeats.reduce((n, x) => n + x, 0);
    const concentration = seats2 > 0 ? Math.max(...rulingSeats) / seats2 : 1;
    const shortfall = seats2 > 0 && total2 > 0 ? clamp(1 - 2 * seats2 / total2, 0, 1) : 0;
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
    commission: commission$1,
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
    partners: partners$1,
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
  const scales$1 = {
    growth: [2, 5],
    inflation: [2, 8],
    unemployment: [5, 8],
    mood: [50, 50],
    debt: [60, 60],
    // 0 = fully planned, 1 = fully market
    market: [0.5, 0.5],
    agri: [0.1, 0.2],
    manuf: [0.25, 0.2],
    // Discretionary spending relative to each item's default, % of GDP
    welfare: [0, 5],
    investment: [0, 3],
    defence: [0, 3],
    approval: [50, 50],
    freedom: [50, 50],
    courts: [50, 50],
    army: [50, 50],
    cohesion: [50, 50],
    local: [50, 50],
    tension: [0, 50],
    // 1 - sum of squared seat shares: 0 for a single party
    plural: [0, 1],
    // Union members, % of the population
    union: [0, 20],
    censorship: [0, 1],
    martial: [0, 1],
    war: [0, 1],
    // Number of sanction packages in force against the country
    sanctions: [0, 2],
    // Years since the regime was established
    tenure: [0, 10],
    // Indices of the power report, computed without the regime's own shifts
    information: [50, 50],
    administration: [50, 50],
    legitimacy: [50, 50],
    // Mean corruption level of the public agencies
    corruption: [15, 45],
    // Investors' confidence in the economy
    confidence: [60, 40]
  };
  const sources = Object.keys(scales$1);
  const standing = {
    approval: 1.2,
    freedom: 2,
    army: 2,
    cohesion: 2,
    courts: 1.5,
    local: 1.5
  };
  const levels = {
    growth: 2.5,
    // % per year
    inflation: 6,
    // percentage points of the target
    unemployment: 4,
    // percentage points of the natural rate
    confidence: 15,
    mood: 12,
    tension: 25
    // floor that unrest does not decay below
  };
  const gains = ["fiscal", "monetary", "press", "protest", "vote"];
  const GROUP = 25;
  const standingTargets = Object.keys(standing);
  function normalize$1(raw) {
    const x = {};
    for (const [key2, value] of Object.entries(raw)) {
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      const [center, width] = key2 in scales$1 ? scales$1[key2] : key2.startsWith("group.") ? [0, 50] : key2.startsWith("weight.") ? [50, 50] : [0, 1];
      x[key2] = clamp((value - center) / width, -1.5, 1.5);
    }
    return x;
  }
  function derived(profile2, x) {
    if (!profile2?.derive) return x;
    const out = { ...x };
    for (const [k, v] of Object.entries(profile2.derive(x))) out[`in.${k}`] = Number.isFinite(v) ? clamp(v, -1.5, 1.5) : 0;
    return out;
  }
  function factor(x, f) {
    const sign2 = f.at(-1);
    if (sign2 === "+" || sign2 === "-") {
      const v = x[f.slice(0, -1)] ?? 0;
      return Math.max(0, sign2 === "+" ? v : -v);
    }
    return x[f] ?? 0;
  }
  const contribution = (t, x) => t.on.reduce((n, f) => n * factor(x, f), t.w);
  function drive(profile2, x, to) {
    let n = 0;
    for (const t of profile2?.terms ?? []) if (t.to === to) n += contribution(t, x);
    return Math.tanh(n);
  }
  const settled$1 = (years) => 1 - Math.exp(-Math.max(0, years) / 0.5);
  function evaluate(profile2, state, strength = 1) {
    const x = derived(profile2, state);
    const level = Object.fromEntries(
      Object.entries(levels).map(([k, cap]) => [k, cap * strength * drive(profile2, x, k)])
    );
    level.tension = Math.max(0, level.tension);
    const gain = Object.fromEntries(
      gains.map((k) => [k, 2 ** clamp(strength * drive(profile2, x, `gain.${k}`), -1, 1)])
    );
    const group = {};
    for (const t of profile2?.terms ?? []) {
      if (!t.to.startsWith("group.")) continue;
      const id = t.to.slice(6);
      group[id] ??= GROUP * strength * drive(profile2, x, t.to);
    }
    const rate2 = Object.fromEntries(
      standingTargets.map((k) => [k, standing[k] * strength * drive(profile2, x, k)])
    );
    return { rate: rate2, level, gain, group };
  }
  const DECAY = -Math.log(0.75);
  const DAY = 1 / 30.4;
  function advanceField(profile2, start, memory, months, strength = 1) {
    const u = { ...memory.stock };
    const own = Object.entries(profile2?.states ?? {});
    const states = Object.fromEntries(own.map(([k, s]) => [k, clamp(memory.states[k] ?? s.start ?? 0, -1, 1)]));
    const x = { ...start };
    const days2 = Math.round(clamp(months, 0, 12) / DAY);
    const keep = Math.exp(-DECAY * DAY);
    for (let day = 0; day < days2; day++) {
      for (const [k] of own) x[`state.${k}`] = states[k];
      const now = derived(profile2, x);
      const rates = standingTargets.map((k) => standing[k] * strength * drive(profile2, now, k));
      for (const [k, { tau }] of own)
        states[k] += (drive(profile2, now, `state.${k}`) - states[k]) * (1 - Math.exp(-DAY / Math.max(tau, DAY)));
      standingTargets.forEach((k, i) => {
        const before = u[k] ?? 0;
        const after = before * keep + rates[i] * (1 - keep) / DECAY;
        u[k] = after;
        if (x[k] != null) x[k] = clamp(x[k] + (after - before) / scales$1[k][1], -1.5, 1.5);
      });
    }
    for (const k of standingTargets) if (Math.abs(u[k] ?? 0) < 1e-5) delete u[k];
    return { stock: u, states };
  }
  function explain(profile2, state) {
    const x = derived(profile2, state);
    const rows2 = /* @__PURE__ */ new Map();
    for (const t of profile2?.terms ?? []) {
      const value = contribution(t, x);
      if (Math.abs(value) < 0.02) continue;
      if (!rows2.has(t.to)) rows2.set(t.to, []);
      rows2.get(t.to).push({ on: t.on, value, basis: t.basis });
    }
    return [...rows2].map(([to, parts]) => ({
      to,
      parts: parts.sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    }));
  }
  const regimeField = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    advanceField,
    contribution,
    evaluate,
    explain,
    normalize: normalize$1,
    settled: settled$1,
    sources,
    standingTargets
  }, Symbol.toStringTag, { value: "Module" }));
  const council = {
    id: "council",
    institutions: { budgetVote: true, civilLaw: true, localAutonomy: true, fairCourts: true, democracy: 50 },
    states: {
      // How far unions, councils and planning act together rather than each firm for itself
      coordination: { tau: 9 },
      // How far workers actually take part in decisions
      participation: { tau: 12 }
    },
    // Wage pressure peaks at middling coordination. Broad coordination internalizes
    // the cost; at the other end only market competition restrains single firms.
    derive: (x) => {
      const c = clamp(x["state.coordination"] ?? 0, -1, 1);
      const competition = clamp((1 + (x.market ?? 0)) / 2, 0, 1);
      return { wagepush: 1 - c * c * (c < 0 ? competition : 1) };
    },
    terms: [
      { to: "state.coordination", on: ["union"], w: 0.8, basis: "design" },
      { to: "state.coordination", on: ["cohesion"], w: 0.5, basis: "design" },
      { to: "state.coordination", on: ["group.labor"], w: 0.6, basis: "design" },
      { to: "state.coordination", on: ["administration"], w: 0.5, basis: "design" },
      { to: "state.coordination", on: ["plural"], w: -0.7, basis: "design" },
      { to: "state.coordination", on: ["martial"], w: -0.6, basis: "design" },
      { to: "state.participation", on: [], w: 0.4, basis: "design" },
      { to: "state.participation", on: ["freedom"], w: 0.7, basis: "design" },
      { to: "state.participation", on: ["union"], w: 0.4, basis: "design" },
      { to: "state.participation", on: ["tenure"], w: -0.5, basis: "design" },
      { to: "state.participation", on: ["unemployment+"], w: -0.3, basis: "design" },
      { to: "state.participation", on: ["censorship"], w: -0.6, basis: "design" },
      { to: "state.participation", on: ["martial"], w: -0.8, basis: "design" },
      // Worker-run firms keep members on in a slump and share the loss through pay.
      { to: "unemployment", on: ["growth-"], w: -0.9, basis: "evidence", ref: "pencavel" },
      { to: "unemployment", on: ["growth+"], w: 0.4, basis: "evidence", ref: "alves" },
      { to: "unemployment", on: ["in.wagepush"], w: 0.3, basis: "evidence", ref: "calmfors" },
      { to: "mood", on: ["growth"], w: 0.4, basis: "evidence", ref: "pencavel" },
      { to: "growth", on: ["state.participation"], w: 0.5, basis: "evidence", ref: "doucouliagos" },
      { to: "growth", on: ["state.coordination+", "investment"], w: 0.4, basis: "design" },
      { to: "growth", on: ["market-", "state.coordination-"], w: -0.8, basis: "design" },
      { to: "inflation", on: ["in.wagepush", "union+"], w: 0.5, basis: "design" },
      { to: "inflation", on: ["in.wagepush", "unemployment-"], w: 0.6, basis: "design" },
      // Investment runs on credit whose cost inflation wipes out, so it heats faster the higher prices already rise.
      { to: "inflation", on: ["investment+"], w: 0.4, basis: "design" },
      { to: "inflation", on: ["investment+", "inflation+"], w: 0.6, basis: "evidence", ref: "kraft" },
      // Services in kind replace wage claims only where the councils bargain together.
      { to: "inflation", on: ["welfare", "state.coordination"], w: -0.6, basis: "design" },
      { to: "gain.monetary", on: ["market-"], w: -0.7, basis: "evidence", ref: "kraft" },
      { to: "gain.monetary", on: ["inflation+"], w: -0.4, basis: "evidence", ref: "kraft" },
      { to: "gain.fiscal", on: ["state.coordination"], w: 0.4, basis: "design" },
      { to: "confidence", on: [], w: -0.3, basis: "design" },
      { to: "confidence", on: ["market"], w: 0.5, basis: "design" },
      { to: "confidence", on: ["state.coordination"], w: 0.4, basis: "design" },
      { to: "confidence", on: ["tenure"], w: 0.3, basis: "design" },
      // Budgets people help to write follow what they want.
      { to: "mood", on: ["welfare", "state.participation+"], w: 0.7, basis: "evidence", ref: "goncalves" },
      { to: "group.citizens", on: ["welfare", "state.participation+"], w: 0.5, basis: "evidence", ref: "goncalves" },
      // State ownership of the press lowers its freedom; rival parties and active members defend it.
      { to: "freedom", on: ["market-"], w: -0.8, basis: "evidence", ref: "djankov" },
      { to: "freedom", on: ["plural", "state.participation"], w: 0.9, basis: "design" },
      { to: "freedom", on: ["censorship"], w: -0.5, basis: "design" },
      { to: "freedom", on: ["war"], w: -0.4, basis: "design" },
      { to: "gain.press", on: ["freedom"], w: 0.5, basis: "design" },
      { to: "gain.press", on: ["censorship"], w: -0.4, basis: "design" },
      // Voice at work carries over into politics: grievances reach the street sooner,
      // unless the councils themselves settle them.
      { to: "gain.protest", on: ["state.participation", "mood-"], w: 1.2, basis: "evidence", ref: "budd" },
      { to: "gain.protest", on: ["state.coordination"], w: -0.5, basis: "design" },
      { to: "gain.vote", on: ["plural"], w: -0.6, basis: "evidence", ref: "powell" },
      { to: "approval", on: ["state.participation"], w: 0.4, basis: "design" },
      { to: "approval", on: ["group.labor"], w: 0.5, basis: "design" },
      { to: "approval", on: ["plural", "tension"], w: -0.6, basis: "design" },
      { to: "approval", on: ["state.participation+", "censorship"], w: -0.6, basis: "design" },
      { to: "tension", on: ["unemployment+"], w: 0.5, basis: "design" },
      { to: "tension", on: ["plural", "mood-"], w: 0.8, basis: "design" },
      { to: "tension", on: ["group.business-"], w: 0.3, basis: "design" },
      { to: "tension", on: ["state.coordination"], w: -0.4, basis: "design" },
      { to: "cohesion", on: ["plural", "tension"], w: -0.6, basis: "design" },
      { to: "cohesion", on: ["approval"], w: 0.4, basis: "design" },
      { to: "courts", on: [], w: -0.3, basis: "design" },
      { to: "courts", on: ["plural"], w: 0.5, basis: "design" },
      { to: "courts", on: ["martial"], w: -0.9, basis: "design" },
      { to: "local", on: ["state.participation"], w: 0.5, basis: "design" },
      { to: "local", on: ["unemployment"], w: -0.3, basis: "design" },
      { to: "army", on: ["state.participation+", "approval"], w: 0.5, basis: "design" },
      { to: "army", on: ["war", "approval"], w: 0.5, basis: "design" },
      { to: "army", on: ["defence"], w: 0.3, basis: "design" },
      { to: "army", on: ["tension"], w: -0.4, basis: "design" },
      { to: "group.labor", on: ["state.participation"], w: 0.7, basis: "design" },
      { to: "group.labor", on: ["market+"], w: -0.5, basis: "design" },
      { to: "group.labor", on: ["martial"], w: -0.6, basis: "design" },
      { to: "group.business", on: [], w: -0.5, basis: "design" },
      { to: "group.business", on: ["market"], w: 0.8, basis: "design" },
      { to: "group.bureau", on: ["state.participation"], w: -0.3, basis: "design" },
      { to: "group.local", on: ["state.participation"], w: 0.4, basis: "design" }
    ],
    references: [
      { id: "alves", entry: "Alves, G., Burdín, G., & Dean, A. (2016). Workplace democracy and job flows.", journal: "Journal of Comparative Economics, 44", pages: "(2), 258–271.", doi: "10.1016/j.jce.2015.09.001" },
      { id: "budd", entry: "Budd, J. W., Lamare, J. R., & Timming, A. R. (2018). Learning about democracy at work: Cross-national evidence on individual employee voice influencing political participation in civil society.", journal: "ILR Review, 71", pages: "(4), 956–985.", doi: "10.1177/0019793917746619" },
      { id: "calmfors", entry: "Calmfors, L., & Driffill, J. (1988). Bargaining structure, corporatism and macroeconomic performance.", journal: "Economic Policy, 3", pages: "(6), 13–61.", doi: "10.2307/1344503" },
      { id: "djankov", entry: "Djankov, S., McLiesh, C., Nenova, T., & Shleifer, A. (2003). Who owns the media?", journal: "The Journal of Law and Economics, 46", pages: "(2), 341–382.", doi: "10.1086/377116" },
      { id: "doucouliagos", entry: "Doucouliagos, C. (1995). Worker participation and productivity in labor-managed and participatory capitalist firms: A meta-analysis.", journal: "ILR Review, 49", pages: "(1), 58–77.", doi: "10.1177/001979399504900104" },
      { id: "goncalves", entry: "Gonçalves, S. (2014). The effects of participatory budgeting on municipal expenditures and infant mortality in Brazil.", journal: "World Development, 53", pages: ", 94–110.", doi: "10.1016/j.worlddev.2013.01.009" },
      { id: "kraft", entry: "Kraft, E., & Vodopivec, M. (1992). How soft is the budget constraint for Yugoslav firms?", journal: "Journal of Comparative Economics, 16", pages: "(3), 432–455.", doi: "10.1016/0147-5967(92)90166-5" },
      { id: "pencavel", entry: "Pencavel, J., Pistaferri, L., & Schivardi, F. (2006). Wages, employment, and capital in capitalist and worker-owned firms.", journal: "ILR Review, 60", pages: "(1), 23–44.", doi: "10.1177/001979390606000102" },
      { id: "powell", entry: "Powell, G. B., Jr., & Whitten, G. D. (1993). A cross-national analysis of economic voting: Taking account of the political context.", journal: "American Journal of Political Science, 37", pages: "(2), 391–414.", doi: "10.2307/2111378" }
    ]
  };
  const party = {
    id: "party",
    institutions: { budgetVote: false, civilLaw: false, localAutonomy: false, fairCourts: false, democracy: 12 },
    states: {
      // Memory of the revolution. Nothing renews it, so it only fades (half in about ten years).
      legacy: { tau: 175, start: 1 },
      // How far reports drift from reality on their way up the party.
      distortion: { tau: 9 }
    },
    terms: [
      // Reporting. Allied deputies who question ministers are the correcting channel.
      { to: "state.distortion", on: ["freedom-"], w: 0.9, basis: "evidence", ref: "martinez2022" },
      { to: "state.distortion", on: ["censorship"], w: 0.4, basis: "design" },
      { to: "state.distortion", on: ["corruption+"], w: 0.4, basis: "design" },
      { to: "state.distortion", on: ["growth-"], w: 0.4, basis: "design", ref: "wallace2016" },
      { to: "state.distortion", on: ["plural"], w: -1.5, basis: "evidence", ref: "malesky2010" },
      { to: "state.distortion", on: ["plural", "freedom-"], w: 0.8, basis: "design" },
      // Legitimacy moves from the revolution to economic results.
      { to: "approval", on: ["state.legacy"], w: 0.4, basis: "design" },
      { to: "approval", on: ["growth"], w: 0.5, basis: "design" },
      { to: "approval", on: ["growth", "state.legacy"], w: -0.35, basis: "design" },
      { to: "approval", on: ["state.distortion+", "growth-"], w: -0.5, basis: "design" },
      // Party, security forces and cadres.
      { to: "cohesion", on: ["state.legacy"], w: 0.6, basis: "evidence", ref: "lachapelle2020" },
      { to: "cohesion", on: ["tenure"], w: 0.2, basis: "design" },
      { to: "cohesion", on: ["tension+"], w: -0.7, basis: "design" },
      // An outside threat closes ranks while the revolution is remembered.
      { to: "cohesion", on: ["tension+", "state.legacy"], w: 0.8, basis: "design" },
      { to: "army", on: ["state.legacy"], w: 0.5, basis: "evidence", ref: "lachapelle2020" },
      { to: "army", on: ["cohesion"], w: 0.4, basis: "design" },
      { to: "army", on: ["tension+", "approval-"], w: -0.8, basis: "design" },
      { to: "courts", on: [], w: -0.7, basis: "design" },
      { to: "local", on: ["cohesion"], w: 0.4, basis: "design" },
      { to: "local", on: ["growth"], w: 0.3, basis: "design" },
      { to: "group.bureau", on: ["growth"], w: 0.25, basis: "design", ref: "li2005" },
      { to: "group.bureau", on: ["cohesion"], w: 0.4, basis: "design", ref: "shih2012" },
      { to: "group.ruling", on: ["state.legacy"], w: 0.3, basis: "design" },
      { to: "group.intel", on: ["tension+"], w: 0.5, basis: "design" },
      { to: "group.citizens", on: ["tension+"], w: 0.3, basis: "design", ref: "chen2016" },
      // Press. Control tightens against mobilization rather than against criticism.
      { to: "freedom", on: [], w: -0.5, basis: "design" },
      { to: "freedom", on: ["tension+"], w: -0.9, basis: "evidence", ref: "king2013" },
      { to: "freedom", on: ["freedom-"], w: 0.8, basis: "design" },
      { to: "gain.press", on: ["state.distortion+"], w: -0.8, basis: "design" },
      // Unrest: censorship breeds resentment in calm times and breaks up crowds in
      // turmoil; martial law works only as well as the army is loyal.
      { to: "tension", on: ["freedom-", "approval-"], w: 0.8, basis: "design" },
      { to: "tension", on: ["censorship"], w: 0.12, basis: "design" },
      { to: "tension", on: ["censorship", "tension+"], w: -0.5, basis: "design" },
      { to: "tension", on: ["martial", "army-"], w: 0.9, basis: "design" },
      { to: "tension", on: ["martial", "army+"], w: -0.6, basis: "design" },
      { to: "tension", on: ["plural", "tension+"], w: -0.4, basis: "design" },
      { to: "gain.protest", on: [], w: -0.4, basis: "design" },
      { to: "gain.protest", on: ["censorship", "tension+"], w: -0.5, basis: "design" },
      { to: "gain.protest", on: ["tension+", "army-"], w: 1.2, basis: "design" },
      { to: "gain.vote", on: [], w: -0.8, basis: "design", ref: "knutsen2017" },
      // Economy. An established party makes promises to investors credible; a
      // planned economy hides unemployment and turns spending into shortages.
      { to: "confidence", on: ["tenure"], w: 0.35, basis: "evidence", ref: "gehlbach2011" },
      { to: "confidence", on: ["cohesion-"], w: -0.5, basis: "design" },
      { to: "confidence", on: ["state.distortion+"], w: -0.4, basis: "design" },
      { to: "growth", on: ["market-", "state.legacy"], w: 0.5, basis: "design" },
      { to: "growth", on: ["market-"], w: -0.5, basis: "evidence", ref: "kornai1986" },
      { to: "growth", on: ["state.distortion+"], w: -0.3, basis: "design" },
      { to: "growth", on: ["confidence", "tenure"], w: 0.2, basis: "design" },
      { to: "inflation", on: ["market-", "investment+"], w: 0.6, basis: "evidence", ref: "kornai1986" },
      { to: "unemployment", on: ["market-"], w: -0.6, basis: "design" },
      { to: "mood", on: ["market-", "inflation+"], w: -0.8, basis: "design" },
      { to: "gain.fiscal", on: ["state.distortion+"], w: -0.4, basis: "design" }
    ],
    references: [
      { id: "chen2016", entry: "Chen, J., Pan, J., & Xu, Y. (2016). Sources of authoritarian responsiveness: A field experiment in China.", journal: "American Journal of Political Science, 60", pages: "(2), 383–400.", doi: "10.1111/ajps.12207" },
      { id: "gehlbach2011", entry: "Gehlbach, S., & Keefer, P. (2011). Investment without democracy: Ruling-party institutionalization and credible commitment in autocracies.", journal: "Journal of Comparative Economics, 39", pages: "(2), 123–139.", doi: "10.1016/j.jce.2011.04.002" },
      { id: "king2013", entry: "King, G., Pan, J., & Roberts, M. E. (2013). How censorship in China allows government criticism but silences collective expression.", journal: "American Political Science Review, 107", pages: "(2), 326–343.", doi: "10.1017/S0003055413000014" },
      { id: "knutsen2017", entry: "Knutsen, C. H., Nygård, H. M., & Wig, T. (2017). Autocratic elections: Stabilizing tool or force for change?", journal: "World Politics, 69", pages: "(1), 98–143.", doi: "10.1017/S0043887116000149" },
      { id: "kornai1986", entry: "Kornai, J. (1986). The soft budget constraint.", journal: "Kyklos, 39", pages: "(1), 3–30.", doi: "10.1111/j.1467-6435.1986.tb01252.x" },
      { id: "lachapelle2020", entry: "Lachapelle, J., Levitsky, S., Way, L. A., & Casey, A. E. (2020). Social revolution and authoritarian durability.", journal: "World Politics, 72", pages: "(4), 557–600.", doi: "10.1017/S0043887120000106" },
      { id: "li2005", entry: "Li, H., & Zhou, L.-A. (2005). Political turnover and economic performance: The incentive role of personnel control in China.", journal: "Journal of Public Economics, 89", pages: "(9–10), 1743–1762.", doi: "10.1016/j.jpubeco.2004.06.009" },
      { id: "malesky2010", entry: "Malesky, E., & Schuler, P. (2010). Nodding or needling: Analyzing delegate responsiveness in an authoritarian parliament.", journal: "American Political Science Review, 104", pages: "(3), 482–502.", doi: "10.1017/S0003055410000250" },
      { id: "martinez2022", entry: "Martínez, L. R. (2022). How much should we trust the dictator’s GDP growth estimates?", journal: "Journal of Political Economy, 130", pages: "(10), 2731–2769.", doi: "10.1086/720458" },
      { id: "shih2012", entry: "Shih, V., Adolph, C., & Liu, M. (2012). Getting ahead in the Communist Party: Explaining the advancement of Central Committee members in China.", journal: "American Political Science Review, 106", pages: "(1), 166–187.", doi: "10.1017/S0003055411000566" },
      { id: "wallace2016", entry: "Wallace, J. L. (2016). Juking the stats? Authoritarian information problems in China.", journal: "British Journal of Political Science, 46", pages: "(1), 11–29.", doi: "10.1017/S0007123414000106" }
    ]
  };
  const evidence = (to, on, w, ref2) => ({ to, on, w, basis: "evidence", ref: ref2 });
  const design = (to, on, w) => ({ to, on, w, basis: "design" });
  const junta = {
    id: "junta",
    institutions: (s) => ({
      budgetVote: false,
      civilLaw: false,
      localAutonomy: false,
      fairCourts: false,
      // A junta that lets the assembly sit is still far from democratic.
      democracy: s.suspended === false ? 26 : 18
    }),
    states: {
      // -1 collegial, 1 one-man rule
      rule: { tau: 24, start: -0.5 },
      // Rifts within the command
      split: { tau: 6 },
      // Pressure to return power to civilians
      handover: { tau: 9 }
    },
    // From the military and coup screens: spread of officers' loyalty, and controlled elections allowed
    inputs: ["rift", "managed"],
    // Protest shakes the army here through its own terms.
    replaces: ["unrest"],
    derive: (x) => ({
      // How democratic the overthrown order was, 0 to 1. Unknown counts as half.
      democratic: clamp((0.5 + 0.5 * (x["origin.freedom"] ?? 0)) * clamp(2 * (x["origin.plural"] ?? 0.5), 0, 1), 0, 1),
      // The part of the army's budget claim that is unmet. A disloyal army asks for more.
      arrears: x.defence == null ? 0 : Math.max(0, 0.12 * (1 + 0.5 * Math.max(0, -(x.army ?? 0))) - x.defence),
      shared: (1 - (x["state.rule"] ?? 0)) / 2
    }),
    terms: [
      design("state.rule", ["tenure"], 0.6),
      design("state.rule", ["army+"], 0.4),
      design("state.rule", ["group.intel+"], 0.4),
      design("state.rule", ["state.split+", "in.shared"], -0.5),
      evidence("state.split", ["in.shared"], 0.25, "kim"),
      design("state.split", ["growth-", "in.shared"], 1.2),
      design("state.split", ["tension+", "in.shared"], 0.8),
      design("state.split", ["in.arrears"], 2),
      design("state.split", ["army+"], -0.4),
      design("state.split", ["own.rift"], 0.7),
      design("state.handover", [], -0.5),
      evidence("state.handover", ["state.split+", "in.shared"], 1.2, "geddes"),
      evidence("state.handover", ["state.rule+"], -0.6, "kim"),
      evidence("state.handover", ["sanctions"], 0.5, "marinov"),
      design("state.handover", ["tension+"], 0.6),
      design("state.handover", ["legitimacy-"], 0.5),
      design("state.handover", ["in.democratic"], 0.4),
      design("state.handover", ["own.managed"], -0.3),
      evidence("growth", ["in.democratic"], -0.58, "acemoglu"),
      design("confidence", ["in.democratic"], -0.5),
      design("confidence", ["state.split+"], -0.5),
      design("confidence", ["martial", "administration+"], 0.3),
      design("mood", ["in.democratic"], -0.3),
      design("mood", ["martial", "tension+"], -0.5),
      design("inflation", ["defence+", "debt+"], 0.5),
      design("gain.fiscal", ["administration"], 0.4),
      design("gain.fiscal", ["state.split+"], -0.3),
      evidence("freedom", ["in.democratic"], -1.1, "bjornskov"),
      design("freedom", ["martial"], -0.4),
      design("freedom", ["tension+", "state.rule+"], -0.8),
      design("freedom", ["approval+", "in.shared"], 0.5),
      design("freedom", ["state.handover+"], 0.8),
      design("gain.press", ["freedom-"], -0.8),
      design("gain.press", ["censorship", "information-"], -0.5),
      evidence("courts", [], -0.5, "bennett"),
      design("courts", ["in.democratic"], -0.4),
      design("courts", ["martial"], -0.3),
      design("courts", ["in.shared"], 0.3),
      evidence("army", ["in.arrears"], -2, "leon"),
      design("army", ["defence+"], 0.8),
      evidence("army", ["tension+"], -0.8, "johnson"),
      design("army", ["state.split+"], -0.6),
      design("army", ["growth"], 0.3),
      // Emergency rule quiets the streets only where it can be enforced.
      design("tension", ["martial", "administration-"], 1.2),
      design("tension", ["martial", "administration+"], -0.8),
      design("tension", ["martial", "union+"], 0.5),
      design("tension", ["in.democratic"], 0.35),
      design("tension", ["growth-"], 0.4),
      design("tension", ["state.handover+"], -0.5),
      design("gain.protest", ["martial", "administration+"], -1),
      design("gain.protest", ["martial", "administration-"], 0.8),
      design("gain.protest", ["growth-", "union+"], 0.5),
      design("gain.protest", ["state.split+"], 0.4),
      design("approval", ["in.democratic"], -0.4),
      design("approval", ["martial", "tension+"], -0.5),
      design("approval", ["state.handover+"], 0.4),
      evidence("group.army", ["in.arrears"], -3, "bove"),
      design("group.army", ["defence+"], 0.6),
      design("group.army", ["state.handover+"], -0.7),
      evidence("group.army", ["tension+", "martial"], 0.3, "svolik"),
      design("group.police", ["martial"], 0.3),
      design("group.intel", ["state.rule"], 0.6),
      design("group.business", ["martial", "administration+"], 0.3),
      design("group.business", ["state.split+"], -0.4),
      design("group.labor", [], -0.2),
      design("group.labor", ["martial", "union+"], -0.6),
      design("group.opposition", ["in.democratic"], -0.6),
      design("group.opposition", ["state.handover+"], 0.5),
      design("group.opposition", ["own.managed"], 0.3),
      design("group.citizens", ["in.democratic"], -0.4),
      design("group.citizens", ["state.handover+"], 0.3),
      design("group.citizens", ["corruption+"], -0.4),
      design("group.press", ["in.democratic"], -0.4),
      design("group.local", [], -0.4)
    ],
    references: [
      { id: "acemoglu", entry: "Acemoglu, D., Naidu, S., Restrepo, P., & Robinson, J. A. (2019). Democracy does cause growth.", journal: "Journal of Political Economy, 127", pages: "(1), 47–100.", doi: "10.1086/700936" },
      { id: "bennett", entry: "Bennett, D. L., Bjørnskov, C., & Gohmann, S. F. (2021). Coups, regime transitions, and institutional consequences.", journal: "Journal of Comparative Economics, 49", pages: "(2), 627–643.", doi: "10.1016/j.jce.2020.05.008" },
      { id: "bjornskov", entry: "Bjørnskov, C., Freytag, A., & Gutmann, J. (2022). Coups and the dynamics of media freedom.", journal: "Economic Modelling, 116", pages: ", 106025.", doi: "10.1016/j.econmod.2022.106025" },
      { id: "bove", entry: "Bove, V., & Nisticò, R. (2014). Military in politics and budgetary allocations.", journal: "Journal of Comparative Economics, 42", pages: "(4), 1065–1078.", doi: "10.1016/j.jce.2014.02.002" },
      { id: "geddes", entry: "Geddes, B., Frantz, E., & Wright, J. G. (2014). Military rule.", journal: "Annual Review of Political Science, 17", pages: "(1), 147–162.", doi: "10.1146/annurev-polisci-032211-213418" },
      { id: "johnson", entry: "Johnson, J., & Thyne, C. L. (2018). Squeaky wheels and troop loyalty: How domestic protests influence coups d’état, 1951–2005.", journal: "Journal of Conflict Resolution, 62", pages: "(3), 597–625.", doi: "10.1177/0022002716654742" },
      { id: "kim", entry: "Kim, N. K., & Kroeger, A. M. (2018). Regime and leader instability under two forms of military rule.", journal: "Comparative Political Studies, 51", pages: "(1), 3–37.", doi: "10.1177/0010414016688009" },
      { id: "leon", entry: "Leon, G. (2014). Loyalty for sale? Military spending and coups d’etat.", journal: "Public Choice, 159", pages: "(3–4), 363–383.", doi: "10.1007/s11127-013-0124-4" },
      { id: "marinov", entry: "Marinov, N., & Goemans, H. (2014). Coups and democracy.", journal: "British Journal of Political Science, 44", pages: "(4), 799–825.", doi: "10.1017/S0007123413000264" },
      { id: "svolik", entry: "Svolik, M. W. (2013). Contracting on violence: The moral hazard in authoritarian repression and military intervention in politics.", journal: "Journal of Conflict Resolution, 57", pages: "(5), 765–794.", doi: "10.1177/0022002712449327" },
      // Read for scale, limits and the reaction abroad (core/international/coup.ts)
      { id: "davenport", background: true, entry: "Davenport, C. (2007). State repression and the tyrannical peace.", journal: "Journal of Peace Research, 44", pages: "(4), 485–504.", doi: "10.1177/0022343307078940" },
      { id: "breakdown", background: true, entry: "Geddes, B., Wright, J., & Frantz, E. (2014). Autocratic breakdown and regime transitions: A new data set.", journal: "Perspectives on Politics, 12", pages: "(2), 313–331.", doi: "10.1017/S1537592714000851" },
      { id: "masaki", background: true, entry: "Masaki, T. (2016). Coups d’état and foreign aid.", journal: "World Development, 79", pages: ", 51–68.", doi: "10.1016/j.worlddev.2015.11.004" },
      { id: "meyersson", background: true, entry: "Meyersson, E. (2016).", journal: "Political man on horseback: Coups and development", pages: " [Unpublished manuscript]. Stockholm Institute for Transition Economics, Stockholm School of Economics.", url: "https://www.hhs.se/contentassets/5f04e6ceade84bf882ec6bf118022f7c/meyersson_coups_development.pdf" },
      { id: "thyne", background: true, entry: "Thyne, C., Powell, J., Parrott, S., & VanMeter, E. (2018). Even generals need friends: How domestic and international reactions to coups influence regime survival.", journal: "Journal of Conflict Resolution, 62", pages: "(7), 1406–1432.", doi: "10.1177/0022002716685611" },
      { id: "digest", background: true, entry: "War Prevention Initiative. (2016, April 4). How domestic protests influence coups.", journal: "Peace Science Digest, 1", pages: "(5).", url: "https://warpreventioninitiative.org/domestic-protests-influence-coups/" }
    ]
  };
  const pos = (n = 0) => Math.max(0, n);
  const personal = {
    id: "personal",
    institutions: { budgetVote: false, civilLaw: false, localAutonomy: false, fairCourts: false, democracy: 14 },
    byModel: true,
    states: { grip: { tau: 12, start: 0.3 }, loyalism: { tau: 18 } },
    derive: (x) => {
      const intel = x["group.intel"] ?? 0;
      const army = x.army ?? 0;
      return {
        // Danger from the army, the inner circle and the street, 0 to about 1.
        threat: 0.4 * pos(-army) + 0.35 * pos(-(x["group.insiders"] ?? 0)) + 0.25 * pos(x.tension),
        // Capacity to repress. Below zero the same repression backfires.
        force: 1.2 * intel + 0.4 * army,
        // The secret services outgrow the army they watch.
        guard: pos(intel - army)
      };
    },
    terms: [
      // Concentration of power
      { to: "state.grip", on: [], w: 1, basis: "design" },
      { to: "state.grip", on: ["group.insiders"], w: 0.4, basis: "design" },
      { to: "state.grip", on: ["group.intel"], w: 0.4, basis: "design" },
      { to: "state.grip", on: ["courts+"], w: -0.6, basis: "design" },
      { to: "state.grip", on: ["army-"], w: -0.5, basis: "design" },
      { to: "state.loyalism", on: ["state.grip", "in.threat"], w: 2.5, basis: "design", ref: "viziers" },
      { to: "state.loyalism", on: ["state.grip"], w: 0.3, basis: "design", ref: "viziers" },
      // Economy. Blattman et al. find no robust effect on inflation, so there is none here.
      { to: "growth", on: ["state.grip"], w: -0.6, basis: "evidence", ref: "penalty" },
      { to: "growth", on: ["state.grip", "information"], w: 0.4, basis: "design" },
      { to: "growth", on: ["state.grip", "state.loyalism+"], w: -0.4, basis: "design", ref: "viziers" },
      { to: "confidence", on: ["state.grip", "courts-"], w: -1, basis: "design", ref: "penalty" },
      { to: "gain.fiscal", on: ["state.grip", "state.loyalism+"], w: -1, basis: "design" },
      { to: "gain.fiscal", on: ["state.grip", "corruption+"], w: -0.8, basis: "design" },
      { to: "gain.vote", on: ["state.grip", "freedom-"], w: -1, basis: "design", ref: "informational" },
      // Press and courts
      { to: "freedom", on: ["state.grip"], w: -0.7, basis: "design", ref: "repression" },
      { to: "freedom", on: ["state.grip", "in.threat"], w: -1.5, basis: "design" },
      // A leader who is short of information and not in danger lets the press report on officials.
      { to: "freedom", on: ["state.grip", "information-"], w: 1, basis: "design", ref: "media" },
      { to: "gain.press", on: ["state.grip", "freedom-"], w: -1, basis: "design" },
      { to: "courts", on: ["state.grip"], w: -0.8, basis: "design" },
      { to: "courts", on: ["state.grip", "in.threat"], w: -1, basis: "design" },
      // Public opinion: hidden failure helps until the slump is felt
      { to: "approval", on: ["state.grip", "freedom-"], w: 0.5, basis: "evidence", ref: "informational" },
      { to: "approval", on: ["state.grip", "growth-"], w: -1.2, basis: "design", ref: "informational" },
      // Unrest: a loyal security apparatus deters it, a weak one provokes it
      { to: "gain.protest", on: ["state.grip", "in.force+"], w: -1.2, basis: "evidence", ref: "uprisings" },
      { to: "gain.protest", on: ["state.grip", "in.force-"], w: 1.2, basis: "design" },
      { to: "tension", on: ["state.grip", "approval-"], w: 1, basis: "design" },
      { to: "tension", on: ["state.grip", "tension", "in.force"], w: -1, basis: "design" },
      // Army, party and local leaders
      { to: "army", on: ["state.grip", "in.guard"], w: -1.2, basis: "design", ref: "counterbalance" },
      { to: "army", on: ["state.grip", "growth"], w: 0.6, basis: "design" },
      { to: "cohesion", on: ["state.grip", "growth"], w: 0.6, basis: "design" },
      { to: "cohesion", on: ["state.grip", "in.threat"], w: -1, basis: "design" },
      { to: "local", on: ["state.grip", "administration"], w: 0.6, basis: "design" },
      // Power groups
      { to: "group.insiders", on: ["state.grip"], w: 0.4, basis: "design" },
      { to: "group.insiders", on: ["growth"], w: 0.6, basis: "design" },
      { to: "group.insiders", on: ["state.grip", "in.threat"], w: -1.2, basis: "design", ref: "viziers" },
      { to: "group.intel", on: ["state.grip"], w: 0.4, basis: "design" },
      { to: "group.intel", on: ["in.threat"], w: 0.8, basis: "design" },
      { to: "group.army", on: ["state.grip", "in.guard"], w: -1, basis: "design", ref: "counterbalance" },
      { to: "group.ruling", on: ["state.grip"], w: -0.4, basis: "design" },
      { to: "group.bureau", on: ["state.loyalism+"], w: -0.8, basis: "design", ref: "viziers" },
      { to: "group.court", on: ["state.grip"], w: -0.5, basis: "design" },
      { to: "group.business", on: ["state.grip", "courts-"], w: -0.7, basis: "design", ref: "penalty" },
      { to: "group.opposition", on: ["state.grip"], w: -0.7, basis: "evidence", ref: "repression" }
    ],
    references: [
      { id: "penalty", entry: "Blattman, C., Gehlbach, S., & Yu, Z. (2025).", journal: "The personalist penalty: Varieties of autocracy and economic growth", pages: " (NBER Working Paper No. 34093). National Bureau of Economic Research.", doi: "10.3386/w34093" },
      { id: "uprisings", entry: "Chin, J., Song, W., & Wright, J. (2023). Personalization of power and mass uprisings in dictatorships.", journal: "British Journal of Political Science, 53", pages: "(1), 25–44.", doi: "10.1017/S0007123422000114" },
      { id: "counterbalance", entry: "De Bruin, E. (2018). Preventing coups d’état: How counterbalancing works.", journal: "Journal of Conflict Resolution, 62", pages: "(7), 1433–1458.", doi: "10.1177/0022002717692652" },
      { id: "media", entry: "Egorov, G., Guriev, S., & Sonin, K. (2009). Why resource-poor dictators allow freer media: A theory and evidence from panel data.", journal: "American Political Science Review, 103", pages: "(4), 645–668.", doi: "10.1017/S0003055409990219" },
      { id: "viziers", entry: "Egorov, G., & Sonin, K. (2011). Dictators and their viziers: Endogenizing the loyalty–competence trade-off.", journal: "Journal of the European Economic Association, 9", pages: "(5), 903–930.", doi: "10.1111/j.1542-4774.2011.01033.x" },
      { id: "repression", entry: "Frantz, E., Kendall-Taylor, A., Wright, J., & Xu, X. (2020). Personalization of power and repression in dictatorships.", journal: "The Journal of Politics, 82", pages: "(1), 372–377.", doi: "10.1086/706049" },
      { id: "informational", entry: "Guriev, S., & Treisman, D. (2019). Informational autocrats.", journal: "Journal of Economic Perspectives, 33", pages: "(4), 100–127.", doi: "10.1257/jep.33.4.100" }
    ]
  };
  const theocracy = {
    id: "theocracy",
    institutions: { budgetVote: true, civilLaw: false, localAutonomy: false, fairCourts: false, democracy: 20 },
    states: { clergy: { tau: 18, start: 0.4 }, faith: { tau: 24, start: 0.3 } },
    derive: (x) => {
      const n = (v) => v ?? 0;
      const hardship = Math.max(0, 0.4 * n(x.inflation) + 0.4 * n(x.unemployment) - 0.3 * n(x.growth));
      const threshold = -0.15 * n(x["state.clergy"]) + 0.3 * n(x.freedom) - 0.2 * n(x.approval);
      return { hardship, momentum: n(x["state.faith"]) - threshold };
    },
    terms: [
      { to: "state.faith", on: ["in.momentum"], w: 1.4, basis: "evidence", ref: "bisin" },
      { to: "state.faith", on: ["state.clergy+", "approval-"], w: -0.6, basis: "evidence", ref: "williamson" },
      { to: "state.faith", on: ["state.clergy+", "corruption+"], w: -0.9, basis: "evidence", ref: "bagherian" },
      { to: "state.clergy", on: ["state.faith"], w: 1.2, basis: "evidence", ref: "bisin" },
      { to: "state.clergy", on: ["in.hardship"], w: 0.8, basis: "evidence", ref: "chaney" },
      { to: "approval", on: ["state.faith"], w: 0.5, basis: "evidence", ref: "bisin" },
      { to: "approval", on: ["state.clergy+", "state.faith-"], w: -0.8, basis: "evidence", ref: "fox" },
      { to: "freedom", on: ["state.clergy+"], w: -0.9, basis: "design" },
      { to: "freedom", on: ["state.clergy+", "in.hardship"], w: -0.4, basis: "design" },
      { to: "courts", on: ["state.clergy+"], w: -0.9, basis: "design" },
      { to: "army", on: ["state.faith"], w: 0.5, basis: "design" },
      { to: "army", on: ["state.clergy+", "group.religion"], w: 0.4, basis: "design" },
      { to: "cohesion", on: ["state.clergy+", "in.hardship"], w: -0.5, basis: "design" },
      { to: "local", on: ["state.faith"], w: 0.4, basis: "design" },
      { to: "growth", on: ["state.clergy+"], w: -0.3, basis: "evidence", ref: "bisin2021" },
      { to: "growth", on: ["state.clergy+", "agri+"], w: -0.3, basis: "evidence", ref: "bazzi" },
      { to: "confidence", on: ["state.clergy+", "in.hardship"], w: -0.5, basis: "design" },
      { to: "mood", on: ["state.faith", "in.hardship"], w: 0.6, basis: "design" },
      { to: "gain.fiscal", on: ["state.clergy+"], w: -0.4, basis: "design" },
      { to: "gain.vote", on: ["state.faith"], w: -0.5, basis: "design" },
      { to: "gain.press", on: ["state.faith"], w: -0.5, basis: "design" },
      { to: "tension", on: ["state.clergy+", "state.faith-"], w: 1.6, basis: "design" },
      { to: "tension", on: ["in.hardship", "state.faith-"], w: 0.6, basis: "design" },
      { to: "gain.protest", on: ["state.faith"], w: -0.7, basis: "design" },
      // Clerics can hold a crowd back or lead it, depending on their own stance.
      { to: "gain.protest", on: ["state.clergy+", "in.hardship", "group.religion"], w: -0.8, basis: "evidence", ref: "chaney" },
      { to: "group.religion", on: ["state.clergy"], w: 0.9, basis: "design" },
      { to: "group.religion", on: ["state.clergy+", "in.hardship"], w: 0.5, basis: "evidence", ref: "chaney" },
      { to: "group.court", on: ["state.clergy"], w: 0.4, basis: "design" },
      { to: "group.ruling", on: ["state.clergy+", "in.hardship"], w: -0.4, basis: "design" },
      { to: "group.citizens", on: ["state.faith"], w: 0.6, basis: "design" },
      { to: "group.army", on: ["state.faith"], w: 0.3, basis: "design" },
      { to: "group.press", on: ["state.clergy+"], w: -0.6, basis: "design" },
      { to: "group.academia", on: ["state.clergy+"], w: -0.6, basis: "design" },
      { to: "group.business", on: ["state.clergy+"], w: -0.4, basis: "design" }
    ],
    references: [
      { id: "bagherian", entry: "Bagherian, M., Sayyad, P., Sheibani, H., & Rios, K. (2025). Fallout of faith in Iran: How religious leaders’ hypocrisy undermines beliefs while parents’ devotion sustains it.", journal: "Psychology of Religion and Spirituality, 17", pages: "(4), 427–436.", doi: "10.1037/rel0000567" },
      { id: "bazzi", entry: "Bazzi, S., Koehler-Derrick, G., & Marx, B. (2020). The institutional foundations of religious politics: Evidence from Indonesia.", journal: "The Quarterly Journal of Economics, 135", pages: "(2), 845–911.", doi: "10.1093/qje/qjz038" },
      { id: "bisin2021", entry: "Bisin, A., Rubin, J., Seror, A., & Verdier, T. (2021).", journal: "Culture, institutions & the long divergence", pages: " (CESifo Working Paper No. 8900). CESifo.", doi: "10.2139/ssrn.3791869" },
      { id: "bisin", entry: "Bisin, A., Rubin, J., Seror, A., & Verdier, T. (2024). Culture, institutions and the long divergence.", journal: "Journal of Economic Growth, 29", pages: "(1), 1–40.", doi: "10.1007/s10887-023-09227-7" },
      { id: "chaney", entry: "Chaney, E. (2013). Revolt on the Nile: Economic shocks, religion, and political power.", journal: "Econometrica, 81", pages: "(5), 2033–2053.", doi: "10.3982/ECTA10233" },
      { id: "fox", entry: "Fox, J., & Breslawski, J. (2023). State support for religion and government legitimacy in Christian-majority countries.", journal: "American Political Science Review, 117", pages: "(4), 1395–1409.", doi: "10.1017/S0003055422001320" },
      { id: "williamson", entry: "Williamson, S., Yildirim, A. K., Grewal, S., & Kuenkler, M. (2023). Preaching politics: How politicization undermines religious authority in the Middle East.", journal: "British Journal of Political Science, 53", pages: "(2), 555–574.", doi: "10.1017/S000712342200028X" }
    ]
  };
  const up = (n = 0) => Math.max(0, n);
  const absolute = {
    id: "absolute",
    // The assembly only advises, but while it sits the budget goes through it.
    // Once it is suspended the crown rules by decree.
    institutions: (s) => ({
      budgetVote: !s.suspended,
      civilLaw: false,
      localAutonomy: false,
      fairCourts: false,
      democracy: 15
    }),
    states: {
      throne: { tau: 9, start: 0.3 },
      court: { tau: 6, start: 0.3 }
    },
    // Read from the royal house: 1 an heir in the ruling house, 0 only in another
    // house, -1 none; and whether a rival contests the crown.
    inputs: ["heir", "dispute"],
    derive: (x) => ({
      hardship: Math.min(1, 0.5 * up(-(x.growth ?? 0)) + 0.4 * up(x.inflation) + 0.4 * up(x.unemployment)),
      // An assembly counts only while it sits and holds more than one party.
      assembly: up(x.plural) * (1 - Math.min(1, up(x.martial)))
    }),
    terms: [
      // Legitimacy of the crown
      { to: "state.throne", on: ["state.throne"], w: 0.6, basis: "design" },
      { to: "state.throne", on: ["state.court"], w: 0.8, basis: "design" },
      { to: "state.throne", on: ["own.heir"], w: 0.25, basis: "evidence", ref: "kokkonen2014" },
      { to: "state.throne", on: ["own.dispute"], w: -1.1, basis: "design" },
      { to: "state.throne", on: ["in.hardship"], w: -0.4, basis: "design" },
      { to: "state.throne", on: ["group.religion"], w: 0.3, basis: "evidence", ref: "cosgel2009" },
      // A free press vouches for a crown that delivers and exposes one that does not.
      { to: "state.throne", on: ["freedom"], w: 0.3, basis: "design" },
      { to: "state.throne", on: ["freedom", "in.hardship"], w: -0.9, basis: "design" },
      // An assembly lends consent to a strong crown and a platform against a weak one.
      { to: "state.throne", on: ["in.assembly", "state.throne"], w: 0.6, basis: "design" },
      { to: "state.throne", on: ["martial"], w: -0.15, basis: "design" },
      // Cohesion of the court
      { to: "state.court", on: ["state.court"], w: 0.5, basis: "design" },
      { to: "state.court", on: ["state.throne"], w: 0.8, basis: "design" },
      { to: "state.court", on: ["own.heir"], w: 0.25, basis: "evidence", ref: "kokkonen2014" },
      { to: "state.court", on: ["own.dispute"], w: -0.6, basis: "design" },
      { to: "state.court", on: ["army"], w: 0.4, basis: "design" },
      { to: "state.court", on: ["debt+"], w: -0.4, basis: "design" },
      // Martial law rallies a loyal court and speeds the exit of a divided one.
      { to: "state.court", on: ["martial", "state.court"], w: 0.5, basis: "design" },
      // Pillars of the regime
      { to: "group.royal", on: ["state.throne"], w: 0.6, basis: "design" },
      { to: "group.royal", on: ["own.heir"], w: 0.4, basis: "evidence", ref: "kokkonen2014" },
      { to: "group.royal", on: ["own.dispute"], w: -1.2, basis: "design" },
      { to: "group.army", on: ["state.court"], w: 0.6, basis: "design" },
      { to: "group.army", on: ["own.dispute"], w: -0.4, basis: "design" },
      { to: "group.religion", on: ["state.throne"], w: 0.5, basis: "design" },
      { to: "group.business", on: ["own.heir"], w: 0.2, basis: "evidence", ref: "knutsen2013" },
      { to: "army", on: ["state.court"], w: 0.35, basis: "design" },
      { to: "cohesion", on: ["state.court"], w: 0.3, basis: "design" },
      { to: "approval", on: ["state.throne"], w: 0.4, basis: "design" },
      { to: "approval", on: ["own.dispute"], w: -0.3, basis: "design" },
      { to: "local", on: ["state.throne"], w: 0.3, basis: "design" },
      { to: "local", on: ["martial"], w: -0.2, basis: "design" },
      // Press and courts
      { to: "freedom", on: [], w: -0.4, basis: "design" },
      { to: "freedom", on: ["martial"], w: -0.4, basis: "design" },
      { to: "freedom", on: ["state.throne"], w: 0.3, basis: "design" },
      { to: "courts", on: [], w: -0.4, basis: "design" },
      { to: "courts", on: ["martial"], w: -0.3, basis: "design" },
      { to: "courts", on: ["in.assembly"], w: 0.5, basis: "design" },
      { to: "gain.press", on: ["state.throne"], w: -0.5, basis: "design" },
      // Economy: published estimates of growth under monarchy disagree (garoupa2026),
      // so there is no growth term on purpose.
      { to: "confidence", on: ["own.heir"], w: 0.3, basis: "evidence", ref: "knutsen2013" },
      { to: "confidence", on: ["courts"], w: 0.3, basis: "evidence", ref: "guillen2018" },
      { to: "confidence", on: ["own.dispute"], w: -0.7, basis: "design" },
      { to: "confidence", on: ["martial"], w: -0.25, basis: "design" },
      { to: "confidence", on: ["state.throne"], w: 0.2, basis: "design" },
      { to: "confidence", on: ["debt+", "in.assembly"], w: 0.2, basis: "design" },
      { to: "mood", on: ["own.dispute"], w: -0.4, basis: "design" },
      { to: "mood", on: ["state.throne"], w: 0.2, basis: "design" },
      // Streets and ballots
      { to: "tension", on: ["state.throne-"], w: 0.5, basis: "design" },
      { to: "tension", on: ["state.throne-", "in.hardship"], w: 0.8, basis: "design" },
      { to: "tension", on: ["own.dispute"], w: 0.5, basis: "design" },
      { to: "gain.protest", on: ["in.hardship", "state.throne"], w: -1, basis: "design" },
      { to: "gain.protest", on: ["martial", "state.court"], w: -0.5, basis: "design" },
      // Voters blame the crown rather than the ministry it appoints.
      { to: "gain.vote", on: [], w: -0.5, basis: "design" }
    ],
    references: [
      { id: "cosgel2009", entry: "Coşgel, M., Miceli, T., & Ahmed, R. (2009). Law, state power, and taxation in Islamic history.", journal: "Journal of Economic Behavior & Organization, 71", pages: "(3), 704–717.", doi: "10.1016/j.jebo.2009.02.017" },
      { id: "egorov2009", entry: "Egorov, G., Guriev, S., & Sonin, K. (2009). Why resource-poor dictators allow freer media: A theory and evidence from panel data.", journal: "American Political Science Review, 103", pages: "(4), 645–668.", doi: "10.1017/S0003055409990219", background: true },
      { id: "garoupa2026", entry: "Garoupa, N., & Spruk, R. (2026). Constitutional monarchy and long-run economic growth: Friends or foes?", journal: "European Journal of Law and Economics, 61", pages: "(1–2), 113–150.", doi: "10.1007/s10657-025-09859-7", background: true },
      { id: "gerring2021", entry: "Gerring, J., Wig, T., Veenendaal, W., Weitzel, D., Teorell, J., & Kikuta, K. (2021). Why monarchy? The rise and demise of a regime type.", journal: "Comparative Political Studies, 54", pages: "(3–4), 585–622.", doi: "10.1177/0010414020938090", background: true },
      { id: "guillen2018", entry: "Guillén, M. F. (2018). Symbolic unity, dynastic continuity, and countervailing power: Monarchies, republics, and the economy.", journal: "Social Forces, 97", pages: "(2), 607–648.", doi: "10.1093/sf/soy037" },
      { id: "knutsen2013", entry: "Knutsen, C. H., & Fjelde, H. (2013). Property rights in dictatorships: Kings protect property better than generals or party bosses.", journal: "Contemporary Politics, 19", pages: "(1), 94–114.", doi: "10.1080/13569775.2013.773205" },
      { id: "kokkonen2014", entry: "Kokkonen, A., & Sundell, A. (2014). Delivering stability—Primogeniture and autocratic survival in European monarchies 1000–1800.", journal: "American Political Science Review, 108", pages: "(2), 438–453.", doi: "10.1017/S000305541400015X" }
    ]
  };
  const profiles = {
    council,
    party,
    junta,
    personal,
    theocracy,
    absolute
  };
  const profileOf = (model) => Object.hasOwn(profiles, model) ? profiles[model] : void 0;
  function identify$1(s) {
    if (s.powerModel && profileOf(s.powerModel)?.byModel) return s.powerModel;
    if (s.junta) return "junta";
    if (s.partyState) {
      const mode = s.partyState.mode;
      return mode && profileOf(mode) ? mode : "party";
    }
    return s.monarchy?.kind === "absolute" ? "absolute" : "civil";
  }
  const ordinary = { budgetVote: true, civilLaw: true, localAutonomy: true, fairCourts: true, democracy: 72 };
  function institutionsOf(s) {
    const rules = profileOf(identify$1(s))?.institutions ?? ordinary;
    return typeof rules === "function" ? rules(s) : rules;
  }
  const workKey = (r) => r.doi ?? r.url ?? r.entry + r.journal;
  const byAuthor = (r) => (r.entry + r.journal).replace("& ", "");
  const references$1 = [
    ...new Map(Object.values(profiles).flatMap((p) => p.references).map((r) => [workKey(r), r])).values()
  ].sort((a, b) => byAuthor(a).localeCompare(byAuthor(b), "en"));
  const index$2 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    identify: identify$1,
    institutionsOf,
    profileOf,
    profiles,
    references: references$1
  }, Symbol.toStringTag, { value: "Module" }));
  function release$1(stock, impulse, years, meanMonths) {
    const [start, pending2] = stock ?? [0, 0];
    const first = start + impulse;
    const t = years * 24 / meanMonths;
    const survival = Math.exp(-t);
    const next = [first * survival, (pending2 + first * t) * survival];
    return { next, realized: first + pending2 - next[0] - next[1] };
  }
  function policyStep(previous, years, spendingChange, taxBase, confidence, rateTarget, gain = 1) {
    const multiplier = gain * (0.7 + 2e-3 * Math.max(0, Math.min(100, confidence)));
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
      worldFx,
      regimeFx,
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
    const world = worldFx?.(S2, dt) ?? null;
    const regime2 = regimeFx?.(S2) ?? null;
    const evG = ev.g * dt + ev.lvl + (world ? world.level : 0);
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
    const spend = effSpend2(S2), G = sum$1(Object.values(spend));
    const b0 = budgetOf2(S2, N, keys);
    const zf = zoneFx(), zoneG = (k2) => zf ? (zf.all + (zf.by[k2] || 0)) * dt : 0, zNat = zf ? zf.nat * dt : 0;
    const pot = 1.6 + (regime2?.level.growth ?? 0) + assetEffect(S2, "growth") + 0.8 * (sys - 0.5) - (N.conf < 25 ? 1 : 0);
    const realRate = rate2 - N.inflE;
    const taxBase = sum$1(taxDefs().map((t) => b0.rev[t.id] ?? 0)) / (1 + 0.012 * clamp(N.gap || 0, -10, 10));
    const { state, fiscal: fiscal2, monetary } = policyStep(
      S2.policyMemory,
      dt,
      G - (S2.prevG ?? G),
      taxBase,
      N.conf,
      (clamp(-0.5 * (realRate - 2), -6, 6) + qeDemand) * (regime2?.gain.monetary ?? 1),
      regime2?.gain.fiscal
    );
    S2.policyMemory = state;
    const hyperDrag = -Math.min(15, 0.04 * Math.max(0, N.infl - 30)) * dt;
    const m = print * 4;
    const money = clamp(0.08 * (m - (pot + 2)), -3, 6) * dt;
    const fx = -0.06 * (N.cur - (S2.prevCur ?? N.cur)) * NN.manuf * 2;
    const taxes = effTaxes(S2);
    const taxSide = sum$1(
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
    const jobs = sum$1(Object.values(jobsBy));
    const agriJobs = jobsBy.agri || 0;
    const un = 3 + 4 * sys + assetEffect(S2, "unemp") + (regime2?.level.unemployment ?? 0);
    const previousState = economicState(N);
    const response2 = laborResponse(N, NN);
    const agriculture = () => sum$1(keys.map((k2) => S2.dist[k2].gdp * S2.dist[k2].ind[0]));
    const previousAgriculture = agriculture();
    const before = sum$1(keys.map((k2) => S2.dist[k2].gdp));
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
      const uc = response2 * (dln - pot * dt - 0.8 * zoneG(k2)), up2 = (unK - d.unemp) * (1 - Math.exp(-0.8 * dt)), uw = d.pop || 1;
      uPart.cyc += uc * uw;
      uPart.pull += up2 * uw;
      uPart.w += uw;
      d.unemp = clamp(d.unemp + uc + up2, 0.5, 60);
    });
    if (previousAgriculture > 0) {
      N.foodIndex = (N.foodIndex ?? 100) * (agriculture() / previousAgriculture);
    } else delete N.foodIndex;
    const after = sum$1(keys.map((k2) => S2.dist[k2].gdp));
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
    const pTax = sum$1(
      taxDefs().map(
        (t) => ((taxes[t.id] ?? t.rate0) - t.rate0) * ((t.side || {}).infl || 0)
      )
    ) + assetEffect(S2, "infl");
    let target2 = inflE + pGap + pMoney + pImport + pTax + S2.cost + ev.i + (zf ? zf.infl : 0) + (world ? world.inflation : 0) + (regime2?.level.inflation ?? 0);
    if (m > 40) target2 *= 1 + (m - 40) / 40;
    const k = 1 - Math.exp(-2.5 * dt);
    const inflPrev = N.infl;
    N.infl = clamp(N.infl + (target2 - N.infl) * k, -15, 5e3);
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
    let disc = sum$1(Object.values(b.spend)), mand = sum$1(Object.values(b.mand)), rev = b.totalRev;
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
      const cross = sum$1(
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
    const Cstar = 77 - 0.25 * Math.max(0, N.debt - 60) - 1.2 * Math.max(0, N.infl - 4 - safeX) - 1.5 * Math.max(0, -balance - 3) + 0.12 * (N.mood - 50) - 0.6 * Math.max(0, m - 10) + (S2.settings.indep ? 5 : 0) + assetEffect(S2, "conf") - (shutdown ? 10 : 0) + ev.cs + (world ? world.confidence : 0) + (regime2?.level.confidence ?? 0);
    N.conf = clamp(N.conf + (Cstar - N.conf) * (1 - Math.exp(-1.4 * dt)), 0, 100);
    N.yield = Math.max(
      0,
      rate2 + Math.max(0, (65 - N.conf) / 6) + Math.max(0, (N.debt - 90) / 20) + premAdj
    );
    const welfareGap = sum$1(
      itemDefs().filter((d) => d.welfare).map((d) => (spend[d.id] ?? d.s0) - d.s0)
    );
    const moodItems = sum$1(
      itemDefs().filter((d) => !d.welfare).map((d) => ((spend[d.id] ?? d.s0) - d.s0) * (d.mood || 0))
    );
    const moodWelfare = sum$1(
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
      const Mstar = 55 - 1.5 * (d.unemp - 5) - 0.8 * Math.max(0, N.infl - 3 - safeX) - 0.1 * Math.max(0, N.infl - 15 - 2 * safeX) + 0.8 * clamp(gA, -10, 10) + moodItems + moodWelfare * incW + assetMood + (regime2?.level.mood ?? 0) + tax + (zf ? zf.moodAll + (zf.mood[kk] || 0) : 0) - (shutdown ? 5 : 0);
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
      tax: sum$1(
        taxList.map((t) => {
          const s = t.side || {};
          return ((taxes[t.id] ?? t.rate0) - t.rate0) * ((s.moodHigh || 0) * 0.35 + (s.moodLow || 0) * 0.3);
        })
      ),
      other: (zf ? zf.moodAll : 0) + (regime2?.level.mood ?? 0) - (shutdown ? 5 : 0)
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
          other: pTax + ev.i + (zf ? zf.infl : 0) + (regime2?.level.inflation ?? 0),
          adj: N.infl - target2,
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
    const final = new Map(changes.map(({ key: key2, to }) => [key2, to]));
    const keys = [];
    for (const [key2, to] of final) {
      if ((Object.hasOwn(map, key2) ? map[key2] : "") === to) continue;
      if (to)
        Object.defineProperty(map, key2, {
          value: to,
          writable: true,
          enumerable: true,
          configurable: true
        });
      else delete map[key2];
      keys.push(key2);
    }
    return keys;
  }
  function assign(subjects, independent2, key2, id) {
    if (!id) {
      delete subjects[key2];
      return;
    }
    transfer(subjects, /* @__PURE__ */ new Set([key2]), [{ key: key2, to: id }]);
    delete independent2[key2];
  }
  function release(country2, keys, subjects, independent2, free) {
    const { id, name, color, kind } = country2;
    free.push({ id, name, color, kind });
    for (const key2 of keys) {
      delete subjects[key2];
      independent2[key2] = id;
    }
  }
  function restore$1(country2, keys, subjects, independent2, parliament) {
    for (const key2 of keys) assign(subjects, independent2, key2, country2.id);
    const { id, name, color, kind } = country2;
    return { id, name, color, kind, parliament };
  }
  function excluded(subject, independent2) {
    return independent2 || !!(subject && !subject.homeVote);
  }
  function recognize(rows2, country2, id) {
    if (rows2.some((r) => r.name === country2.name)) return;
    rows2.push({
      id: id(),
      name: country2.name,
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
    restore: restore$1,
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
  function largestRemainder(weights, total2) {
    const sum2 = weights.reduce((a, b) => a + b, 0);
    if (!sum2 || total2 <= 0) return weights.map(() => 0);
    const raw = weights.map((w) => w / sum2 * total2);
    const out = raw.map(Math.floor);
    let left = total2 - out.reduce((a, b) => a + b, 0);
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
      const key2 = seatKeyFor2(ch);
      const total2 = parties2.reduce((a, x) => a + (x[key2] || 0), 0);
      if (!total2) return;
      parties2.forEach((x) => {
        x[key2] = 0;
      });
      const n = largestRemainder(
        list2.map((x) => Math.max(1, support2(x.id))),
        total2
      );
      list2.forEach((x, i) => {
        x[key2] = n[i];
        (x.factions || []).forEach((f) => {
          f[key2] = 0;
        });
      });
    });
  }
  function partyStateSeats(p, allies, { parties: parties2, partyById, support: support2, chamberList, seatKeyFor: seatKeyFor2 }) {
    chamberList().forEach((ch) => {
      const key2 = seatKeyFor2(ch);
      const total2 = parties2.reduce((a, x) => a + (x[key2] || 0), 0);
      if (!total2) return;
      const allyList = allies.map(partyById).filter((x) => x !== void 0);
      const allyTotal = allyList.length ? Math.round(total2 * 0.15) : 0;
      parties2.forEach((x) => {
        x[key2] = 0;
      });
      p[key2] = total2 - allyTotal;
      const w = allyList.map((a) => Math.max(1, support2(a.id)));
      const sw = w.reduce((a, b) => a + b, 0) || 1;
      let given = 0;
      allyList.forEach((a, i) => {
        const n = i === allyList.length - 1 ? allyTotal - given : Math.round(allyTotal * w[i] / sw);
        a[key2] = n;
        given += n;
      });
      (p.factions || []).forEach((f) => {
        f[key2] = 0;
      });
    });
  }
  function frontShares(base, { partyId, allies = [] }) {
    const total2 = Object.values(base).reduce((a, b) => a + b, 0) || 1;
    const weights = allies.map((id) => Math.max(total2 / 100, base[id] || 0));
    const all = weights.reduce((a, b) => a + b, 0);
    const out = { [partyId]: all ? total2 * 0.85 : total2 };
    allies.forEach((id, i) => {
      out[id] = total2 * 0.15 * weights[i] / all;
    });
    return out;
  }
  function acclamation(x, random) {
    const turnout = 99 + random() * 0.9;
    const yes = 97 + random() * 2.9;
    const actual = Math.min(turnout, 45 + 0.35 * x.approval + 0.2 * x.cohesion + (random() - 0.5) * 4);
    const estimate2 = actual + (turnout - actual) * 0.7 * (1 - x.information / 100);
    const cost = Math.round(Math.max(0, turnout - actual - 25) * 0.3) / 10;
    return { turnout, yes, actual, estimate: estimate2, cost };
  }
  function installJunta(junta2, m, president, pm, emergencyPowers) {
    junta2.chairId = m.id;
    junta2.chairName = m.name || m.role;
    junta2.chairRole = m.role;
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
    acclamation,
    clearOffices,
    councilSeats,
    frontShares,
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
  const rows$2 = (v) => Array.isArray(v) ? v.filter(isRow$1) : [];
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
      for (const r of rows$2(list2)) {
        if (r.id == null) continue;
        const id = String(r.id);
        if (seen.has(id)) out.push({ code: "duplicateId", path: `${kind}:${id}` });
        seen.add(id);
      }
      return seen;
    };
    const parties2 = ids(p.parties, "party");
    const ideologies = ids(p.ideologies, "ideology");
    for (const i of rows$2(p.ideologies)) for (const sub of rows$2(i.subs)) ideologies.add(String(sub.id));
    ids(p.coalitions, "coalition");
    const independents = ids(p.independents, "member");
    const bills = ids(leg.bills, "bill");
    for (const a of rows$2(p.parties)) {
      if (a.ideologyId != null && a.ideologyId !== "" && String(a.ideologyId) !== "9999" && !ideologies.has(String(a.ideologyId)))
        out.push({ code: "danglingRef", path: `party:${a.id}.ideologyId` });
      for (const k of SEATS)
        if (a[k] !== void 0 && !okSeats(a[k])) out.push({ code: "badNumber", path: `party:${a.id}.${k}` });
    }
    const known = (m) => parties2.has(String(m).split("__")[0]) || independents.has(String(m));
    for (const c of rows$2(p.coalitions))
      for (const k of ["members", "externalSupporters"])
        if (Array.isArray(c[k])) {
          for (const m of c[k])
            if (!known(m)) out.push({ code: "danglingRef", path: `coalition:${c.id}.${k}:${String(m)}` });
        }
    const lists = isRow$1(p.listMembers) ? p.listMembers : {};
    for (const c of CHAMBERS$1)
      for (const key2 of Object.keys(isRow$1(lists[c]) ? lists[c] : {}))
        if (!parties2.has(key2)) out.push({ code: "danglingRef", path: `listMembers.${c}.${key2}` });
    for (const b of rows$2(leg.bills))
      if (b.parentBillId != null && !bills.has(String(b.parentBillId)))
        out.push({ code: "danglingRef", path: `bill:${b.id}.parentBillId` });
    for (const post of [cfg.president, cfg.pm, ...rows$2(cfg.deputyPms), ...rows$2(cfg.cabinetMembers)])
      if (isRow$1(post) && post.partyId != null && post.partyId !== "" && !known(post.partyId) && String(post.partyId) !== "9999")
        out.push({ code: "danglingRef", path: `cabinet.partyId:${String(post.partyId)}` });
    walkNumbers(s, "", (path2) => out.push({ code: "notFinite", path: path2 }));
    return out;
  }
  function walkNumbers(v, path2, found2) {
    if (typeof v === "number") {
      if (!Number.isFinite(v)) found2(path2);
      return;
    }
    if (!v || typeof v !== "object") return;
    for (const k in v) walkNumbers(v[k], path2 ? path2 + "." + k : k, found2);
  }
  function needsRepair(s) {
    const p = s.parliament || s.data;
    const lists = [p.parties, p.ideologies, p.coalitions, p.independents, isRow$1(s.legislation) ? s.legislation.bills : void 0];
    if (lists.some((l) => Array.isArray(l) && !l.every(isRow$1))) return true;
    const seated = (r) => SEATS.some((k) => r[k] !== void 0 && !okSeats(r[k]));
    if (rows$2(p.parties).some((a) => seated(a) || rows$2(a.factions).some(seated))) return true;
    let bad = false;
    walkNumbers(s, "", () => bad = true);
    return bad;
  }
  function repair(state, notes) {
    const s = structuredClone(state);
    const p = s.parliament || s.data;
    const clean = (owner, key2, path2) => {
      const list2 = owner[key2];
      if (!Array.isArray(list2) || list2.every(isRow$1)) return;
      notes.push({ code: "removedEmpty", path: path2 });
      owner[key2] = list2.filter(isRow$1);
    };
    for (const k of ["parties", "ideologies", "coalitions", "independents"]) clean(p, k, "parliament." + k);
    if (isRow$1(s.legislation)) clean(s.legislation, "bills", "legislation.bills");
    for (const a of rows$2(p.parties))
      for (const r of [a, ...rows$2(a.factions)])
        for (const k of SEATS)
          if (r[k] !== void 0 && !okSeats(r[k])) {
            notes.push({ code: "fixedSeats", path: `party:${a.id}.${k}` });
            r[k] = 0;
          }
    const finite2 = (v, path2) => {
      if (!v || typeof v !== "object") return;
      for (const k in v) {
        const x = v[k];
        const at = path2 ? path2 + "." + k : k;
        if (typeof x === "number" && !Number.isFinite(x)) {
          v[k] = null;
          notes.push({ code: "notFinite", path: at });
        } else finite2(x, at);
      }
    };
    finite2(s, "");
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
  const sequenceOf = (id) => Number(id.match(/-(\d+)$/)?.[1] ?? 0);
  const newestFirst = (a, b) => b.at - a.at || sequenceOf(b.id) - sequenceOf(a.id);
  const pruneList = (list2, keep) => list2.filter((b) => b.kind === "auto").sort(newestFirst).slice(Math.max(0, keep)).map((b) => b.id);
  const zip = () => globalThis.HemiSlotStore;
  let opening = null;
  function db() {
    opening ??= new Promise((resolve2, reject2) => {
      const req = indexedDB.open("hemicycleBackups", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("b", { keyPath: "id" }).createIndex("owner", "owner");
      req.onsuccess = () => resolve2(req.result);
      req.onerror = () => {
        opening = null;
        reject2(req.error);
      };
    });
    return opening;
  }
  async function run(mode, work) {
    const tx = (await db()).transaction("b", mode);
    return new Promise((resolve2, reject2) => {
      const req = work(tx.objectStore("b"));
      tx.oncomplete = () => resolve2(req.result);
      tx.onerror = tx.onabort = () => reject2(tx.error);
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
      return (await rowsOf(owner)).map(({ id, at, kind }) => ({ id, at, kind })).sort(newestFirst);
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
    const found2 = identify(value);
    if (!found2) return no("unknown");
    if (!expected.includes(found2.kind)) return no("wrongKind", { kind: found2.kind });
    if (found2.newer && found2.kind !== "map") return no("newer", { version: found2.version });
    if (found2.kind === "save" && fatalIssues(value).length) return no("saveBroken", { path: fatalIssues(value)[0].path });
    return { ok: true, kind: found2.kind, value, version: found2.version };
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
      const key2 = strings ? spec.slice(0, -1) : spec;
      const v = owner[key2];
      const path2 = base ? `${base}.${key2}` : key2;
      if (v == null) return;
      if (!Array.isArray(v)) {
        out.push({ path: path2, code: "notList", level: "error" });
        return;
      }
      v.forEach((item, i) => {
        if (strings ? typeof item !== "string" : !isRow(item)) out.push({ path: `${path2}.${i}`, code: "badItem", level: "error" });
        else if (isRow(item)) for (const inner of INNER[key2] ?? []) list2(item, inner, `${path2}.${i}`);
      });
    };
    for (const key2 of LISTS[kind] ?? []) list2(value, key2, "");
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
    const goals = rows$1(d.goals);
    if (!goals.length) out.push({ path: "goals", code: "noGoals", level: "warning" });
    for (const key2 of ["goals", "failures"]) {
      const first = /* @__PURE__ */ new Map();
      rows$1(d[key2]).forEach((g2, i) => {
        const id = String(g2.id ?? "");
        if (id && first.has(id)) out.push({ path: `${key2}.${i}`, code: "duplicateId", level: "error", values: { id, n: (first.get(id) ?? 0) + 1 } });
        else if (id) first.set(id, i);
        if (g2.condition == null) out.push({ path: `${key2}.${i}`, code: "badCondition", level: "error" });
        else if (isRow(g2.condition) && !Object.keys(g2.condition).length) out.push({ path: `${key2}.${i}`, code: "emptyCondition", level: "warning" });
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
        const path2 = `district.svgMap.shapes.${i}`;
        const key2 = isRow(s) && (typeof s.key === "string" || typeof s.key === "number") ? String(s.key) : "";
        if (!isRow(s) || !key2.trim()) out.push({ path: path2, code: "noKey", level: "error", values: { n: i + 1 } });
        else if (first.has(key2)) out.push({ path: path2, code: "duplicateKey", level: "error", values: { id: key2, n: (first.get(key2) ?? 0) + 1, m: i + 1 } });
        else if (s.attrs != null && !isRow(s.attrs)) out.push({ path: `${path2}.attrs`, code: "badShape", level: "error", values: { id: key2 } });
        first.set(key2, first.get(key2) ?? i);
        keys.add(key2);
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
    for (const [key2, seats2] of Object.entries(isRow(d.seatCounts) ? d.seatCounts : {}))
      for (const c of CHAMBERS) {
        const n = isRow(seats2) ? seats2[c] : void 0;
        if (n != null && !(typeof n === "number" && Number.isInteger(n) && n >= 0)) out.push({ path: `district.seatCounts.${key2}.${c}`, code: "badSeats", level: "error", values: { id: key2 } });
      }
    const regions = isRow(value.regions) ? value.regions : {};
    for (const c of CHAMBERS) {
      const known = new Set(rows$1(isRow(regions.regions) ? regions.regions[c] : []).map((r) => String(r.id)));
      const map = isRow(regions.districtRegionMap) ? regions.districtRegionMap[c] : {};
      for (const [key2, id] of Object.entries(isRow(map) ? map : {}))
        if (id != null && id !== "" && !known.has(String(id))) out.push({ path: `regions.districtRegionMap.${c}.${key2}`, code: "missingRegion", level: "warning", values: { id: key2, region: String(id) } });
    }
    return out;
  }
  const rows$1 = (v) => Array.isArray(v) ? v.filter(isRow) : [];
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
    const extras = new Map(rows$1(oldSvg.shapes).map((s) => [String(s.key), unknownFields(s, ["key", "tag", "attrs"])]));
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
          shapes: rows$1(svg.shapes).map((s) => ({ ...extras.get(String(s.key)), ...s }))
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
  const clauseIds = [
    "nonaggression",
    "defense",
    "offense",
    "tariff",
    "free",
    "customs",
    "union",
    "currency",
    "invest",
    "supply",
    "base",
    "transit",
    "tech",
    "border",
    "peace"
  ];
  const rightIds = [
    "internal",
    "diplomacy",
    "military",
    "economy",
    "currency",
    "treaty",
    "election",
    "head",
    "government",
    "territory"
  ];
  const measureIds = [
    "import",
    "export",
    "embargo",
    "arms",
    "finance",
    "freeze",
    "invest",
    "tech",
    "shipping",
    "tariff",
    "diplomatic"
  ];
  const neutral = {
    democracy: 50,
    stability: 55,
    approval: 50,
    legislature: 52,
    ideology: 0,
    percapita: 50,
    population: 50,
    manuf: samples.center[3],
    agri: samples.center[4],
    resources: 50,
    openness: 50,
    military: 50,
    participation: 50,
    infra: 50,
    currency: 100,
    x: 0.5,
    y: 0.5
  };
  const limits = {
    democracy: [0, 100],
    stability: [0, 100],
    approval: [0, 100],
    legislature: [0, 100],
    ideology: [-100, 100],
    gdp: [0.01, 1e6],
    percapita: [0, 100],
    population: [0, 1e6],
    manuf: [0, 80],
    agri: [0, 80],
    resources: [0, 100],
    openness: [0, 100],
    military: [0, 100],
    participation: [0, 100],
    infra: [0, 100],
    currency: [2, 400],
    x: [0, 1],
    y: [0, 1]
  };
  const traits = Object.keys(neutral);
  const trait = (c, key2) => c.profile[key2] ?? neutral[key2];
  function profile(input = {}) {
    const out = { gdp: 25 };
    const size = Number(input?.gdp);
    if (input?.gdp != null && Number.isFinite(size)) out.gdp = clamp(size, ...limits.gdp);
    for (const key2 of traits) {
      const v = input?.[key2];
      out[key2] = typeof v === "number" && Number.isFinite(v) ? clamp(v, ...limits[key2]) : null;
    }
    return out;
  }
  const scales = [
    ["gdp", 1.2, (c) => Math.log(c.profile.gdp)],
    ["democracy", 28, (c) => trait(c, "democracy")],
    ["stability", 22, (c) => trait(c, "stability")],
    ["ideology", 50, (c) => trait(c, "ideology")],
    ["percapita", 25, (c) => trait(c, "percapita")],
    ["manuf", samples.scale[3], (c) => trait(c, "manuf")],
    ["agri", samples.scale[4], (c) => trait(c, "agri")],
    ["resources", 28, (c) => trait(c, "resources")],
    ["openness", 25, (c) => trait(c, "openness")],
    ["military", 25, (c) => trait(c, "military")]
  ];
  const stateVector = (c) => scales.map(([key2, scale2, read]) => ({ key: key2, value: read(c) / scale2 }));
  function similarity(a, b) {
    const x = stateVector(a), y = stateVector(b);
    const gap = x.reduce((n, v, i) => n + (v.value - y[i].value) ** 2, 0) / x.length;
    return 100 * Math.exp(-gap / 2);
  }
  function closeness(a, b) {
    const d = (trait(a, "democracy") - trait(b, "democracy")) / 45;
    const i = (trait(a, "ideology") - trait(b, "ideology")) / 80;
    return 100 * Math.exp(-(d * d + i * i) / 2);
  }
  const might = (c) => Math.pow(c.profile.gdp, 0.7) * (0.2 + trait(c, "military") / 62.5);
  function distance(a, b) {
    const near = a.neighbors.includes(b.id) || b.neighbors.includes(a.id);
    const p = a.profile, q = b.profile;
    const d = p.x == null || p.y == null || q.x == null || q.y == null ? 0.4 : Math.hypot(p.x - q.x, p.y - q.y);
    return near ? clamp(d, 0.04, 0.2) : clamp(d, 0.06, 1.4);
  }
  const adjacent = (a, b) => a.neighbors.includes(b.id) || b.neighbors.includes(a.id);
  function country(id, input = {}) {
    const row = (v, max) => Object.fromEntries(
      Object.entries(v && typeof v === "object" ? v : {}).filter(([, n]) => Number.isFinite(n)).map(([k, n]) => [k, clamp(Number(n), 0, max)])
    );
    const p = profile(input.profile);
    const steps = ["executive", "legislature", "super", "referendum", "head"];
    return {
      id: String(id),
      bloc: typeof input.bloc === "string" ? input.bloc : "",
      profile: p,
      neighbors: Array.isArray(input.neighbors) ? [...new Set(input.neighbors.map(String))].filter((n) => n !== String(id)) : [],
      ratify: Array.isArray(input.ratify) && input.ratify.length ? input.ratify.filter((s) => steps.includes(s)) : null,
      capacity: row(input.capacity, 20),
      reserve: row(input.reserve, 24),
      tariff: Number.isFinite(input.tariff) ? clamp(input.tariff, 0, 200) : 5,
      auto: input.auto !== false,
      rest: {
        approval: clamp(Number(input.rest?.approval ?? p.approval ?? neutral.approval) || 0),
        stability: clamp(Number(input.rest?.stability ?? p.stability ?? neutral.stability) || 0)
      },
      estimated: Array.isArray(input.estimated) ? input.estimated.filter((k) => k in neutral) : []
    };
  }
  function draw$1(w) {
    let t = w.seed + Math.imul(++w.draws, 1831565813) | 0;
    t = Math.imul(t ^ t >>> 15, 1 | t);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  const nextId = (w, prefix) => prefix + (++w.serial).toString(36);
  const logistic$1 = (z) => 1 / (1 + Math.exp(-z));
  function emit(w, event, out) {
    const e = { month: w.month, ...event };
    w.log.unshift(e);
    if (w.log.length > 460) {
      let own = 0, other = 0;
      w.log = w.log.filter((x) => x.actor === w.home || x.target === w.home ? ++own <= 280 : ++other <= 120);
    }
    out?.push(e);
    if (e.impact) applyImpact(w, event.bearer ?? event.actor, e.impact);
    return e;
  }
  function applyImpact(w, id, impact) {
    const p = w.countries[id]?.profile;
    if (!p || id === w.home) return;
    p.approval = clamp((p.approval ?? neutral.approval) + (impact.approval ?? 0));
    p.stability = clamp((p.stability ?? neutral.stability) + 0.3 * ((impact.army ?? 0) + (impact.civic ?? 0) + (impact.business ?? 0)));
  }
  const key = (a, b) => a + ">" + b;
  const relationKeys = (w, id) => Object.keys(w.relations).filter((k) => {
    const [a, b] = k.split(">");
    return a === id || b === id;
  });
  const kinds$1 = {
    autonomous: [[90, 25, 15, 75, 40, 20, 100, 50, 90, 70], {}],
    dependent: [[60, 20, 20, 50, 30, 15, 70, 40, 60, 50], { tribute: 0.5 }],
    satellite: [[55, 30, 30, 45, 60, 35, 40, 50, 45, 85], { garrison: true, war: true }],
    protectorate: [[85, 20, 10, 80, 80, 25, 90, 85, 85, 80], { garrison: true, tribute: -0.3 }],
    puppet: [[25, 5, 5, 25, 30, 5, 10, 5, 10, 60], { garrison: true, tribute: 1, war: true }],
    vassal: [[75, 25, 45, 70, 70, 20, 70, 75, 75, 75], { tribute: 1.2, war: true }],
    colony: [[15, 0, 0, 15, 5, 0, 10, 0, 5, 10], { garrison: true, tribute: 2, war: true }],
    tributary: [[95, 70, 85, 90, 100, 70, 100, 90, 95, 95], { tribute: 0.6 }],
    union: [[95, 60, 60, 95, 95, 60, 100, 0, 90, 95], { war: true }],
    associated: [[100, 70, 30, 85, 30, 75, 100, 100, 100, 95], { tribute: -0.6 }],
    custom: [[70, 50, 50, 70, 70, 50, 80, 70, 70, 70], {}]
  };
  const kindIds = Object.keys(kinds$1);
  const lordOf = (w, id) => w.dependencies.find((d) => d.subject === id)?.lord ?? "";
  const linkOf = (w, id) => w.dependencies.find((d) => d.subject === id);
  const autonomy = (d) => rightIds.reduce((n, k) => n + d.rights[k], 0) / rightIds.length;
  const right = (w, id, k) => linkOf(w, id)?.rights[k] ?? 100;
  function linkError(w, lord, subject) {
    if (!w.countries[lord] || !w.countries[subject]) return "country";
    if (lord === subject) return "self";
    if (lordOf(w, subject)) return "taken";
    for (let at = lord, n = 0; at; at = lordOf(w, at)) {
      if (at === subject || ++n > w.dependencies.length + 1) return "cycle";
    }
    return "";
  }
  function link(w, lord, subject, kind, input = {}) {
    const error = linkError(w, lord, subject);
    if (error) return { ok: false, reason: error };
    const [rights, extra] = kinds$1[kind] ?? kinds$1.custom;
    const d = {
      id: nextId(w, "d"),
      lord,
      subject,
      kind: kinds$1[kind] ? kind : "custom",
      label: "",
      rights: Object.fromEntries(rightIds.map((k, i) => [k, rights[i]])),
      garrison: false,
      tribute: 0,
      supply: null,
      war: false,
      loyal: 40,
      independence: 25,
      demand: "",
      since: w.month,
      source: "game",
      ...extra,
      ...input
    };
    w.dependencies.push(d);
    touch(w, lord, subject);
    touch(w, subject, lord);
    note(w, lord, subject, "linked");
    return { ok: true, link: d };
  }
  function setRight(d, k, v) {
    d.rights[k] = clamp(Math.round(v));
  }
  function pressure(w, d) {
    const lord = w.countries[d.lord], subject = w.countries[d.subject];
    const r = relation(w, d.subject, d.lord), free = autonomy(d);
    const size = subject.profile.gdp / (lord.profile.gdp + subject.profile.gdp);
    return [
      { key: "autonomy", value: (60 - free) * 0.35 },
      { key: "identity", value: (60 - closeness(lord, subject)) * 0.22 },
      { key: "size", value: size * 45 },
      { key: "burden", value: d.tribute * 9 + (d.supply ? d.supply.share * 0.12 : 0) },
      { key: "relation", value: (45 - r.trust) * 0.25 - r.affinity * 0.1 },
      { key: "dependence", value: -dependence(w, d.subject, d.lord) * 0.22 },
      { key: "garrison", value: d.garrison ? (trait(subject, "democracy") - 35) * 0.12 : 0 },
      { key: "overlord", value: (50 - trait(lord, "stability")) * 0.25 }
    ];
  }
  function sever(w, d, how, out) {
    w.dependencies = w.dependencies.filter((x) => x !== d);
    const r = touch(w, d.subject, d.lord), back = touch(w, d.lord, d.subject);
    r.recognized = r.embassy = true;
    if (how === "declared") {
      back.recognized = false;
      shift(w, d.lord, d.subject, { trust: -25, affinity: -25, tension: 30 });
      shift(w, d.subject, d.lord, { trust: -20, affinity: -20, tension: 28, threat: 20 });
    } else {
      back.recognized = true;
      shift(w, d.subject, d.lord, { trust: 12, affinity: 12, tension: -15 });
    }
    note(w, d.subject, d.lord, "independence:" + how);
    const impact = d.lord === w.home ? { approval: how === "declared" ? -3 : -0.5, army: how === "declared" ? -4 : -1, opposition: how === "declared" ? 1.5 : 0.3 } : { approval: 5 };
    emit(w, {
      kind: "dependency",
      how,
      actor: d.subject,
      target: d.lord,
      ref: d.id,
      impact,
      bearer: d.lord === w.home ? d.lord : d.subject
    }, out);
  }
  function concede(w, d) {
    const lord = w.countries[d.lord], r = relation(w, d.lord, d.subject);
    return logistic$1(-1.2 + (trait(lord, "democracy") - 50) / 30 + r.affinity / 60 + (d.independence - 60) / 25 - (trait(lord, "military") - 50) / 60 - (d.demand === "independence" ? 0.9 : 0));
  }
  function answer(w, d, how, out) {
    if (!d.demand) return false;
    const demand = d.demand;
    d.demand = "";
    if (how === "refuse") {
      d.independence = clamp(d.independence + 7);
      d.loyal = clamp(d.loyal - 5);
      shift(w, d.subject, d.lord, { trust: -8, affinity: -9, tension: 9 });
    } else if (demand === "independence" && how === "grant") {
      sever(w, d, "peaceful", out);
      return true;
    } else {
      const step2 = how === "grant" ? 14 : 7;
      for (const k of rightIds) setRight(d, k, d.rights[k] + step2);
      d.independence = clamp(d.independence - step2);
      d.loyal = clamp(d.loyal + 5);
      shift(w, d.subject, d.lord, { trust: 6, affinity: 6, tension: -6 });
    }
    emit(w, {
      kind: "dependency",
      how,
      actor: d.lord,
      target: d.subject,
      ref: d.id,
      detail: demand,
      impact: { opposition: how === "refuse" ? 0 : 0.2 }
    }, out);
    return true;
  }
  function interfere(w, d, k, out) {
    setRight(d, k, d.rights[k] - 15);
    d.independence = clamp(d.independence + 5);
    d.loyal = clamp(d.loyal - 3);
    shift(w, d.subject, d.lord, { trust: -7, affinity: -8, tension: 8 });
    emit(w, { kind: "dependency", how: "interfere", actor: d.lord, target: d.subject, ref: d.id, detail: k, impact: { civic: -1 } }, out);
  }
  function unionChance(w, a, b) {
    const x = w.countries[a], y = w.countries[b];
    const one = (p, q) => logistic$1(-4 + closeness(w.countries[p], w.countries[q]) / 28 + (relation(w, p, q).trust - 50) / 18 + relation(w, p, q).affinity / 45 - (linkOf(w, p)?.independence ?? 40) / 30);
    return { p: Math.min(one(a, b), one(b, a)), similar: closeness(x, y) };
  }
  function advanceDependencies(w, out) {
    for (const d of [...w.dependencies]) {
      if (!w.dependencies.includes(d)) continue;
      const goal = clamp(25 + pressure(w, d).reduce((n, p) => n + p.value, 0));
      d.independence += (goal - d.independence) * 0.05;
      d.loyal += (clamp(80 - goal * 0.8) - d.loyal) * 0.05;
      const subject = w.countries[d.subject].profile;
      subject.stability = clamp((subject.stability ?? 55) - Math.max(0, d.independence - 60) * 0.01);
      if (d.demand && d.lord !== w.home) {
        if (draw$1(w) < 0.4) answer(w, d, draw$1(w) < concede(w, d) ? "grant" : draw$1(w) < 0.5 ? "negotiate" : "refuse", out);
        continue;
      }
      if (d.subject === w.home) continue;
      if (d.independence > 82 && draw$1(w) < (d.independence - 82) / 260) {
        sever(w, d, "declared", out);
        continue;
      }
      if (!d.demand && d.independence > 50 && draw$1(w) < (d.independence - 50) / 420) {
        d.demand = d.independence > 72 ? "independence" : "autonomy";
        emit(w, { kind: "dependency", how: "demand", actor: d.subject, target: d.lord, ref: d.id, detail: d.demand }, out);
      }
    }
  }
  const tradeEffect = {
    partial: { unilateral: -0.058, multilateral: -0.231 },
    complete: { unilateral: -1.239, multilateral: -1.353 }
  };
  const broad = ["import", "export", "embargo", "shipping"];
  function impose(w, senders, target2, measures2, input = {}, out) {
    const list2 = [...new Set(senders)].filter((id) => id !== target2 && w.countries[id] && linkOf(w, id)?.lord !== target2);
    const rows2 = measures2.filter((m) => m.type !== "embargo" || w.goods.some((g2) => g2.id === m.good)).map((m) => ({ ...m, level: clamp(m.level, 1, 100) }));
    if (!list2.length || !w.countries[target2] || !rows2.length) return null;
    const s = { id: nextId(w, "s"), target: target2, senders: list2, measures: rows2, since: w.month, until: null, reason: "", org: "", ...input };
    w.sanctions.push(s);
    const weight2 = Math.max(...rows2.map((m) => m.level)) / 100;
    for (const id of list2) {
      shift(w, target2, id, { trust: -10 * weight2 - 3, affinity: -14 * weight2 - 3, tension: 12 * weight2 + 2 });
      if (rows2.some((m) => m.type === "diplomatic")) touch(w, id, target2).embassy = false;
      note(w, id, target2, "sanction");
    }
    emit(w, {
      kind: "sanction",
      how: "imposed",
      actor: list2[0],
      target: target2,
      ref: s.id,
      bearer: list2.includes(w.home) ? w.home : list2[0],
      impact: { business: -2 * weight2, approval: 0.3 }
    }, out);
    return s;
  }
  function lift(w, s, by = "", out) {
    if (!w.sanctions.includes(s)) return false;
    const gone = by ? [by] : s.senders;
    s.senders = s.senders.filter((id) => !gone.includes(id));
    if (!s.senders.length) w.sanctions = w.sanctions.filter((x) => x !== s);
    for (const id of gone) {
      shift(w, s.target, id, { trust: 4, affinity: 5, tension: -7 });
      note(w, id, s.target, "sanction:lifted");
    }
    emit(w, { kind: "sanction", how: "lifted", actor: gone[0], target: s.target, ref: s.id, impact: { business: 1 } }, out);
    return true;
  }
  function barrier(w, seller, buyer, good, index2) {
    const out = { log: 0, tariff: 0, ban: 0 };
    for (const [sender, target2] of [[seller, buyer], [buyer, seller]]) {
      let level = 0, partial = 0;
      const many = index2[sender + ">" + target2] ?? [];
      let multilateral = false;
      for (const s of many) {
        multilateral ||= s.senders.length > 2 || !!s.org;
        for (const m of s.measures) {
          const selling = sender === seller;
          if (broad.includes(m.type) && !(m.type === "import" && selling) && !(m.type === "export" && !selling)) {
            if (m.type !== "embargo") level = Math.max(level, m.level / 100);
            else if (m.good === good.id) out.ban = Math.max(out.ban, m.level / 100);
          }
          if (m.type === "arms" && good.id === "arms") out.ban = Math.max(out.ban, m.level / 100);
          if (m.type === "tech" && selling && good.source === "tech") out.ban = Math.max(out.ban, m.level / 100);
          if (m.type === "tariff" && !selling) out.tariff += m.level;
          if (m.type === "finance" || m.type === "freeze") partial = Math.max(partial, m.level / 100);
        }
      }
      const k = multilateral ? "multilateral" : "unilateral";
      if (level) out.log += tradeEffect.partial[k] + (tradeEffect.complete[k] - tradeEffect.partial[k]) * level * level;
      else if (partial) out.log += tradeEffect.partial[k] * (0.5 + partial);
    }
    return out;
  }
  function sanctionIndex(w) {
    const index2 = {};
    for (const s of w.sanctions) for (const id of s.senders) (index2[id + ">" + s.target] ??= []).push(s);
    return index2;
  }
  const sanctionsOn = (w, id) => w.sanctions.filter((s) => s.target === id);
  function financePressure(w, id) {
    let v = 0;
    for (const s of sanctionsOn(w, id)) {
      const tie = s.senders.reduce((n, x) => n + dependence(w, id, x), 0);
      for (const m of s.measures) if (["finance", "freeze", "invest"].includes(m.type))
        v += tie / 100 * m.level / 100 * (m.type === "finance" ? 6 : m.type === "freeze" ? 4 : 3);
    }
    return clamp(v, 0, 12);
  }
  function politicalEffect(w, id, hardship) {
    const rows2 = sanctionsOn(w, id);
    if (!rows2.length) return { rally: 0, hardship: 0, net: 0 };
    const c = w.countries[id];
    const age = w.month - Math.min(...rows2.map((s) => s.since));
    const senders = new Set(rows2.flatMap((s) => s.senders));
    const tie = clamp([...senders].reduce((n, x) => n + dependence(w, id, x), 0)) / 100;
    const threat = Math.max(...[...senders].map((x) => relation(w, id, x).threat)) / 100;
    const claim = (trait(c, "approval") + trait(c, "stability")) / 200;
    const rally = 2.2 * claim * (1 - tie) * (0.4 + threat) * Math.exp(-age / 9);
    const cost = 0.22 * Math.max(0, hardship);
    return { rally, hardship: cost, net: rally - cost };
  }
  function estimate(w, senders, target2, measures2, months = 12) {
    const plain = simulate(w, [], months);
    const change = simulate(w, [{ id: "trial", target: target2, senders, measures: measures2, since: w.month, until: null, reason: "", org: "" }], months);
    return [target2, ...senders].map((id) => {
      const a = plain[id], b = change[id];
      const lost = [...id === target2 ? senders : [target2]].reduce((n, x) => n + Math.max(0, (a.partners[x] ?? 0) - (b.partners[x] ?? 0)), 0);
      const found2 = Math.max(0, b.trade - (a.trade - lost));
      return {
        id,
        output: 100 * (b.output / a.output - 1),
        prices: 100 * (b.prices / a.prices - 1),
        trade: 100 * (b.trade / Math.max(1e-9, a.trade) - 1),
        exports: 100 * (b.exports / Math.max(1e-9, a.exports) - 1),
        shortage: Object.keys(b.shortage).map((good) => ({ good, value: 100 * (b.shortage[good] - a.shortage[good]) })).filter((x) => x.value > 1).sort((x, y) => y.value - x.value).slice(0, 5),
        replaced: lost > 1e-9 ? clamp(100 * found2 / lost) : 0
      };
    });
  }
  function advanceSanctions(w, automatic, hardship, out) {
    for (const s of [...w.sanctions]) {
      if (s.until != null && w.month >= s.until) {
        lift(w, s, "", out);
        continue;
      }
      for (const id of [...s.senders]) if (automatic(id) && w.month - s.since > 6) {
        const r = relation(w, id, s.target);
        const wish = (r.affinity + 10) / 40 - (r.tension - 25) / 30 + dependence(w, id, s.target) / 35 + hardship(id) / 12 - (s.org ? 0.6 : 0);
        if (wish > 1.4) lift(w, s, id, out);
      }
    }
  }
  const gravity = {
    distance: -1.14,
    contiguity: 0.52,
    colonial: 0.84,
    agreement: 0.28,
    currency: 0.98,
    home: 1.55,
    price: -5.03
  };
  const passes$1 = 4;
  const total = (row) => Object.values(row).reduce((n, v) => n + v, 0);
  function cleanInputs(goods, inputs) {
    const ids = new Set(goods.map((g2) => g2.id));
    const out = {};
    for (const g2 of goods) {
      const row = Object.fromEntries(Object.entries(inputs[g2.id] ?? {}).filter(([k, v]) => ids.has(k) && Number.isFinite(v) && v > 0).map(([k, v]) => [k, Math.min(0.9, v)]));
      const all = total(row);
      if (all > 0.9) for (const k of Object.keys(row)) row[k] *= 0.9 / all;
      if (Object.keys(row).length) out[g2.id] = row;
    }
    return out;
  }
  function requirements(goods, inputs, demand, rounds = 60) {
    const all = {};
    let layer = Object.fromEntries(goods.map((g2) => [g2.id, demand[g2.id] ?? 0]));
    for (let i = 0; i < rounds; i++) {
      const next = {};
      for (const g2 of goods) {
        const q = layer[g2.id] ?? 0;
        all[g2.id] = (all[g2.id] ?? 0) + q;
        if (q) for (const [k, a] of Object.entries(inputs[g2.id] ?? {})) next[k] = (next[k] ?? 0) + a * q;
      }
      layer = next;
      if (total(layer) < 1e-10) break;
    }
    return all;
  }
  const lands = /* @__PURE__ */ new WeakMap();
  function geography(w, ids, goods) {
    const sign2 = ids.map((id) => {
      const c = w.countries[id];
      return `${id},${c.profile.x},${c.profile.y},${c.neighbors.join("+")}`;
    }).join(";") + "|" + goods.map((g2) => g2.bulk + "," + g2.tradable).join(";");
    const cached = lands.get(w);
    if (cached?.sign === sign2) return cached.land;
    const n = ids.length, land = new Float32Array(n * n * goods.length);
    for (let b = 0; b < n; b++) for (let s = 0; s < n; s++) {
      if (b === s) continue;
      const x = w.countries[ids[b]], y = w.countries[ids[s]];
      const far = Math.log(distance(x, y) / 0.1), near = adjacent(x, y) ? gravity.contiguity : 0;
      for (let g2 = 0; g2 < goods.length; g2++)
        land[(g2 * n + b) * n + s] = Math.exp(gravity.distance * goods[g2].bulk * far + near) * goods[g2].tradable;
    }
    lands.set(w, { sign: sign2, land });
    return land;
  }
  function links$1(w, ids) {
    const n = ids.length, at = new Map(ids.map((id, i) => [id, i])), tie = new Float64Array(n * n);
    const deal = new Float64Array(n * n), money = new Uint8Array(n * n);
    const pair = (parties2, v, currency) => {
      for (const a of parties2) for (const b of parties2) {
        const i = at.get(a), j = at.get(b);
        if (i == null || j == null || i === j) continue;
        deal[i * n + j] = Math.max(deal[i * n + j], v);
        if (currency) money[i * n + j] = 1;
      }
    };
    const depth = (cs) => cs.includes("free") || cs.includes("customs") || cs.includes("union") ? gravity.agreement : cs.includes("tariff") || cs.includes("invest") ? gravity.agreement / 2 : 0;
    for (const t of w.treaties) if (t.stage === "force") pair(t.parties, depth(t.clauses), t.clauses.includes("currency"));
    for (const o of w.organizations) if (o.policies.length)
      pair(Object.keys(o.members).filter((id) => o.members[id].status === "full"), depth(o.policies), o.policies.includes("currency"));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j)
      tie[i * n + j] = deal[i * n + j] + (money[i * n + j] ? gravity.currency : 0) + 0.15 * (trait(w.countries[ids[i]], "infra") + trait(w.countries[ids[j]], "infra") - 100) / 100;
    for (const d of w.dependencies) {
      const i = at.get(d.lord), j = at.get(d.subject);
      if (i != null && j != null) {
        tie[i * n + j] += gravity.colonial;
        tie[j * n + i] += gravity.colonial;
      }
    }
    for (const [k, r] of Object.entries(w.relations)) {
      const [a, b] = k.split(">"), i = at.get(a), j = at.get(b);
      if (i == null || j == null) continue;
      const v = 0.2 * (r.trust - 45) / 50 - (r.severed || !r.recognized ? 0.4 : 0) - (r.manual === "war" ? 2.5 : 0);
      tie[i * n + j] += v / 2;
      tie[j * n + i] += v / 2;
    }
    return tie;
  }
  function board(w, extra = []) {
    const ids = Object.keys(w.countries), goods = w.goods, n = ids.length, m = goods.length;
    const at = new Map(ids.map((id, i) => [id, i])), gi = new Map(goods.map((g2, i) => [g2.id, i]));
    const shares2 = goods.reduce((v, g2) => v + Math.max(0, g2.final), 0) || 1;
    const make = () => new Float64Array(n * m);
    const b = {
      ids,
      goods,
      n,
      m,
      gdp: Float64Array.from(ids, (id) => w.countries[id].profile.gdp / 12),
      growth: new Float64Array(n),
      cap: make(),
      stock: make(),
      price: make(),
      orders: make(),
      buy: make(),
      reserve: make(),
      made: make(),
      tariff: Float64Array.from(ids, (id) => w.countries[id].tariff / 100),
      currency: Float64Array.from(ids, (id) => Math.sqrt(trait(w.countries[id], "currency") / 100)),
      level: Float64Array.from(ids, (id) => w.market.level[id] ?? 1),
      exchange: new Float64Array(n),
      final: Float64Array.from(goods, (g2) => Math.max(0, g2.final) / shares2),
      io: goods.map((g2) => Object.entries(w.inputs[g2.id] ?? {}).flatMap(([k, a]) => gi.has(k) ? [[gi.get(k), a]] : [])),
      land: geography(w, ids, goods),
      tie: links$1(w, ids),
      limits: /* @__PURE__ */ new Map(),
      contracts: [],
      pair: new Float64Array(n * n),
      flows: new Float64Array(n * n * m),
      reports: []
    };
    ids.forEach((id, i) => goods.forEach((g2, k) => {
      const c = w.market.cells[id]?.[g2.id], x = i * m + k;
      b.cap[x] = c?.cap ?? 0;
      b.stock[x] = c?.stock ?? 0;
      b.price[x] = c?.price ?? 1;
      b.orders[x] = c?.orders ?? 0;
      b.buy[x] = w.market.reports[id]?.[g2.id]?.buy ?? 1;
      b.reserve[x] = w.countries[id].reserve[g2.id] ?? 0;
    }));
    const index2 = sanctionIndex(extra.length ? { ...w, sanctions: [...w.sanctions, ...extra] } : w);
    for (const k of Object.keys(index2)) {
      const [p, q] = k.split(">"), i = at.get(p), j = at.get(q);
      if (i == null || j == null) continue;
      for (const [s, t] of [[i, j], [j, i]]) if (!b.limits.has(t * n + s))
        b.limits.set(t * n + s, goods.map((g2) => barrier(w, ids[s], ids[t], g2, index2)));
    }
    const contract = (from, to, good, share2) => {
      const f = at.get(from), t = at.get(to), g2 = gi.get(good);
      if (f != null && t != null && g2 != null) b.contracts.push({ from: f, to: t, good: g2, share: share2 / 100 });
    };
    for (const t of w.treaties) if (t.stage === "force" && t.supply) contract(t.supply.from, t.supply.to, t.supply.good, t.supply.share);
    for (const d of w.dependencies) if (d.supply) contract(d.subject, d.lord, d.supply.good, d.supply.share);
    return b;
  }
  function month(b, invest = 1) {
    const { n, m, goods, io } = b;
    for (let i = 0; i < n; i++) b.exchange[i] = b.currency[i] * b.level[i];
    const size = n * m, planned = new Float64Array(size), need = new Float64Array(size);
    const hold = new Float64Array(size), want = new Float64Array(size), left = new Float64Array(size), offer = new Float64Array(size);
    const imports = new Float64Array(size), exports2 = new Float64Array(size), own = new Float64Array(size), paid = new Float64Array(size);
    const asked = new Float64Array(size);
    for (let x = 0; x < size; x++) {
      const storable = goods[x % m].storable;
      const gap = storable ? (b.orders[x] * 2.2 - b.stock[x]) / 4 : 0;
      planned[x] = clamp(b.orders[x] * 1.03 + gap, 0, b.cap[x]);
    }
    for (let i = 0; i < n; i++) for (let g2 = 0; g2 < m; g2++) {
      const x = i * m + g2;
      need[x] += b.final[g2] * b.gdp[i] * Math.pow(clamp(b.buy[x], 0.2, 8), -goods[g2].elasticity);
      for (const [k, a] of io[g2]) need[i * m + k] += planned[x] * a;
    }
    for (let x = 0; x < size; x++) {
      hold[x] = goods[x % m].storable ? b.reserve[x] * need[x] : 0;
      want[x] = need[x] + 0.2 * Math.max(0, hold[x] - b.stock[x]);
      offer[x] = left[x] = Math.max(0, b.stock[x] - hold[x]);
    }
    b.flows.fill(0);
    b.pair.fill(0);
    const send = (s, t, g2, q) => {
      const from = s * m + g2, to = t * m + g2;
      left[from] -= q;
      want[to] -= q;
      const limit = b.limits.get(t * n + s)?.[g2];
      const p = b.price[from] * b.exchange[s];
      if (s === t) {
        own[to] += q;
        paid[to] += q * b.price[from];
      } else {
        imports[to] += q;
        exports2[from] += q;
        paid[to] += q * p / b.exchange[t] * (1 + b.tariff[t] + (limit?.tariff ?? 0) / 100);
        b.pair[t * n + s] += q;
        b.flows[(g2 * n + t) * n + s] += q;
      }
    };
    for (const c of b.contracts) {
      const limit = b.limits.get(c.to * n + c.from)?.[c.good];
      const q = Math.min(left[c.from * m + c.good], c.share * need[c.to * m + c.good]) * (1 - (limit?.ban ?? 0));
      if (q > 0) {
        send(c.from, c.to, c.good, q);
        asked[c.from * m + c.good] += q;
      }
    }
    const pull = new Float64Array(n * n), base = new Float64Array(n), ask = new Float64Array(n);
    const reach2 = b.tie.map(Math.exp);
    const power2 = b.exchange.map((v) => Math.pow(v, -gravity.price / 2));
    const cut = n > 40 ? 4e-3 : 0;
    for (let g2 = 0; g2 < m; g2++) {
      const plain = b.tariff.map((v) => Math.pow(1 + v, gravity.price));
      for (let s = 0; s < n; s++) base[s] = b.cap[s * m + g2] * Math.pow(Math.max(0.05, b.price[s * m + g2] * b.exchange[s]), gravity.price / 2);
      for (let t = 0; t < n; t++) {
        let best = 0;
        for (let s = 0; s < n; s++) {
          let v = 0;
          if (left[s * m + g2] > 0) {
            if (s === t) v = b.cap[s * m + g2] * Math.pow(Math.max(0.05, b.price[s * m + g2]), gravity.price / 2) * Math.exp(gravity.home);
            else {
              const limit = b.limits.get(t * n + s)?.[g2];
              v = base[s] * b.land[(g2 * n + t) * n + s] * reach2[t * n + s];
              v *= power2[t];
              if (!limit) v *= plain[t];
              else v *= Math.pow(1 + b.tariff[t] + limit.tariff / 100, gravity.price) * Math.exp(limit.log) * (1 - limit.ban);
            }
          }
          pull[t * n + s] = v;
          if (v > best) best = v;
        }
        if (cut) {
          for (let s = 0; s < n; s++) if (pull[t * n + s] < best * cut) pull[t * n + s] = 0;
        }
      }
      for (let round2 = 0; round2 < passes$1; round2++) {
        ask.fill(0);
        const sums = new Float64Array(n);
        for (let t = 0; t < n; t++) {
          if (want[t * m + g2] <= 1e-12) continue;
          let v = 0;
          for (let s = 0; s < n; s++) if (left[s * m + g2] > 1e-12) v += pull[t * n + s];
          sums[t] = v;
          if (v > 0) {
            for (let s = 0; s < n; s++) if (left[s * m + g2] > 1e-12) ask[s] += want[t * m + g2] * pull[t * n + s] / v;
          }
        }
        if (!round2) for (let s = 0; s < n; s++) asked[s * m + g2] += ask[s];
        const ration = Float64Array.from(ask, (q, s) => q > 0 ? Math.min(1, left[s * m + g2] / q) : 0);
        const open2 = Uint8Array.from(ask, (_, s) => Number(left[s * m + g2] > 1e-12));
        for (let t = 0; t < n; t++) {
          const wish = want[t * m + g2];
          if (!sums[t] || wish <= 1e-12) continue;
          for (let s = 0; s < n; s++) if (open2[s] && pull[t * n + s]) {
            const q = Math.min(left[s * m + g2], wish * pull[t * n + s] / sums[t] * ration[s]);
            if (q > 1e-12) send(s, t, g2, q);
          }
        }
      }
    }
    b.reports = [];
    const fill = new Float64Array(size), used = new Float64Array(size), rest = new Float64Array(size);
    for (let x = 0; x < size; x++) {
      const got = own[x] + imports[x];
      used[x] = Math.min(need[x], got + Math.max(0, b.stock[x] - own[x] - exports2[x]));
      fill[x] = need[x] > 1e-12 ? used[x] / need[x] : 1;
      rest[x] = Math.max(0, b.stock[x] + imports[x] - exports2[x] - used[x]);
      if (got > 1e-12) b.buy[x] = paid[x] / got;
    }
    for (let i = 0; i < n; i++) for (let g2 = 0; g2 < m; g2++) {
      const x = i * m + g2;
      let run2 = 1, cost = 1;
      for (const [k, a] of io[g2]) {
        run2 = Math.min(run2, 1 - goods[k].specific * (1 - fill[i * m + k]));
        cost += a * (b.buy[i * m + k] - 1);
      }
      const made = planned[x] * run2, loss = rest[x] * goods[g2].loss;
      const end = rest[x] - loss + made;
      const short = offer[x] > 1e-12 ? clamp(asked[x] / offer[x] - 1, 0, 1.5) : asked[x] > 1e-12 ? 1.5 : 0;
      const unmet = 1 - fill[x];
      b.price[x] = clamp(b.price[x] + (cost * (1 + 0.8 * short + unmet) - b.price[x]) * 0.3, 0.3, 8);
      if (!(own[x] + imports[x] > 1e-12)) b.buy[x] = clamp(b.buy[x] + (1 + 2 * unmet - b.buy[x]) * 0.3, 0.3, 8);
      b.orders[x] += (Math.max(asked[x], 0) - b.orders[x]) * 0.5;
      const slow = goods[g2].source === "resources" ? 0.35 : 1;
      if (b.cap[x] > 0) b.cap[x] *= 1 + clamp((b.orders[x] / b.cap[x] - 0.9) * 0.05, -6e-3, 0.012) * slow * invest + b.growth[i];
      b.made[x] = made;
      b.reports.push({ start: b.stock[x], made, imports: imports[x], used: used[x], exports: exports2[x], loss, end, need: need[x], unmet: need[x] - used[x], planned: planned[x], buy: b.buy[x] });
      b.stock[x] = end;
    }
    rebalance$1(b);
  }
  function rebalance$1(b, rate2 = 0.12) {
    let mean = 0, size = 0;
    for (let i = 0; i < b.n; i++) {
      let net = 0;
      for (let g2 = 0; g2 < b.m; g2++) {
        const r = b.reports[i * b.m + g2];
        net += r.exports - r.imports;
      }
      b.level[i] = clamp(b.level[i] * Math.exp(rate2 * clamp(net / b.gdp[i], -0.5, 0.5)), 0.2, 5);
      mean += Math.log(b.level[i]) * b.gdp[i];
      size += b.gdp[i];
    }
    for (let i = 0; i < b.n; i++) b.level[i] *= Math.exp(-mean / size);
  }
  const added = (b, g2) => 1 - b.io[g2].reduce((n, [, a]) => n + a, 0);
  function summary(b, i) {
    let output = 0, prices = 0, exports2 = 0, imports = 0;
    for (let g2 = 0; g2 < b.m; g2++) {
      const x = i * b.m + g2;
      output += added(b, g2) * b.made[x];
      prices += b.final[g2] * b.buy[x];
      exports2 += b.reports[x].exports;
      imports += b.reports[x].imports;
    }
    return { output, prices, exports: exports2, imports };
  }
  function store(w, b) {
    const cells = {}, reports = {}, flows = {};
    const top = b.n > 60 ? 4 : b.n > 24 ? 8 : b.n;
    const tidy = (v) => v < 1e-9 ? 0 : v;
    b.ids.forEach((id, i) => {
      cells[id] = {};
      reports[id] = {};
      flows[id] = {};
      b.goods.forEach((g2, k) => {
        const x = i * b.m + k;
        cells[id][g2.id] = { cap: b.cap[x], stock: tidy(b.stock[x]), price: b.price[x], orders: tidy(b.orders[x]) };
        reports[id][g2.id] = b.reports[x];
        const row = [], at = (k * b.n + i) * b.n;
        for (let s = 0; s < b.n; s++) if (b.flows[at + s] > 1e-9) row.push([s, b.flows[at + s]]);
        row.sort((p, q) => q[1] - p[1]);
        if (row.length > top) row.length = top;
        if (row.length) flows[id][g2.id] = row.map(([s, q]) => [b.ids[s], q]);
      });
    });
    w.market = { ...w.market, cells, reports, flows, level: Object.fromEntries(b.ids.map((id, i) => [id, b.level[i]])) };
  }
  function openMarket(w, months = Object.keys(w.countries).length > 60 ? 30 : 60) {
    w.inputs = cleanInputs(w.goods, w.inputs);
    const list2 = Object.values(w.countries), shares2 = w.goods.reduce((v, g2) => v + Math.max(0, g2.final), 0) || 1;
    const world = list2.reduce((v, c) => v + c.profile.gdp / 12, 0);
    const gross = requirements(w.goods, w.inputs, Object.fromEntries(w.goods.map((g2) => [g2.id, g2.final / shares2 * world])));
    const cells = Object.fromEntries(list2.map((c) => [c.id, {}]));
    const ratio = (c, k) => clamp((trait(c, k) + 1) / (k === "manuf" ? 14 : 7.9), 0.15, 5);
    for (const g2 of w.goods) {
      const weight2 = list2.map((c) => c.profile.gdp * (c.capacity[g2.id] ?? 1) * (g2.source === "agri" ? Math.pow(ratio(c, "agri"), 0.8) : g2.source === "resources" ? Math.exp((trait(c, "resources") - 50) / 22) * Math.pow(c.profile.gdp, -0.25) : g2.source === "manuf" ? Math.pow(ratio(c, "manuf"), 0.7) : g2.source === "tech" ? Math.pow(ratio(c, "manuf"), 0.5) * Math.exp((trait(c, "percapita") - 50) / 35) : 1));
      const all = weight2.reduce((n, v) => n + v, 0) || 1;
      list2.forEach((c, i) => {
        const q = gross[g2.id] * weight2[i] / all;
        cells[c.id][g2.id] = { cap: q * 1.12, stock: q * (g2.storable ? 2.2 : 1.05), price: 1, orders: q };
      });
    }
    w.market = { cells, reports: {}, flows: {}, base: {}, level: {} };
    const b = board(w);
    const base = b.ids.map(() => ({ output: 0, prices: 0, gdp: 0, exports: 0, imports: 0 }));
    const tail = Math.min(6, months);
    for (let t = 0; t < months; t++) {
      month(b, t < months - 12 ? 8 : 1);
      if (t >= months - tail) b.ids.forEach((_, i) => {
        const s = summary(b, i);
        for (const k of ["output", "prices", "exports", "imports"]) base[i][k] += s[k] / tail;
      });
    }
    store(w, b);
    b.ids.forEach((id, i) => {
      w.market.base[id] = { ...base[i], gdp: w.countries[id].profile.gdp };
    });
  }
  function setSize(w, id, gdp) {
    const c = w.countries[id], ratio = gdp / c.profile.gdp;
    if (!(ratio > 0) || !Number.isFinite(ratio)) return;
    for (const cell of Object.values(w.market.cells[id] ?? {})) cell.cap *= ratio;
    c.profile.gdp = gdp;
  }
  function advanceTrade(w, growth = 0.02 / 12) {
    for (const id of Object.keys(w.countries)) if (!w.market.cells[id]) {
      addCells(w, id);
    }
    for (const c of Object.values(w.countries)) if (c.id !== w.home) c.profile.gdp *= 1 + growth;
    const b = board(w);
    b.ids.forEach((id, i) => {
      if (id !== w.home) b.growth[i] = growth;
    });
    month(b);
    store(w, b);
    b.ids.forEach((id, i) => {
      const s = summary(b, i), p = w.market.base[id], scale2 = w.countries[id].profile.gdp / p.gdp;
      p.output += (s.output / scale2 - p.output) * 0.01;
      p.prices += (s.prices - p.prices) * 0.01;
      p.exports += (s.exports / scale2 - p.exports) * 0.01;
      p.imports += (s.imports / scale2 - p.imports) * 0.01;
    });
  }
  function addCells(w, id) {
    const c = w.countries[id], old = Object.keys(w.market.cells).filter((k) => w.countries[k]);
    const size = old.reduce((n, k) => n + w.countries[k].profile.gdp, 0) || 1;
    const scale2 = c.profile.gdp / size;
    w.market.cells[id] = Object.fromEntries(w.goods.map((g2) => {
      const sum22 = (k) => old.reduce((n, o) => n + w.market.cells[o][g2.id][k], 0);
      return [g2.id, { cap: sum22("cap") * scale2 * (c.capacity[g2.id] ?? 1), stock: sum22("stock") * scale2, price: 1, orders: sum22("orders") * scale2 }];
    }));
    const base = old.map((k) => w.market.base[k]).filter(Boolean);
    const sum2 = (k) => base.reduce((n, v) => n + v[k], 0) * scale2;
    w.market.base[id] = { output: sum2("output") || c.profile.gdp / 12, prices: base.reduce((n, v) => n + v.prices, 0) / (base.length || 1) || 1, gdp: c.profile.gdp, exports: sum2("exports"), imports: sum2("imports") };
  }
  function simulate(w, extra, months) {
    const b = board(w, extra), out = {};
    const tail = Math.min(3, months);
    for (const id of b.ids) out[id] = { output: 0, exports: 0, prices: 0, trade: 0, partners: {}, shortage: {} };
    for (let t = 0; t < months; t++) {
      month(b);
      if (t < months - tail) continue;
      b.ids.forEach((id, i) => {
        const s = summary(b, i), o = out[id];
        o.output += s.output / tail;
        o.exports += s.exports / tail;
        o.prices += s.prices / tail;
        o.trade += (s.imports + s.exports) / tail;
        for (let j = 0; j < b.n; j++) {
          const q = (b.pair[i * b.n + j] + b.pair[j * b.n + i]) / tail;
          if (q) o.partners[b.ids[j]] = (o.partners[b.ids[j]] ?? 0) + q;
        }
        b.goods.forEach((g2, k) => {
          const r = b.reports[i * b.m + k];
          o.shortage[g2.id] = (o.shortage[g2.id] ?? 0) + (r.need > 1e-12 ? r.unmet / r.need / tail : 0);
        });
      });
    }
    return out;
  }
  const totals$1 = /* @__PURE__ */ new WeakMap();
  function trades(w) {
    const flows = w.market.flows;
    let t = totals$1.get(flows);
    if (t) return t;
    t = { pair: /* @__PURE__ */ new Map(), sum: /* @__PURE__ */ new Map() };
    const add = (a, b, q) => {
      t.pair.set(a + ">" + b, (t.pair.get(a + ">" + b) ?? 0) + q);
      t.sum.set(a, (t.sum.get(a) ?? 0) + q);
    };
    for (const [to, goods] of Object.entries(flows)) for (const rows2 of Object.values(goods))
      for (const [from, q] of rows2) {
        add(to, from, q);
        add(from, to, q);
      }
    totals$1.set(flows, t);
    return t;
  }
  function dependence(w, a, b) {
    const t = trades(w), all = t.sum.get(a) ?? 0;
    if (!all || !w.countries[a]) return 0;
    return 100 * (t.pair.get(a + ">" + b) ?? 0) / all * Math.min(1, all / (0.25 * w.countries[a].profile.gdp / 12));
  }
  function partners(w, id) {
    const rows2 = {};
    const at = (k) => rows2[k] ??= { imports: 0, exports: 0 };
    for (const list2 of Object.values(w.market.flows[id] ?? {})) for (const [k, q] of list2) at(k).imports += q;
    for (const [to, goods] of Object.entries(w.market.flows)) if (to !== id) {
      for (const list2 of Object.values(goods)) for (const [k, q] of list2) if (k === id) at(to).exports += q;
    }
    return Object.entries(rows2).map(([k, v]) => ({ id: k, ...v, total: v.imports + v.exports })).sort((a, b) => b.total - a.total);
  }
  function complement(w, a, b) {
    const x = w.market.cells[a], y = w.market.cells[b];
    if (!x || !y) return 0;
    const one = (row) => {
      const s = w.goods.map((g2) => g2.source === "services" ? 0 : row[g2.id]?.cap ?? 0), all = s.reduce((n, v) => n + v, 0) || 1;
      return s.map((v) => v / all);
    };
    const p = one(x), q = one(y);
    return clamp(p.reduce((n, v, i) => n + Math.abs(v - q[i]), 0) / 2, 0, 1);
  }
  function conditions(w, id) {
    const base = w.market.base[id], rows2 = w.market.reports[id];
    if (!base || !rows2) return { output: 0, prices: 0, hardship: 0, exports: 0, imports: 0 };
    const shares2 = w.goods.reduce((v, g2) => v + Math.max(0, g2.final), 0) || 1;
    let output = 0, prices = 0, exports2 = 0, imports = 0, lack = 0;
    for (const g2 of w.goods) {
      const r = rows2[g2.id];
      if (!r) continue;
      output += (1 - total(w.inputs[g2.id] ?? {})) * r.made;
      prices += Math.max(0, g2.final) / shares2 * r.buy;
      exports2 += r.exports;
      imports += r.imports;
      if (g2.essential && r.need > 1e-12) lack = Math.max(lack, 100 * r.unmet / r.need);
    }
    const scale2 = w.countries[id].profile.gdp / base.gdp;
    const gap = (v, ref2) => ref2 > 1e-12 && v > 0 ? 100 * Math.log(v / ref2) : 0;
    const o = clamp(gap(output, base.output * scale2), -60, 30), p = clamp(gap(prices, base.prices), -40, 80);
    return {
      output: o,
      prices: p,
      exports: gap(exports2, base.exports * scale2),
      imports: gap(imports, base.imports * scale2),
      // Lost exports hurt employers even when total output holds.
      hardship: Math.max(0, -o) * 0.8 + Math.max(0, -gap(exports2, base.exports * scale2) - 5) * 0.06 + Math.max(0, p) * 0.7 + lack * 0.25
    };
  }
  function supplyRisk(w, id, good) {
    const r = w.market.reports[id]?.[good], g2 = w.goods.find((x) => x.id === good);
    if (!r || !g2) return null;
    const rows2 = w.market.flows[id]?.[good] ?? [], all = rows2.reduce((n, [, q]) => n + q, 0);
    const reliance = r.need > 1e-12 ? clamp(100 * r.imports / (r.imports + Math.max(0, r.made - r.exports) + 1e-12)) : 0;
    const concentration = all ? rows2.reduce((n, [, q]) => n + (q / all) ** 2, 0) : 0;
    const top = rows2[0]?.[0] ?? "";
    const spare = Object.keys(w.countries).filter((k) => k !== id && k !== top && !rows2.some(([x]) => x === k) && (w.market.reports[k]?.[good]?.exports ?? 0) > 0.02 * r.need).length;
    const months = r.need > 1e-12 ? r.end / r.need : 0;
    const users = w.goods.filter((x) => (w.inputs[x.id]?.[good] ?? 0) > 0).map((x) => x.id);
    return {
      good,
      need: r.need,
      self: r.need > 1e-12 ? 100 * r.made / r.need : 100,
      reliance,
      concentration,
      top,
      topShare: all ? 100 * (rows2[0]?.[1] ?? 0) / all : 0,
      suppliers: rows2.length,
      spare,
      months,
      users,
      unmet: r.need > 1e-12 ? 100 * r.unmet / r.need : 0,
      risk: clamp(reliance * (0.35 + 0.65 * concentration) * (0.5 + g2.specific / 2) * (months > 3 ? 0.7 : 1) * (spare > 3 ? 0.8 : 1))
    };
  }
  const treatyKinds = {
    nonaggression: { clauses: ["nonaggression"], term: 120 },
    defense: { clauses: ["defense", "nonaggression"], term: 240 },
    alliance: { clauses: ["defense", "offense", "nonaggression", "transit"], term: 240 },
    trade: { clauses: ["tariff"], term: 120 },
    fta: { clauses: ["tariff", "free"], term: 0 },
    customs: { clauses: ["tariff", "free", "customs"], term: 0 },
    economic: { clauses: ["tariff", "free", "customs", "union", "invest"], term: 0 },
    monetary: { clauses: ["currency", "invest"], term: 0 },
    investment: { clauses: ["invest"], term: 180 },
    resource: { clauses: ["supply"], term: 60 },
    base: { clauses: ["base"], term: 120 },
    transit: { clauses: ["transit"], term: 60 },
    tech: { clauses: ["tech"], term: 60 },
    border: { clauses: ["border", "nonaggression"], term: 0 },
    peace: { clauses: ["peace", "nonaggression"], term: 0 },
    custom: { clauses: [], term: 60 }
  };
  const treatyKindIds = Object.keys(treatyKinds);
  const security = ["defense", "offense", "base", "transit"];
  const sovereign = ["union", "currency", "offense"];
  const active = (t) => t.stage === "force";
  const pending = (t) => ["negotiating", "agreed", "ratifying"].includes(t.stage);
  function inForce(w, a, b) {
    return w.treaties.filter((t) => t.stage === "force" && t.parties.includes(a) && t.parties.includes(b));
  }
  function ruleFor(w, id, clauses) {
    const c = w.countries[id];
    if (c.ratify) return c.ratify;
    const d = trait(c, "democracy");
    if (d < 30) return ["head"];
    const deep = clauses.some((x) => sovereign.includes(x));
    if (d < 45) return deep ? ["legislature", "head"] : ["executive"];
    return deep ? ["super", "head"] : ["legislature"];
  }
  function treatyError(w, parties2, clauses) {
    const ids = [...new Set(parties2)];
    if (ids.length < 2 || ids.length !== parties2.length || ids.some((p) => !w.countries[p])) return "parties";
    if (!clauses.length) return "clauses";
    for (const id of ids) {
      const lord = lordOf(w, id);
      if (lord && !ids.includes(lord) && right(w, id, "treaty") < 40) return "rights";
    }
    if (!clauses.includes("peace")) {
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++)
        if (!tied(w, ids[i], ids[j])) return "closed";
    }
    return "";
  }
  function propose(w, proposer, parties2, kind, input = {}, out) {
    const preset2 = treatyKinds[kind] ?? treatyKinds.custom;
    const clauses = clauseIds.filter((c) => (input.clauses?.length ? input.clauses : preset2.clauses).includes(c));
    let reason = treatyError(w, parties2, clauses);
    if (!reason && !parties2.includes(proposer)) reason = "parties";
    if (!reason && clauses.includes("supply")) {
      const s = input.supply;
      if (!s || !parties2.includes(s.from) || !parties2.includes(s.to) || s.from === s.to || !w.goods.some((g2) => g2.id === s.good)) reason = "supply";
    }
    if (reason) return { ok: false, reason };
    const t = {
      id: nextId(w, "t"),
      kind: treatyKinds[kind] ? kind : "custom",
      name: input.name?.trim().slice(0, 80) ?? "",
      proposer,
      parties: [...parties2],
      clauses,
      supply: clauses.includes("supply") ? { ...input.supply, share: clamp(input.supply.share, 1, 60) } : null,
      term: Math.round(clamp(input.term ?? preset2.term, 0, 1200)),
      renewable: input.renewable !== false,
      stage: "negotiating",
      rounds: 0,
      opened: w.month,
      signed: { [proposer]: true },
      ratified: {},
      since: null,
      until: null,
      origin: {},
      breach: null,
      history: [{ month: w.month, kind: "proposed", by: proposer }]
    };
    w.treaties.push(t);
    emit(w, { kind: "treaty", how: "proposed", actor: proposer, target: parties2.find((p) => p !== proposer), ref: t.id }, out);
    return { ok: true, treaty: t };
  }
  const record = (w, t, kind, by, detail) => {
    t.history.push({ month: w.month, kind, by, ...detail ? { detail } : {} });
    if (t.history.length > 60) t.history.splice(1, 1);
  };
  function appraise(w, t, id) {
    const me = w.countries[id], others = t.parties.filter((p) => p !== id);
    const mean = (f) => others.reduce((n, p) => n + f(p), 0) / Math.max(1, others.length);
    const trust = mean((p) => (relation(w, id, p).trust - 45) / 25);
    const threat = mean((p) => (relation(w, id, p).threat - 35) / 30);
    const tension = mean((p) => relation(w, id, p).tension / 45);
    const credit = mean((p) => (relation(w, id, p).credit - 50) / 25);
    const strength = mean((p) => might(w.countries[p]) / (might(me) + might(w.countries[p])));
    const trade = mean((p) => dependence(w, id, p) / 30);
    const fit2 = mean((p) => complement(w, id, p));
    const close = mean((p) => (closeness(me, w.countries[p]) - 55) / 30);
    let danger = 0;
    for (const k of Object.keys(w.relations)) {
      const [a, x] = k.split(">");
      if (a !== id || others.includes(x)) continue;
      const both = mean((p) => w.relations[p + ">" + x]?.threat ?? 25);
      danger = Math.max(danger, (Math.min(w.relations[k].threat, both) - 30) / 25);
    }
    const values = {
      nonaggression: 0.5 + 0.4 * threat + 0.3 * credit,
      defense: -0.9 + 1.1 * danger + 1.5 * strength + 0.7 * trust + 0.4 * credit,
      offense: -1.7 + 0.9 * danger + 0.8 * trust + 0.5 * close,
      tariff: 0.3 + 0.5 * trade + 0.6 * fit2,
      free: -0.2 + 0.5 * trade + 0.7 * fit2 - 0.4 * Math.max(0, strength - 0.75),
      customs: -0.5 + 0.4 * trade + 0.5 * close,
      union: -0.9 + 0.5 * trade + 0.8 * close + 0.4 * trust,
      currency: -1.2 + 0.6 * trade + 0.8 * close + 0.5 * trust,
      invest: 0.3 + 0.3 * trade + 0.3 * credit,
      supply: !t.supply ? 0 : t.supply.to === id ? 0.9 : t.supply.from === id ? 0.2 + 0.3 * trade - t.supply.share / 60 : 0,
      base: -1.4 + 0.7 * danger + 0.8 * trust + 0.6 * strength,
      transit: -0.7 + 0.8 * trust - 0.4 * threat,
      tech: 0.2 + 0.4 * trust + 0.4 * strength,
      border: 0.3 + 0.3 * trust + 0.4 * threat,
      peace: 0.4 + 0.5 * threat + 0.3 * tension
    };
    const parts = t.clauses.map((c) => ({ key: c, value: values[c] }));
    if (!t.parties.includes(lordOf(w, id)) && lordOf(w, id)) parts.push({ key: "overlord", value: -0.6 });
    parts.push({ key: "trust", value: 0.5 * trust });
    parts.push({ key: "tension", value: t.clauses.includes("peace") ? 0 : -0.7 * Math.max(0, tension - 0.5) });
    parts.push({ key: "length", value: t.term === 0 || t.term > 180 ? -0.15 : 0.05 });
    return { value: parts.reduce((n, p) => n + p.value, 0), parts };
  }
  function domesticSupport(w, t, id) {
    const c = w.countries[id], v = appraise(w, t, id).value;
    const government2 = trait(c, "legislature");
    const other = clamp(100 * logistic$1(v - 0.7 + (trait(c, "approval") - 50) / 40));
    const loyal = clamp(100 * logistic$1(2 + v * 0.5 + (trait(c, "stability") - 50) / 35));
    return {
      legislature: (government2 * loyal + (100 - government2) * other) / 100,
      people: clamp(100 * logistic$1(v * 0.6 + (trait(c, "approval") - 48) / 30))
    };
  }
  const passes = (percent2, step2) => percent2 >= requiredSeats(100, step2 === "super" ? 2 / 3 : 1 / 2);
  function amend(w, t, by, change, out) {
    if (t.stage !== "negotiating" || !t.parties.includes(by)) return false;
    if (change.clauses) {
      const next = clauseIds.filter((c) => change.clauses.includes(c) && (c !== "supply" || (change.supply ?? t.supply)));
      if (!next.length) return false;
      t.clauses = next;
      if (!next.includes("supply")) t.supply = null;
    }
    if (change.supply && t.clauses.includes("supply")) t.supply = { ...change.supply };
    if (change.term != null) t.term = Math.round(clamp(change.term, 0, 1200));
    if (change.name != null) t.name = change.name.trim().slice(0, 80);
    if (change.renewable != null) t.renewable = change.renewable;
    t.signed = { [by]: true };
    record(w, t, "amended", by);
    emit(w, { kind: "treaty", how: "amended", actor: by, target: t.parties.find((p) => p !== by), ref: t.id }, out);
    return true;
  }
  function agree(t, by) {
    if (t.stage !== "negotiating" || !t.parties.includes(by)) return false;
    t.signed[by] = true;
    return true;
  }
  function reject(w, t, by, how = "rejected", out) {
    if (!pending(t)) return false;
    const failed = t.stage === "ratifying";
    t.stage = "rejected";
    record(w, t, how, by);
    for (const p of t.parties) if (p !== by) shift(w, p, by, { trust: failed ? -6 : -2, credit: failed ? -4 : 0 });
    emit(w, {
      kind: "treaty",
      how: failed ? "unratified" : "rejected",
      actor: by,
      target: t.parties.find((p) => p !== by),
      ref: t.id,
      impact: failed ? { approval: -1.2, opposition: 0.8 } : void 0
    }, out);
    return true;
  }
  function sign(w, t, by, out) {
    if (t.stage !== "agreed" || !t.parties.includes(by) || t.signed[by]) return false;
    t.signed[by] = true;
    record(w, t, "signed", by);
    if (t.parties.every((p) => t.signed[p])) {
      t.stage = "ratifying";
      for (const p of t.parties) {
        t.ratified[p] = { steps: ruleFor(w, p, t.clauses), done: [], result: "" };
        t.origin[p] = { democracy: trait(w.countries[p], "democracy"), might: might(w.countries[p]) };
      }
      emit(w, { kind: "treaty", how: "signed", actor: by, target: t.parties.find((p) => p !== by), ref: t.id }, out);
    }
    return true;
  }
  const nextStep = (t, id) => {
    const r = t.ratified[id];
    return t.stage === "ratifying" && r && !r.result ? r.steps[r.done.length] : void 0;
  };
  function ratify(w, t, id, step2, pass, out) {
    if (nextStep(t, id) !== step2) return false;
    const r = t.ratified[id];
    record(w, t, pass ? "ratified" : "unratified", id, step2);
    if (!pass) {
      r.result = "fail";
      if (t.parties.length > 2 && id !== t.proposer) {
        t.parties = t.parties.filter((p) => p !== id);
        shift(w, t.proposer, id, { trust: -4, credit: -3 });
        emit(w, { kind: "treaty", how: "left", actor: id, target: t.proposer, ref: t.id, impact: { approval: -0.6, opposition: 0.5 } }, out);
      } else return reject(w, t, id, "unratified", out);
    } else {
      r.done.push(step2);
      if (r.done.length === r.steps.length) r.result = "pass";
    }
    if (t.parties.every((p) => t.ratified[p]?.result === "pass")) enact(w, t, out);
    return true;
  }
  function enforceTreaties(w, out) {
    for (const t of w.treaties) if (t.stage === "ratifying" && t.parties.every((p) => t.ratified[p]?.result === "pass")) enact(w, t, out);
  }
  function enact(w, t, out) {
    t.stage = "force";
    t.since = w.month;
    t.until = t.term ? w.month + t.term : null;
    record(w, t, "force", t.proposer);
    const military = t.clauses.some((c) => security.includes(c));
    for (const a of t.parties) for (const b of t.parties) if (a !== b) {
      shift(w, a, b, { trust: 6, affinity: 5, tension: t.clauses.includes("peace") ? -40 : -5 });
      if (t.clauses.includes("peace")) {
        const r = relation(w, a, b);
        if (r.manual === "war" || r.manual === "hostile") r.manual = "neutral";
        r.severed = false;
        r.recognized = true;
      }
      if (t.parties.indexOf(a) < t.parties.indexOf(b)) note(w, a, b, "treaty:" + t.kind);
    }
    emit(w, {
      kind: "treaty",
      how: "force",
      actor: t.proposer,
      target: t.parties.find((p) => p !== t.proposer),
      ref: t.id,
      bearer: t.parties.includes(w.home) ? w.home : void 0,
      impact: { approval: 0.8, army: military ? 2 : 0, civic: military ? -1 : 1, business: military ? 0 : 2 }
    }, out);
  }
  function terminate(w, t, by, out) {
    if (!active(t) && t.stage !== "breached") return false;
    const rest = t.parties.filter((p) => p !== by);
    for (const p of rest) shift(w, p, by, { trust: -9, affinity: -7, credit: -6 });
    record(w, t, "terminated", by);
    if (rest.length > 1) t.parties = rest;
    else t.stage = "terminated";
    emit(w, { kind: "treaty", how: "terminated", actor: by, target: rest[0], ref: t.id, impact: { approval: -0.8, opposition: 0.6 } }, out);
    return true;
  }
  function breach(w, t, by, out) {
    if (!active(t)) return false;
    t.stage = "breached";
    t.breach = { by, month: w.month };
    record(w, t, "breached", by);
    const injured = t.parties.filter((p) => p !== by);
    for (const p of injured) shift(w, p, by, { trust: -24, affinity: -18, credit: -22, tension: 14 });
    for (const k of Object.keys(w.relations)) {
      const [a, b] = k.split(">");
      if (b === by && !injured.includes(a)) shift(w, a, b, { credit: -7, trust: -2 });
    }
    emit(w, { kind: "treaty", how: "breached", actor: by, target: injured[0], ref: t.id, impact: { approval: -1.2, opposition: 1 } }, out);
    return true;
  }
  function forgive(w, t, out) {
    if (t.stage !== "breached") return false;
    t.stage = "force";
    const by = t.breach.by;
    t.breach = null;
    record(w, t, "restored", by);
    for (const p of t.parties) if (p !== by) shift(w, by, p, { trust: 5, affinity: 5 });
    emit(w, { kind: "treaty", how: "restored", actor: by, target: t.parties.find((p) => p !== by), ref: t.id }, out);
    return true;
  }
  function breachRisk(w, t, id) {
    const c = w.countries[id], o = t.origin[id];
    const others = t.parties.filter((p) => p !== id);
    const trust = others.reduce((n, p) => n + relation(w, id, p).trust, 0) / Math.max(1, others.length);
    const change = o ? Math.abs(trait(c, "democracy") - o.democracy) / 30 + Math.abs(Math.log(might(c) / o.might)) : 0;
    const share2 = might(c) / t.parties.reduce((n, p) => n + might(w.countries[p]), 0);
    return clamp(6e-4 * Math.exp(1.1 * change + (50 - trait(c, "democracy")) / 45 + (share2 - 0.5) * 1.2 + (45 - trust) / 20), 0, 0.2);
  }
  function advanceTreaties(w, automatic, out) {
    for (const t of [...w.treaties]) {
      if (t.stage === "negotiating") {
        t.rounds++;
        let ready = true;
        for (const id of t.parties) {
          if (!automatic(id)) {
            if (!t.signed[id]) ready = false;
            continue;
          }
          const v = appraise(w, t, id);
          if (v.value >= 0.25) continue;
          ready = false;
          const worst = v.parts.filter((p) => t.clauses.includes(p.key)).sort((a, b) => a.value - b.value)[0];
          if (v.value < -2.2 || t.rounds >= 6) {
            reject(w, t, id, "rejected", out);
            break;
          }
          if (t.clauses.length > 1 && worst.value < -0.3) amend(w, t, id, { clauses: t.clauses.filter((c) => c !== worst.key) }, out);
          else if (t.term === 0 || t.term > 60) amend(w, t, id, { term: 60 }, out);
          else {
            reject(w, t, id, "rejected", out);
          }
          break;
        }
        if (t.stage === "negotiating" && ready) {
          t.stage = "agreed";
          t.signed = {};
          record(w, t, "agreed", t.proposer);
          emit(w, { kind: "treaty", how: "agreed", actor: t.proposer, target: t.parties.find((p) => p !== t.proposer), ref: t.id }, out);
        } else if (t.stage === "negotiating" && t.rounds >= 12) reject(w, t, t.proposer, "lapsed", out);
      } else if (t.stage === "agreed") {
        for (const id of t.parties) if (automatic(id)) sign(w, t, id, out);
      } else if (t.stage === "ratifying") {
        for (const id of [...t.parties]) {
          const step2 = nextStep(t, id);
          if (!step2 || !automatic(id)) continue;
          const s = domesticSupport(w, t, id), swing = (draw$1(w) - 0.5) * 12;
          const ok = step2 === "legislature" || step2 === "super" ? passes(s.legislature + swing, step2) : step2 === "referendum" ? s.people + swing > 50 : appraise(w, t, id).value > -0.4;
          ratify(w, t, id, step2, ok, out);
          if (t.stage !== "ratifying") break;
        }
      } else if (active(t)) {
        if (t.until != null && w.month >= t.until) {
          const keep = t.renewable && t.parties.every((p) => automatic(p) ? appraise(w, t, p).value > 0 : !t.signed["end:" + p]);
          if (keep) {
            t.until = w.month + t.term;
            record(w, t, "renewed", t.proposer);
            emit(w, { kind: "treaty", how: "renewed", actor: t.proposer, target: t.parties.find((p) => p !== t.proposer), ref: t.id }, out);
          } else {
            t.stage = "expired";
            record(w, t, "expired", t.proposer);
            emit(w, { kind: "treaty", how: "expired", actor: t.proposer, target: t.parties.find((p) => p !== t.proposer), ref: t.id }, out);
          }
          continue;
        }
        for (const id of t.parties) if (id !== w.home && draw$1(w) < breachRisk(w, t, id)) {
          breach(w, t, id, out);
          break;
        }
      } else if (t.stage === "breached" && t.breach && w.month - t.breach.month >= 3) {
        const injured = t.parties.find((p) => p !== t.breach.by && automatic(p));
        if (injured) {
          if (relation(w, injured, t.breach.by).trust > 35) forgive(w, t, out);
          else terminate(w, t, injured, out);
        }
      }
    }
    const closed = w.treaties.filter((t) => ["rejected", "terminated", "expired"].includes(t.stage));
    if (closed.length > 80) {
      const drop = new Set(closed.slice(0, closed.length - 80));
      w.treaties = w.treaties.filter((t) => !drop.has(t));
    }
  }
  function target(w, a, b) {
    const x = w.countries[a], y = w.countries[b];
    const close = closeness(x, y);
    const bloc = Number(!!x.bloc && x.bloc === y.bloc);
    const rival = Number(!!x.bloc && !!y.bloc && x.bloc !== y.bloc);
    const pacts = inForce(w, a, b);
    const has = (c) => pacts.some((t) => t.clauses.some((k) => k === c));
    const share2 = might(y) / (might(x) + might(y));
    const near = adjacent(x, y) ? 1 : clamp(1 - distance(x, y) / 0.8, 0, 1) * 0.6;
    const manual = w.relations[key(a, b)]?.manual || "";
    const hostile = Number(manual === "hostile") + 2 * Number(manual === "war");
    const secure = Number(has("defense") || has("offense")) + 0.5 * Number(has("nonaggression"));
    const trade = dependence(w, a, b);
    return {
      trust: clamp(28 + 0.3 * close + 10 * bloc + 14 * secure + 0.12 * trade + 16 * Number(manual === "ally") - 24 * hostile),
      affinity: clamp(-25 + 0.5 * close + 14 * bloc - 12 * rival + 0.2 * trade + 25 * Number(manual === "ally") - 45 * hostile, -100, 100),
      threat: clamp(100 * logistic$1(-3.1 + 3 * share2 + 1.1 * near + (50 - close) / 28 - 1.3 * secure - 0.8 * bloc + 1.6 * hostile)),
      tension: clamp(8 + 0.42 * (100 - close) * (0.3 + 0.7 * near) + 10 * rival - 10 * secure - 0.1 * trade + 32 * hostile),
      influence: clamp(55 * share2 + 0.4 * dependence(w, a, b) - 14),
      credit: clamp(50 + 0.2 * (trait(y, "democracy") - 50) + 0.2 * (trait(y, "stability") - 50))
    };
  }
  const measures = ["trust", "affinity", "threat", "tension", "influence", "credit"];
  const round = (v) => Math.round(v * 100) / 100;
  function relation(w, a, b) {
    const stored = w.relations[key(a, b)];
    if (stored) return stored;
    const t = target(w, a, b);
    const out = { recognized: true, embassy: t.affinity > -20, severed: false, manual: "", events: [], ...t };
    for (const m of measures) out[m] = round(out[m]);
    return out;
  }
  function touch(w, a, b) {
    return w.relations[key(a, b)] ??= relation(w, a, b);
  }
  function shift(w, a, b, change) {
    if (a === b || !w.countries[a] || !w.countries[b]) return;
    const r = touch(w, a, b);
    for (const m of measures) if (change[m])
      r[m] = round(clamp(r[m] + change[m], m === "affinity" ? -100 : 0, 100));
  }
  function note(w, a, b, kind, by = a) {
    for (const [x, y] of [[a, b], [b, a]]) {
      const r = touch(w, x, y);
      r.events.unshift({ month: w.month, kind, by });
      if (r.events.length > 24) r.events.length = 24;
    }
  }
  function tied(w, a, b) {
    const x = relation(w, a, b), y = relation(w, b, a);
    return x.recognized && y.recognized && !x.severed && !y.severed;
  }
  function settle(w) {
    for (const k of Object.keys(w.relations)) {
      const [a, b] = k.split(">"), r = w.relations[k], t = target(w, a, b);
      for (const m of measures) {
        const rate2 = m === "credit" ? 0.015 : m === "tension" || m === "threat" ? 0.03 : 0.035;
        r[m] = round(r[m] + (t[m] - r[m]) * rate2);
      }
    }
  }
  const actions = {
    establish: { kind: "consent", cost: 0, bias: 0.4, w: [1.2, 1.4, 0.6, -0.3, 0], done: { trust: 6, affinity: 6, tension: -4 } },
    sever: { kind: "free", cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { trust: -22, affinity: -25, tension: 16, influence: -12 }, impact: { business: -3, opposition: 1 } },
    recognize: { kind: "free", cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { trust: 12, affinity: 16, tension: -5, influence: 3 } },
    unrecognize: { kind: "free", cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { trust: -30, affinity: -35, tension: 20, influence: -10 }, impact: { business: -2, opposition: 1 } },
    embassy: { kind: "consent", cost: 0.01, bias: 1, w: [1, 1.2, 0.5, -0.2, 0], done: { trust: 5, affinity: 4, influence: 2 } },
    closeEmbassy: { kind: "free", cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { trust: -8, affinity: -9, tension: 5, influence: -4 } },
    summit: { kind: "consent", cost: 0.01, bias: 0.2, w: [1.3, 1.2, 0.8, 0.2, 0.2], done: { trust: 7, affinity: 6, tension: -7 }, actor: { trust: 4, affinity: 4 }, refused: { affinity: -2 }, impact: { approval: 0.4 } },
    protest: { kind: "free", cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { affinity: -5, tension: 4, trust: -2 }, impact: { approval: 0.2 } },
    support: { kind: "free", cost: 0, bias: 0, w: [0, 0, 0, 0, 0], done: { trust: 4, affinity: 8, influence: 1 } },
    aid: { kind: "consent", cost: 0.12, bias: 1.8, w: [0.5, 0.7, 0.4, -0.8, -0.3], done: { trust: 6, affinity: 9, influence: 6 }, impact: { approval: -0.2, business: 1 } },
    relief: { kind: "consent", cost: 0.04, bias: 2.4, w: [0.4, 0.5, 0.2, -0.5, -0.4], done: { trust: 5, affinity: 8, tension: -2 }, impact: { civic: 2 } },
    arms: { kind: "consent", cost: 0.15, bias: 0.6, w: [1.4, 1, 0.6, -1, -0.2], done: { trust: 8, affinity: 7, influence: 8 }, impact: { army: 2, civic: -2 } },
    mediate: { kind: "consent", cost: 0.02, bias: -0.3, w: [1.6, 0.6, 0.5, -0.4, -0.2], done: { trust: 4, influence: 4 }, impact: { civic: 1 } },
    ultimatum: { kind: "demand", cost: 0.02, bias: -2.4, w: [-0.4, -0.2, 1.4, 1.9, -1.1], done: { trust: -18, affinity: -22, tension: 6, threat: 12, influence: 7 }, refused: { trust: -20, affinity: -24, tension: 26, threat: 14 }, impact: { army: 1, civic: -3 } },
    improve: { kind: "consent", cost: 0.01, bias: 0.1, w: [0.8, 0.7, 1, 0.5, 0], done: { trust: 9, affinity: 9, tension: -12 }, actor: { trust: 5, affinity: 5, tension: -8 }, refused: { affinity: -2 } }
  };
  const actionIds = Object.keys(actions);
  function obstacle(w, id, actor, goal, third) {
    if (!w.countries[actor] || !w.countries[goal] || actor === goal) return "country";
    const r = relation(w, actor, goal), open2 = tied(w, actor, goal);
    if (right(w, actor, "diplomacy") < 35 && lordOf(w, actor) !== goal && id !== "protest") return "rights";
    if (id === "recognize") return r.recognized ? "already" : "";
    if (id === "unrecognize") return r.recognized ? "" : "already";
    if (!r.recognized && !["protest", "ultimatum"].includes(id)) return "recognition";
    if (id === "establish") return open2 ? "already" : relation(w, goal, actor).recognized ? "" : "recognition";
    if (id === "sever") return r.severed ? "already" : "";
    if (id === "embassy") return r.embassy ? "already" : open2 ? "" : "closed";
    if (id === "closeEmbassy") return r.embassy ? "" : "already";
    if (id === "mediate") {
      if (!third || !w.countries[third] || [actor, goal].includes(third)) return "third";
      return relation(w, goal, third).tension < 15 ? "calm" : open2 ? "" : "closed";
    }
    return open2 || ["protest", "support", "relief", "ultimatum"].includes(id) ? "" : "closed";
  }
  function response(w, id, actor, goal) {
    const a = actions[id], r = relation(w, goal, actor), c = w.countries[goal];
    const values = [
      ["trust", (r.trust - 45) / 25],
      ["affinity", r.affinity / 45],
      ["dependence", dependence(w, goal, actor) / 40],
      ["threat", (r.threat - 45) / 30],
      ["domestic", (trait(c, "approval") + trait(c, "stability") - 100) / 45]
    ];
    const parts = [
      { key: "base", value: a.bias },
      ...values.map(([k, v], i) => ({ key: k, value: v * a.w[i] })),
      { key: "tension", value: a.kind === "demand" ? 0 : -Math.max(0, r.tension - 35) / 30 }
    ];
    return { p: a.kind === "free" ? 1 : logistic$1(parts.reduce((n, x) => n + x.value, 0)), parts };
  }
  function perform(w, id, actor, goal, third, out) {
    const reason = obstacle(w, id, actor, goal, third);
    if (reason) return { ok: false, reason, cost: 0 };
    const a = actions[id];
    let { p } = response(w, id, actor, goal);
    if (id === "mediate") p *= response(w, id, actor, third).p;
    const accepted = a.kind === "free" || draw$1(w) < p;
    const r = touch(w, actor, goal), back = touch(w, goal, actor);
    if (accepted) {
      shift(w, goal, actor, a.done);
      if (a.actor) shift(w, actor, goal, a.actor);
      if (id === "establish") r.severed = back.severed = false;
      if (id === "recognize") r.recognized = true;
      if (id === "unrecognize") {
        r.recognized = r.embassy = false;
      }
      if (id === "sever") {
        r.severed = true;
        r.embassy = back.embassy = false;
      }
      if (id === "embassy") r.embassy = true;
      if (id === "closeEmbassy") r.embassy = false;
      if (id === "arms") {
        const x = w.countries[goal].profile;
        x.military = clamp((x.military ?? 50) + 1);
      }
      if (id === "aid" || id === "relief") applyImpact(w, goal, { approval: 0.6 });
      if (id === "mediate") {
        for (const [x, y] of [[goal, third], [third, goal]])
          shift(w, x, y, { tension: -14, affinity: 5, trust: 3 });
        shift(w, third, actor, a.done);
      }
      if (["sever", "unrecognize"].includes(id)) shift(w, actor, goal, { trust: -8, affinity: -10, tension: 8 });
      if (id === "ultimatum") applyImpact(w, goal, { approval: -4, army: -3 });
    } else {
      if (a.refused) shift(w, goal, actor, a.refused);
      if (id === "ultimatum") {
        shift(w, actor, goal, { tension: 22, affinity: -14 });
        applyImpact(w, goal, { approval: 2 });
      }
    }
    const failed = !accepted;
    const impact = failed ? { approval: id === "ultimatum" ? -1.5 : id === "summit" ? -0.5 : 0, opposition: id === "ultimatum" ? 1.2 : 0.3 } : a.impact;
    note(w, actor, goal, id + (failed ? ":refused" : ""));
    const event = emit(w, { kind: "action", how: failed ? "refused" : "accepted", actor, target: goal, detail: id, impact }, out);
    return { ok: true, accepted, p, cost: a.cost, event };
  }
  function salient(w, id, limit = 8) {
    const c = w.countries[id], score2 = {};
    const add = (k, v) => {
      if (k !== id && w.countries[k]) score2[k] = (score2[k] ?? 0) + v;
    };
    for (const n of c.neighbors) add(n, 3);
    for (const rows2 of Object.values(w.market.flows[id] ?? {}))
      for (const [k, q] of rows2) add(k, Math.min(2, 60 * q / c.profile.gdp));
    for (const t of w.treaties) if (t.parties.includes(id)) for (const p of t.parties) add(p, 1.5);
    for (const d of w.dependencies) if (d.lord === id || d.subject === id) add(d.lord === id ? d.subject : d.lord, 4);
    for (const s of w.sanctions) if (s.target === id) s.senders.forEach((k) => add(k, 2));
    add(w.home, 0.4);
    return Object.entries(score2).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([k]) => k);
  }
  function status$1(w, a, b) {
    if (lordOf(w, a) === b) return "overlord";
    if (lordOf(w, b) === a) return "subject";
    const manual = w.relations[key(a, b)]?.manual;
    if (manual === "war" || manual === "hostile") return manual;
    if (inForce(w, a, b).some((t) => t.clauses.includes("defense") || t.clauses.includes("offense"))) return "ally";
    if (manual) return manual;
    const r = w.relations[key(a, b)];
    return r && (r.tension >= 70 || r.severed && r.affinity < -40) ? "hostile" : "";
  }
  const preset = (weight2, pass, threshold, veto, dues2, policies = []) => ({ weight: weight2, pass, threshold, veto, dues: dues2, policies });
  const orgKinds = {
    universal: preset("equal", "super", 60, true, 0.02),
    security: preset("equal", "super", 66.7, true, 0.04, ["nonaggression"]),
    alliance: preset("equal", "unanimous", 100, false, 0.06, ["defense", "nonaggression"]),
    economic: preset("population", "double", 55, false, 0.08, ["tariff", "free"]),
    regional: preset("equal", "simple", 50, false, 0.02),
    finance: preset("dues", "super", 70, false, 0.05),
    producers: preset("equal", "unanimous", 100, false, 0.01),
    supranational: preset("population", "double", 55, false, 0.2, ["tariff", "free", "customs", "union"]),
    custom: preset("equal", "simple", 50, false, 0.01)
  };
  const resolutionKinds = ["statement", "sanction", "lift", "admit", "suspend", "restore", "expel", "policy", "budget", "chair"];
  const orgKindIds = Object.keys(orgKinds);
  function found(w, founder, kind, input = {}, out) {
    if (!w.countries[founder]) return null;
    const { invite = [], ...rest } = input;
    const o = {
      ...structuredClone(orgKinds[kind] ?? orgKinds.custom),
      id: nextId(w, "o"),
      kind: orgKinds[kind] ? kind : "custom",
      name: "",
      purpose: "",
      charter: "",
      members: {},
      chair: founder,
      permanent: orgKinds[kind]?.veto ? [founder] : [],
      rotating: [],
      people: 65,
      budget: 0,
      council: false,
      join: { democracy: 0, trust: 0 },
      resolutions: [],
      ...rest
    };
    o.members = { [founder]: { status: "full", since: w.month, weight: 1 } };
    w.organizations.push(o);
    for (const id of invite) if (w.countries[id] && id !== founder) o.members[id] = { status: "full", since: w.month, weight: 1 };
    emit(w, { kind: "org", how: "founded", actor: founder, target: founder, ref: o.id, impact: { approval: 0.4 } }, out);
    return o;
  }
  const status = (o, id) => o.members[id]?.status;
  const membersOf = (o, s = "full") => Object.keys(o.members).filter((id) => o.members[id].status === s);
  const membershipsOf = (w, id) => w.organizations.filter((o) => o.members[id] && o.members[id].status !== "observer");
  const voters = (o) => membersOf(o).filter((id) => !o.council || o.permanent.includes(id) || o.rotating.includes(id));
  const vetoers = (o) => o.veto ? membersOf(o).filter((id) => o.permanent.includes(id)) : [];
  function voteWeight(w, o, id) {
    const c = w.countries[id];
    const dues2 = c.profile.gdp * o.dues;
    return Math.max(0, o.weight === "population" ? trait(c, "population") : o.weight === "economy" ? c.profile.gdp : o.weight === "dues" ? dues2 || c.profile.gdp : o.weight === "custom" ? o.members[id]?.weight ?? 1 : 1);
  }
  function tally$1(w, o, votes) {
    const ids = voters(o);
    const sum2 = (v) => ids.reduce((n, id) => n + (!v || votes[id] === v ? voteWeight(w, o, id) : 0), 0);
    const people = (v) => ids.reduce((n, id) => n + (!v || votes[id] === v ? trait(w.countries[id], "population") : 0), 0);
    const heads = tally$4(ids, () => true, (id) => votes[id]);
    const total2 = sum2(), yea = sum2("yea"), nay = sum2("nay"), abs = total2 - yea - nay;
    const share2 = clamp(o.threshold, 0, 100) / 100;
    const vetoed = vetoers(o).filter((id) => votes[id] === "nay");
    const equal = o.weight === "equal";
    const over = (value, all, part) => all > 0 && (part >= 1 ? value >= all - 1e-9 : value > all * part + 1e-9);
    const limit = o.pass === "simple" ? 0.5 : o.pass === "unanimous" ? 1 : share2;
    const required2 = equal ? requiredSeats(heads.total, limit) : total2 * limit;
    let pass = heads.total > 0;
    if (o.pass === "unanimous") pass &&= heads.nay === 0 && heads.yea > 0;
    else if (o.pass === "double") pass &&= heads.yea >= requiredSeats(heads.total, share2) && people("yea") >= people() * o.people / 100;
    else pass &&= equal ? heads.yea >= required2 : over(yea, total2, limit);
    return {
      yea,
      nay,
      abs,
      total: total2,
      required: required2,
      countYea: heads.yea,
      peopleYea: people() ? 100 * people("yea") / people() : 0,
      vetoed,
      pass: pass && !vetoed.length
    };
  }
  function position(w, o, r, id) {
    const c = w.countries[id];
    if (id === r.proposer) return 2;
    const p = relation(w, id, r.proposer), proposer = p.affinity / 45 + (p.trust - 45) / 40;
    const t = r.target && r.target !== id && w.countries[r.target] ? relation(w, id, r.target) : null;
    const to = t ? t.affinity / 40 + (t.trust - 45) / 35 : r.target === id ? 3 : 0;
    const need = t ? dependence(w, id, r.target) / 22 : 0;
    const danger = t ? (t.threat - 35) / 30 : 0;
    if (r.kind === "sanction" || r.kind === "suspend" || r.kind === "expel")
      return 0.45 * proposer - 0.9 * to - need + 0.5 * danger - 0.1;
    if (r.kind === "admit") return w.countries[r.target] ? 0.4 + 0.5 * to + 0.25 * proposer - 0.4 * danger + Math.min(0, (trait(w.countries[r.target], "democracy") - o.join.democracy) / 10) + Math.min(0, ((t?.trust ?? 50) - o.join.trust) / 12) : -2;
    if (r.kind === "lift" || r.kind === "restore") return 0.9 * to + need + 0.2 * proposer - 0.4 * danger;
    if (r.kind === "chair") return 0.2 + to + 0.3 * proposer;
    if (r.kind === "budget") return 0.25 + 0.4 * proposer - (50 - trait(c, "percapita")) / 60;
    return 0.35 + 0.7 * proposer + 0.4 * to + (r.kind === "policy" ? (closeness(c, w.countries[r.proposer]) - 50) / 40 : 0);
  }
  function motion(w, o, proposer, input) {
    const s = status(o, proposer);
    if (input.kind !== "admit" ? s !== "full" : !(s === "full" || input.target === proposer)) return null;
    if (o.resolutions.some((r2) => !r2.result && r2.kind === input.kind && r2.target === (input.target ?? ""))) return null;
    if (["admit", "suspend", "restore", "expel", "sanction", "lift", "chair"].includes(input.kind) && !w.countries[input.target ?? ""]) return null;
    const r = {
      id: nextId(w, "r"),
      title: "",
      target: "",
      value: "",
      measures: [],
      ...input,
      proposer,
      month: w.month,
      votes: s === "full" ? { [proposer]: "yea" } : {},
      result: null
    };
    o.resolutions.unshift(r);
    if (o.resolutions.length > 60) o.resolutions.length = 60;
    return r;
  }
  function cast(o, r, id, vote) {
    if (r.result || !voters(o).includes(id)) return false;
    r.votes[id] = vote;
    return true;
  }
  function poll(w, o, r, automatic) {
    for (const id of voters(o)) if (!r.votes[id] && automatic(id)) {
      const v = position(w, o, r, id) + (draw$1(w) - 0.5) * 0.6;
      r.votes[id] = v > 0.12 ? "yea" : v < -0.12 ? "nay" : "abs";
    }
  }
  function resolve(w, o, r, out) {
    if (r.result) return r.result;
    r.result = tally$1(w, o, r.votes);
    if (r.result.pass) {
      const m = o.members[r.target];
      if (r.kind === "admit") admit(w, o, r.target, r.value || "full");
      if (r.kind === "suspend" && m) m.status = "suspended";
      if (r.kind === "restore" && m) m.status = "full";
      if (r.kind === "expel" && m) remove(o, r.target);
      if (r.kind === "chair" && m?.status === "full") o.chair = r.target;
      if (r.kind === "budget") o.dues = clamp(Number(r.value) || 0, 0, 5);
      if (r.kind === "policy" && r.value) {
        const c = r.value;
        o.policies = o.policies.includes(c) ? o.policies.filter((x) => x !== c) : [...o.policies, c];
      }
      if (r.kind === "sanction") impose(w, voters(o).filter((id) => id !== r.target && r.votes[id] === "yea"), r.target, r.measures, { org: o.id, reason: r.title }, out);
      if (r.kind === "lift") for (const s of w.sanctions.filter((x) => x.org === o.id && x.target === r.target)) lift(w, s, "", out);
      if (["suspend", "expel", "sanction"].includes(r.kind)) {
        for (const id of voters(o)) if (r.votes[id] === "yea") shift(w, r.target, id, { affinity: -6, trust: -4, tension: 3 });
      }
    }
    emit(w, {
      kind: "org",
      how: r.result.vetoed.length ? "vetoed" : r.result.pass ? "passed" : "failed",
      actor: r.proposer,
      target: r.target || r.proposer,
      ref: o.id,
      detail: r.kind,
      impact: { approval: r.result.pass ? 0.4 : -0.6, opposition: r.result.pass ? 0 : 0.4 }
    }, out);
    return r.result;
  }
  function admit(w, o, id, s = "full") {
    if (!w.countries[id]) return false;
    o.members[id] = { status: ["full", "associate", "observer"].includes(s) ? s : "full", since: w.month, weight: o.members[id]?.weight ?? 1 };
    return true;
  }
  function joinError(w, o, id) {
    if (!w.countries[id]) return "country";
    if (o.members[id]) return "member";
    if (right(w, id, "diplomacy") < 35) return "rights";
    return trait(w.countries[id], "democracy") < o.join.democracy ? "democracy" : "";
  }
  function remove(o, id) {
    delete o.members[id];
    o.permanent = o.permanent.filter((x) => x !== id);
    o.rotating = o.rotating.filter((x) => x !== id);
    if (o.chair === id) o.chair = membersOf(o)[0] ?? "";
  }
  function leave(w, o, id, out) {
    if (!o.members[id]) return false;
    const rest = membersOf(o).filter((x) => x !== id);
    remove(o, id);
    for (const x of rest) shift(w, x, id, { trust: -5, affinity: -4 });
    emit(w, { kind: "org", how: "left", actor: id, target: id, ref: o.id, impact: { business: -1, approval: -0.3 } }, out);
    if (!Object.keys(o.members).length) w.organizations = w.organizations.filter((x) => x !== o);
    return true;
  }
  const dues = (w, id) => w.organizations.reduce((n, o) => n + (o.members[id]?.status === "full" ? o.dues : o.members[id]?.status === "associate" ? o.dues / 2 : 0), 0);
  function advanceOrganizations(w, automatic, out) {
    for (const o of [...w.organizations]) {
      for (const id of Object.keys(o.members)) if (o.members[id].status === "full")
        o.budget += w.countries[id].profile.gdp * o.dues / 1200;
      o.budget *= 0.97;
      if (w.month % 24 === 0) {
        const pool = membersOf(o).filter((id) => !o.permanent.includes(id));
        if (o.council && pool.length) {
          const n = Math.max(1, Math.min(10, Math.round(pool.length / 4))), start = Math.floor(w.month / 24) * n;
          o.rotating = Array.from({ length: Math.min(n, pool.length) }, (_, i) => pool[(start + i) % pool.length]);
        }
      }
      for (const r of o.resolutions) if (!r.result) {
        poll(w, o, r, automatic);
        const waiting = voters(o).some((id) => !r.votes[id]);
        if (!waiting || w.month - r.month >= 2) resolve(w, o, r, out);
      }
    }
  }
  const g = (id, final, source, bulk, tradable, elasticity, extra = {}) => ({ id, name: "", final, elasticity, bulk, tradable, storable: true, loss: 2e-3, strategic: false, essential: false, specific: 0.5, source, ...extra });
  const defaultGoods = [
    g("food", 7, "agri", 1, 0.6, 0.25, { essential: true, loss: 0.01 }),
    g("crops", 1.5, "agri", 1.1, 0.6, 0.3, { essential: true, loss: 0.01, specific: 0.8 }),
    g("coal", 0.2, "resources", 1.4, 0.8, 0.3, { strategic: true, specific: 0.6 }),
    g("oil", 2, "resources", 0.9, 1, 0.2, { strategic: true, essential: true, specific: 0.8 }),
    g("gas", 0.8, "resources", 1.5, 0.7, 0.2, { strategic: true, essential: true, specific: 0.7 }),
    g("iron", 0, "resources", 1.2, 1, 0.3, { strategic: true, specific: 0.9 }),
    g("steel", 0.3, "manuf", 1.2, 0.8, 0.5, { strategic: true, specific: 0.8 }),
    g("metals", 0.2, "resources", 1, 0.9, 0.5, { strategic: true, specific: 0.7 }),
    g("rare", 0, "resources", 0.6, 1, 0.3, { strategic: true, specific: 0.9 }),
    g("power", 2.2, "manuf", 1.9, 0.08, 0.2, { storable: false, loss: 1, essential: true, specific: 0.9 }),
    g("chemicals", 1, "manuf", 0.9, 0.9, 0.6, { specific: 0.6 }),
    g("fertilizer", 0, "manuf", 1, 0.9, 0.4, { specific: 0.7 }),
    g("machinery", 5, "manuf", 0.8, 1, 0.8, { specific: 0.4 }),
    g("vehicles", 4, "manuf", 0.9, 0.9, 1.1, { specific: 0.3 }),
    g("chips", 0.3, "tech", 0.5, 1, 0.5, { strategic: true, specific: 0.95 }),
    g("electronics", 3.5, "tech", 0.6, 1, 1, { specific: 0.6 }),
    g("medicine", 2, "tech", 0.6, 0.9, 0.2, { essential: true, loss: 0.01, specific: 0.6 }),
    g("consumer", 9, "manuf", 0.7, 0.9, 1, { specific: 0.3 }),
    g("arms", 1.2, "tech", 0.7, 0.5, 0.3, { strategic: true, specific: 0.3 }),
    g("services", 59.8, "services", 1, 0.07, 0.6, { storable: false, loss: 1, specific: 0.3 })
  ];
  const defaultInputs = {
    food: { crops: 0.34, power: 0.03, consumer: 0.03 },
    crops: { fertilizer: 0.08, oil: 0.04, machinery: 0.03 },
    coal: { machinery: 0.04, power: 0.03, steel: 0.01 },
    oil: { machinery: 0.04, power: 0.02, steel: 0.01 },
    gas: { machinery: 0.04, power: 0.02, steel: 0.01 },
    iron: { machinery: 0.04, power: 0.04 },
    steel: { iron: 0.16, coal: 0.12, power: 0.06 },
    metals: { power: 0.14, machinery: 0.03 },
    rare: { machinery: 0.04, chemicals: 0.05, power: 0.04 },
    power: { coal: 0.12, gas: 0.18, oil: 0.03, machinery: 0.02 },
    chemicals: { oil: 0.3, gas: 0.07, power: 0.05 },
    fertilizer: { gas: 0.32, chemicals: 0.08 },
    machinery: { steel: 0.14, metals: 0.05, electronics: 0.06, power: 0.02 },
    vehicles: { steel: 0.14, machinery: 0.06, chips: 0.04, electronics: 0.05, chemicals: 0.05 },
    chips: { rare: 0.03, chemicals: 0.08, power: 0.05, machinery: 0.07 },
    electronics: { chips: 0.17, metals: 0.05, rare: 0.02, chemicals: 0.04 },
    medicine: { chemicals: 0.18, power: 0.02 },
    consumer: { chemicals: 0.08, crops: 0.05, power: 0.03 },
    arms: { steel: 0.1, machinery: 0.08, electronics: 0.08, chips: 0.03 },
    services: { power: 0.02, electronics: 0.02, oil: 0.015 }
  };
  function warView(w) {
    const others = (id) => Object.keys(w.countries).filter((k) => k !== id);
    const orgs = (a, b, c) => w.organizations.filter((o) => o.members[a]?.status === "full" && o.members[b]?.status === "full" && o.policies.includes(c));
    const duty = (id, toward, clause) => {
      if (id === toward || !w.countries[id] || !w.countries[toward]) return null;
      const t = inForce(w, id, toward).find((x) => x.clauses.includes(clause));
      if (t) return { id, toward, basis: "treaty", ref: t.id, kind: clause };
      const o = orgs(id, toward, clause)[0];
      if (o) return { id, toward, basis: "organization", ref: o.id, kind: clause };
      const d = linkOf(w, id);
      if (d?.lord === toward && d.war) return { id, toward, basis: "dependency", ref: d.id, kind: clause };
      const s = linkOf(w, toward);
      return clause === "defense" && s?.lord === id && s.rights.military < 50 ? { id, toward, basis: "dependency", ref: s.id, kind: clause } : null;
    };
    const stock = (id, good) => {
      const r = w.market.reports[id]?.[good];
      const quantity = w.market.cells[id]?.[good]?.stock ?? 0;
      return { good, quantity, months: r && r.need > 1e-12 ? quantity / r.need : 0 };
    };
    const allies = (id) => others(id).filter((k) => status$1(w, id, k) === "ally" || !!duty(k, id, "defense") || !!duty(id, k, "defense"));
    const hostile = (id) => others(id).filter((k) => ["hostile", "war"].includes(status$1(w, id, k)));
    return {
      allies,
      hostile,
      neutral: (id) => {
        const used = /* @__PURE__ */ new Set([...allies(id), ...hostile(id)]);
        return others(id).filter((k) => !used.has(k));
      },
      transit: (mover, owner) => {
        if (mover === owner) return true;
        if (inForce(w, mover, owner).some((t) => t.clauses.includes("transit") || t.clauses.includes("base"))) return true;
        const d = linkOf(w, owner);
        return d?.lord === mover && (d.garrison || d.rights.military < 50) || orgs(mover, owner, "transit").length > 0;
      },
      defends: (id, attacked) => duty(id, attacked, "defense"),
      joins: (id, attacker) => duty(id, attacker, "offense"),
      obligations: (attacked, attacker) => others(attacked).filter((k) => k !== attacker).flatMap((k) => {
        const d = duty(k, attacked, "defense");
        return d ? [d] : [];
      }),
      bases: (id) => w.treaties.filter((t) => t.stage === "force" && t.clauses.includes("base") && t.parties.includes(id)).flatMap((t) => t.parties.filter((p) => p !== id).map((host) => ({ host, treaty: t.id }))),
      arms: (id) => {
        const r = w.market.reports[id]?.arms;
        return { imports: r?.imports ?? 0, exports: r?.exports ?? 0, suppliers: [...w.market.flows[id]?.arms ?? []] };
      },
      reserves: (id, good) => w.goods.filter((g2) => good ? g2.id === good : g2.strategic).map((g2) => stock(id, g2.id)),
      fuel: (id) => ["oil", "gas", "coal"].filter((k) => w.goods.some((g2) => g2.id === k)).map((k) => stock(id, k)),
      armsCapacity: (id) => ({
        capacity: w.market.cells[id]?.arms?.cap ?? 0,
        output: w.market.reports[id]?.arms?.made ?? 0,
        limitedBy: Object.keys(w.inputs.arms ?? {}).filter((k) => {
          const r = w.market.reports[id]?.[k];
          return r && r.unmet > 0.02 * r.need;
        })
      }),
      suppliers: (id, good) => (w.market.flows[id]?.[good] ?? []).map(([k, quantity]) => ({ id: k, quantity })),
      militaryAutonomy: (id) => right(w, id, "military"),
      sanctions: (id) => sanctionsOn(w, id).map(({ id: ref2, senders, since, org }) => ({ id: ref2, senders: [...senders], since, org }))
    };
  }
  function coupReaction(w, id, fall) {
    const depth = Math.min(1, Math.max(0, fall) / 50);
    let total2 = 0, n = 0;
    for (const [other, c] of Object.entries(w.countries)) {
      const weight2 = Math.max(0, (trait(c, "democracy") - 50) / 50) * depth;
      if (other === id || !weight2) continue;
      shift(w, other, id, { trust: -20 * weight2, affinity: -20 * weight2, tension: 8 * weight2 });
      total2 -= 20 * weight2;
      n++;
    }
    return n ? total2 / n : 0;
  }
  const beyond = (v, band) => Math.sign(v) * Math.max(0, Math.abs(v) - band);
  function economyInput(w, passed, dt) {
    const c = conditions(w, w.home);
    const output = clamp(beyond(c.output, 2.5), -25, 25), prices = clamp(beyond(c.prices, 2), -20, 60);
    return {
      output,
      prices,
      level: output - passed.output,
      inflation: clamp((prices - passed.prices) / dt * 0.25, -5, 15),
      confidence: -financePressure(w, w.home)
    };
  }
  function budgetCost(w, spent = 0, dt = 1) {
    const home = w.countries[w.home];
    let cost = dues(w, w.home) + spent / dt;
    for (const d of w.dependencies) {
      if (d.subject === w.home) cost += d.tribute;
      if (d.lord === w.home && w.countries[d.subject]) cost -= d.tribute * w.countries[d.subject].profile.gdp / home.profile.gdp;
    }
    const imports = Object.values(w.market.reports[w.home] ?? {}).reduce((n, r) => n + r.imports, 0);
    return cost - (home.tariff - 5) * imports * 12 / home.profile.gdp;
  }
  const obj = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
  const arr = (v) => Array.isArray(v) ? v : [];
  const str = (v, max = 200) => typeof v === "string" ? v.slice(0, max) : "";
  const num = (v, d, a = -1e9, b = 1e9) => typeof v === "number" && Number.isFinite(v) ? clamp(v, a, b) : d;
  const noMarket = () => ({ cells: {}, reports: {}, flows: {}, base: {}, level: {} });
  function createWorld(input) {
    const w = {
      version: 1,
      seed: Math.floor(num(input.seed, 1)) | 0,
      draws: 0,
      serial: 0,
      month: 0,
      home: input.home,
      countries: {},
      relations: {},
      treaties: [],
      dependencies: [],
      organizations: [],
      sanctions: [],
      goods: structuredClone(input.goods ?? defaultGoods),
      inputs: structuredClone(input.inputs ?? defaultInputs),
      market: noMarket(),
      log: [],
      synced: {}
    };
    for (const c of input.countries) if (c.id) w.countries[c.id] = country(c.id, c);
    if (input.estimate) fillProfiles(w, Object.keys(w.countries));
    openMarket(w);
    return w;
  }
  function fillProfiles(w, ids) {
    const centers = {};
    for (const c of Object.values(w.countries)) if (c.bloc && !ids.includes(c.id))
      centers[c.bloc] ??= { democracy: trait(c, "democracy"), ideology: trait(c, "ideology") };
    const spread2 = () => (draw$1(w) + draw$1(w) + draw$1(w) - 1.5) / 0.5;
    for (const id of ids) {
      const c = w.countries[id], p = c.profile, z = spread2();
      const center = c.bloc ? centers[c.bloc] ??= { democracy: 50 + spread2() * 24, ideology: spread2() * 38 } : { democracy: 50, ideology: 0 };
      const set = (k, v) => {
        if (p[k] != null) return;
        p[k] = Math.round(clamp(v, ...limits[k]) * 10) / 10;
        c.estimated.push(k);
      };
      set("democracy", center.democracy + spread2() * (c.bloc ? 9 : 24));
      set("ideology", center.ideology + spread2() * (c.bloc ? 12 : 34));
      set("percapita", 46 + 6 * Math.log(p.gdp / 40) + z * 24);
      const rich = trait(c, "percapita");
      set("population", p.gdp / Math.exp((rich - 50) / 24));
      set("manuf", samples.center[3] + spread2() * samples.scale[3]);
      set("agri", (samples.center[4] + spread2() * samples.scale[4] * 0.6) * Math.exp((50 - rich) / 23));
      set("resources", 45 + spread2() * 24);
      set("stability", 45 + (rich - 50) * 0.3 + spread2() * 11);
      set("military", 48 + spread2() * 14);
      set("infra", 50 + (rich - 50) * 0.6 + spread2() * 7);
      set("openness", 50 + spread2() * 13);
      c.rest = { approval: trait(c, "approval"), stability: trait(c, "stability") };
    }
  }
  const sizeOf = (score2) => clamp((score2 / 10) ** 2, 0.05, 1e6);
  const manualOf = (v) => v === "ally" || v === "hostile" || v === "war" || v === "neutral" || v === "" ? v : null;
  function setManual(w, a, b, manual) {
    if (a === b || !w.countries[a] || !w.countries[b]) return false;
    for (const [x, y] of [[a, b], [b, a]]) {
      const r = touch(w, x, y);
      r.manual = manual;
      if (manual === "war") {
        r.severed = true;
        r.embassy = false;
        shift(w, x, y, { tension: 60, affinity: -50, trust: -30 });
      }
      if (manual === "hostile") shift(w, x, y, { tension: 28, affinity: -35, trust: -15 });
      if (manual === "ally") {
        r.severed = false;
        r.recognized = true;
        shift(w, x, y, { tension: -20, affinity: 35, trust: 22 });
      }
    }
    if (manual === "war") {
      for (const t of inForce(w, a, b)) if (t.parties.length === 2 && !t.clauses.includes("peace")) {
        t.stage = "terminated";
        t.history.push({ month: w.month, kind: "terminated", by: a, detail: "war" });
      }
    }
    return true;
  }
  function syncRows(w, rows2) {
    const list2 = rows2.filter((r) => r && r.id != null);
    const ids = new Set(list2.map((r) => String(r.id)));
    let changed2 = false;
    const home = String(list2.find((r) => r.self)?.id ?? "");
    if (home && home !== w.home) {
      if (!w.countries[home] && w.countries[w.home] && !ids.has(w.home)) renameId(w, w.home, home);
      w.home = home;
      changed2 = true;
    }
    const fresh = [];
    for (const r of list2) {
      const id = String(r.id), score2 = num(Number(r.score), 0, 0, 1e5), bloc = str(r.bloc);
      const old = w.synced[id], c = w.countries[id];
      if (!c) {
        w.countries[id] = country(id, { bloc, profile: { gdp: sizeOf(score2) } });
        fresh.push(id);
      } else if (old && old.score !== score2 && id !== w.home) {
        setSize(w, id, clamp(c.profile.gdp * sizeOf(score2) / sizeOf(old.score), ...limits.gdp));
        changed2 = true;
      }
      if (w.countries[id].bloc !== bloc) {
        w.countries[id].bloc = bloc;
        changed2 = true;
      }
    }
    for (const id of Object.keys(w.countries)) if (!ids.has(id) && id !== w.home) {
      removeCountry(w, id);
      changed2 = true;
    }
    if (fresh.length) {
      fillProfiles(w, fresh);
      changed2 = true;
    }
    for (const r of list2) {
      const id = String(r.id), now = str(r.relation), old = w.synced[id]?.relation ?? "";
      w.synced[id] = { score: num(Number(r.score), 0, 0, 1e5), relation: now, bloc: str(r.bloc) };
      if (id === w.home || now === old) continue;
      changed2 = true;
      for (const d of w.dependencies.filter((d2) => d2.source === "ranking" && [d2.lord, d2.subject].includes(id) && [d2.lord, d2.subject].includes(w.home)))
        w.dependencies = w.dependencies.filter((x) => x !== d);
      if (now === "overlord") link(w, id, w.home, "dependent", { source: "ranking", since: w.month });
      else if (now === "subject") link(w, w.home, id, "dependent", { source: "ranking", since: w.month });
      else {
        const m = manualOf(now);
        if (m != null) setManual(w, w.home, id, m);
      }
    }
    for (const id of Object.keys(w.synced)) if (!ids.has(id)) delete w.synced[id];
    return changed2;
  }
  function labelledRows(w, rows2) {
    return rows2.map((r) => {
      const id = String(r.id);
      if (!w.countries[id]) return r;
      if (id === w.home) {
        const text2 = str(r.memberships, 4e3), names = membershipsOf(w, id).map((o) => o.name || o.kind);
        return names.length ? { ...r, memberships: [text2, ...names].filter(Boolean).join("\n") } : r;
      }
      const s = status$1(w, w.home, id);
      const investor = r.investor === true || dependence(w, w.home, id) >= 30;
      return s === (r.relation ?? "") && investor === (r.investor === true) ? r : { ...r, relation: s, investor };
    });
  }
  function removeCountry(w, id) {
    delete w.countries[id];
    delete w.synced[id];
    for (const k of relationKeys(w, id)) delete w.relations[k];
    for (const c of Object.values(w.countries)) c.neighbors = c.neighbors.filter((n) => n !== id);
    w.dependencies = w.dependencies.filter((d) => d.lord !== id && d.subject !== id);
    w.treaties = w.treaties.filter((t) => {
      if (!t.parties.includes(id)) return true;
      t.parties = t.parties.filter((p) => p !== id);
      delete t.signed[id];
      delete t.ratified[id];
      delete t.origin[id];
      if (t.proposer === id) t.proposer = t.parties[0] ?? "";
      if (t.breach?.by === id) {
        t.breach = null;
        if (t.stage === "breached") t.stage = "force";
      }
      if (t.supply && (t.supply.from === id || t.supply.to === id)) {
        t.supply = null;
        t.clauses = t.clauses.filter((c) => c !== "supply");
      }
      return t.parties.length > 1 && t.clauses.length > 0;
    });
    enforceTreaties(w);
    for (const o of w.organizations) {
      delete o.members[id];
      o.permanent = o.permanent.filter((x) => x !== id);
      o.rotating = o.rotating.filter((x) => x !== id);
      if (o.chair === id) o.chair = Object.keys(o.members).find((x) => o.members[x].status === "full") ?? "";
      o.resolutions = o.resolutions.filter((r) => r.proposer !== id && r.target !== id);
      for (const r of o.resolutions) delete r.votes[id];
    }
    w.organizations = w.organizations.filter((o) => Object.keys(o.members).length);
    for (const s of w.sanctions) s.senders = s.senders.filter((x) => x !== id);
    w.sanctions = w.sanctions.filter((s) => s.target !== id && s.senders.length);
    w.log = w.log.filter((e) => e.actor !== id && e.target !== id);
    const { cells, reports, flows, base, level } = w.market;
    for (const row of [cells, reports, flows, base, level]) delete row[id];
    w.market.flows = Object.fromEntries(Object.entries(flows).map(([k, goods]) => [
      k,
      Object.fromEntries(Object.entries(goods).map(([g2, list2]) => [g2, list2.filter(([x]) => x !== id)]))
    ]));
  }
  function renameId(w, from, to) {
    const swap = (v) => Array.isArray(v) ? v.map(swap) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k === from ? to : k.includes(">") ? k.split(">").map((p) => p === from ? to : p).join(">") : k, swap(x)])) : v === from ? to : v;
    const { goods, inputs, ...rest } = w;
    Object.assign(w, swap(rest), { goods, inputs });
  }
  function mergeCountries(w, from, into) {
    const a = w.countries[from], b = w.countries[into];
    if (!a || !b || from === into) return false;
    const size = a.profile.gdp + b.profile.gdp;
    for (const k of Object.keys(neutral)) if (k !== "x" && k !== "y") {
      if (a.profile[k] == null && b.profile[k] == null) continue;
      b.profile[k] = k === "population" ? clamp(trait(a, k) + trait(b, k), ...limits[k]) : (trait(a, k) * a.profile.gdp + trait(b, k) * b.profile.gdp) / size;
    }
    b.profile.gdp = clamp(size, ...limits.gdp);
    b.neighbors = [.../* @__PURE__ */ new Set([...a.neighbors, ...b.neighbors])].filter((x) => x !== from && x !== into);
    for (const c of Object.values(w.countries)) if (c.neighbors.includes(from) && c.id !== into)
      c.neighbors = [...new Set(c.neighbors.map((n) => n === from ? into : n))];
    const swap = (x) => x === from ? into : x;
    w.dependencies = w.dependencies.filter((d) => d.subject !== from);
    for (const d of w.dependencies) d.lord = swap(d.lord);
    w.dependencies = w.dependencies.filter((d) => d.lord !== d.subject);
    for (const t of w.treaties) if (t.parties.includes(from) && !t.parties.includes(into)) {
      t.parties = t.parties.map(swap);
      t.proposer = swap(t.proposer);
      for (const row of [t.signed, t.ratified, t.origin]) if (from in row) {
        row[into] = row[from];
        delete row[from];
      }
      if (t.supply) {
        t.supply.from = swap(t.supply.from);
        t.supply.to = swap(t.supply.to);
      }
      if (t.breach) t.breach.by = swap(t.breach.by);
    }
    for (const o of w.organizations) if (o.members[from]) {
      o.members[into] ??= o.members[from];
      o.permanent = [...new Set(o.permanent.map(swap))];
      o.rotating = [...new Set(o.rotating.map(swap))];
      o.chair = swap(o.chair);
    }
    for (const s of w.sanctions) {
      s.senders = [...new Set(s.senders.map(swap))].filter((x) => x !== s.target);
      if (s.target === from) {
        s.target = into;
        s.senders = s.senders.filter((x) => x !== into);
      }
    }
    w.sanctions = w.sanctions.filter((s) => s.senders.length);
    const { cells, base } = w.market;
    if (cells[from] && cells[into]) for (const g2 of w.goods) {
      const x = cells[from][g2.id], y = cells[into][g2.id];
      if (!x || !y) continue;
      y.price = (x.price * x.cap + y.price * y.cap) / (x.cap + y.cap || 1);
      y.cap += x.cap;
      y.stock += x.stock;
      y.orders += x.orders;
    }
    if (base[from] && base[into]) {
      const share2 = base[from].gdp / (base[from].gdp + base[into].gdp);
      base[into].prices += (base[from].prices - base[into].prices) * share2;
      for (const k of ["output", "gdp", "exports", "imports"]) base[into][k] += base[from][k];
    }
    removeCountry(w, from);
    for (const d of [...w.dependencies]) {
      w.dependencies = w.dependencies.filter((x) => x !== d);
      if (!linkError(w, d.lord, d.subject)) w.dependencies.push(d);
    }
    return true;
  }
  function cleanGood(input) {
    const base = defaultGoods.find((g2) => g2.id === input.id);
    const v = { ...base, ...input };
    return {
      id: str(input.id, 40),
      name: str(v.name, 60),
      final: num(v.final, 1, 0, 1e3),
      elasticity: num(v.elasticity, 0.5, 0, 4),
      bulk: num(v.bulk, 1, 0, 4),
      tradable: num(v.tradable, 0.9, 0, 1),
      storable: v.storable !== false,
      loss: v.storable === false ? 1 : num(v.loss, 2e-3, 0, 1),
      strategic: !!v.strategic,
      essential: !!v.essential,
      specific: num(v.specific, 0.5, 0, 1),
      source: ["agri", "resources", "manuf", "tech", "services"].includes(v.source) ? v.source : "manuf"
    };
  }
  function setGoods(w, goods, inputs) {
    const list2 = goods.filter((g2, i) => g2.id && goods.findIndex((x) => x.id === g2.id) === i).map(cleanGood);
    if (!list2.length || !list2.some((g2) => g2.final > 0)) return false;
    const ids = new Set(list2.map((g2) => g2.id));
    w.goods = list2;
    w.inputs = cleanInputs(list2, inputs);
    for (const t of w.treaties) if (t.supply && !ids.has(t.supply.good)) {
      t.supply = null;
      t.clauses = t.clauses.filter((c) => c !== "supply");
    }
    w.treaties = w.treaties.filter((t) => t.clauses.length);
    for (const d of w.dependencies) if (d.supply && !ids.has(d.supply.good)) d.supply = null;
    for (const s of w.sanctions) s.measures = s.measures.filter((m) => !m.good || ids.has(m.good));
    w.sanctions = w.sanctions.filter((s) => s.measures.length);
    for (const c of Object.values(w.countries)) for (const row of [c.capacity, c.reserve])
      for (const k of Object.keys(row)) if (!ids.has(k)) delete row[k];
    openMarket(w);
    return true;
  }
  const routine = ["improve", "summit", "embassy", "relief", "protest", "support", "establish"];
  function drift(w) {
    for (const c of Object.values(w.countries)) if (c.id !== w.home) {
      const p = c.profile, s = conditions(w, c.id);
      const pressure2 = politicalEffect(w, c.id, s.hardship);
      p.approval = clamp(trait(c, "approval") + (c.rest.approval - trait(c, "approval")) * 0.04 + clamp(s.output * 0.03 - s.prices * 0.02, -1.5, 0.6) + clamp(pressure2.net * 0.5, -1.5, 1));
      p.stability = clamp(trait(c, "stability") + (c.rest.stability - trait(c, "stability")) * 0.03 + (trait(c, "approval") - c.rest.approval) * 0.01);
    }
  }
  function incidents(w, out) {
    for (const id of Object.keys(w.countries)) {
      if (draw$1(w) > 0.06) continue;
      const near = salient(w, id, 6);
      const b = near[Math.floor(draw$1(w) * near.length)];
      if (!b || lordOf(w, id) === b || lordOf(w, b) === id) continue;
      const t = target(w, id, b), r = relation(w, id, b);
      const risk2 = 0.1 + t.threat / 130 + (100 - closeness(w.countries[id], w.countries[b])) / 160 + complementarity(w, id, b) - (inForce(w, id, b).length ? 0.25 : 0) - r.trust / 250;
      if (draw$1(w) > risk2) continue;
      const near2 = w.countries[id].neighbors.includes(b);
      const kindsOf = near2 ? ["border", "spy", "trade", "remarks"] : ["spy", "trade", "remarks"];
      const detail = kindsOf[Math.floor(draw$1(w) * kindsOf.length)], size = 14 + draw$1(w) * 26;
      for (const [x, y] of [[id, b], [b, id]])
        shift(w, x, y, { tension: size, affinity: -size * 0.8, trust: -size * 0.35 });
      note(w, id, b, "incident:" + detail);
      emit(w, { kind: "incident", how: detail, actor: id, target: b }, out);
    }
  }
  const complementarity = (w, a, b) => 0.15 * (1 - complement(w, a, b));
  function decide(w, id, limited, out) {
    const me = w.countries[id], list2 = [{ value: 1.6, run: () => void 0 }];
    for (const b of salient(w, id, 6)) {
      const r = relation(w, id, b), you = w.countries[b], need = dependence(w, id, b);
      const strength = might(me) / (might(me) + might(you));
      const act = (k, value, third2) => {
        if (value > 0 && (!limited || routine.includes(k)) && !obstacle(w, k, id, b, third2))
          list2.push({ value, run: () => perform(w, k, id, b, third2, out) });
      };
      act("improve", (r.tension - 18) / 25 + need / 35 - Math.max(0, -r.affinity - 40) / 30);
      act("summit", 0.2 + r.trust / 90 + r.affinity / 90 + need / 60);
      act("embassy", 0.9 + r.affinity / 50);
      act("establish", 0.5 + r.affinity / 60 + need / 40);
      act("protest", (r.tension - 25) / 30 - r.affinity / 80);
      act("support", r.affinity / 45 - 0.3);
      act("relief", (45 - trait(you, "stability")) / 14 + r.affinity / 80);
      act("aid", (trait(me, "percapita") - trait(you, "percapita")) / 28 + r.affinity / 70 - 0.7);
      act("arms", r.affinity / 50 + trait(me, "military") / 80 - 1);
      act("sever", (-r.affinity - 62) / 14 + (r.tension - 68) / 18);
      act("ultimatum", (r.tension - 62) / 18 + (strength - 0.62) * 4 - trait(me, "democracy") / 120);
      act("recognize", r.affinity / 25 + 0.2);
      const third = me.neighbors.find((x) => x !== b && w.countries[x] && (w.relations[key(b, x)]?.tension ?? 0) > 38);
      if (third) act("mediate", r.trust / 60 + relation(w, id, third).trust / 60 - 0.8, third);
      if (limited) continue;
      if (right(w, id, "treaty") >= 40 && !w.treaties.some((t) => pending(t) && t.parties.includes(id) && t.parties.includes(b))) {
        const have = new Set(inForce(w, id, b).flatMap((t) => t.clauses));
        const names = r.manual === "war" ? ["peace"] : Object.keys(treatyKinds).filter((k) => k !== "custom" && k !== "peace");
        const kind = names[Math.floor(draw$1(w) * names.length)];
        const clauses = treatyKinds[kind].clauses;
        if (!clauses.every((c) => have.has(c)) && kind !== "resource") {
          const t = { clauses, parties: [id, b], supply: null, term: treatyKinds[kind].term };
          const mine = appraise(w, t, id).value, theirs = appraise(w, t, b).value;
          if (mine > 0.4 && theirs > 0) list2.push({ value: 0.6 + Math.min(1.5, mine * 0.5), run: () => propose(w, id, [id, b], kind, {}, out) });
        }
      }
      if (!w.sanctions.some((s) => s.target === b && s.senders.includes(id)) && lordOf(w, id) !== b) {
        const v = (r.tension - 52) / 16 - (r.affinity + 30) / 28 - need / 14 - 0.6;
        if (v > 0) list2.push({ value: v, run: () => {
          const org = membershipsOf(w, id).find((o) => o.members[id].status === "full" && Object.keys(o.members).length > 2);
          const measures2 = [{ type: r.tension > 78 ? "import" : "finance", level: 60 }, { type: "arms", level: 100 }];
          if (!org || !motion(w, org, id, { kind: "sanction", target: b, measures: measures2 })) impose(w, [id], b, measures2, {}, out);
        } });
      }
    }
    if (!limited && w.organizations.length) {
      const o = w.organizations[Math.floor(draw$1(w) * w.organizations.length)];
      if (!joinError(w, o, id)) {
        const members2 = Object.keys(o.members);
        const warm = members2.reduce((n, x) => n + relation(w, id, x).affinity, 0) / Math.max(1, members2.length);
        list2.push({ value: 0.3 + warm / 40, run: () => void motion(w, o, id, { kind: "admit", target: id }) });
      }
    }
    const options = list2.filter((x) => x.value > 0);
    let at = draw$1(w) * options.reduce((n, x) => n + Math.exp(x.value), 0);
    for (const x of options) if ((at -= Math.exp(x.value)) <= 0) {
      x.run();
      return;
    }
  }
  function advance$1(w, options) {
    const out = [];
    w.month++;
    drift(w);
    settle(w);
    incidents(w, out);
    advanceTreaties(w, options.auto, out);
    advanceDependencies(w, out);
    advanceOrganizations(w, options.auto, out);
    advanceSanctions(w, options.auto, (id) => conditions(w, id).hardship, out);
    if (options.trade !== false) advanceTrade(w, options.growth);
    for (const id of Object.keys(w.countries)) if (options.auto(id) && draw$1(w) < 0.16) decide(w, id, id === w.home, out);
    return out;
  }
  function restore(value) {
    const s = obj(value);
    if (s.version !== 1 || !Object.keys(obj(s.countries)).length) return null;
    const w = {
      version: 1,
      seed: Math.floor(num(s.seed, 1)) | 0,
      draws: Math.floor(num(s.draws, 0, 0)),
      serial: Math.floor(num(s.serial, 0, 0)),
      month: Math.floor(num(s.month, 0, 0)),
      home: str(s.home),
      countries: {},
      relations: {},
      treaties: [],
      dependencies: [],
      organizations: [],
      sanctions: [],
      goods: [],
      inputs: {},
      market: noMarket(),
      log: [],
      synced: {}
    };
    for (const [id, c] of Object.entries(obj(s.countries))) w.countries[id] = country(id, obj(c));
    const known = (v) => typeof v === "string" && !!w.countries[v];
    if (!known(w.home)) w.home = Object.keys(w.countries)[0];
    for (const c of Object.values(w.countries)) c.neighbors = c.neighbors.filter(known);
    const goods = arr(s.goods).map((g2) => obj(g2)).filter((g2) => str(g2.id)).map((g2) => cleanGood(g2));
    w.goods = goods.some((g2) => g2.final > 0) ? goods : structuredClone(defaultGoods);
    const inputs = Object.fromEntries(Object.entries(obj(s.inputs)).map(([k, v]) => [k, obj(v)]));
    w.inputs = cleanInputs(w.goods, s.inputs ? inputs : defaultInputs);
    const goodIds = new Set(w.goods.map((g2) => g2.id));
    const supply = (v) => {
      const x = obj(v);
      return goodIds.has(str(x.good)) ? { good: str(x.good), share: num(x.share, 10, 1, 60) } : null;
    };
    for (const [k, v] of Object.entries(obj(s.relations))) {
      const [a, b] = k.split(">"), r = obj(v);
      if (!known(a) || !known(b) || a === b) continue;
      const base = relation(w, a, b);
      w.relations[k] = {
        trust: num(r.trust, base.trust, 0, 100),
        affinity: num(r.affinity, base.affinity, -100, 100),
        threat: num(r.threat, base.threat, 0, 100),
        tension: num(r.tension, base.tension, 0, 100),
        influence: num(r.influence, base.influence, 0, 100),
        credit: num(r.credit, base.credit, 0, 100),
        recognized: r.recognized !== false,
        embassy: r.embassy !== false,
        severed: r.severed === true,
        manual: manualOf(str(r.manual)) ?? "",
        events: arr(r.events).map(obj).filter((e) => known(e.by)).slice(0, 24).map((e) => ({ month: num(e.month, 0), kind: str(e.kind, 60), by: str(e.by) }))
      };
    }
    for (const v of arr(s.dependencies)) {
      const d = obj(v), lord = str(d.lord), subject = str(d.subject), kind = str(d.kind);
      const rights = obj(d.rights), preset2 = kinds$1[kind] ?? kinds$1.custom;
      if (linkError(w, lord, subject) || !str(d.id)) continue;
      w.dependencies.push({
        id: str(d.id),
        lord,
        subject,
        kind: kinds$1[kind] ? kind : "custom",
        label: str(d.label, 60),
        rights: Object.fromEntries(rightIds.map((k, i) => [k, num(rights[k], preset2[0][i], 0, 100)])),
        garrison: d.garrison === true,
        tribute: num(d.tribute, 0, -10, 20),
        supply: supply(d.supply),
        war: d.war === true,
        loyal: num(d.loyal, 40, 0, 100),
        independence: num(d.independence, 25, 0, 100),
        demand: d.demand === "autonomy" || d.demand === "independence" ? d.demand : "",
        since: num(d.since, 0),
        source: d.source === "ranking" ? "ranking" : "game"
      });
    }
    const stages2 = ["negotiating", "agreed", "ratifying", "force", "rejected", "breached", "terminated", "expired"];
    const steps = ["executive", "legislature", "super", "referendum", "head"];
    for (const v of arr(s.treaties)) {
      const t = obj(v), parties2 = [...new Set(arr(t.parties).filter(known))];
      const own = supply(t.supply), route = obj(t.supply);
      const cargo = own && parties2.includes(str(route.from)) && parties2.includes(str(route.to)) && route.from !== route.to ? { from: str(route.from), to: str(route.to), ...own } : null;
      const clauses = clauseIds.filter((c) => arr(t.clauses).includes(c) && (c !== "supply" || cargo));
      if (parties2.length < 2 || !clauses.length || !str(t.id) || !stages2.includes(str(t.stage))) continue;
      const mine = (row, read) => Object.fromEntries(Object.entries(obj(row)).flatMap(([k, x]) => {
        const y = parties2.includes(k) || k.startsWith("end:") ? read(x) : null;
        return y == null ? [] : [[k, y]];
      }));
      const breach2 = obj(t.breach);
      const treaty = {
        id: str(t.id),
        kind: treatyKinds[str(t.kind)] ? str(t.kind) : "custom",
        name: str(t.name, 80),
        proposer: parties2.includes(str(t.proposer)) ? str(t.proposer) : parties2[0],
        parties: parties2,
        clauses,
        supply: cargo,
        term: num(t.term, 0, 0, 1200),
        renewable: t.renewable !== false,
        stage: str(t.stage),
        rounds: num(t.rounds, 0, 0),
        opened: num(t.opened, 0),
        signed: mine(t.signed, (x) => x === true ? true : null),
        ratified: mine(t.ratified, (x) => {
          const r = obj(x), list2 = arr(r.steps).filter((k) => steps.includes(k));
          return { steps: list2, done: list2.slice(0, arr(r.done).length), result: r.result === "pass" || r.result === "fail" ? r.result : "" };
        }),
        since: typeof t.since === "number" ? t.since : null,
        until: typeof t.until === "number" ? t.until : null,
        origin: mine(t.origin, (x) => ({ democracy: num(obj(x).democracy, 50, 0, 100), might: num(obj(x).might, 1, 1e-6) })),
        breach: known(breach2.by) ? { by: breach2.by, month: num(breach2.month, 0) } : null,
        history: arr(t.history).map(obj).filter((h) => known(h.by)).map((h) => ({ month: num(h.month, 0), kind: str(h.kind, 40), by: str(h.by), ...h.detail ? { detail: str(h.detail, 80) } : {} }))
      };
      if (treaty.stage === "breached" && !treaty.breach) treaty.stage = "terminated";
      if (treaty.stage === "ratifying" && parties2.some((p) => !treaty.ratified[p]?.steps.length)) treaty.stage = "agreed";
      w.treaties.push(treaty);
    }
    const measures2 = (v) => arr(v).map(obj).filter((m) => measureIds.includes(m.type) && (m.type !== "embargo" || goodIds.has(str(m.good)))).map((m) => ({ type: m.type, level: num(m.level, 50, 1, 100), ...goodIds.has(str(m.good)) ? { good: str(m.good) } : {} }));
    for (const v of arr(s.organizations)) {
      const o = obj(v), members2 = {};
      for (const [k, x] of Object.entries(obj(o.members))) if (known(k)) {
        const m = obj(x);
        members2[k] = { status: ["full", "associate", "observer", "suspended"].includes(str(m.status)) ? str(m.status) : "full", since: num(m.since, 0), weight: num(m.weight, 1, 0, 1e6) };
      }
      if (!str(o.id) || !Object.keys(members2).length) continue;
      const join = obj(o.join), own = (x) => arr(x).filter((k) => known(k) && !!members2[k]);
      w.organizations.push({
        id: str(o.id),
        kind: str(o.kind, 40),
        name: str(o.name, 80),
        purpose: str(o.purpose, 500),
        charter: str(o.charter, 4e3),
        members: members2,
        chair: members2[str(o.chair)] ? str(o.chair) : Object.keys(members2)[0],
        permanent: own(o.permanent),
        rotating: own(o.rotating),
        veto: o.veto === true,
        weight: ["equal", "population", "economy", "dues", "custom"].includes(str(o.weight)) ? str(o.weight) : "equal",
        pass: ["simple", "super", "unanimous", "double"].includes(str(o.pass)) ? str(o.pass) : "simple",
        threshold: num(o.threshold, 50, 0, 100),
        people: num(o.people, 65, 0, 100),
        dues: num(o.dues, 0, 0, 5),
        budget: num(o.budget, 0, 0),
        policies: clauseIds.filter((c) => arr(o.policies).includes(c)),
        council: o.council === true,
        join: { democracy: num(join.democracy, 0, 0, 100), trust: num(join.trust, 0, 0, 100) },
        resolutions: arr(o.resolutions).map(obj).filter((r) => str(r.id) && known(r.proposer) && (!r.target || known(r.target))).slice(0, 60).map((r) => ({
          id: str(r.id),
          kind: str(r.kind, 20),
          title: str(r.title, 120),
          proposer: str(r.proposer),
          target: str(r.target),
          value: str(r.value, 40),
          measures: measures2(r.measures),
          month: num(r.month, 0),
          votes: Object.fromEntries(Object.entries(obj(r.votes)).filter(([k, x]) => known(k) && ["yea", "nay", "abs"].includes(x))),
          result: r.result && typeof r.result === "object" ? {
            yea: 0,
            nay: 0,
            abs: 0,
            total: 0,
            required: 0,
            countYea: 0,
            peopleYea: 0,
            pass: false,
            ...r.result,
            vetoed: arr(obj(r.result).vetoed).filter(known)
          } : null
        }))
      });
    }
    for (const v of arr(s.sanctions)) {
      const x = obj(v), target2 = str(x.target), senders = [...new Set(arr(x.senders).filter(known))].filter((k) => k !== target2), list2 = measures2(x.measures);
      if (!str(x.id) || !known(target2) || !senders.length || !list2.length) continue;
      w.sanctions.push({
        id: str(x.id),
        target: target2,
        senders,
        measures: list2,
        since: num(x.since, 0),
        until: typeof x.until === "number" ? x.until : null,
        reason: str(x.reason, 200),
        org: w.organizations.some((o) => o.id === x.org) ? str(x.org) : ""
      });
    }
    for (const [id, v] of Object.entries(obj(s.synced))) if (known(id)) {
      const x = obj(v);
      w.synced[id] = { score: num(x.score, 0, 0, 1e5), relation: str(x.relation), bloc: str(x.bloc) };
    }
    w.log = arr(s.log).map(obj).filter((e) => known(e.actor) && known(e.target)).slice(0, 460);
    w.market = readMarket(w, s.market);
    if (!Object.keys(w.market.cells).length) openMarket(w);
    return w;
  }
  const cellKeys = ["cap", "stock", "price", "orders"];
  const reportKeys = ["start", "made", "imports", "used", "exports", "loss", "end", "need", "unmet", "planned", "buy"];
  function readMarket(w, value) {
    const m = obj(value), out = noMarket();
    const fine = (v, keys) => keys.every((k) => typeof obj(v)[k] === "number" && Number.isFinite(obj(v)[k]) && obj(v)[k] >= 0);
    const open2 = (v, keys) => {
      const list2 = Array.isArray(v) && v.length === keys.length ? v : [];
      return list2.length && list2.every((x) => typeof x === "number" && Number.isFinite(x) && x >= 0) ? Object.fromEntries(keys.map((k, i) => [k, list2[i]])) : null;
    };
    for (const id of Object.keys(w.countries)) {
      const row = obj(obj(m.cells)[id]), base = obj(m.base)[id], rep = obj(obj(m.reports)[id]), flow = obj(obj(m.flows)[id]);
      if (!w.goods.every((g2) => open2(row[g2.id], cellKeys)) || !fine(base, ["output", "prices", "gdp", "exports", "imports"])) return noMarket();
      out.cells[id] = Object.fromEntries(w.goods.map((g2) => [g2.id, open2(row[g2.id], cellKeys)]));
      out.base[id] = { ...base };
      out.reports[id] = Object.fromEntries(w.goods.flatMap((g2) => {
        const r = open2(rep[g2.id], reportKeys);
        return r ? [[g2.id, r]] : [];
      }));
      out.level[id] = num(obj(m.level)[id], 1, 0.2, 5);
      out.flows[id] = Object.fromEntries(w.goods.flatMap((g2) => {
        const list2 = arr(flow[g2.id]).filter((x) => Array.isArray(x) && !!w.countries[x[0]] && x[0] !== id && num(x[1], -1) > 0);
        return list2.length ? [[g2.id, list2.map(([k, q]) => [k, q])]] : [];
      }));
    }
    return out;
  }
  function saved(w) {
    const pack = (rows2, keys) => Object.fromEntries(Object.entries(rows2).map(([id, row]) => [id, Object.fromEntries(Object.entries(row).map(([g2, v]) => [g2, keys.map((k) => v[k])]))]));
    const market = { ...w.market, cells: pack(w.market.cells, cellKeys), reports: pack(w.market.reports, reportKeys) };
    return JSON.parse(JSON.stringify({ ...w, market }, (_, v) => typeof v === "number" && !Number.isInteger(v) ? Number(v.toPrecision(7)) : v));
  }
  const index$1 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    actionIds,
    actions,
    admit,
    advance: advance$1,
    advanceTrade,
    agree,
    amend,
    answer,
    appraise,
    autonomy,
    breach,
    breachRisk,
    budgetCost,
    cast,
    clauseIds,
    cleanGood,
    cleanInputs,
    closeness,
    complement,
    conditions,
    coupReaction,
    createWorld,
    defaultGoods,
    defaultInputs,
    dependence,
    distance,
    domesticSupport,
    dues,
    economyInput,
    estimate,
    fillProfiles,
    financePressure,
    forgive,
    found,
    gravity,
    impose,
    inForce,
    interfere,
    joinError,
    key,
    kindIds,
    kinds: kinds$1,
    labelledRows,
    leave,
    lift,
    limits,
    link,
    linkError,
    linkOf,
    logistic: logistic$1,
    lordOf,
    makeCountry: country,
    measureIds,
    memberStatus: status,
    membersOf,
    membershipsOf,
    mergeCountries,
    might,
    motion,
    neutral,
    nextStep,
    obstacle,
    openMarket,
    orgKindIds,
    orgKinds,
    partners,
    passes,
    pending,
    perform,
    politicalEffect,
    position,
    pressure,
    profile,
    propose,
    ratify,
    reject,
    relation,
    removeCountry,
    requirements,
    resolutionKinds,
    resolve,
    response,
    restore,
    right,
    rightIds,
    ruleFor,
    salient,
    sanctionsOn,
    saved,
    setGoods,
    setManual,
    setRight,
    setSize,
    sever,
    shift,
    sign,
    similarity,
    simulate,
    sizeOf,
    stateVector,
    status: status$1,
    supplyRisk,
    syncRows,
    tally: tally$1,
    target,
    terminate,
    tied,
    tradeEffect,
    trait,
    treatyError,
    treatyKindIds,
    treatyKinds,
    unionChance,
    vetoers,
    voteWeight,
    voters,
    warView
  }, Symbol.toStringTag, { value: "Module" }));
  const identity$1 = [1, 0, 0, 1, 0, 0];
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
    let m = identity$1;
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
    const grow = Math.sqrt(Math.max(1, x * x / (rx * rx) + y * y / (ry * ry)));
    rx *= grow;
    ry *= grow;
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
    const rings = [];
    let ring = [], p = [0, 0], start = [0, 0], control = null, last = "";
    const curve = (points) => {
      const all = [p, ...points], n = 5;
      for (let i = 1; i <= n; i++) {
        let row = all;
        while (row.length > 1)
          row = row.slice(1).map((b, j) => [row[j][0] + (b[0] - row[j][0]) * i / n, row[j][1] + (b[1] - row[j][1]) * i / n]);
        ring.push(row[0]);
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
          rings.push(ring);
          p = start = at(0);
          ring.push(p);
        } else {
          if (last === "z" || !rings.length) {
            ring = [p];
            start = p;
            rings.push(ring);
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
    return rings;
  }
  function outline(shape) {
    const a = shape.attrs ?? {}, n = (k) => Number.parseFloat(String(a[k] ?? 0)) || 0;
    let rings = [];
    if (shape.tag === "path") rings = path(String(a.d ?? ""));
    else if (shape.tag === "polygon" || shape.tag === "polyline") {
      const v = numbers(a.points);
      rings = [Array.from({ length: v.length >> 1 }, (_, i) => [v[i * 2], v[i * 2 + 1]])];
    } else if (shape.tag === "rect") {
      const [x, y, w, h] = ["x", "y", "width", "height"].map(n);
      rings = [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]];
    } else if (shape.tag === "circle") rings = [ellipse(n("cx"), n("cy"), n("r"), n("r"))];
    else if (shape.tag === "ellipse") rings = [ellipse(n("cx"), n("cy"), n("rx"), n("ry"))];
    const m = transform(a.transform);
    return rings.map((r) => r.map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).filter((r) => r.length > 2);
  }
  function measure(key2, rings) {
    let area = 0, x = 0, y = 0, perimeter = 0;
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const r of rings)
      r.forEach((a, i) => {
        const b = r[(i + 1) % r.length], cross = a[0] * b[1] - b[0] * a[1];
        area += cross / 2;
        x += (a[0] + b[0]) * cross / 6;
        y += (a[1] + b[1]) * cross / 6;
        perimeter += Math.hypot(a[0] - b[0], a[1] - b[1]);
        box[0] = Math.min(box[0], a[0]);
        box[1] = Math.min(box[1], a[1]);
        box[2] = Math.max(box[2], a[0]);
        box[3] = Math.max(box[3], a[1]);
      });
    if (!rings.length) return { key: key2, area: 0, perimeter: 0, x: 0, y: 0, box: [0, 0, 0, 0] };
    const inside = Math.abs(area) > 1e-9;
    return {
      key: key2,
      area: Math.abs(area),
      perimeter,
      box,
      x: inside ? x / area : (box[0] + box[2]) / 2,
      y: inside ? y / area : (box[1] + box[3]) / 2
    };
  }
  const reach = (g2, limit) => Math.min(limit, 0.12 * Math.sqrt(g2.area || 1));
  function touching(a, b, limit) {
    const near = reach(a.geo, limit);
    const [x1, y1, x2, y2] = b.geo.box, [u1, v1, u2, v2] = a.geo.box;
    if (u1 > x2 + near || u2 < x1 - near || v1 > y2 + near || v2 < y1 - near) return 0;
    const lines2 = [];
    for (const r of b.rings)
      for (let i = 0; i < r.length; i++) {
        const p = r[i], q = r[i + 1] ?? r[0];
        if (Math.max(p[0], q[0]) < u1 - near || Math.min(p[0], q[0]) > u2 + near || Math.max(p[1], q[1]) < v1 - near || Math.min(p[1], q[1]) > v2 + near) continue;
        const dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy;
        lines2.push(p[0], p[1], dx, dy, l ? 1 / l : 0);
      }
    if (!lines2.length) return 0;
    const close = (x, y) => {
      for (let i = 0; i < lines2.length; i += 5) {
        const px = x - lines2[i], py = y - lines2[i + 1], dx = lines2[i + 2], dy = lines2[i + 3];
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) * lines2[i + 4]));
        if ((px - t * dx) ** 2 + (py - t * dy) ** 2 <= near * near) return true;
      }
      return false;
    };
    let length = 0;
    for (const r of a.rings) for (let i = 0; i < r.length; i++) length += Math.hypot((r[i + 1] ?? r[0])[0] - r[i][0], (r[i + 1] ?? r[0])[1] - r[i][1]);
    const step2 = Math.max(length / 180, 1e-6);
    let hits = 0, carry = 0;
    for (const r of a.rings)
      for (let i = 0; i < r.length; i++) {
        const p = r[i], q = r[i + 1] ?? r[0], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        for (let t = step2 - carry; t <= l; t += step2) {
          const x = p[0] + (q[0] - p[0]) * t / l, y = p[1] + (q[1] - p[1]) * t / l;
          if (x >= x1 - near && x <= x2 + near && y >= y1 - near && y <= y2 + near && close(x, y)) hits++;
        }
        carry = (carry + l) % step2;
      }
    return hits * step2;
  }
  function coarse(rings, size) {
    const least = 0.02 * size;
    return rings.map((r) => {
      const out = [r[0]];
      for (const p of r) {
        const q = out[out.length - 1];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= least) out.push(p);
      }
      return out;
    }).filter((r) => r.length > 2).sort((a, b) => b.length - a.length).slice(0, 40);
  }
  function components(nodes, next) {
    const left = new Set(nodes), parts = [];
    for (const first of nodes) {
      if (!left.delete(first)) continue;
      const part = [first];
      for (let i = 0; i < part.length; i++)
        for (const j of next(part[i])) if (left.delete(j)) part.push(j);
      parts.push(part);
    }
    return parts;
  }
  function links(parts, geo) {
    const pairs = [], groups = parts.map((p) => p.slice()).sort((a, b) => b.length - a.length);
    const main = groups.shift();
    if (!main) return pairs;
    while (groups.length) {
      let best = [Infinity, 0, 0, 0];
      groups.forEach((g2, k) => {
        for (const i of g2) for (const j of main) {
          const a = geo[i].box, b = geo[j].box;
          const d = Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3])) + 0.05 * Math.hypot(geo[i].x - geo[j].x, geo[i].y - geo[j].y);
          if (d < best[0]) best = [d, i, j, k];
        }
      });
      pairs.push([best[1], best[2]]);
      main.push(...groups.splice(best[3], 1)[0]);
    }
    return pairs;
  }
  function buildGraph(shapes) {
    const items = shapes.map((s) => {
      const rings = outline(s);
      const geo2 = measure(s.key, rings);
      return { geo: geo2, rings: coarse(rings, Math.sqrt(geo2.area)) };
    });
    const geo = items.map((i) => i.geo), drawn = geo.filter((g2) => g2.area > 0);
    const limit = drawn.length ? 6e-3 * Math.hypot(
      Math.max(...drawn.map((g2) => g2.box[2])) - Math.min(...drawn.map((g2) => g2.box[0])),
      Math.max(...drawn.map((g2) => g2.box[3])) - Math.min(...drawn.map((g2) => g2.box[1]))
    ) : 0;
    const border = geo.map(() => /* @__PURE__ */ new Map()), bridge = geo.map(() => /* @__PURE__ */ new Map());
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const [a, b] = geo[i].area <= geo[j].area ? [items[i], items[j]] : [items[j], items[i]];
        if (!a.geo.area) continue;
        const shared = touching(a, b, limit);
        if (shared - 2 * reach(a.geo, limit) >= 0.01 * a.geo.perimeter) {
          border[i].set(j, shared);
          border[j].set(i, shared);
        }
      }
    for (const [i, j] of links(components(geo.map((_, i2) => i2), (i2) => border[i2].keys()), geo)) {
      bridge[i].set(j, 0);
      bridge[j].set(i, 0);
    }
    return { geo, border, bridge };
  }
  const geometry = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    buildGraph,
    components,
    links,
    outline
  }, Symbol.toStringTag, { value: "Module" }));
  const finite = (v, low = 0) => typeof v === "number" && Number.isFinite(v) && v > low ? v : low;
  const tally = (votes, add, w) => {
    for (const id in add) votes[id] = (votes[id] ?? 0) + finite(add[id]) * w;
  };
  function members(plan) {
    const map = /* @__PURE__ */ new Map();
    for (const [unit, id] of Object.entries(plan.of)) {
      const list2 = map.get(id);
      if (list2) list2.push(unit);
      else map.set(id, [unit]);
    }
    return map;
  }
  function identity(seats2) {
    return { of: Object.fromEntries(Object.keys(seats2).map((k) => [k, k])), seats: { ...seats2 } };
  }
  function normalize(plan, units) {
    const byId = new Map(units.map((u) => [u.id, u])), of = {}, seats2 = {}, names = {};
    const groups = /* @__PURE__ */ new Map();
    for (const u of units) {
      const id = plan.of[u.id] ?? u.id;
      groups.set(id, [...groups.get(id) ?? [], u]);
    }
    for (const [id, list2] of groups) {
      const head = list2.some((u) => u.id === id) && byId.has(id) ? id : list2.reduce((a, b) => b.pop > a.pop ? b : a).id;
      for (const u of list2) of[u.id] = head;
      seats2[head] = Math.max(0, Math.round(finite(plan.seats[id])));
      if (plan.names?.[id]) names[head] = plan.names[id];
    }
    return { of, seats: seats2, ...Object.keys(names).length ? { names } : {} };
  }
  function rows(plan, units, graph) {
    const at = new Map(units.map((u, i) => [u.id, i])), total2 = units.reduce((n, u) => n + finite(u.pop), 0);
    const all = Object.values(plan.seats).reduce((n, v) => n + v, 0), quota = all ? total2 / all : 0;
    return [...members(plan)].map(([id, list2]) => {
      const idx = list2.map((k) => at.get(k)).filter((i) => i != null);
      const votes = {}, inside = new Set(idx), regions = /* @__PURE__ */ new Set();
      let pop = 0, voters2 = 0, area = 0, perimeter = 0;
      for (const i of idx) {
        const u = units[i];
        pop += finite(u.pop);
        voters2 += finite(u.voters);
        tally(votes, u.votes, finite(u.voters));
        if (u.region) regions.add(u.region);
        if (!graph) continue;
        area += graph.geo[i].area;
        perimeter += graph.geo[i].perimeter;
        for (const [j, shared] of graph.border[i]) if (inside.has(j)) perimeter -= shared;
      }
      const parts = graph ? components(idx, (i) => graph.border[i].keys()).length : 1;
      const joined = graph && parts > 1 ? components(idx, function* (i) {
        yield* graph.border[i].keys();
        yield* graph.bridge[i].keys();
      }).length : 1;
      const seats2 = plan.seats[id] ?? 0;
      return {
        id,
        units: list2,
        pop,
        voters: voters2,
        seats: seats2,
        votes,
        area,
        perimeter,
        deviation: seats2 && quota ? pop / seats2 / quota - 1 : 0,
        compactness: perimeter > 0 ? Math.min(1, 4 * Math.PI * area / perimeter ** 2) : 0,
        parts,
        island: parts > 1 && joined === 1,
        regions: [...regions]
      };
    });
  }
  function audit(list2, rules, seats2) {
    const out = [], sum2 = list2.reduce((n, r) => n + r.seats, 0);
    if (seats2 != null && sum2 !== seats2) out.push({ kind: "seats", id: "", value: sum2 - seats2 });
    for (const r of list2) {
      if (!r.seats) continue;
      const single = r.units.length === 1;
      if (Math.abs(r.deviation) * 100 > rules.tolerance + 1e-6)
        out.push({ kind: single && r.deviation > 0 ? "indivisible" : "deviation", id: r.id, value: r.deviation * 100 });
      if (r.seats < rules.min || r.seats > rules.max)
        out.push({ kind: single && r.seats > rules.max ? "indivisible" : "magnitude", id: r.id, value: r.seats });
      if (rules.contiguous && r.parts > 1) out.push({ kind: r.island && rules.islands ? "island" : "gap", id: r.id, value: r.parts });
      if (rules.regions && r.regions.length > 1) out.push({ kind: "region", id: r.id, value: r.regions.length });
    }
    return out;
  }
  function apportion(weights, seats2, min = 1, caps) {
    const out = weights.map(() => min);
    let left = seats2 - min * weights.length;
    if (left < 0 || !weights.length) return null;
    while (left-- > 0) {
      let best = -1, high = -1;
      for (let i = 0; i < out.length; i++) {
        if (caps && out[i] >= caps[i]) continue;
        const v = finite(weights[i]) / (out[i] + 0.5);
        if (v > high) {
          high = v;
          best = i;
        }
      }
      if (best < 0) return null;
      out[best]++;
    }
    return out;
  }
  function project(list2, run2) {
    const seats2 = {}, wins = {};
    for (const r of list2) {
      const field = Object.entries(r.votes).filter(([id]) => !run2 || run2(id)).map(([id, w]) => ({ id, w }));
      if (!r.seats || !field.some((f) => f.w > 0)) continue;
      const won = wins[r.id] = {};
      for (const id of districtWinners(field, r.seats, () => 0, () => 0)) {
        won[id] = (won[id] ?? 0) + 1;
        seats2[id] = (seats2[id] ?? 0) + 1;
      }
    }
    return { seats: seats2, wins };
  }
  function move(plan, units, unit, to) {
    return normalize({ ...plan, of: { ...plan.of, [unit]: to } }, units);
  }
  function merge(plan, units, a, b) {
    if (a === b) return plan;
    const of = Object.fromEntries(Object.entries(plan.of).map(([k, id]) => [k, id === b ? a : id]));
    const seats2 = { ...plan.seats, [a]: (plan.seats[a] ?? 0) + (plan.seats[b] ?? 0) };
    delete seats2[b];
    return normalize({ ...plan, of, seats: seats2 }, units);
  }
  function split(plan, units, graph, id, random) {
    const idx = units.map((_, i) => i).filter((i) => plan.of[units[i].id] === id), seats2 = plan.seats[id] ?? 0;
    if (idx.length < 2 || seats2 < 2) return plan;
    const cut = bisect(idx, seats2, { units, graph, rules: { min: 1, max: 1, tolerance: 0, regions: false, contiguous: true, islands: true }, random }, 40);
    if (!cut) return plan;
    const of = { ...plan.of }, next = { ...plan.seats };
    delete next[id];
    cut.forEach(([part, n]) => {
      const head = part.some((i) => units[i].id === id) ? id : units[part[0]].id;
      part.forEach((i) => {
        of[units[i].id] = head;
      });
      next[head] = n;
    });
    return normalize({ ...plan, of, seats: next }, units);
  }
  function reapportion(plan, units, rules, seats2) {
    const list2 = rows(plan, units);
    const given = spread(list2.map((r) => r.pop), list2.map((r) => r.units.length), rules, seats2);
    return given ? { ...plan, seats: Object.fromEntries(list2.map((r, i) => [r.id, given[i]])) } : plan;
  }
  function spread(pops, sizes, rules, seats2) {
    const total2 = pops.reduce((a, b) => a + b, 0), quota = total2 / seats2;
    for (let extra = 0; extra < 40; extra++)
      for (const low of [rules.min, 1]) {
        const caps = pops.map((p, i) => (sizes[i] === 1 ? Math.max(rules.max, Math.ceil(p / quota)) : rules.max) + extra);
        const given = apportion(pops, seats2, low, caps);
        if (given) return given;
      }
    return apportion(pops, seats2, 1) ?? apportion(pops, seats2, 0);
  }
  function bisect(nodes, seats2, job, tries) {
    const { units, graph, rules, random } = job, inside = new Set(nodes);
    const total2 = nodes.reduce((n2, i) => n2 + finite(units[i].pop), 0) || 1, quota = total2 / seats2;
    const edges = [];
    for (const i of nodes) for (const j of graph.border[i].keys()) if (i < j && inside.has(j)) edges.push([i, j]);
    const extra = links(components(nodes, function* (i) {
      for (const j of graph.border[i].keys()) if (inside.has(j)) yield j;
    }), graph.geo);
    let best = null;
    for (let t = 0; t < tries; t++) {
      const root = new Map(nodes.map((i) => [i, i])), tree = new Map(nodes.map((i) => [i, []]));
      const find2 = (i) => {
        let r = i;
        while (root.get(r) !== r) r = root.get(r);
        while (root.get(i) !== r) {
          const n2 = root.get(i);
          root.set(i, r);
          i = n2;
        }
        return r;
      };
      const ranked = edges.map((e) => [random(), e]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
      for (const [i, j] of [...ranked, ...extra]) {
        const a = find2(i), b = find2(j);
        if (a === b) continue;
        root.set(a, b);
        tree.get(i).push(j);
        tree.get(j).push(i);
      }
      const order = [nodes[Math.floor(random() * nodes.length)]], parent = /* @__PURE__ */ new Map([[order[0], -1]]);
      for (let k = 0; k < order.length; k++)
        for (const j of tree.get(order[k])) if (!parent.has(j)) {
          parent.set(j, order[k]);
          order.push(j);
        }
      const pop = /* @__PURE__ */ new Map(), count2 = /* @__PURE__ */ new Map();
      for (let k = order.length - 1; k > 0; k--) {
        const i = order[k], p = parent.get(i);
        const w = (pop.get(i) ?? 0) + finite(units[i].pop), c = (count2.get(i) ?? 0) + 1;
        pop.set(p, (pop.get(p) ?? 0) + w);
        count2.set(p, (count2.get(p) ?? 0) + c);
        const low = seats2 >= 2 * rules.min ? Math.max(1, rules.min) : 1, high = seats2 - low;
        const n2 = Math.max(low, Math.min(high, Math.round(w / quota)));
        const error = Math.max(Math.abs(w / n2 / quota - 1), Math.abs((total2 - w) / (seats2 - n2) / quota - 1)) + 0.04 * Math.abs(n2 / seats2 - 0.5);
        if (best && error >= best.error) continue;
        const part2 = /* @__PURE__ */ new Set([i]);
        for (let q = k; q < order.length; q++) if (part2.has(parent.get(order[q]))) part2.add(order[q]);
        best = { error, part: part2, seats: n2 };
      }
    }
    if (!best) return null;
    const { part, seats: n } = best;
    return [[[...part], n], [nodes.filter((i) => !part.has(i)), seats2 - n]];
  }
  function carve(nodes, seats2, job) {
    const { min, max } = job.rules;
    if (nodes.length < 2 || seats2 < 2 || seats2 <= max && seats2 < 2 * Math.max(min, Math.ceil(max / 2) + 1)) return [[nodes, seats2]];
    const cut = bisect(nodes, seats2, job, nodes.length > 60 ? 6 : 14);
    return cut ? cut.flatMap(([part, n]) => carve(part, n, job)) : [[nodes, seats2]];
  }
  function draw(job) {
    const { units, rules, seats: seats2 } = job, all = units.map((_, i) => i).filter((i) => units[i].pop > 0);
    if (!all.length || seats2 < 1) return null;
    const groups = /* @__PURE__ */ new Map();
    for (const i of all) {
      const k = rules.regions ? units[i].region ?? "" : "";
      groups.set(k, [...groups.get(k) ?? [], i]);
    }
    let lots = [...groups.values()];
    let given = apportion(lots.map((l) => l.reduce((n, i) => n + units[i].pop, 0)), seats2);
    if (!given) {
      lots = [all];
      given = [seats2];
    }
    const pieces = lots.flatMap((l, k) => carve(l, given[k], job));
    const plan = { of: {}, seats: {} };
    for (const [part, n] of pieces) {
      const head = part.reduce((a, b) => units[b].pop > units[a].pop ? b : a);
      for (const i of part) plan.of[units[i].id] = units[head].id;
      plan.seats[units[head].id] = n;
    }
    for (const u of units) plan.of[u.id] ??= u.id;
    for (const id of new Set(Object.values(plan.of))) plan.seats[id] ??= 0;
    return plan;
  }
  function rebalance(job) {
    const { units, graph, rules, seats: seats2 } = job;
    if (Object.keys(job.plan.seats).length * rules.min > seats2) return draw(job) ?? job.plan;
    let plan = reapportion(normalize(job.plan, units), units, rules, seats2);
    for (let n = 0; n < 12; n++) {
      const list2 = rows(plan, units, graph), small = list2.filter((r) => r.seats && r.deviation * 100 < -rules.tolerance * 1.5).sort((a, b) => a.deviation - b.deviation);
      let done = false;
      for (const r of small) {
        const near = neighbours(plan, units, graph, r.id).map((id) => list2.find((x) => x.id === id)).filter((x) => x?.seats && (!rules.regions || [.../* @__PURE__ */ new Set([...x.regions, ...r.regions])].length < 2));
        const share2 = list2.reduce((a, x) => a + x.pop, 0) / seats2;
        const fit2 = near.map((x) => {
          const n2 = Math.max(1, Math.round((x.pop + r.pop) / share2));
          return { x, n: n2, error: Math.abs((x.pop + r.pop) / n2 / share2 - 1) };
        }).filter((f) => f.n <= rules.max && f.error * 100 <= rules.tolerance).sort((a, b) => a.error - b.error)[0];
        if (!fit2 || fit2.n >= fit2.x.seats + r.seats) continue;
        const next = reapportion(merge(plan, units, fit2.x.id, r.id), units, rules, seats2);
        if (strain(next, units, rules) >= strain(plan, units, rules)) continue;
        plan = next;
        done = true;
        break;
      }
      if (!done) break;
    }
    return refine({ ...job, plan, steps: Math.min(4e3, units.length * 12), keep: job.plan });
  }
  const strain = (plan, units, rules) => rows(plan, units).reduce((n, r) => n + Math.max(0, Math.abs(r.deviation) * 100 - rules.tolerance) ** 2, 0);
  function neighbours(plan, units, graph, id) {
    const out = /* @__PURE__ */ new Set();
    units.forEach((u, i) => {
      if (plan.of[u.id] !== id) return;
      for (const map of [graph.border[i], graph.bridge[i]])
        for (const j of map.keys()) if (plan.of[units[j].id] !== id) out.add(plan.of[units[j].id]);
    });
    return [...out];
  }
  function refine(job) {
    const { units, graph, rules, random, keep } = job, n = units.length;
    const total2 = units.reduce((a, u) => a + finite(u.pop), 0);
    const ids = [...new Set(Object.values(job.plan.of))], at = new Map(ids.map((id, k) => [id, k]));
    const home = units.map((u) => at.get(job.plan.of[u.id])), seats2 = ids.map((id) => job.plan.seats[id] ?? 0);
    const origin = keep ? units.map((u) => keep.of[u.id]) : null;
    const anchor = units.map((u) => u.id);
    const quota = total2 / (seats2.reduce((a, b) => a + b, 0) || 1), bloc = new Set(job.bloc ?? []);
    const names = [...new Set(units.flatMap((u) => Object.keys(u.votes)))];
    const votes = units.map((u) => names.map((p) => finite(u.votes[p]) * finite(u.voters)));
    const pop = ids.map(() => 0), size = ids.map(() => 0), held = ids.map(() => names.map(() => 0));
    units.forEach((u, i) => {
      const d = home[i];
      pop[d] += finite(u.pop);
      size[d]++;
      votes[i].forEach((v, p) => {
        held[d][p] += v;
      });
    });
    const side = names.map((p) => bloc.has(p));
    const fitness = (d, p, v) => {
      if (!seats2[d]) return 0;
      const off = Math.max(0, Math.abs(p / seats2[d] / quota - 1) * 100 - rules.tolerance);
      let value = -0.02 * off * off - 0.02 * Math.abs(p / seats2[d] / quota - 1);
      if (!bloc.size) return value;
      let mine = 0, other = 0, sum2 = 0, all = 0;
      v.forEach((x, k) => {
        all += x;
        if (side[k]) {
          mine = Math.max(mine, x);
          sum2 += x;
        } else other = Math.max(other, x);
      });
      if (!all) return value;
      if (seats2[d] === 1) value += 1 / (1 + Math.exp(-(mine - other) / all / 0.025));
      else {
        const got = project([{ id: "d", seats: seats2[d], votes: Object.fromEntries(names.map((name, k) => [name, v[k]])) }]).seats;
        value += names.reduce((a, name, k) => a + (side[k] ? got[name] ?? 0 : 0), 0) + 0.3 * sum2 / all;
      }
      return value;
    };
    const score2 = ids.map((_, d) => fitness(d, pop[d], held[d]));
    const edges = function* (i) {
      yield* graph.border[i].keys();
      yield* graph.bridge[i].keys();
    };
    const whole = (start, d) => {
      const seen = /* @__PURE__ */ new Set([start]), queue2 = [start];
      for (let q = 0; q < queue2.length; q++) for (const j of edges(queue2[q])) if (home[j] === d && !seen.has(j)) {
        seen.add(j);
        queue2.push(j);
      }
      return seen.size === size[d];
    };
    const touches = (i, d) => {
      for (const j of graph.border[i].keys()) if (home[j] === d) return true;
      return false;
    };
    const cut = (i, d) => {
      let c = 0;
      for (const j of graph.border[i].keys()) if (home[j] !== d) c++;
      return c;
    };
    const strayed = (i, d) => origin && origin[i] !== ids[d] ? 0.05 : 0;
    const transfer2 = (i, from, to) => {
      const u = finite(units[i].pop);
      pop[from] -= u;
      pop[to] += u;
      size[from]--;
      size[to]++;
      votes[i].forEach((v, p) => {
        held[from][p] -= v;
        held[to][p] += v;
      });
      home[i] = to;
    };
    for (let step2 = 0; step2 < job.steps; step2++) {
      const heat = 0.15 * (1 - step2 / job.steps) ** 2 + 1e-4;
      const i = Math.floor(random() * n), from = home[i], pick = random(), luck = random();
      const options = [...graph.border[i].keys()].filter((j2) => home[j2] !== from && seats2[home[j2]]);
      if (!options.length || !seats2[from]) continue;
      const beside = options[Math.floor(pick * options.length)], to = home[beside];
      const swap = size[from] < 2 || random() < 0.5;
      let j = beside;
      if (swap) {
        if (size[from] < 2 && size[to] < 2) continue;
        const back = [];
        for (let k = 0; k < n; k++) if (home[k] === to && touches(k, from)) back.push(k);
        j = back[Math.floor(random() * back.length)];
        if (rules.regions && units[j].region !== units[i].region) continue;
      }
      if (rules.regions && units[i].region !== units[beside].region) continue;
      const before = score2[from] + score2[to] - 0.03 * (cut(i, from) + (swap ? cut(j, to) : 0)) - strayed(i, from) - (swap ? strayed(j, to) : 0);
      transfer2(i, from, to);
      if (swap) transfer2(j, to, from);
      const a = fitness(from, pop[from], held[from]), b = fitness(to, pop[to], held[to]);
      const after = a + b - 0.03 * (cut(i, to) + (swap ? cut(j, from) : 0)) - strayed(i, to) - (swap ? strayed(j, from) : 0);
      const rest = swap ? j : home.indexOf(from);
      const linked = (k) => size[home[k]] === 1 || touches(k, home[k]);
      if ((after >= before || luck < Math.exp((after - before) / heat)) && linked(i) && (!swap || linked(j)) && whole(i, to) && whole(rest, from)) {
        score2[from] = a;
        score2[to] = b;
      } else {
        if (swap) transfer2(j, from, to);
        transfer2(i, to, from);
      }
    }
    return normalize({
      of: Object.fromEntries(anchor.map((id, i) => [id, ids[home[i]]])),
      seats: Object.fromEntries(ids.map((id, d) => [id, seats2[d]])),
      names: job.plan.names
    }, units);
  }
  function ensemble(job) {
    const shares2 = [];
    for (let k = 0; k < job.runs; k++) {
      const plan = draw(job);
      if (!plan) break;
      const { seats: seats2 } = project(rows(plan, job.units)), all = Object.values(seats2).reduce((a, b) => a + b, 0) || 1;
      shares2.push(Object.fromEntries(Object.entries(seats2).map(([id, v]) => [id, v / all])));
    }
    return shares2;
  }
  function changed(a, b, units) {
    const pop = new Map(units.map((u) => [u.id, finite(u.pop)])), before = members(a), total2 = [...pop.values()].reduce((x, y) => x + y, 0) || 1;
    let kept = 0;
    for (const list2 of members(b).values()) {
      const overlap = /* @__PURE__ */ new Map();
      for (const k of list2) {
        const id = a.of[k] ?? k;
        overlap.set(id, (overlap.get(id) ?? 0) + (pop.get(k) ?? 0));
      }
      let best = 0;
      for (const [id, n] of overlap) {
        const whole = (before.get(id) ?? [id]).reduce((x, k) => x + (pop.get(k) ?? 0), 0);
        if (n * 2 > whole) best = Math.max(best, n);
      }
      kept += best;
    }
    return Math.max(0, 1 - kept / total2);
  }
  const districting = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    apportion,
    audit,
    changed,
    draw,
    ensemble,
    identity,
    members,
    merge,
    move,
    neighbours,
    normalize,
    project,
    reapportion,
    rebalance,
    refine,
    rows,
    split,
    tally
  }, Symbol.toStringTag, { value: "Module" }));
  const sum = (v) => v.reduce((a, b) => a + b, 0);
  const share = (v) => {
    const all = sum(Object.values(v).map((x) => Math.max(0, x))) || 1;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Math.max(0, x) / all]));
  };
  const effectiveParties = (v) => 1 / (sum(Object.values(share(v)).map((p) => p * p)) || 1);
  function gallagher(votes, seats2) {
    const v = share(votes), s = share(seats2);
    return 100 * Math.sqrt(sum([.../* @__PURE__ */ new Set([...Object.keys(v), ...Object.keys(s)])].map((k) => ((v[k] ?? 0) - (s[k] ?? 0)) ** 2)) / 2);
  }
  function totals(rows2) {
    const out = {};
    for (const r of rows2) for (const k in r.votes) out[k] = (out[k] ?? 0) + r.votes[k];
    return out;
  }
  function systemOf(rows2, listSeats) {
    const live = rows2.filter((r) => r.seats > 0);
    if (!live.length) return "list";
    if (listSeats > 0) return "mixed";
    return sum(live.filter((r) => r.seats === 1).map((r) => r.seats)) >= 0.95 * sum(live.map((r) => r.seats)) ? "single" : "multi";
  }
  function outlier(value, sample2) {
    const n = sample2.length;
    if (n < 5) return null;
    const mean = sum(sample2) / n, sd = Math.sqrt(sum(sample2.map((x) => (x - mean) ** 2)) / (n - 1));
    return { gap: value - mean, z: (value - mean) / Math.max(sd, 0.01), low: Math.min(...sample2), high: Math.max(...sample2), mean };
  }
  function fairness(x) {
    const rows2 = x.rows.filter((r) => r.seats > 0), system = systemOf(rows2, x.listSeats ?? 0);
    const local = totals(rows2), votes = x.votes ?? local, { seats: won, wins } = project(rows2), seats2 = x.seats ?? won;
    const ranked = Object.entries(share(local)).sort((a2, b2) => b2[1] - a2[1]), top = ranked.slice(0, 2);
    const field = effectiveParties(local), two = sum(top.map((t) => t[1]));
    const single = rows2.length > 0 && rows2.every((r) => r.seats === 1);
    const gate = system === "list" ? ["no", "noDistricts"] : !single ? ["no", "notSingle"] : two < 0.85 || field > 2.6 ? ["no", "notTwoParty"] : rows2.length < 7 ? ["careful", "fewDistricts"] : ["ok", "twoParty"];
    const metrics = [], put = (id, value, fit2, why) => metrics.push({ id, value: fit2 === "no" || value == null || !Number.isFinite(value) ? null : value, fit: value == null ? "no" : fit2, why });
    const people = sum(rows2.map((r) => r.pop)), all = sum(rows2.map((r) => r.seats));
    const places = system === "list" ? ["no", "noDistricts"] : rows2.length < 2 ? ["no", "oneDistrict"] : ["ok", system === "mixed" ? "districtPart" : "anyDistrict"];
    put("malapportionment", people && all ? 50 * sum(rows2.map((r) => Math.abs(r.seats / all - r.pop / people))) : null, ...places);
    const per = rows2.map((r) => r.pop / r.seats).filter((v) => v > 0);
    put("ratio", per.length ? Math.max(...per) / Math.min(...per) : null, ...places);
    put("deviation", rows2.length ? 100 * Math.max(...rows2.map((r) => Math.abs(r.deviation))) : null, ...places);
    let lost = 0, cast2 = 0;
    for (const r of rows2) for (const k in r.votes) {
      cast2 += r.votes[k];
      if (!wins[r.id]?.[k]) lost += r.votes[k];
    }
    put("wasted", cast2 ? 100 * lost / cast2 : null, system === "list" ? "no" : system === "mixed" ? "careful" : "ok", system === "list" ? "noDistricts" : system === "mixed" ? "listCompensates" : "anyDistrict");
    const known = sum(Object.values(votes)) > 0 && sum(Object.values(seats2)) > 0;
    put("gallagher", known ? gallagher(votes, seats2) : null, system === "single" ? "careful" : "ok", system === "single" ? "majoritarian" : "anySystem");
    put("parties", known ? effectiveParties(votes) : null, "ok", "anySystem");
    const [a, b] = [top[0]?.[0], top[1]?.[0]];
    const duel = a != null && b != null ? rows2.map((r) => ({ a: r.votes[a] ?? 0, b: r.votes[b] ?? 0 })).filter((d) => d.a + d.b > 0) : [];
    if (gate[0] === "no" || duel.length < 2) {
      for (const id of ["efficiency", "median", "bias"]) put(id, null, "no", gate[0] === "no" ? gate[1] : "fewDistricts");
    } else {
      const shares2 = duel.map((d) => d.a / (d.a + d.b)), mean = sum(shares2) / shares2.length;
      const safe2 = Math.abs(mean - 0.5) > 0.08;
      const fit2 = gate[0] === "ok" && safe2 ? ["careful", "notCompetitive"] : gate;
      let wa = 0, wb = 0, n = 0;
      for (const d of duel) {
        const half = (d.a + d.b) / 2;
        n += d.a + d.b;
        wa += d.a > d.b ? d.a - half : d.a;
        wb += d.b >= d.a ? d.b - half : d.b;
      }
      put("efficiency", 100 * (wb - wa) / n, ...fit2);
      const order = shares2.slice().sort((p, q) => p - q), m = order.length >> 1;
      put("median", 100 * ((order.length % 2 ? order[m] : (order[m - 1] + order[m]) / 2) - mean), ...fit2);
      const won2 = sum(shares2.map((s) => {
        const v = s - mean + 0.5;
        return Math.abs(v - 0.5) < 1e-9 ? 0.5 : v > 0.5 ? 1 : 0;
      }));
      put("bias", 100 * (won2 / shares2.length - 0.5), ...fit2);
    }
    const shaped = rows2.filter((r) => r.area > 0);
    put("compactness", shaped.length ? sum(shaped.map((r) => r.compactness)) / shaped.length : null, system === "list" ? "no" : "careful", system === "list" ? "noDistricts" : "coast");
    const bloc = new Set(x.bloc ?? []), part = (v) => sum(Object.entries(v).filter(([k]) => bloc.has(k)).map(([, n]) => n));
    const odd = bloc.size && x.neutral && all ? outlier(part(share(won)), x.neutral.map(part)) : null;
    put("outlier", odd ? 100 * odd.gap : null, system === "list" ? "no" : "ok", system === "list" ? "noDistricts" : odd ? "neutralPlans" : "noSample");
    return { system, metrics, seats: won, wins, favoured: a ?? null, outlier: odd, effective: field, two };
  }
  function unfairness(f, flaws, change = 1) {
    const value = (id) => f.metrics.find((m) => m.id === id)?.value ?? 0;
    const soft = (v, scale2, cap) => cap * Math.tanh(Math.max(0, v) / scale2);
    const parts = {
      population: soft(value("malapportionment") - 2, 8, 30) + soft(flaws.over / Math.max(1, flaws.districts), 0.5, 10),
      // 중립안들의 흩어짐을 벗어난 만큼만. 지리 때문에 생기는 쏠림은 중립안에도 나타난다 (Chen & Rodden, 2013, https://doi.org/10.1561/100.00012033)
      partisan: f.outlier ? soft(f.outlier.z - 1, 2.5, 1) * soft(100 * f.outlier.gap, 8, 50) * (0.3 + 0.7 * Math.min(1, change * 4)) : 0,
      shape: soft(flaws.gaps, 2, 10)
    };
    return { score: Math.min(100, parts.population + parts.partisan + parts.shape), parts };
  }
  const fairness$1 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    effectiveParties,
    fairness,
    gallagher,
    outlier,
    systemOf,
    totals,
    unfairness
  }, Symbol.toStringTag, { value: "Module" }));
  const authorities = ["commission", "legislature", "government"];
  const logistic = (x) => 1 / (1 + Math.exp(-clamp(x, -40, 40)));
  const defaultAuthority = (c) => c.closed || c.commission < 35 ? "government" : c.commission >= 65 && c.courts >= 45 ? "commission" : "legislature";
  function partisanship(a, c) {
    const capture = 1 - clamp(c.commission) / 100, free = clamp(c.freedom) / 100, law = clamp(c.courts) / 100;
    const base = a === "commission" ? capture ** 2 : a === "legislature" ? 0.35 + 0.4 * capture : 0.5 + 0.5 * capture;
    return clamp(base * (1 - 0.45 * law * free - 0.15 * law), 0, 1);
  }
  const spans$1 = { hearing: 30, window: 30, suit: 60 };
  function open(authority, unfair, merit) {
    return { stage: "hearing", days: spans$1.hearing, authority, unfair: clamp(unfair), merit: clamp(merit), objections: 0 };
  }
  function legalMerit(x) {
    const beyond2 = Math.max(0, x.worst - x.tolerance) / Math.max(5, x.tolerance);
    return clamp(45 * Math.tanh(beyond2 / 1.5) + 15 * Math.tanh(2 * x.over / Math.max(1, x.districts)) + 20 * Math.tanh(x.gaps / 2) + 8 * Math.tanh(x.regions / 3) + 0.5 * x.partisan + (x.skipped ? 10 : 0));
  }
  const strikeChance = (merit, courts) => {
    const k = clamp(courts) / 100;
    return clamp(k * logistic((merit - 50) / 9) + (1 - k) * 0.03, 0, 1);
  };
  function advance(p, days2, c, opts, random) {
    const out = [];
    let left = Math.max(0, Math.floor(days2));
    while (left > 0 && (p.stage === "hearing" || p.stage === "window" || p.stage === "suit")) {
      const use = Math.min(left, p.days);
      left -= use;
      p.days -= use;
      if (p.days > 0) break;
      if (p.stage === "hearing") {
        p.objections = Math.round(clamp(p.unfair * (0.3 + 0.7 * clamp(c.freedom) / 100) + 10 * (random() - 0.5)));
        out.push("heard");
        if (p.authority === "legislature" || p.authority === "commission" && opts.ratify) {
          p.stage = "vote";
          out.push("vote");
          break;
        }
        adopt(p);
        out.push("adopted");
      } else if (p.stage === "window") {
        const sue = logistic((Math.max(p.objections, p.merit) - 35) / 8) * (c.closed ? 0.3 : 1);
        if (random() < sue) {
          file(p);
          out.push("sued");
        } else {
          p.stage = "adopted";
          out.push("final");
        }
      } else {
        out.push("ruling");
        break;
      }
    }
    return out;
  }
  function adopt(p) {
    p.stage = "window";
    p.days = spans$1.window;
  }
  function file(p) {
    p.stage = "suit";
    p.days = spans$1.suit;
  }
  const restoreClimate = (x) => {
    const n = (v) => typeof v === "number" && Number.isFinite(v) ? clamp(v) : 0;
    return { grievance: n(x?.grievance), reform: n(x?.reform) };
  };
  function climateMonth(x, u, c, months) {
    let { grievance: g2, reform: r } = restoreClimate(x);
    const free = clamp(c.freedom) / 100;
    for (let m = 0; m < Math.min(1200, months); m++) {
      const input = 6 * Math.tanh(Math.max(0, u - 15) / 30);
      const g1 = g2 + input * (1 - g2 / 100) - (0.05 + 0.04 * free) * g2;
      const r12 = r + 5 * free * logistic((g2 - 40) / 6) * (1 - r / 100) - 0.05 * r;
      g2 = clamp(g1);
      r = clamp(r12);
    }
    return { grievance: g2, reform: r };
  }
  function shock(unfair, c) {
    const u = Math.max(0, clamp(unfair) - 12) / 88, seen = 0.25 + 0.75 * clamp(c.freedom) / 100;
    return { approval: -6 * u * seen, trust: -14 * u, independence: -5 * u, tension: 14 * u * seen, courts: 0, abroad: -4 * u, reported: seen * logistic((unfair - 30) / 8) };
  }
  function due(x) {
    if (x.interval > 0 && x.years >= x.interval && x.worst > x.tolerance) return "census";
    if (x.years >= 1 && x.worst > Math.max(2 * x.tolerance, x.before * 1.25) && x.worst - x.before > 5) return "drift";
    return null;
  }
  const process = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    adopt,
    advance,
    authorities,
    climateMonth,
    defaultAuthority,
    due,
    file,
    legalMerit,
    logistic,
    open,
    partisanship,
    restoreClimate,
    shock,
    spans: spans$1,
    strikeChance
  }, Symbol.toStringTag, { value: "Module" }));
  const kinds = ["bribery", "finance", "falsehood", "spending", "officials", "tamper"];
  const weight = {
    bribery: [4, 9],
    finance: [3, 8],
    falsehood: [2, 6],
    spending: [1, 5],
    officials: [4, 9],
    tamper: [8, 10]
  };
  const baseLaw = () => ({
    fine: 30,
    courts: 3,
    ban: 5,
    jailBan: 10,
    office: 5,
    limit: 180,
    party: true,
    pardon: true,
    general: true,
    byElection: 60,
    custody: 60,
    appoint: "",
    whistle: true
  });
  const within = (v, d, a, b) => typeof v === "number" && Number.isFinite(v) ? clamp(v, a, b) : d;
  function restoreLaw(raw) {
    const d = baseLaw(), x = raw ?? {}, flag = (v, f) => typeof v === "boolean" ? v : f;
    return {
      fine: within(x.fine, d.fine, 1, 365),
      courts: Math.round(within(x.courts, d.courts, 1, 3)),
      ban: within(x.ban, d.ban, 0, 50),
      jailBan: within(x.jailBan, d.jailBan, 0, 50),
      office: within(x.office, d.office, 0, 50),
      limit: within(x.limit, d.limit, 30, 3650),
      party: flag(x.party, d.party),
      pardon: flag(x.pardon, d.pardon),
      general: flag(x.general, d.general),
      byElection: within(x.byElection, d.byElection, 0, 730),
      custody: within(x.custody, d.custody, 0, 100),
      appoint: ["government", "legislature", "mixed"].includes(String(x.appoint)) ? x.appoint : "",
      whistle: flag(x.whistle, d.whistle)
    };
  }
  const stages = ["hidden", "suspicion", "investigation", "charge", "trial", "appeal", "final", "closed"];
  const spans = { hidden: 0, suspicion: 30, investigation: 60, charge: 14, trial: 90, appeal: 90, final: 0, closed: 0 };
  const settled = (c) => c.stage === "final" || c.stage === "closed";
  function newCase(id, kind, x, random) {
    const [a, b] = weight[kind], stage = x.stage ?? "suspicion";
    return {
      id,
      kind,
      stage,
      days: spans[stage],
      age: 0,
      truth: x.truth,
      proof: clamp(x.proof),
      court: 0,
      outcome: "",
      verdicts: [],
      government: x.government,
      severity: Math.round(within(x.severity, a + (b - a) * random(), 1, 10))
    };
  }
  function restoreCase(raw) {
    if (!raw || typeof raw !== "object" || !kinds.includes(raw.kind) || !stages.includes(raw.stage) || !raw.id) return null;
    return {
      ...raw,
      id: String(raw.id),
      days: Math.ceil(within(raw.days, 0, 0, 3650)),
      age: Math.round(within(raw.age, 0, 0, 1e5)),
      severity: Math.round(within(raw.severity, 4, 1, 10)),
      truth: raw.truth === true,
      proof: within(raw.proof, 0, 0, 100),
      court: Math.round(within(raw.court, 0, 0, 3)),
      outcome: raw.outcome ?? "",
      government: raw.government === true,
      verdicts: (Array.isArray(raw.verdicts) ? raw.verdicts : []).filter((v) => v && typeof v === "object").map((v) => ({ court: within(v.court, 1, 1, 3), guilty: v.guilty === true, fine: within(v.fine, 0, 0, 1e4), jail: within(v.jail, 0, 0, 600) }))
    };
  }
  function lean(c, independence, capture) {
    const gap = 1 - clamp(independence) / 100;
    return c.government ? 30 * gap + 12 * clamp(capture) / 100 : -24 * gap;
  }
  const verdictChance = (c, j, previous) => logistic((c.proof - 60 - lean(c, j.courts, 0)) / 6 + (previous == null ? 0 : previous ? 1.2 : -1.2));
  function sentence(c, random) {
    const s = c.severity * (0.85 + 0.3 * random());
    return s >= 7.5 ? { guilty: true, fine: 0, jail: Math.round(3 * (s - 4)) } : { guilty: true, fine: Math.round(6 * s ** 1.15), jail: 0 };
  }
  function sanction(c, law) {
    const last = c.verdicts[c.verdicts.length - 1];
    if (c.stage !== "final" || c.outcome !== "convicted" || !last?.guilty) return { annul: false, years: 0, office: 0, fine: 0, jail: 0, party: 0 };
    const heavy = last.jail > 0 || last.fine >= law.fine;
    return {
      annul: heavy,
      years: !heavy ? 0 : last.jail ? last.jail / 12 + law.jailBan : law.ban,
      office: heavy ? law.office : 0,
      fine: last.fine,
      jail: last.jail,
      // 당 재정의 몇 %를 내놓는가
      party: law.party && (c.kind === "tamper" || c.kind === "finance" || c.kind === "officials") ? Math.round(3 * c.severity) : 0
    };
  }
  function progress(c, days2, law, j, random) {
    const out = [], go = (stage, outcome = "") => {
      c.stage = stage;
      c.days = spans[stage];
      c.outcome = outcome;
      out.push(stage);
    };
    let left = Math.max(0, Math.floor(days2));
    const skill = clamp(j.police) / 100, clean = 1 - 0.6 * clamp(j.capture) / 100 * (c.government ? 1 : 0), safe2 = 0.4 + 0.6 * law.custody / 100;
    while (left > 0 && !settled(c) && c.stage !== "hidden") {
      const use = Math.min(left, Math.max(1, c.days));
      left -= use;
      c.days -= use;
      c.age += use;
      if (["suspicion", "investigation"].includes(c.stage) && c.age > law.limit) {
        go("closed", "expired");
        break;
      }
      if (c.days > 0) break;
      if (c.stage === "suspicion") {
        if (random() < logistic((c.proof - 24 - 0.5 * lean(c, j.prosecution, j.capture)) / 6)) go("investigation");
        else go("closed", "unfounded");
      } else if (c.stage === "investigation") {
        const forged = !c.truth && !c.government ? 45 * (1 - clamp(j.prosecution) / 100) ** 2 : 0;
        c.proof = clamp(c.truth ? c.proof + (100 - c.proof) * 0.8 * skill * clean * safe2 : c.proof * (1 - 0.75 * skill) + forged);
        if (random() < logistic((c.proof - 52 - lean(c, j.prosecution, j.capture)) / 5)) go("charge");
        else go("closed", "dropped");
      } else if (c.stage === "charge") {
        c.court = 1;
        go("trial");
      } else {
        const previous = c.verdicts[c.verdicts.length - 1]?.guilty;
        if (c.court > 1) c.proof = clamp(c.proof + ((c.truth ? 100 : 0) - c.proof) * 0.2 * clamp(j.courts) / 100);
        const guilty = random() < verdictChance(c, j, previous);
        c.verdicts.push({ court: c.court, ...guilty ? sentence(c, random) : { guilty: false, fine: 0, jail: 0 } });
        if (c.court < law.courts && random() < 0.85) {
          c.court++;
          go("appeal");
        } else go("final", guilty ? "convicted" : "acquitted");
      }
    }
    return out;
  }
  function intake(seats2, x, random) {
    const open2 = 0.35 + 0.65 * clamp(x.freedom) / 100;
    const rate2 = seats2.length * (6e-3 + 0.03 * (clamp(x.corruption) / 100) ** 1.5) * open2 * (x.whistle ? 1.15 : 1);
    let n = 0, p = Math.exp(-Math.min(rate2, 30));
    const roll = random();
    for (let acc = p; roll > acc && n < 12; acc += p) {
      n++;
      p *= rate2 / n;
    }
    const pool = seats2.slice(), picked = [];
    const common = kinds.filter((k) => k !== "tamper");
    while (n-- > 0 && pool.length) {
      const w = pool.map((s2) => 1 / (4 + Math.max(0, Number.isFinite(s2.margin) ? s2.margin : 50))), all = w.reduce((a, b) => a + b, 0);
      let at = random() * all, i = 0;
      while (i < pool.length - 1 && (at -= w[i]) > 0) i++;
      const [s] = pool.splice(i, 1), kind = common[Math.floor(random() * common.length)];
      const truth = random() < 0.62;
      picked.push({ id: s.id, government: s.government, kind, truth, proof: truth ? 22 + 30 * random() : 8 + 26 * random() });
    }
    return picked;
  }
  const exposure = (x) => clamp(5e-3 + 0.05 * (clamp(x.freedom) / 100) * (clamp(x.courts) / 100) * (x.whistle ? 1.5 : 0.7) * (1 - 0.6 * clamp(x.collusion) / 100), 0, 0.2);
  const fits = (b, who) => b.person && who.person != null && who.person !== "" ? b.person === String(who.person) : !!b.name && b.name === who.name;
  const barred = (bans, who, now) => bans.find((b) => fits(b, who) && (b.status === "active" || b.status === "pardoned") && (b.until == null || now == null || now < b.until)) ?? null;
  const unfitForOffice = (bans, who, now) => bans.find((b) => fits(b, who) && b.status === "active" && (b.office == null || now == null || now < b.office)) ?? null;
  function expire(bans, now) {
    if (now == null) return [];
    const done = bans.filter((b) => (b.status === "active" || b.status === "pardoned") && b.until != null && now >= b.until);
    done.forEach((b) => {
      b.status = "expired";
    });
    return done;
  }
  function mercyCost(severity, own, freedom) {
    const heat = severity / 10 * (own ? 1.6 : 0.7) * (0.4 + 0.6 * clamp(freedom) / 100);
    return { approval: -3.5 * heat, courts: -2 * (severity / 10), trust: -3 * heat };
  }
  const violations = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    barred,
    baseLaw,
    expire,
    exposure,
    intake,
    kinds,
    mercyCost,
    newCase,
    progress,
    restoreCase,
    restoreLaw,
    sanction,
    stages,
    unfitForOffice
  }, Symbol.toStringTag, { value: "Module" }));
  function classify(r) {
    const i = r.perception?.incident, q = r.review;
    const fraud = q?.roll === "confirmed" ? "confirmed" : i?.kind === "roll" || q?.roll === "pending" ? "pending" : "none";
    const shortage2 = i?.kind === "shortage", mismatch = !!q?.count?.mismatch;
    return {
      fraud,
      error: shortage2 && i.loss >= 5 || mismatch ? "material" : shortage2 ? "minor" : "none",
      doubt: clamp(Number(r.perception?.score) || 0, 0, 40)
    };
  }
  function evidenceQuality(b, custody) {
    const m = (v) => clamp(v) / 100;
    return 100 * clamp((0.35 + 0.65 * m(custody)) * (0.5 + 0.5 * m(b.expertise)) * (0.5 + 0.5 * m(b.independence)) * (1 - 0.5 * m(b.ties)), 0, 1);
  }
  const capacity = (b) => clamp(0.3 * b.funds + 0.4 * b.staff + 0.3 * b.expertise);
  function publicTrust(b, f, freedom) {
    const free = clamp(freedom) / 100;
    const base = 0.55 * b.trust + 0.25 * b.independence + 0.2 * capacity(b);
    const doubts = f.doubt * 0.35 * (1 - clamp(b.trust) * clamp(b.independence) / 1e4);
    const error = f.error === "material" ? 10 : f.error === "minor" ? 3 : 0, fraud = f.fraud === "confirmed" ? 28 : f.fraud === "pending" ? 10 : 0;
    return { value: clamp(base - doubts - (error + fraud) * (0.5 + 0.5 * free)), base: clamp(base), doubts: -doubts, error: -error * (0.5 + 0.5 * free), fraud: -fraud * (0.5 + 0.5 * free) };
  }
  const appointmentTarget = (how, courts, freedom) => how === "government" ? 25 + 0.25 * clamp(courts) : how === "legislature" ? 45 + 0.2 * clamp(courts) : how === "mixed" ? 60 + 0.2 * clamp(courts) + 0.15 * clamp(freedom) : null;
  function appointmentDrift(independence, how, courts, freedom, months) {
    const to = appointmentTarget(how, courts, freedom);
    return to == null ? independence : clamp(to + (independence - to) * Math.exp(-Math.max(0, months) / 24));
  }
  const commission = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    appointmentDrift,
    appointmentTarget,
    capacity,
    classify,
    evidenceQuality,
    publicTrust
  }, Symbol.toStringTag, { value: "Module" }));
  const LIMIT = 1.05;
  const safe = (v, a, b) => typeof v === "number" && Number.isFinite(v) ? clamp(v, a, b) : 0;
  const scale = (g2, id) => Math.exp(safe(g2?.[id]?.[0], -LIMIT, LIMIT));
  function restoreGrowth(raw) {
    const out = {};
    if (raw && typeof raw === "object") {
      for (const [id, v] of Object.entries(raw)) if (Array.isArray(v)) out[id] = [safe(v[0], -LIMIT, LIMIT), safe(v[1], -0.05, 0.05)];
    }
    return out;
  }
  function migrate(g2, units, months, mobility, random) {
    const total2 = units.reduce((n, u) => n + Math.max(0, u.pop), 0) || 1;
    const mean = units.reduce((n, u) => n + Math.max(0, u.pop) * (Number.isFinite(u.pull) ? u.pull : 0), 0) / total2;
    const out = {}, k = clamp(mobility, 0, 2);
    const noise = units.map(() => random() + random() + random() - 1.5);
    units.forEach((u, i) => {
      let level = safe(g2[u.id]?.[0], -LIMIT, LIMIT), drift2 = safe(g2[u.id]?.[1], -0.05, 0.05);
      const pull = Math.tanh((Number.isFinite(u.pull) ? u.pull : 0) - mean);
      for (let m = 0; m < Math.min(1200, months); m++) {
        drift2 = 0.97 * drift2 + 0.03 * 16e-4 * k * pull + (m ? 0 : 22e-5 * k * noise[i] * Math.sqrt(months));
        level = clamp(level + clamp(drift2, -4e-3, 4e-3) * (1 - (level / LIMIT) ** 2), -LIMIT, LIMIT);
      }
      out[u.id] = [level, drift2];
    });
    return out;
  }
  const population = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    migrate,
    restoreGrowth,
    scale
  }, Symbol.toStringTag, { value: "Module" }));
  const references = [
    ["Birch, S. (2008). Electoral institutions and popular confidence in electoral processes: A cross-national analysis.", "Electoral Studies, 27", "(2), 305–320.", "10.1016/j.electstud.2008.01.005"],
    ["Carson, J. L., Crespin, M. H., & Williamson, R. D. (2014). Reevaluating the effects of redistricting on electoral competition, 1972–2012.", "State Politics & Policy Quarterly, 14", "(2), 165–177.", "10.1177/1532440013520245"],
    ["Chen, J., & Rodden, J. (2013). Unintentional gerrymandering: Political geography and electoral bias in legislatures.", "Quarterly Journal of Political Science, 8", "(3), 239–269.", "10.1561/100.00012033"],
    ["DeFord, D., Duchin, M., & Solomon, J. (2021). Recombination: A family of Markov chains for redistricting.", "Harvard Data Science Review", ".", "10.1162/99608f92.eb30390f"],
    ["European Commission for Democracy through Law. (2002).", "Code of good practice in electoral matters: Guidelines and explanatory report", " (Opinion No. 190/2002, CDL-AD(2002)023rev2-cor). Council of Europe.", "", "https://www.coe.int/en/web/venice-commission/-/opinion-190"],
    ["Gallagher, M. (1991). Proportionality, disproportionality and electoral systems.", "Electoral Studies, 10", "(1), 33–51.", "10.1016/0261-3794(91)90004-C"],
    ["Katz, J. N., King, G., & Rosenblatt, E. (2020). Theoretical foundations and empirical evaluations of partisan fairness in district-based democracies.", "American Political Science Review, 114", "(1), 164–178.", "10.1017/S000305541900056X"],
    ["Kerr, N., & Lührmann, A. (2017). Public trust in manipulated elections: The role of election administration and media freedom.", "Electoral Studies, 50", ", 50–67.", "10.1016/j.electstud.2017.08.003"],
    ["Laakso, M., & Taagepera, R. (1979). “Effective” number of parties: A measure with application to West Europe.", "Comparative Political Studies, 12", "(1), 3–27.", "10.1177/001041407901200101"],
    ["McDonald, M. D., & Best, R. E. (2015). Unfair partisan gerrymanders in politics and law: A diagnostic applied to six cases.", "Election Law Journal, 14", "(4), 312–330.", "10.1089/elj.2015.0358"],
    ["McGhee, E. (2014). Measuring partisan bias in single-member district electoral systems.", "Legislative Studies Quarterly, 39", "(1), 55–85.", "10.1111/lsq.12033"],
    ["Ong, K.-M., Kasuya, Y., & Mori, K. (2017). Malapportionment and democracy: A curvilinear relationship.", "Electoral Studies, 49", ", 118–127.", "10.1016/j.electstud.2017.06.004"],
    ["Rød, E. G. (2019). Fraud, grievances, and post-election protests in competitive authoritarian regimes.", "Electoral Studies, 58", ", 12–20.", "10.1016/j.electstud.2019.01.003"],
    ["Samuels, D., & Snyder, R. (2001). The value of a vote: Malapportionment in comparative perspective.", "British Journal of Political Science, 31", "(4), 651–671.", "10.1017/S0007123401000254"],
    ["van Ham, C., & Garnett, H. A. (2019). Building impartial electoral management? Institutional design, independence and electoral integrity.", "International Political Science Review, 40", "(3), 313–334.", "10.1177/0192512119834573"]
  ];
  const index = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    commission,
    districting,
    fairness: fairness$1,
    geometry,
    population,
    process,
    references,
    violations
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
  exports.electoral = index;
  exports.emergency = emergency;
  exports.excludedParties = excludedParties;
  exports.finalizeSeats = finalizeSeats;
  exports.fiscal = fiscal;
  exports.government = government;
  exports.international = index$1;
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
  exports.regimeField = regimeField;
  exports.regimeProfiles = index$2;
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
