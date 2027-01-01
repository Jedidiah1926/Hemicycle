var HemiElection = (function(exports) {
  "use strict";
  function empty(weights) {
    return Object.fromEntries(weights.map(({ id: id2 }) => [id2, 0]));
  }
  function largestRemainderAlloc(weights, total2) {
    const result = empty(weights);
    const eligible = weights.filter((p) => p.w > 0);
    const sum2 = eligible.reduce((n2, p) => n2 + p.w, 0);
    if (!sum2 || total2 <= 0) return result;
    let left = total2;
    const order2 = eligible.map(({ id: id2, w }) => {
      const quota = w / sum2 * total2;
      result[id2] = Math.floor(quota);
      left -= result[id2];
      return { id: id2, remainder: quota - result[id2] };
    }).sort((a, b) => b.remainder - a.remainder);
    for (const { id: id2 } of order2) {
      if (left <= 0) break;
      result[id2]++;
      left--;
    }
    return result;
  }
  function computeListSeats(weights, districtWins, pool2, total2, compensationPct = 100) {
    const result = empty(weights);
    const eligible = weights.filter((p) => p.w > 0);
    if (!eligible.length || !Number.isSafeInteger(pool2) || pool2 <= 0) return result;
    const parallel = largestRemainderAlloc(eligible, pool2);
    const target2 = largestRemainderAlloc(eligible, total2);
    const rate2 = Math.max(0, Math.min(100, compensationPct ?? 100)) / 100;
    let left = pool2;
    const order2 = eligible.map(({ id: id2 }) => {
      const shortfall = Math.max(0, target2[id2] - (districtWins[id2] ?? 0));
      const quota = parallel[id2] + (shortfall - parallel[id2]) * rate2;
      result[id2] = Math.floor(quota);
      left -= result[id2];
      return { id: id2, remainder: quota - result[id2] };
    });
    const step2 = left < 0 ? -1 : 1;
    order2.sort((a, b) => step2 * (b.remainder - a.remainder));
    while (left !== 0) {
      for (const { id: id2 } of order2) {
        if (!left) break;
        if (step2 < 0 && result[id2] === 0) continue;
        result[id2] += step2;
        left -= step2;
      }
    }
    return result;
  }
  function districtWinners(running, seats2, noise, random2 = Math.random, retain) {
    if (!Number.isSafeInteger(seats2) || seats2 <= 0 || !running.length) return [];
    const supported = running.filter((p) => p.w > 0);
    const pool2 = supported.length ? supported : running;
    const scored = pool2.map(({ id: id2, w }) => ({ id: id2, w: Math.max(0, w + noise()) }));
    if (!scored.some((p) => p.w > 0)) {
      const winner = pool2[Math.floor(random2() * pool2.length)].id;
      retain?.([]);
      return Array(seats2).fill(winner);
    }
    retain?.(scored);
    const counts = largestRemainderAlloc(scored, seats2);
    return scored.flatMap(({ id: id2 }) => Array(counts[id2]).fill(id2));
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
    const total2 = weights.reduce((n2, p) => n2 + Math.max(0, p.w), 0);
    const wins = countWins(results);
    return new Set(weights.filter((p) => p.w > 0 && p.w / total2 * 100 < threshold && !(exemption > 0 && wins[p.id] >= exemption)).map((p) => p.id));
  }
  function allocateLists(sys, weights, results, pool2, total2, regions) {
    const excluded2 = new Set([...excludedParties(sys, weights, results)].map(String));
    const allowed = (votes) => votes.map((p) => excluded2.has(String(p.id)) ? { ...p, w: 0 } : p);
    if (!regions.length) return computeListSeats(allowed(weights), countWins(results), pool2, total2, sys.compensationPct);
    const pools = largestRemainderAlloc(regions.map((r) => ({ id: r.id, w: r.keys.length })), pool2);
    const seats2 = empty(weights);
    for (const region of regions) {
      const keys = new Set(region.keys);
      const wins = countWins(results.filter((d) => keys.has(d.key)));
      const size2 = pools[region.id];
      const local = computeListSeats(allowed(region.weights), wins, size2, region.keys.length + size2, sys.compensationPct);
      for (const [id2, n2] of Object.entries(local)) seats2[id2] = (seats2[id2] ?? 0) + n2;
    }
    return seats2;
  }
  function percentages(weights, even) {
    const sum2 = weights.reduce((n2, p) => n2 + p.w, 0);
    return weights.map(({ id: id2, w }) => ({ partyId: id2, pct: sum2 ? w / sum2 * 100 : even ? 100 / weights.length : 0 })).sort((a, b) => b.pct - a.pct);
  }
  function electionRounds(mode, candidates, electors, random2 = Math.random) {
    let round1, round2 = null;
    if (mode === "electoral") {
      const counts = new Map(candidates.map((p) => [p.id, 0]));
      let total2 = 0;
      for (const id2 of electors) if (counts.has(id2)) {
        counts.set(id2, counts.get(id2) + 1);
        total2++;
      }
      round1 = Array.from(counts, ([partyId, n2]) => ({ partyId, electors: n2, pct: total2 ? n2 / total2 * 100 : 0 })).sort((a, b) => b.electors - a.electors);
    } else {
      round1 = percentages(candidates.map(({ id: id2, w, err }) => ({ id: id2, w: Math.max(0, w + (random2() * 2 - 1) * err) })), true);
      if (mode === "runoff" && round1.length > 1 && round1[0].pct < 50) {
        const finalists = new Map(round1.slice(0, 2).map((v) => [v.partyId, v.pct]));
        round2 = percentages(candidates.filter((c) => finalists.has(c.id)).map(({ id: id2 }) => ({ id: id2, w: Math.max(0, finalists.get(id2) + (random2() * 20 - 10)) })), false);
      }
    }
    return { round1, round2, winnerPartyId: (round2 ?? round1)[0]?.partyId ?? null };
  }
  function listWeights(parties2, polls, effective, separate, random2 = Math.random) {
    const sample2 = (prob, err = 0) => Math.max(0, prob + (random2() * 2 - 1) * err);
    const weights = parties2.map(({ id: id2, runs }) => {
      const poll2 = effective[id2] ?? { prob: 0 };
      const origProb = separate ? (Number(separate[id2]) || 0) + (poll2.prob - (polls[id2]?.prob || 0)) : poll2.prob;
      return { id: id2, w: runs ? sample2(origProb, poll2.err) : 0, origProb };
    });
    const swing = polls.__swing__ ?? { prob: 0 };
    const votes = sample2(swing.prob, swing.err);
    const ratio = random2();
    const accepts = parties2.map((p) => p.runs && (!p.independent || swing.includeInd));
    const uniform = accepts.map((ok) => ok ? random2() : 0);
    const affinity = weights.map((p, i) => {
      const factor2 = 0.5 + random2();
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
  function finalizeSeats(weights, districts, lists, budget, random2 = Math.random) {
    const wins = countWins(districts);
    const listSeatMap = { ...lists };
    const seatMap = weights.map(({ id: id2, origProb }) => ({ id: id2, origProb, n: (wins[id2] || 0) + (lists[id2] || 0) }));
    const dropped = /* @__PURE__ */ new Set();
    if (budget != null && seatMap.reduce((n2, p) => n2 + p.n, 0) > budget) {
      const capped = largestRemainderAlloc(seatMap.map((p) => ({ id: p.id, w: p.n })), Math.max(0, budget));
      for (const p of seatMap) {
        p.n = capped[p.id];
        const count2 = wins[p.id] || 0;
        listSeatMap[p.id] = Math.max(0, p.n - count2);
        if (count2 <= p.n) continue;
        const mine = districts.flatMap((d, i) => d.partyId === p.id ? [i] : []);
        for (let i = mine.length - 1; i > 0; i--) {
          const j = Math.floor(random2() * (i + 1));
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
        const seats2 = split2(p, ch, p[key2], previous, factions.map((f2) => f2[key2] || 0));
        for (const f2 of factions) f2[key2] = seats2[f2.id] || 0;
        hadSplit = true;
      } else {
        for (const f2 of factions) f2[key2] = 0;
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
        for (const id2 of declared) {
          if (remaining[id2] > 0) remaining[id2]--;
          else altered++;
        }
        const ids2 = votes.length ? votes.map((p) => p.id) : [tie];
        for (const id2 of ids2) for (let i = 0; i < counts[id2]; i++) districts.push({ key: key2, partyId: id2 });
      }
      const lists = allocateLists(data.sys, data.weights, districts, data.pool, data.total, data.groups);
      const wins = countWins(districts);
      const seats2 = data.weights.map(({ id: id2 }) => ({ id: id2, w: (wins[id2] || 0) + (lists[id2] || 0) }));
      const budget = data.budget;
      const capped = budget !== null && seats2.reduce((n2, p) => n2 + p.w, 0) > budget ? largestRemainderAlloc(seats2, Math.max(0, budget)) : null;
      for (const { id: id2, w } of seats2) {
        totals2[id2] = capped?.[id2] ?? w;
        listChanges += Math.abs(Math.max(0, totals2[id2] - (wins[id2] || 0)) - (record2.review.lists[id2] || 0));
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
  function resolve$2(b, ch, active2, counts, at2) {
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
      { chamber: ch, result, date: b.voteDate || "", ...vote, ...rule, at: at2 },
      ...skipped.map((chamber) => ({ chamber, result: "skip", date: "", at: at2 }))
    ] };
  }
  function committeeTally(seats2) {
    return tally$4(seats2, () => true, (seat2) => seat2.v);
  }
  function committee(seats2, composition) {
    const { yea, nay, abs } = committeeTally(seats2);
    const stances = Object.fromEntries(composition.map((p) => {
      const t = committeeTally(seats2.filter((s) => String(s.pid) === String(p.id)));
      const options2 = ["yea", "nay", "abs"];
      return [p.id, options2.reduce((a, k) => t[k] > t[a] ? k : a)];
    }));
    const total2 = composition.reduce((sum2, p) => sum2 + p.n, 0);
    const required2 = requiredSeats(total2, 0.5);
    return { yea, nay, abs, total: total2, required: required2, stances, result: yea >= required2 ? "pass" : "fail" };
  }
  function suggest(tags, committees) {
    const keys = tags.map((t) => t.trim());
    return committees.find((c) => c.tags?.some((t) => keys.includes(t))) ?? null;
  }
  function propose$1(draft2, parent, councilMode, committees) {
    const selected = councilMode ? null : suggest(draft2.tags, committees);
    return {
      ...draft2,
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
    resolve: resolve$2,
    reviewBlock,
    status: status$2,
    suggest,
    tally: tally$4,
    thresholdFor,
    vacant
  }, Symbol.toStringTag, { value: "Module" }));
  function billProgress(bill, rules2) {
    const { active: active2, veto, hasCommittee, suspended: suspended2 } = rules2;
    const overall = status$2(bill, active2, veto);
    if (overall !== "pending" && overall !== "awaiting_veto") return null;
    const signing = overall === "awaiting_veto";
    const council2 = bill.tabledTo === "council";
    const review2 = !council2 && hasCommittee;
    const waiting = review2 && reviewBlock(bill, true) === "waiting";
    const chamber = council2 || signing ? void 0 : active2.find((c) => bill[`${c}Status`] !== "pass");
    const steps2 = [];
    if (council2) steps2.push({ key: "council", state: signing ? "done" : "now" });
    else {
      if (review2) steps2.push({ key: "committee", state: waiting ? "now" : "done" });
      for (const c of active2) steps2.push({
        key: c,
        state: bill[`${c}Status`] === "pass" ? "done" : c === chamber && !waiting ? "now" : "todo"
      });
    }
    if (veto !== "none" && !(bill.isNoConfidence && veto === "pm")) steps2.push({ key: "sign", state: signing ? "now" : "todo" });
    if (signing) return { at: "sign", steps: steps2 };
    if (council2) return { at: suspended2 ? "council" : "councilIdle", steps: steps2 };
    if (suspended2) return { at: "suspended", chamber, steps: steps2 };
    return waiting ? { at: "committee", steps: steps2 } : { at: "floor", chamber, steps: steps2 };
  }
  function unappliedChambers(s) {
    const waiting = Object.keys(s.elecLastResults ?? {});
    if (waiting.length) return waiting;
    const last = s.elecLastResult;
    return last && !last.applied ? [last.chamber || (last.isSenate ? "senate" : "house")] : [];
  }
  function officeUnapplied(result, records, office2, holder, candidate) {
    if (!result || result.winnerPartyId == null) return false;
    const same2 = (a, b) => String(a ?? "") === String(b ?? "");
    const last = records.filter((r) => (r.office ?? "president") === office2).at(-1);
    if (last && same2(last.winnerPartyId, result.winnerPartyId) && same2(last.title, result.title) && same2(last.year, result.year) && same2(last.gameDate, result.gameDate) && same2(last.mode, result.mode)) return false;
    return !(same2(holder?.partyId, result.winnerPartyId) && same2(holder?.name, candidate));
  }
  function undated(year) {
    return !Number.isFinite(parseInt(String(year ?? ""), 10));
  }
  const procedures = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    billProgress,
    officeUnapplied,
    unappliedChambers,
    undated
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
    let size2 = 0;
    let sequence2 = 0;
    let events = [];
    const frames = [];
    let read2;
    let write2;
    function seed(value) {
      if (!Number.isInteger(value) || value < 0 || value > 4294967295)
        throw Error("Invalid seed");
      cursor = value;
    }
    function random2() {
      if (cursor === null) return Math.random();
      cursor = cursor + 1831565813 >>> 0;
      let t = Math.imul(cursor ^ cursor >>> 15, 1 | cursor);
      t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
    function snapshot() {
      const s = read2();
      if (cursor !== null) s.simulationClock = { version: 1, cursor };
      else delete s.simulationClock;
      return s;
    }
    function stop2() {
      recording = false;
      pending2 = false;
      events = [];
      epoch++;
    }
    function applySave(s) {
      validateSave(s);
      if (restoring) throw Error("Nested restore");
      stop2();
      restoring = true;
      const previous = cursor;
      try {
        const input = structuredClone(s);
        cursor = input.simulationClock?.cursor ?? null;
        write2(input);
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
      size2 += json.length;
      while (frames.length > 1 && (frames.length > 64 || size2 > 16 * 1024 * 1024))
        size2 -= frames.shift().json.length;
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
      random: random2,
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
        stop2();
      },
      snapshot,
      restore(s) {
        applySave(s);
        frames.length = 0;
        size2 = sequence2 = 0;
      },
      capture,
      touch: touch2,
      bind(get2, set) {
        read2 = get2;
        write2 = set;
      },
      start(value = cursor ?? Math.floor(Math.random() * 4294967296)) {
        if (!read2 || restoring) throw Error("Session not ready");
        seed(value);
        stop2();
        frames.length = 0;
        size2 = sequence2 = 0;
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
        const frame2 = frames.find((f2) => f2.index === index2);
        if (!frame2) throw Error("Unknown checkpoint");
        const before = JSON.stringify(snapshot());
        try {
          applySave(JSON.parse(frame2.json));
        } catch (error) {
          applySave(JSON.parse(before));
          throw error;
        }
      },
      clear() {
        stop2();
        frames.length = 0;
        size2 = sequence2 = 0;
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
  function party$3(s, id2) {
    const p = s.parties.find((p2) => same$4(p2.id, id2));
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
      const { ref: ref22, field: field2, value } = c;
      const id2 = value === null || typeof value === "string" || Number.isSafeInteger(value);
      const valid2 = (field2 === "name" || field2 === "photo") && typeof value === "string" || (ref22.type === "independent" ? field2 === "status" && (value === "active" || value === "banned") || field2 === "ideologyId" && id2 : field2 === "factionId" && id2);
      if (!valid2) throw Error("invalid-member-field");
      return { type: "member.changed", ref: ref22, field: field2, value };
    }
    const ref2 = c.ref;
    const source = ref2.type === "list" ? ref2.partyId : m.partyId;
    if (source == null) throw Error("missing-affiliation");
    const from = party$3(s, source);
    const key2 = seatKeys[ref2.chamber];
    const n2 = Number(from[key2] ?? 0);
    if (!Number.isSafeInteger(n2) || n2 < 1) throw Error("invalid-seats");
    if (c.type === "member.vacate") return { type: "member.vacated", ref: c.ref, from: from.id };
    const to = party$3(s, c.to);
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
    const from = party$3(s, e.from);
    if (e.type === "member.vacated") {
      from[key2] = Number(from[key2]) - 1;
      m.vacant = true;
      return;
    }
    const to = party$3(s, e.to);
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
      const old2 = s.independents.find((x) => x.chamber === ch && x.districtKey === ref2.key);
      if (old2) {
        district.name = old2.name;
        district.photo = old2.photo;
        s.independents.splice(s.independents.indexOf(old2), 1);
      }
      if (independent(to)) {
        const id2 = "ind_district_" + ch + "_" + Array.from(ref2.key, (c) => c.codePointAt(0).toString(16)).join("_");
        s.independents.push({
          id: id2,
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
  function districtCount(s, ch, id2) {
    return Object.values(s.districtMembers[ch] ?? {}).filter((m) => !m.vacant && same$4(m.partyId, id2)).length;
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
        const id2 = String(m.partyId);
        counts.set(id2, (counts.get(id2) ?? 0) + 1);
      }
      for (const p of s.parties) {
        if (independent(p)) continue;
        const n2 = Math.max(0, Number(p[seatKeys[ch]] ?? 0) - (counts.get(String(p.id)) ?? 0));
        if (!Number.isSafeInteger(n2)) throw Error("invalid-seats");
        const list2 = Object.hasOwn(lists, p.id) ? lists[p.id] : [];
        if (list2.length > n2) list2.length = n2;
        while (list2.length < n2) list2.push({ id: "lm_" + ch + "_" + p.id + "_" + stamp + "_" + list2.length, name: "", factionId: null, vacant: false, photo: "" });
        if (!Object.hasOwn(lists, p.id)) Object.defineProperty(lists, p.id, { value: list2, writable: true, enumerable: true, configurable: true });
      }
      for (const id2 of Object.keys(lists)) if (!s.parties.some((p) => same$4(p.id, id2))) delete lists[id2];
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
  function linkIndependents(s, active2, id2, order2, stamp) {
    for (const ch of active2) {
      const districts = s.districtMembers[ch] ?? {};
      const keys = new Set(Object.keys(districts).filter((k) => !districts[k].vacant && same$4(districts[k].partyId, id2)));
      for (const m of s.independents) {
        if (m.chamber !== ch || !m.districtKey || keys.has(m.districtKey)) continue;
        const seat2 = districts[m.districtKey];
        if (seat2 && !seat2.name && m.name) seat2.name = m.name;
        m.districtKey = null;
      }
      for (const key2 of keys) {
        const m = ensureIndependent(s, ch, key2, stamp);
        if (!m.name && districts[key2].name) m.name = districts[key2].name;
        if (!m.photo && districts[key2].photo) m.photo = districts[key2].photo;
        m.seatIndex = 1e5 + Math.max(0, (order2[ch] ?? []).indexOf(key2));
      }
    }
  }
  function syncIndependents(s, active2, stamp) {
    const group2 = s.parties.find(independent);
    if (!group2) {
      s.independents = [];
      return;
    }
    for (const ch of active2) {
      const total2 = Number(group2[seatKeys[ch]] ?? 0);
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
  function removeParty(s, id2) {
    const target2 = party$3(s, id2);
    s.parties.splice(s.parties.indexOf(target2), 1);
    const keep = (x) => !same$4(x, id2) && !String(x).startsWith(id2 + "__");
    const drop = (obj2) => {
      if (obj2) delete obj2[id2];
    };
    for (const c of s.coalitions ?? []) {
      c.members = (c.members ?? []).filter(keep);
      if (c.leadPartyId != null && !keep(c.leadPartyId)) c.leadPartyId = null;
      if (c.externalSupporters) c.externalSupporters = c.externalSupporters.filter(keep);
    }
    for (const ch of chambers) {
      drop(s.listMembers[ch]);
      for (const m of Object.values(s.districtMembers[ch] ?? {})) {
        if (same$4(m.partyId, id2)) {
          m.partyId = null;
          m.factionId = null;
          m.vacant = true;
        }
      }
      drop(s.elecStore?.[ch]);
      drop(s.elecListVote?.[ch]);
      for (const table2 of [s.districtSeatResults, s.regionVoteStore, s.regionTendency])
        Object.values(table2?.[ch] ?? {}).forEach(drop);
    }
    drop(s.tendencyData);
    for (const byCh of Object.values(s.districtSvgTendency ?? {})) Object.values(byCh ?? {}).forEach(drop);
    for (const post of offices(s)) {
      if (same$4(post.partyId, id2)) post.partyId = null;
      if (post.linkedSeat?.type === "list" && same$4(post.linkedSeat.partyId, id2)) post.linkedSeat = null;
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
  const active$2 = { house: "inHouse", senate: "inSenate", third: "inThird" };
  const same$3 = (a, b) => String(a) === String(b);
  const valid$1 = (v) => Number.isFinite(v) && v >= 0 && v <= 100;
  const r1$3 = (n2) => Math.round(n2 * 10) / 10;
  function get(s, id2) {
    const party2 = s.parties.find((p) => same$3(p.id, id2)), record2 = s.partyPolitics?.parties[id2];
    if (!party2 || !record2) throw Error("unknown-party-record");
    return { party: party2, record: record2 };
  }
  function ref$2(p, m) {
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
        const seen2 = /* @__PURE__ */ new Set(), counts = { house: 0, senate: 0, third: 0 };
        for (const m of a.picks) {
          const member = lookup(s, ref$2(p, m));
          if (seen2.has(member) || ++counts[m.ch] > Number(p[seats[m.ch]] || 0)) throw Error("invalid-split-seats");
          if (m.kind === "district" && !same$3(s.districtMembers[m.ch][m.id].partyId ?? "", p.id)) throw Error("wrong-party");
          seen2.add(member);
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
      const key2 = seats[m.ch], link2 = ref$2(p, m), member = lookup(s, link2);
      const old2 = p.factions?.find((f2) => same$3(f2.id, m.eff));
      let next = moved.get(m.eff);
      if (a.keep && old2 && m.eff && !next) {
        next = {
          ...old2,
          id: a.factionIds[m.eff] ?? old2.id,
          ideologyId: old2.ideologyId || p.ideologyId,
          seatsHouse: 0,
          seatsSenate: 0,
          seatsThird: 0
        };
        moved.set(m.eff, next);
        (to.factions ??= []).push(next);
      }
      if (old2) old2[key2] = Math.max(0, (old2[key2] || 0) - 1);
      if (next) next[key2] = (next[key2] || 0) + 1;
      to[active$2[m.ch]] = true;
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
        if (c.members.some((id2) => same$3(id2, p.id)) && !c.members.some((id2) => same$3(id2, to.id))) c.members.push(to.id);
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
        const leader2 = a.post === "leader", terms2 = leader2 ? x.leader.terms : x.floor.terms;
        const key2 = leader2 ? "leader" : a.post.slice(6);
        if (a.term) terms2[key2] = a.term;
        else delete terms2[key2];
        break;
      }
      case "appoint":
        if (a.post === "leader") Object.assign(p, { leaderName: a.name, leaderPhoto: a.photo, leaderPersonId: null });
        else if (a.post === "floor:house") Object.assign(p, { floorLeaderName: a.name, floorLeaderPhoto: a.photo, floorLeaderPersonId: null });
        else {
          const row2 = (p.floorLeaders ??= {})[a.post.slice(6)] ??= { name: "", photo: "" };
          Object.assign(row2, { name: a.name, photo: a.photo, personId: null });
        }
        break;
      case "depart":
        x.members = Math.round(x.members * (1 - a.share / 100));
        break;
      case "split":
        split$1(s, p, x, a);
        break;
      case "cleanup": {
        const gone = new Set((p.factions ?? []).filter((f2) => a.fids.includes(String(f2.id)) && chambers.every((ch) => !Number(f2[seats[ch]]))).map((f2) => String(f2.id)));
        p.factions = (p.factions ?? []).filter((f2) => !gone.has(String(f2.id)));
        const keys = new Set([...gone].map((id2) => p.id + "__" + id2));
        for (const c of s.coalitions) {
          c.members = c.members.filter((id2) => !keys.has(String(id2)));
          if (c.externalSupporters) c.externalSupporters = c.externalSupporters.filter((id2) => !keys.has(String(id2)));
        }
        x.posts = x.posts.filter((q) => !gone.has(q.fid));
        for (const id2 of gone) {
          delete x.shares.m[id2];
          delete x.shares.d[id2];
        }
        for (const k of Object.keys(x.tension)) if (k.split("|").some((id2) => gone.has(id2))) delete x.tension[k];
        x.cohesion = r1$3(Math.min(100, x.cohesion + 3));
        break;
      }
    }
  }
  function moveSupport(s, from, to, ratio) {
    function shift2(row2) {
      if (!row2 || !Object.hasOwn(row2, from)) return;
      const source = row2[from], dest = row2[to];
      const v = Number(typeof source === "object" ? source.prob : source) || 0;
      const base2 = Number(typeof dest === "object" ? dest.prob : dest) || 0;
      if (typeof source === "object") {
        row2[to] = { ...typeof dest === "object" ? dest : source, prob: r1$3(base2 + v * ratio) };
        row2[from] = { ...source, prob: r1$3(v - v * ratio) };
      } else {
        row2[to] = r1$3(Math.min(100, base2 + v * ratio));
        row2[from] = r1$3(Math.min(100, v - v * ratio));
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
    const faction = p.factions?.find((f2) => String(f2.id) === d.fid);
    p[active$2[ch]] = true;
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
    const field2 = { house: "seatsHouse", senate: "seatsSenate", third: "seatsThird" }[ch];
    for (const member of Object.values(s.districtMembers[ch] || {})) if (member) member.vacant = true;
    s.listMembers[ch] = {};
    s.independents = s.independents.filter((m) => m.chamber !== ch || !!m.districtKey);
    for (const party2 of s.parties) party2[field2] = 0;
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
  function coalition$1(s, id2) {
    const c = s.coalitions.find((c2) => same$2(c2.id, id2));
    if (!c) throw Error("unknown-coalition");
    return c;
  }
  const party$2 = (s, id2) => s.parties.find((p) => same$2(p.id, id2));
  function decideCoalition(s, a) {
    switch (a.kind) {
      case "vacateMinisters":
        if (!party$2(s, a.party)) throw Error("unknown-party");
        break;
      case "settle":
        if (a.posts?.some((post) => !a.ids.some((id2) => same$2(id2, post.pid)))) throw Error("unknown-partner");
        if (!a.ids.some((id2) => same$2(id2, a.lead)) || a.ids.some((id2) => !party$2(s, id2)) || new Set(a.ids.map(String)).size !== a.ids.length || a.ids.length < 2) throw Error("invalid-agreement");
        break;
      case "add":
        if (s.coalitions.some((c) => same$2(c.id, a.id))) throw Error("duplicate-coalition");
        break;
      case "move": {
        const target2 = s.coalitions.indexOf(coalition$1(s, a.id)) + a.delta;
        if (Math.abs(a.delta) !== 1 || !s.coalitions[target2]) throw Error("invalid-move");
        break;
      }
      case "lead": {
        const c = coalition$1(s, a.id);
        if (a.party != null && (!party$2(s, a.party) || !c.members.some((id2) => same$2(id2, a.party)))) throw Error("not-member");
        break;
      }
      case "edit":
        if (!["name", "color", "externalSupportLabel"].includes(a.field) || typeof a.value !== "string") throw Error("invalid-field");
        coalition$1(s, a.id);
        break;
      case "assign":
      case "detach":
        if (a.role !== "member" && a.role !== "external") throw Error("invalid-role");
        if (a.id != null) coalition$1(s, a.id);
        break;
      case "remove":
        coalition$1(s, a.id);
        break;
      case "rule":
        if (a.target === "coalition") coalition$1(s, a.id);
        else if (a.target !== "party" || !party$2(s, a.id)) throw Error("unknown-party");
        break;
      case "clear":
        break;
      default:
        throw Error("unknown-coalition-action");
    }
    return { type: "coalition.changed", action: a };
  }
  function detach(c, id2, role) {
    if (role !== "external") {
      c.members = c.members.filter((x) => !same$2(x, id2));
      if (same$2(c.leadPartyId, id2)) c.leadPartyId = null;
    }
    if (role !== "member" && c.externalSupporters) c.externalSupporters = c.externalSupporters.filter((x) => !same$2(x, id2));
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
        settle$4(s, a);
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
        const c = coalition$1(s, a.id);
        if (c.isRuling) for (const id2 of c.members) {
          const p = party$2(s, id2);
          if (p) p.isRuling = false;
        }
        s.coalitions.splice(s.coalitions.indexOf(c), 1);
        break;
      }
      case "move": {
        const c = coalition$1(s, a.id), i = s.coalitions.indexOf(c);
        s.coalitions.splice(i, 1);
        s.coalitions.splice(i + a.delta, 0, c);
        break;
      }
      case "edit":
        coalition$1(s, a.id)[a.field] = a.value;
        break;
      case "lead":
        coalition$1(s, a.id).leadPartyId = a.party == null ? null : party$2(s, a.party).id;
        break;
      case "detach": {
        const c = coalition$1(s, a.id), p = party$2(s, a.member);
        if (c.isRuling && a.role === "member" && p && c.members.some((x) => same$2(x, p.id))) p.isRuling = false;
        detach(c, a.member, a.role);
        break;
      }
      case "assign": {
        const p = party$2(s, a.member), id2 = p?.id ?? a.member;
        const c = a.id == null ? null : coalition$1(s, a.id);
        const lead = same$2(c?.leadPartyId, id2);
        if (p) p.isRuling = false;
        for (const group2 of s.coalitions) detach(group2, id2);
        if (c) {
          if (a.role === "external") (c.externalSupporters ??= []).push(id2);
          else {
            c.members.push(id2);
            if (lead) c.leadPartyId = id2;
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
    return s.coalitions.find((c) => c.members.some((x) => owns(x, a.lead)) && c.members.every((x) => a.ids.some((id2) => owns(x, id2))))?.id ?? a.id;
  }
  function settle$4(s, a) {
    let c = s.coalitions.find((x) => same$2(x.id, a.id));
    const lead = party$2(s, a.lead);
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
    for (const id2 of a.ids) {
      const p = party$2(s, id2);
      if (a.confidence && !same$2(id2, a.lead)) {
        applyCoalition(s, { kind: "assign", id: c.id, member: p.id, role: "external" });
        continue;
      }
      const keys = new Set(s.coalitions.flatMap((group2) => group2.members.filter((x) => owns(x, id2))));
      if (!keys.size) keys.add(p.id);
      for (const group2 of s.coalitions) detach(group2, p.id);
      p.isRuling = false;
      for (const member of keys) applyCoalition(s, { kind: "assign", id: c.id, member, role: "member" });
    }
    for (const appointment of a.posts ?? []) {
      const p = party$2(s, appointment.pid);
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
      let expected2 = (r.round2 ?? r.round1)[0]?.partyId;
      if (r.contingent?.how === "parliament") {
        const picks = r.contingent.top3;
        const total2 = r.round1.reduce((n2, row2) => n2 + (row2.electors ?? 0), 0);
        if (r.mode !== "electoral" || r.round2 || !picks.length || picks.length !== Math.min(3, r.round1.length) || (r.round1[0]?.electors ?? 0) > total2 / 2 || picks.some((p, i) => p.partyId !== r.round1[i].partyId || !Number.isSafeInteger(p.seats) || p.seats < 0)) throw Error("invalid-contingent");
        expected2 = picks.reduce((a, b) => b.seats > a.seats ? b : a).partyId;
      }
      if (r.winnerPartyId == null || expected2 !== r.winnerPartyId) throw Error("invalid-winner");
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
  function office$1(s, key2) {
    const post = key2 === "chair" ? s.collectiveChair : key2 === "president" ? s.president : key2 === "pm" ? s.pm : key2 === "nominee" ? s.pmNominee : list(s, key2.split(":")[0]).find((p) => String(p.id) === key2.slice(key2.indexOf(":") + 1));
    if (!post) throw Error("unknown-office");
    return post;
  }
  function linkedMember(s, post) {
    const link2 = post.linkedSeat;
    if (!link2) throw Error("missing-link");
    const member = lookup(s, link2);
    if (link2.type === "district") {
      const id2 = s.districtMembers[link2.chamber][link2.key].partyId;
      if (s.parties.find((p) => p.id === id2)?.ideologyId === 9999) {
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
        const ids2 = new Set(a.ids);
        const posts = list(s, a.group);
        if (ids2.size !== a.ids.length || ids2.size !== posts.length || posts.some((p) => !ids2.has(String(p.id)))) throw Error("invalid-order");
        break;
      }
      case "link":
        office$1(s, a.post);
        if (a.link) lookup(s, a.link);
        break;
      case "edit": {
        const post = office$1(s, a.post);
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
        office$1(s, "pm");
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
        copyIdentity(office$1(s, "pm"), a.identity);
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
        const post = office$1(s, a.post);
        copyIdentity(post, a.identity);
        post.linkedSeat = a.link;
        break;
      }
      case "edit": {
        const post = office$1(s, a.post);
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
  function freeId(factions, base2, target2) {
    let id2 = base2, i = 0;
    while (factions.some((x) => String(x.id) === String(id2))) id2 = base2 + "_" + target2 + "_" + ++i;
    return id2;
  }
  function mergePartiesInto(simState, target2, sources2, keepAsFaction, isNewParty, stamp) {
    const srcIds = new Set(sources2.map((p) => p.id));
    const sourceKeys = new Set(sources2.map((p) => String(p.id)));
    const mapId = (id2) => srcIds.has(id2) ? target2.id : id2;
    const dedupe = (arr2) => arr2.filter((v, i) => arr2.indexOf(v) === i);
    if (!target2.factions) target2.factions = [];
    const homeCoalition = simState.coalitions.find((c) => !isNewParty && (c.members || []).includes(target2.id)) || simState.coalitions.find((c) => (c.members || []).some((m) => srcIds.has(m)));
    sources2.forEach((src) => {
      const factionRemap = /* @__PURE__ */ Object.create(null);
      (src.factions || []).forEach((f2) => {
        let fid = f2.id;
        if (target2.factions.some((x) => x.id === fid)) {
          fid = freeId(target2.factions, f2.id, target2.id);
          factionRemap[f2.id] = fid;
        }
        target2.factions.push({ ...f2, id: fid });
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
          const inFactions = (src.factions || []).reduce((a, f2) => a + (f2[k] || 0), 0);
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
      if (!u.partyIds.some((id2) => srcIds.has(id2))) return;
      u.partyIds = u.partyIds.filter((id2) => !srcIds.has(id2) && id2 !== target2.id);
      u.partyIds.push(target2.id);
    });
    const firstIdx = simState.parties.findIndex((p) => srcIds.has(p.id));
    for (let i = simState.parties.length - 1; i >= 0; i--) if (srcIds.has(simState.parties[i].id)) simState.parties.splice(i, 1);
    if (isNewParty) simState.parties.splice(firstIdx < 0 ? simState.parties.length : Math.min(firstIdx, simState.parties.length), 0, target2);
  }
  function moveFactionsToParty(simState, src, factions, target2) {
    if (!target2.factions) target2.factions = [];
    const ids2 = new Set(factions.map((f2) => f2.id));
    const remap2 = /* @__PURE__ */ Object.create(null);
    factions.forEach((f2) => {
      let fid = f2.id;
      if (target2.factions.some((x) => x.id === fid)) {
        fid = freeId(target2.factions, f2.id, target2.id);
      }
      remap2[f2.id] = fid;
      target2.factions.push({ ...f2, id: fid, ideologyId: f2.ideologyId || src.ideologyId });
    });
    chambers.forEach((ch) => {
      const k = seatKeyFor(ch), ik = inKeyFor(ch);
      const moved = factions.reduce((a, f2) => a + (f2[k] || 0), 0);
      src[k] = Math.max(0, (src[k] || 0) - moved);
      target2[k] = (target2[k] || 0) + moved;
      if (moved > 0) target2[ik] = true;
      const lm = simState.listMembers[ch] || (simState.listMembers[ch] = {});
      const stay = [], go = [];
      (lm[src.id] || []).forEach((m) => (m.factionId != null && ids2.has(m.factionId) ? go : stay).push(m));
      if (lm[src.id]) lm[src.id] = stay;
      if (go.length) lm[target2.id] = [...lm[target2.id] || [], ...go.map((m) => ({ ...m, factionId: remap2[m.factionId] }))];
      Object.values(simState.districtMembers[ch] || {}).forEach((m) => {
        if (m && String(m.partyId) === String(src.id) && m.factionId != null && ids2.has(m.factionId)) {
          m.partyId = target2.id;
          m.factionId = remap2[m.factionId];
        }
      });
    });
    for (const post of offices(simState)) {
      const link2 = post.linkedSeat;
      if (link2?.type !== "list" || String(link2.partyId) !== String(src.id)) continue;
      const moved = simState.listMembers[link2.chamber]?.[target2.id]?.some((m) => String(m.id) === String(link2.memberId));
      if (moved) post.linkedSeat = { ...link2, partyId: target2.id };
    }
    src.factions = (src.factions || []).filter((f2) => !ids2.has(f2.id));
  }
  function duplicateParty(src, id2, suffix) {
    const clone = structuredClone(src);
    clone.id = id2;
    clone.name = src.name + " " + suffix;
    clone.seatsHouse = clone.seatsSenate = clone.seatsThird = 0;
    clone.isRuling = false;
    clone.factions?.forEach((f2, i) => {
      f2.id = "f" + id2 + "_" + i;
      f2.seatsHouse = f2.seatsSenate = f2.seatsThird = 0;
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
      for (const group2 of [p, ...p.factions ?? []])
        group2.seatsHouse = group2.seatsSenate = group2.seatsThird = 0;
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
    const seen2 = /* @__PURE__ */ new Set();
    const listeners = /* @__PURE__ */ new Set();
    function commit(entry2, live) {
      const record2 = structuredClone(entry2);
      const payload = structuredClone(record2.event);
      if (live) beforeCommit();
      apply2(state, payload);
      revision = record2.revision;
      seen2.add(record2.id);
      for (const listener of [...listeners]) {
        try {
          listener(structuredClone(record2));
        } catch (error) {
          console.error("Command observer failed", error);
        }
      }
      return record2;
    }
    function check(id2, expected2) {
      if (busy) throw Error("reentrant");
      if (typeof id2 !== "string" || !id2.trim()) throw Error("invalid-id");
      if (seen2.has(id2)) throw Error("duplicate");
      if (expected2 !== revision) throw Error("stale");
    }
    return {
      get revision() {
        return revision;
      },
      subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      dispatch({ id: id2, expectedRevision, command: command2 }) {
        check(id2, expectedRevision);
        busy = true;
        try {
          return commit({ id: id2, revision: revision + 1, event: decide2(state, command2) }, true);
        } finally {
          busy = false;
        }
      },
      // The caller supplies a trusted, ordered journal from the same baseline.
      replay(entry2) {
        check(entry2.id, entry2.revision - 1);
        busy = true;
        try {
          return commit(entry2, false);
        } finally {
          busy = false;
        }
      },
      // Save switches and undo/redo replace the baseline. Never reuse old revisions.
      reset() {
        if (busy) throw Error("reentrant");
        seen2.clear();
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
  function unique(list2, id2) {
    if (!(typeof id2 === "string" && id2.trim()) && !Number.isSafeInteger(id2)) throw Error("invalid-entity");
    if (list2.some((x) => String(x.id) === String(id2))) throw Error("duplicate-entity");
  }
  function find$1(s, id2) {
    const bill = s.bills.find((b) => b.id === id2);
    if (!bill) throw Error("unknown-bill");
    return bill;
  }
  function decide$2(s, c) {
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
    const bill = find$1(s, c.id);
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
        const { patch, history } = resolve$2({ ...bill, ...date }, c.chamber, c.active, c.counts, c.at);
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
        if (destination) find$1(s, e.id).tabledTo = destination;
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
        find$1(s, e.id).vetoStatus = e.decision;
        break;
      case "vote.finished": {
        const b = find$1(s, e.id);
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
    const commands = createStream(simState, decide$2, apply, beforeCommit);
    function send(command2) {
      const expectedRevision = commands.revision;
      return commands.dispatch({ id: "local:" + expectedRevision, expectedRevision, command: command2 });
    }
    const timeline = createTimeline();
    commands.subscribe((entry2) => timeline.touch(entry2));
    return { simState, viewState, localState, commands, send, timeline, random: timeline.random };
  }
  function splitAssign(members2, units2, weights, tendOf) {
    if (!members2.length) return {};
    let w = weights.map((x) => Math.max(0, Number(x) || 0));
    if (!w.some((x) => x > 0)) w = members2.map((p) => units2.reduce((a, k) => a + (tendOf(k, p.id) || 0), 0));
    if (!w.some((x) => x > 0)) w = members2.map(() => 1);
    const quota = largestRemainderAlloc(w.map((value, id2) => ({ id: id2, w: value })), units2.length);
    const pairs2 = [];
    units2.forEach((k) => {
      const vals = members2.map((p) => tendOf(k, p.id) || 0);
      const sum2 = vals.reduce((a, b) => a + b, 0);
      members2.forEach((p, i) => pairs2.push([sum2 > 0 ? vals[i] / sum2 : 1 / members2.length, k, i]));
    });
    pairs2.sort((a, b) => b[0] - a[0]);
    const map = /* @__PURE__ */ Object.create(null);
    pairs2.forEach(([, k, i]) => {
      if (map[k] != null || quota[i] <= 0) return;
      map[k] = members2[i].id;
      quota[i]--;
    });
    return map;
  }
  function transfer$1(u, method) {
    return Math.min(100, (u.transfer ?? 100) + (method.kind === "primary" ? 5 : 0)) / 100;
  }
  function primaryScores(members2, localShare, chamber, mix2, unionNationalSupport, random2 = Math.random) {
    const m = Math.max(0, Math.min(100, Number(mix2 ?? 50))) / 100;
    const appeal = members2.map((p) => Math.max(0.1, unionNationalSupport(p.id, chamber)) * (0.5 + random2()));
    const as = appeal.reduce((a, b) => a + b, 0) || 1;
    const raw = members2.map((p, i) => Math.max(0, ((1 - m) * localShare(p) + m * appeal[i] / as) * 100 + (random2() * 6 - 3)));
    const rs = raw.reduce((a, b) => a + b, 0) || 1;
    return Object.fromEntries(members2.map((p, i) => [p.id, Math.round(raw[i] / rs * 1e3) / 10]));
  }
  function leadFor(u, members2, out, scope2, ctx, M, assignment, support2, random2 = Math.random) {
    const top2 = () => members2.reduce((best, p) => (out[p.id] || 0) > (out[best.id] || 0) ? p : best, members2[0]);
    const byId = (id2) => members2.find((p) => String(p.id) === String(id2)) || null;
    if (M.kind === "top") return top2();
    if (scope2 === "pres") return byId(u.nominee) || top2();
    const ch = ctx?.chamber || "house";
    if (M.kind === "split") return ctx?.key != null && byId(assignment()[ctx.key]) || top2();
    if (M.kind === "pick") return M.pick && M.pick(members2, (p) => out[p.id] || 0, { ...ctx, chamber: ch }) || top2();
    const total2 = members2.reduce((a, p) => a + (out[p.id] || 0), 0);
    if (total2 <= 0) return top2();
    const sc = primaryScores(members2, (p) => (out[p.id] || 0) / total2, ch, u.mix, support2, random2);
    return members2.reduce((best, p) => sc[p.id] > sc[best.id] ? p : best, members2[0]);
  }
  function nominate(u, members2, ch, M, unionNationalSupport, date, random2 = Math.random) {
    if (members2.length < 2) return null;
    const sup = members2.map((p) => unionNationalSupport(p.id, ch));
    const total2 = sup.reduce((a, b) => a + b, 0);
    let scores = {}, winner;
    if (M.kind === "split") {
      let w = (M.weights ? M.weights(members2, ch) : members2.map(() => 1)).map((x) => Math.max(0, Number(x) || 0));
      if (!w.some((x) => x > 0)) w = members2.map(() => 1);
      const ws = w.reduce((a, b) => a + b, 0);
      scores = Object.fromEntries(members2.map((p, i) => [p.id, Math.round(w[i] / ws * 1e3) / 10]));
      let r = random2() * ws;
      winner = members2.find((p, i) => (r -= w[i]) < 0) || members2[members2.length - 1];
    } else if (M.kind === "pick") {
      winner = M.pickPres && M.pickPres(members2, ch) || members2[Math.floor(random2() * members2.length)];
    } else {
      scores = primaryScores(members2, (p) => total2 > 0 ? unionNationalSupport(p.id, ch) / total2 : 1 / members2.length, ch, u.mix, unionNationalSupport, random2);
      winner = members2.reduce((best, p) => scores[p.id] > scores[best.id] ? p : best, members2[0]);
    }
    return { nominee: winner.id, primaryResult: { method: u.method, scores, date } };
  }
  function combine(scores, scope2, ctx, groups2, support2, random2 = Math.random) {
    const out = { ...scores };
    const withdrawn = /* @__PURE__ */ new Set();
    groups2.forEach(({ union: u, members: all, method, assignment }) => {
      const members2 = all.filter((p) => Object.hasOwn(out, p.id));
      if (members2.length < 2) return;
      const lead = leadFor(u, members2, out, scope2, ctx, method, assignment, support2, random2);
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
        const rest = Object.keys(out).filter((id2) => !memberIds.has(String(id2)));
        const rs = rest.reduce((a, id2) => a + (out[id2] || 0), 0);
        if (rs > 0) rest.forEach((id2) => {
          out[id2] += others * (1 - t) * (out[id2] || 0) / rs;
        });
      }
    });
    return { scores: out, withdrawn };
  }
  function nomineeSupport(id2, store2, members2, rate2) {
    const others = members2.filter((p) => String(p.id) !== String(id2)).reduce((sum2, p) => sum2 + (store2[p.id]?.prob || 0), 0);
    return (store2[id2]?.prob || 0) + others * rate2;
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
  function shares$2(fs, votes, prevTotal, prevF, grid) {
    const newTotal = 1;
    const all = Object.keys(votes);
    const allVotes = all.reduce((sum2, k) => sum2 + votes[k], 0);
    const items = [];
    let homeSum = 0;
    fs.forEach((f2) => {
      const keys = (f2.homeDistricts || []).filter((k) => Object.hasOwn(votes, k) && (!grid || grid[k]));
      if (!keys.length || allVotes <= 0) return;
      const share2 = keys.reduce((sum2, k) => sum2 + votes[k], 0) / allVotes;
      items.push({ id: f2.id, exact: share2 * newTotal });
      homeSum += share2 * newTotal;
    });
    if (homeSum > newTotal) {
      items.forEach((it) => {
        it.exact *= newTotal / homeSum;
      });
      homeSum = newTotal;
    }
    const rest = newTotal - homeSum;
    const others = fs.map((f2, i) => ({ id: f2.id, w: prevF[i] || 0 })).filter((o) => !items.some((it) => it.id === o.id));
    const coreW = Math.max(0, prevTotal - prevF.reduce((a, b) => a + (b || 0), 0));
    const sumW = others.reduce((a, o) => a + o.w, 0) + coreW;
    others.forEach((o) => items.push({ id: o.id, exact: sumW > 0 ? rest * o.w / sumW : 0 }));
    items.push({ id: null, exact: sumW > 0 ? rest * coreW / sumW : rest });
    return items;
  }
  function splitSeats(fs, newTotal, parts2) {
    const out = {};
    fs.forEach((f2) => {
      out[f2.id] = 0;
    });
    if (!fs.length || newTotal <= 0) return out;
    const items = parts2.map((it) => ({ id: it.id, exact: it.exact * newTotal, n: 0 }));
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
    for (const { key: key2, base: base2 } of vacancies) {
      if (!districts[key2]?.vacant) continue;
      if (!grouped.has(base2)) grouped.set(base2, /* @__PURE__ */ new Set());
      grouped.get(base2).add(key2);
    }
    const filled = [];
    for (const [base2, keys] of grouped) {
      const wins = counts[base2];
      if (!wins) continue;
      const ranked = Object.keys(wins).sort((a, b) => wins[b] - wins[a]).flatMap((id2) => Array(wins[id2]).fill(id2));
      let index2 = 0;
      for (const key2 of keys) {
        if (!districts[key2]?.vacant) continue;
        const id2 = ranked[index2++ % ranked.length];
        const party2 = state.parties.find((p) => String(p.id) === id2);
        if (!party2) continue;
        party2[seats2] = (party2[seats2] || 0) + 1;
        districts[key2] = { name: "", partyId: party2.id, factionId: null, vacant: false };
        filled.push({ base: base2, key: key2, party: party2 });
      }
    }
    return filled;
  }
  const constituencies = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    fillVacancies,
    shares: shares$2,
    splitSeats
  }, Symbol.toStringTag, { value: "Module" }));
  const bodies$1 = ["m", "d", "c"];
  const clamp$3 = (x, min = 0, max = 100) => Math.max(min, Math.min(max, x));
  const r1$2 = (x) => Math.round(x * 10) / 10;
  function normalize$2(values2) {
    const sum2 = values2.reduce((a, b) => a + b, 0);
    return values2.map((x) => sum2 > 0 ? x / sum2 * 100 : 100 / values2.length);
  }
  function round100(values2) {
    const out = normalize$2(values2).map(r1$2);
    const i = out.indexOf(Math.max(...out));
    if (i >= 0) out[i] = r1$2(out[i] + 100 - out.reduce((a, b) => a + b, 0));
    return out;
  }
  function gaussian(random2) {
    let u = 0;
    while (!u) u = random2();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random2());
  }
  function percent(value, fallback) {
    return value == null || value === "" || !Number.isFinite(Number(value)) ? fallback : clamp$3(Number(value));
  }
  function shares$1(blocs2, configured) {
    const total2 = blocs2.reduce((s, b) => s + b.seats, 0);
    const base2 = (b) => total2 ? b.seats / total2 * 100 : 100 / blocs2.length;
    if (!configured) return Object.fromEntries(blocs2.map((b) => [b.id, base2(b)]));
    const out = {};
    let sum2 = 0;
    for (const b of blocs2) if (b.id) {
      out[b.id] = configured[b.id] == null ? base2(b) : percent(configured[b.id], 0);
      sum2 += out[b.id];
    }
    if (sum2 > 100) for (const id2 of Object.keys(out)) out[id2] = out[id2] / sum2 * 100;
    out[""] = Math.max(0, 100 - sum2);
    return out;
  }
  function autoSupport(blocs2, candidates, sharesOf, tension) {
    for (const body2 of bodies$1) {
      const sh = sharesOf(body2), values2 = candidates.map(() => 0);
      for (const b of blocs2) {
        const mine = candidates.map((c) => Number(!!b.id && String(c.fid) === b.id));
        const count2 = mine.reduce((a, x) => a + x, 0);
        const near = normalize$2(candidates.map((c) => 105 - tension(b.id, c.fid)));
        candidates.forEach((_, i) => {
          values2[i] += sh[b.id] / 100 * (count2 ? mine[i] / count2 * 80 + near[i] * 0.2 : near[i]);
        });
      }
      round100(values2).forEach((x, i) => {
        candidates[i][body2] = x;
      });
    }
  }
  function contest(ct, weights, turnout, tension, random2 = Math.random) {
    const sum2 = bodies$1.reduce((s, b) => s + weights[b], 0) || 1;
    function round2(candidates) {
      const rows2 = candidates.map(({ id: id2 }) => ({ id: id2, total: 0, m: 0, d: 0, c: 0 }));
      for (const body2 of bodies$1) {
        const sd = !ct.noise ? 0 : body2 === "m" ? 1.5 + (100 - turnout) / 25 : body2 === "d" ? 2.5 : 1.5;
        const values2 = round100(candidates.map((c) => Math.max(0, c[body2] + (c[body2] > 0 ? gaussian(random2) * sd : 0))));
        rows2.forEach((row2, i) => {
          row2[body2] = values2[i];
          row2.total += values2[i] * weights[body2] / sum2;
        });
      }
      round100(rows2.map((r) => r.total)).forEach((x, i) => {
        rows2[i].total = x;
      });
      rows2.sort((a, b) => b.total - a.total);
      return { turnout, rows: rows2 };
    }
    if (!ct.cands.length) return null;
    const base2 = Object.fromEntries(ct.cands.map((c) => [c.id, c]));
    const first = round2(ct.cands), rounds = [first];
    if (ct.runoff && first.rows.length > 2 && first.rows[0].total <= 50) {
      const [a, b] = first.rows.slice(0, 2).map((row2) => ({ ...base2[row2.id], ...row2 }));
      for (const body2 of bodies$1) for (const other of first.rows.slice(2)) {
        const fid = base2[other.id].fid;
        const [ta, tb] = normalize$2([105 - tension(fid, a.fid), 105 - tension(fid, b.fid)]);
        a[body2] += other[body2] * ta / 100;
        b[body2] += other[body2] * tb / 100;
      }
      rounds.push(round2([a, b]));
    }
    const [winner, second] = rounds[rounds.length - 1].rows;
    const gap2 = second ? r1$2(winner.total - second.total) : 100;
    const rival = second ? base2[second.id].fid : "";
    return {
      rounds,
      winner: winner.id,
      gap: gap2,
      rival,
      cohesion: second ? -r1$2(clamp$3((25 - gap2) / 3, -3, 8)) : 2,
      tension: second && String(base2[winner.id].fid) !== String(rival) ? Math.round(clamp$3((40 - gap2) / 4, 0, 10)) : 0
    };
  }
  function motionYes(blocs2, weights, sharesOf, positions2) {
    const sum2 = bodies$1.reduce((s, b) => s + weights[b], 0) || 1;
    return bodies$1.reduce((s, body2) => {
      const sh = sharesOf(body2);
      return s + weights[body2] / sum2 * blocs2.reduce((n2, b) => n2 + sh[b.id] / 100 * percent(positions2[b.id], 50), 0);
    }, 0);
  }
  function decideMotion(appointed2, support2, random2 = Math.random) {
    const yes = appointed2 ? 100 : r1$2(clamp$3(support2 + gaussian(random2) * 2));
    return { yes, passed: yes > 50, cohesion: appointed2 || Math.abs(yes - 50) < 5 ? -2 : yes > 70 ? 1.5 : 0 };
  }
  function dissentChance(position2, cohesion, binding) {
    return (1 - percent(position2, 80) / 100) * (1 - cohesion / 100 * (binding ? 0.85 : 0.45));
  }
  function splitPlan(picks, s, shares2, total2) {
    const auto = r1$2(s.fids.length ? s.fids.reduce((n2, id2) => n2 + (shares2[id2] || 0), 0) * s.follow / 100 : picks.length / (total2 || 1) * 50);
    return { picks, share: s.share ?? auto, mshare: s.mshare ?? auto, fshare: s.fshare ?? 0, auto };
  }
  const partyPolitics = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    autoSupport,
    contest,
    decideMotion,
    dissentChance,
    motionYes,
    shares: shares$1,
    splitPlan
  }, Symbol.toStringTag, { value: "Module" }));
  const clamp$2 = (n2, min = 0, max = 100) => Math.max(min, Math.min(max, n2));
  const same$1 = (a, b) => String(a) === String(b);
  const weight$1 = (p) => p.id === "pm" ? 3 : 1;
  function satisfaction(t, m, seats2) {
    const total2 = t.members.reduce((s, x) => s + seats2(x.pid), 0) || 1;
    const fair = seats2(m.pid) / total2;
    const mine = t.posts.length ? t.posts.reduce((s, p) => s + (same$1(p.pid, m.pid) ? weight$1(p) : 0), 0) / t.posts.reduce((s, p) => s + weight$1(p), 0) : fair;
    let score2 = 50 + clamp$2((mine - fair) * 120, -35, 35) - (m.ask - 50) * 0.4;
    for (const i of t.items) {
      const sign2 = i.status === "agreed" ? 1 : i.status === "dropped" ? -1 : 0;
      const own2 = same$1(i.by, m.pid);
      if (own2 || i.pos[m.pid] === "yes") score2 += sign2 * (own2 ? 12 : 5);
      if (i.pos[m.pid] === "no") score2 -= sign2 * 12;
    }
    return clamp$2(score2);
  }
  function negotiate$1(t, seats2, random2 = Math.random) {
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
      const roll = random2();
      if (roll < (yes + 0.5) / (yes + no + 1) * 0.7) {
        i.status = "agreed";
        events.push({ kind: "hAgree", text: i.text });
      } else if (no > yes && roll > 0.85) {
        i.status = "dropped";
        events.push({ kind: "hDrop", text: i.text });
      }
    }
    for (const m of t.members) {
      m.ask = clamp$2(m.ask + (satisfaction(t, m, seats2) < 40 ? -4 : -2) + (random2() - 0.5) * 4, 10, 90);
      m.sat = Math.round(satisfaction(t, m, seats2) * 10) / 10;
    }
    const unhappy = t.members.find((m) => m.sat < 22 && !same$1(m.pid, t.lead));
    if (unhappy && t.round > 2 && random2() < 0.35) {
      t.members = t.members.filter((m) => m !== unhappy);
      for (const post of t.posts) if (same$1(post.pid, unhappy.pid)) post.pid = "";
      events.push({ kind: "hLeave", pid: unhappy.pid });
    }
    return events;
  }
  function distribute(t, seats2) {
    const weights = Object.fromEntries(t.members.map((m) => [m.pid, seats2(m.pid) || 0.1]));
    const rest = t.posts.filter((p) => p.id !== "pm");
    const counts = largestRemainderAlloc(Object.entries(weights).map(([id2, w]) => ({ id: id2, w })), rest.length);
    const order2 = Object.entries(counts).flatMap(([pid, n2]) => Array.from({ length: n2 }, (_, i) => ({ pid, at: (i + 0.5) / n2 })));
    order2.sort((a, b) => a.at - b.at);
    rest.forEach((p, i) => {
      p.pid = order2[i]?.pid ?? "";
    });
    for (const post of t.posts) if (post.id === "pm") post.pid = t.lead;
  }
  function promise(trust, author, status2) {
    const delta = status2 === "kept" ? 8 : status2 === "broken" ? -15 : 0;
    for (const id2 of Object.keys(trust)) trust[id2] = clamp$2(trust[id2] + delta * (same$1(author, id2) ? 1.5 : 0.8));
  }
  function monthlyTrust(value, approval, months, random2 = Math.random) {
    const trend = approval < 30 ? -1.2 : approval > 55 ? 0.4 : -0.2;
    return clamp$2(value + (trend + (random2() - 0.5) * 2) * months);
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
    for (const row2 of rows2) {
      const seats2 = Number(row2.n) || 0;
      result.all += seats2;
      if (row2.v === "yes") result.y += seats2;
      if (row2.v === "no") result.n += seats2;
    }
    return result;
  }
  function ballots(court, merit, against, old2 = {}, regime2 = false, random2 = Math.random) {
    const votes = { ...old2 }, k = court.indep / 100;
    for (const j of bench(court)) {
      if (votes[j.id]?.set) continue;
      const bias = against ? 100 - j.lean : j.lean;
      const score2 = k * merit + (1 - k) * bias + (regime2 ? against ? -25 : 25 : 0);
      votes[j.id] = { v: random2() < Math.max(2, Math.min(98, score2)) / 100 ? "yes" : "no", set: false, note: votes[j.id]?.note || "" };
    }
    return votes;
  }
  function tally$3(court, votes) {
    const k = count(bench(court).map((j) => ({ n: 1, v: votes[j.id]?.v })));
    return { ...k, pass: passes$2(k, court.need) };
  }
  function retire(court, now2) {
    const expired = court.judges.filter((j) => j.end && j.end <= now2);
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
  function review(court, c, struck, now2) {
    const t = tally$3(court, c.votes);
    c.status = "done";
    c.done = now2;
    c.y = t.y;
    c.n = t.n;
    c.who = bench(court).map(({ id: id2, name }) => ({ id: id2, name }));
    if (c.kind === "law") {
      c.result = t.pass ? "struck" : "upheld";
      if (t.pass) struck[c.ref] = now2 || 1;
    } else c.result = t.pass ? "dissolved" : "keep";
    return t;
  }
  function motion$1(c, k, rule, court, now2) {
    const ok = passes$2(k, rule.quorum);
    c.y = k.y;
    c.n = k.n;
    c.at = now2;
    c.status = ok ? "court" : "failed";
    if (ok && rule.suspend && c.kind === "judge") {
      const judge = court.judges.find((j) => same(j.id, c.ref));
      if (judge) judge.status = "susp";
    }
    return ok;
  }
  function verdict(c, ok, now2, court, offices2) {
    c.status = ok ? "removed" : "dismissed";
    c.done = now2;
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
  const support$1 = { yes: 0.85, neutral: 0.5, no: 0.15 };
  function referendumArea(r, area, shares2, random2 = Math.random) {
    const entries = Object.entries(shares2);
    const base2 = entries.length ? entries.reduce((n2, [id2, w]) => n2 + w * (support$1[r.stances[id2]] ?? 0.5), 0) : 0.5;
    const local = area.key !== null;
    const yesShare = clamp$1(base2 + (random2() * 2 - 1) * (local ? 0.06 : 0.04), 0.01, 0.99);
    const voters2 = Math.round(area.electorate * (clamp$1(r.turnout + (random2() * 2 - 1) * (local ? 6 : 4), 5, 100) / 100));
    const yes = Math.round(voters2 * yesShare);
    return { ...area, voters: voters2, yes, no: voters2 - yes };
  }
  function referendumResult(r, parts2) {
    const electorate = parts2.reduce((n2, p) => n2 + p.electorate, 0);
    const voters2 = parts2.reduce((n2, p) => n2 + p.voters, 0);
    const yes = parts2.reduce((n2, p) => n2 + p.yes, 0), no = voters2 - yes;
    const quorumFail = r.quorumOn && (electorate ? voters2 / electorate * 100 : 0) < r.quorum;
    return { electorate, voters: voters2, yes, no, quorumFail, passed: !quorumFail && yes > no };
  }
  const methods$1 = {
    phone: { dk: 1, err: 1 },
    ars: { dk: 0.5, err: 1.15 },
    online: { dk: 0.7, err: 1.25 },
    face: { dk: 1.2, err: 1 },
    mixed: { dk: 0.85, err: 1.05 }
  };
  const margin = (n2) => r1$1(98 / Math.sqrt(Math.max(1, n2)));
  function fit$1(rows2, values2) {
    const sum2 = values2.reduce((a, b) => a + b, 0) || 1;
    const out = values2.map((x) => r1$1(x / sum2 * 100));
    const big = out.indexOf(Math.max(...out));
    if (big >= 0) out[big] = r1$1(out[big] + 100 - out.reduce((a, b) => a + b, 0));
    rows2.forEach((row2, i) => {
      row2.value = out[i] || 0;
    });
  }
  function sample(p, bias = {}, random2 = Math.random) {
    const fx2 = methods$1[p.method];
    const values2 = p.rows.map((row2) => {
      const t = (row2.actual ?? row2.value) * (row2.key === "dk" ? fx2.dk : 1);
      const sd = Math.sqrt(clamp$1(t) * (100 - clamp$1(t)) / p.n) * fx2.err;
      const b = Number(bias[p.kind === "approval" ? "gov" : row2.key]);
      const shift2 = row2.key === "dk" || !Number.isFinite(b) ? 0 : clamp$1(b, -20, 20) * (row2.key === "no" ? -1 : 1);
      let u = 0;
      while (!u) u = random2();
      const z2 = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random2());
      return Math.max(0, t + z2 * sd + shift2);
    });
    fit$1(p.rows, values2);
  }
  function power(o) {
    const reach2 = clamp$1(o.reach) / 100;
    const exposure2 = reach2 / (0.18 + 0.4 * reach2);
    return clamp$1(o.influence / 50 * (0.5 + o.trust / 100) * exposure2, 0, 4);
  }
  function factor$2(o, preference, delta, government2, freedom, regime2 = 1) {
    const s = preference / 100;
    const k = regime2 * power(o) * (delta > 0 ? 1 + 0.5 * s : 1 - 0.5 * s);
    return delta > 0 && government2 ? k * Math.min(1, 0.5 + freedom / 140) : k;
  }
  function censorship$1(a, c, government2, exists) {
    if (!c.on) return null;
    if (c.types.includes(a.type)) return { kind: "type" };
    if (c.gov && a.effects?.some((e) => Number(e.delta) < 0 && government2(e))) return { kind: "government" };
    const ids2 = new Set((a.links?.parties || []).map(String));
    for (const ef of a.effects || []) if (ef.target === "party") ids2.add(String(ef.partyId));
    const id2 = c.parties.find((id22) => exists(id22) && ids2.has(String(id22)));
    return id2 == null ? null : { kind: "party", id: id2 };
  }
  function shift$1(state, key2, dc, dm, two) {
    const c = Number(state.approval[key2]) || 0, m = two ? Number(state.approvalMig[key2]) || 0 : c;
    state.approval[key2] = r1$1(clamp$1(c + dc));
    state.approvalMig[key2] = two ? r1$1(clamp$1(m + dm)) : state.approval[key2];
    return { d: state.approval[key2] - c, m: state.approvalMig[key2] - m };
  }
  function partyEffect(store2, districts, pid, delta, active2, ch, keys) {
    const log2 = [];
    if (!keys) {
      for (const chamber of active2) {
        const st = store2[chamber];
        if (!st) continue;
        const cur = st[pid] ??= { prob: 0, err: 0 };
        const before = Number(cur.prob) || 0;
        cur.prob = r1$1(clamp$1(before + delta));
        log2.push({ k: "prob", ch: chamber, pid, d: cur.prob - before });
      }
    } else for (const key2 of keys) {
      const t = districts[key2] ??= { house: {}, senate: {}, third: {} };
      const row2 = t[ch] ??= {};
      const before = Number(row2[pid]) || 0;
      row2[pid] = r1$1(clamp$1(before + delta));
      log2.push({ k: "tend", key: key2, ch, pid, d: row2[pid] - before });
    }
    return log2;
  }
  function revert(store2, districts, l) {
    if (l.k === "prob") {
      const cur = store2[l.ch]?.[l.pid];
      if (cur) cur.prob = r1$1(clamp$1((Number(cur.prob) || 0) - l.d));
    } else if (l.k === "tend") {
      const row2 = districts[l.key]?.[l.ch];
      if (row2 && Object.hasOwn(row2, l.pid)) row2[l.pid] = r1$1(clamp$1((Number(row2[l.pid]) || 0) - l.d));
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
    censorship: censorship$1,
    economicEffect,
    factor: factor$2,
    fit: fit$1,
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
  const sum$1 = (values2) => values2.reduce((a, b) => a + b, 0);
  const labor = (d) => d.pop * (d.age?.[1] ?? 0.66);
  function nationalFromDist(S2, keys) {
    let L = 0, P = 0, gdp = 0, un = 0, mood2 = 0, old2 = 0, manuf = 0, agri = 0, income = 0;
    for (const k of keys) {
      const d = S2.dist[k];
      if (!d) continue;
      const lab2 = labor(d);
      L += lab2;
      P += d.pop;
      gdp += d.gdp;
      un += d.unemp * lab2;
      mood2 += d.mood * d.pop;
      old2 += (d.age?.[2] ?? 0.17) * d.pop;
      manuf += d.ind[1] * d.gdp;
      agri += d.ind[0] * d.gdp;
      income += d.income * d.pop;
    }
    L = L || 1;
    P = P || 1;
    return {
      gdp,
      unemp: un / L,
      mood: mood2 / P,
      old: old2 / P,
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
  function budgetOf(S2, nat, keys, defs, items, vp, zoneCost, worldCost = 0, warCost = 0, eraCost = 0) {
    const taxes = effTaxes(S2), spend = effSpend(S2, items);
    const rev = {}, tide = 1 + 0.012 * clamp(S2.nat.gap || 0, -10, 10);
    defs.forEach((t) => {
      rev[t.id] = taxRevenue(t, taxes[t.id] ?? t.rate0) * tide;
    });
    rev._other = 1;
    if (worldCost < 0) rev._world = -worldCost;
    if (warCost < 0) rev._war = -warCost;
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
    if (warCost > 0) mand.war = warCost;
    if (eraCost) mand.era = eraCost;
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
    const n2 = clamp(Math.round(Math.cbrt(pop) / 2.2), 15, 201);
    return n2 % 2 ? n2 : n2 + 1;
  }
  function elect(base2, head, seats2, noise, threshold, direct, allot, random2) {
    const votes = {};
    Object.entries(base2).forEach(([pid, v]) => {
      const home = String(head.pid) === pid ? (head.fav - 50) * 0.12 : 0;
      votes[pid] = v > 0 ? Math.max(
        0,
        v + home + (random2() - 0.5) * 2 * noise * Math.min(1, v / 10)
      ) : 0;
    });
    const all = sum$1(Object.values(votes)) || 1;
    Object.keys(votes).forEach((k) => {
      votes[k] = votes[k] / all * 100;
    });
    const pass = Object.fromEntries(
      Object.entries(votes).filter(([, v]) => v >= threshold)
    ), use2 = Object.keys(pass).length ? pass : votes;
    const comp = allot(use2, seats2);
    const best = Object.entries(direct ? votes : comp).sort(
      (x, y) => y[1] - x[1]
    )[0];
    return { votes, comp, winner: best?.[0] };
  }
  function tally$2(sides2) {
    const count2 = (vote) => sum$1(sides2.filter((x) => x.v === vote).map((x) => x.n));
    const y = count2("yes"), n2 = count2("no");
    return { y, n: n2, ok: y > n2 };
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
  function month$2(u, balance2, months, m, random2) {
    const b = u.budget;
    b.debt = Math.max(
      0,
      Math.round(
        (b.debt - balance2 / months * m + b.debt * 0.02 / months * m) * 100
      ) / 100
    );
    const want = 50 + (b.spend.welfare - 1.8) * 5 + (b.spend.edu - 2.2) * 3 - (b.tax - 4) * 4 - Math.max(0, b.debt - 40) * 0.3;
    u.head.fav = r1(
      clamp(
        u.head.fav + (want - u.head.fav) * Math.min(1, 0.06 * m) + (random2() - 0.5) * 2
      )
    );
  }
  function central(unit2, action, federal) {
    unit2.status = {
      suspend: "suspended",
      dissolve: "dissolved",
      restore: "normal"
    }[action];
    if (action === "restore") return 0;
    if (action === "dissolve") unit2.comp = {};
    unit2.head.fav = clamp(unit2.head.fav + 6);
    return federal ? -3 : -1.5;
  }
  const localGovernment = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    central,
    councilSize,
    effect,
    elect,
    month: month$2,
    tally: tally$2
  }, Symbol.toStringTag, { value: "Module" }));
  function conflicts(posts, key2, chamber, id2, chamberOf, holder) {
    return posts.filter(
      (o) => o.key !== key2 && ["district", "list", "independent"].includes(o.kind) && chamberOf(o) === chamber && holder(o) === id2
    );
  }
  function lineage(events, id2, all = false) {
    if (all) return events.slice().reverse();
    const linked = /* @__PURE__ */ new Set([String(id2)]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const g2 of events) {
        const ids2 = [...g2.from, ...g2.to].map((r) => r.id).filter((i) => i != null).map(String);
        if (ids2.some((i) => linked.has(i))) {
          for (const i of ids2)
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
  function advanceCase(status2, sev, random2) {
    if (status2 === "rumour" && random2() < 0.3)
      return random2() < 0.55 ? "probe" : "cleared";
    if (status2 === "probe" && random2() < 0.25)
      return random2() < 0.4 + sev * 0.08 ? "trial" : "cleared";
    return status2;
  }
  function rate(e, key2, k, base2, random2) {
    e.fame = Math.round(
      clamp(
        (key2.includes("c:president") ? 92 : key2.includes("c:pm") ? 86 : [70, 62, 68, 58, 45, 28, 22, 24, 40, 15][k] ?? 15) + (random2() - 0.5) * 14
      )
    );
    e.favor = Math.round(clamp(30 + base2 * 0.35 + (random2() - 0.5) * 26));
    e.trust = Math.round(clamp(28 + base2 * 0.35 + (random2() - 0.5) * 26));
  }
  function updateTerms(profile2, previous, posts, partyId, now2, first, nextId2, onCabinet) {
    const current = Object.fromEntries(posts.map((s) => [s.key, s.label]));
    for (const k of Object.keys(previous)) {
      if (k in current) continue;
      const term = profile2.career.find((x) => x.k === k && !x.to);
      if (term) term.to = now2 || 1;
    }
    for (const k of Object.keys(current)) {
      if (k in previous) continue;
      const post = posts.find((s) => s.key === k);
      profile2.career.unshift({
        id: nextId2(),
        k,
        title: current[k],
        from: first ? null : now2,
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
    const participation2 = pop > 0 ? clamp(total2 / pop, 0, 1) : 0;
    const sensitivity = 50 * (0.5 + clamp(tension) / 100);
    const pressure2 = 100 * (Math.expm1(-sensitivity * participation2) / Math.expm1(-sensitivity));
    return clamp(
      pressure2 + (50 - approval) * 0.5 + tension * 0.5 + (regime2 ? 10 : 0)
    );
  }
  function step$2(p, key2, a, size2, random2) {
    const rough = { watch: 0, talk: -0.02, restrict: 0.01, disperse: 0.05 }[p.stance];
    p.force = clamp(
      p.force * (1 + (a - 1) * 0.035 + rough * 0.6 - 0.012 + (random2() - 0.5) * 0.08),
      0,
      3
    );
    p.mood = clamp(
      p.mood + { watch: -0.25, talk: -0.9, restrict: 0.35, disperse: 0.8 }[p.stance] + (random2() - 0.5) * 2,
      0,
      100
    );
    const n2 = size2();
    p.size = n2;
    p.peak = Math.max(p.peak, n2);
    p.hist.push([key2, n2]);
    if (p.hist.length > 240)
      p.hist = p.hist.filter((_, i) => i % 2 === 0 || i > p.hist.length - 60);
    const chance = { watch: 0.02, talk: 8e-3, restrict: 0.09, disperse: 0.4 }[p.stance] * (0.5 + a / 2) * (p.kind === "march" || p.kind === "sitin" ? 1.4 : 1);
    if (n2 > 50 && random2() < chance)
      return p.stance === "disperse" ? 1 : p.stance === "restrict" ? 0.4 : 0.15;
    return 0;
  }
  const disloyal = (m) => (100 - clamp(Number(m.loyalty) || 0, 0, 100)) / 100;
  function disloyalty(military2, exceptId) {
    const list2 = military2.filter((m) => m.id !== exceptId);
    if (!list2.length) return 0.4;
    return list2.reduce((a, m) => a + disloyal(m), 0) / list2.length;
  }
  const isTopRole = (m) => /장관|의장|총장|사령관/.test(m.role || "");
  function coupChance(type, opts, ctx) {
    const {
      military: military2,
      president,
      seatShare,
      martial,
      i18n,
      partyById,
      isGovParty,
      support: support2
    } = ctx;
    const militaryDisloyalty = (id2) => disloyalty(military2, id2);
    const f2 = [];
    const add = (label, v) => {
      f2.push({ label, v: Math.round(v) });
    };
    if (type === "military" || type === "counter") {
      const leader2 = military2.find((m) => m.id === opts.leaderId);
      add(i18n("sim.coup.10"), type === "counter" ? 20 : 15);
      if (leader2) {
        add(
          i18n("sim.coup.11", {
            role: leader2.name || leader2.role,
            loyalty: leader2.loyalty
          }),
          25 * disloyal(leader2)
        );
        if (isTopRole(leader2)) add(i18n("sim.coup.12", { role: leader2.role }), 10);
      }
      add(i18n("sim.coup.13"), 40 * militaryDisloyalty(leader2 && leader2.id));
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
        const aligned = military2.filter((m) => String(m.partyId) === String(p.id));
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
    const total2 = clamp(Math.round(f2.reduce((a, x) => a + x.v, 0)), 5, 95);
    return { factors: f2, chance: total2 };
  }
  function revChance(kind, partyId, partners2, ctx) {
    const {
      parties: parties2,
      partyState,
      junta: junta2,
      military: military2,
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
    const f2 = [];
    const add = (label, v) => f2.push({ label, v: Math.round(v) });
    add(i18n("sim.revolution.3"), 10);
    if (kind === "clerical")
      add(i18n("sim.theocracy.clergy"), clergy ? -(clergy.stance * clergy.organization) / 125 : 0);
    if (junta2) add(i18n("sim.revolution.4"), 20);
    else if (partyState && kind === "democratic")
      add(isCouncil() ? i18n("sim.revolution.5") : i18n("sim.revolution.6"), 15);
    else {
      const gov2 = Math.min(
        100,
        parties2.filter(isGovParty).reduce((a, p2) => a + support2(p2.id), 0)
      );
      add(i18n("sim.revolution.7", { gov: Math.round(gov2) }), (100 - gov2) * 0.3);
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
    if (military2 && military2.length) {
      const loyal = military2.reduce((a, m) => a + (Number(m.loyalty) || 0), 0) / military2.length;
      add(
        i18n("sim.revolution.16", { loyal: Math.round(loyal) }),
        -(loyal - 50) * 0.4
      );
    }
    return {
      factors: f2,
      chance: clamp(Math.round(f2.reduce((a, x) => a + x.v, 0)), 5, 90)
    };
  }
  const unrest = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    coupChance,
    disloyalty,
    revChance,
    risk,
    step: step$2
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
  const values = {
    "jobsReturn": 0.06,
    "moneyPrices": { "below10": 0.02, "from10to30": 0.437, "above30": 0.709 },
    "ageGrowth": { "intercept": 2.87, "slope": -0.0626, "range": [1, 30] },
    "economicVote": { "growth": 0.04, "inflation": 0.045, "unemployment": 0.3, "cap": 5 },
    "cycle": 2
  };
  const potentialGrowth = (old2) => {
    const { intercept, slope, range: range2 } = values.ageGrowth;
    return intercept + slope * clamp(Number.isFinite(old2) ? old2 : 17, range2[0], range2[1]);
  };
  const moneyInflation = (excess) => {
    const { below10, from10to30, above30 } = values.moneyPrices;
    return below10 * Math.min(excess, 10) + from10to30 * clamp(excess - 10, 0, 20) + above30 * Math.max(0, excess - 30);
  };
  const findings = [
    { id: "jobsReturn", grade: "B", refs: ["wdi"] },
    { id: "okun", grade: "B", refs: ["wdi", "ball2017"] },
    { id: "moneyPrices", grade: "B", refs: ["wdi", "degrauwe2005"] },
    { id: "economicVote", grade: "B", refs: ["vparty2022", "vdem2026", "wdi"] },
    { id: "responsibility", grade: "C", refs: ["powell1993", "vparty2022"] },
    { id: "ageGrowth", grade: "C", refs: ["wdi", "maestas2023", "acemoglu2017"] },
    { id: "cycle", grade: "C", refs: ["wdi"] },
    { id: "coupSuccess", grade: "C", refs: ["powell2011", "vdem2026"] }
  ];
  const citations = {
    acemoglu2017: "Acemoglu & Restrepo (2017)",
    ball2017: "Ball et al. (2017)",
    vdem2026: "Coppedge et al. (2026)",
    degrauwe2005: "De Grauwe & Polan (2005)",
    vparty2022: "Lindberg et al. (2022)",
    maestas2023: "Maestas et al. (2023)",
    powell1993: "Powell & Whitten (1993)",
    powell2011: "Powell & Thyne (2011)",
    wdi: "World Bank (2026)"
  };
  const references$4 = [
    { id: "acemoglu2017", entry: "Acemoglu, D., & Restrepo, P. (2017). Secular stagnation? The effect of aging on economic growth in the age of automation.", journal: "American Economic Review, 107", pages: "(5), 174–179.", doi: "10.1257/aer.p20171101" },
    { id: "ball2017", entry: "Ball, L., Leigh, D., & Loungani, P. (2017). Okun’s law: Fit at 50?", journal: "Journal of Money, Credit and Banking, 49", pages: "(7), 1413–1441.", doi: "10.1111/jmcb.12420" },
    { id: "vdem2026", entry: "Coppedge, M., Gerring, J., Knutsen, C. H., Lindberg, S. I., Teorell, J., Altman, D., Angiolillo, F., Bernhard, M., Cornell, A., Fish, M. S., Fox, L., Gastaldi, L., Gjerløw, H., Glynn, A., Good God, A., Hicken, A., Kinzelbach, K., Krusell, J., Marquardt, K. L., . . . Ziblatt, D. (2026).", journal: "V-Dem country-year dataset", pages: " (Version 16) [Data set]. Varieties of Democracy Project.", doi: "10.23696/vdemds26" },
    { id: "degrauwe2005", entry: "De Grauwe, P., & Polan, M. (2005). Is inflation always and everywhere a monetary phenomenon?", journal: "The Scandinavian Journal of Economics, 107", pages: "(2), 239–259.", doi: "10.1111/j.1467-9442.2005.00406.x" },
    { id: "vparty2022", entry: "Lindberg, S. I., Düpont, N., Higashijima, M., Kavasoglu, Y. B., Marquardt, K. L., Bernhard, M., Döring, H., Hicken, A., Laebens, M., Medzihorsky, J., Neundorf, A., Reuter, O. J., Ruth-Lovell, S., Weghorst, K. R., Wiesehomeier, N., Wright, J., Alizada, N., Bederke, P., Gastaldi, L., . . . Seim, B. (2022).", journal: "Varieties of party identity and organization (V-Party) dataset", pages: " (Version 2) [Data set]. Varieties of Democracy Project.", doi: "10.23696/vpartydsv2" },
    { id: "maestas2023", entry: "Maestas, N., Mullen, K. J., & Powell, D. (2023). The effect of population aging on economic growth, the labor force, and productivity.", journal: "American Economic Journal: Macroeconomics, 15", pages: "(2), 306–332.", doi: "10.1257/mac.20190196" },
    { id: "powell1993", entry: "Powell, G. B., Jr., & Whitten, G. D. (1993). A cross-national analysis of economic voting: Taking account of the political context.", journal: "American Journal of Political Science, 37", pages: "(2), 391–414.", doi: "10.2307/2111378" },
    { id: "powell2011", entry: "Powell, J. M., & Thyne, C. L. (2011). Global instances of coups from 1950 to 2010: A new dataset.", journal: "Journal of Peace Research, 48", pages: "(2), 249–259.", doi: "10.1177/0022343310397436" },
    { id: "wdi", entry: "World Bank. (2026).", journal: "World development indicators", pages: " [Data set]. Retrieved December 30, 2026, from", url: "https://databank.worldbank.org/source/world-development-indicators" }
  ];
  const empirical = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    citations,
    findings,
    moneyInflation,
    potentialGrowth,
    references: references$4,
    values
  }, Symbol.toStringTag, { value: "Module" }));
  const phases = ["stable", "contest", "plot", "war", "vacant"];
  const integer = (n2, max, base2 = 0) => typeof n2 === "number" && Number.isFinite(n2) ? Math.floor(clamp(n2, 0, max)) : base2;
  const text$2 = (s) => typeof s === "string" ? s.slice(0, 100) : "";
  function restoreTransition(raw) {
    const leaders = {};
    for (const [id2, l] of Object.entries(raw?.leaders || {})) {
      if (!/^[a-z]+$/.test(id2) || !l || id2 === "constructor") continue;
      leaders[id2] = {
        name: text$2(l.name),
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
      nominee: text$2(raw?.nominee),
      incumbent: text$2(raw?.incumbent),
      cooldown: integer(raw?.cooldown, 365),
      history: Array.isArray(raw?.history) ? raw.history.filter(
        (e) => e && Number.isFinite(e.key) && typeof e.kind === "string" && typeof e.actor === "string"
      ).slice(0, 40) : []
    };
  }
  function leaderFor(s, g2) {
    const seed = Array.from(g2.id).reduce((n2, c) => n2 + c.charCodeAt(0), 0);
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
    const backing = (id2) => pillars.find((p) => p.id === id2)?.backing ?? 50;
    const anchor2 = rule[0];
    const base2 = backing(anchor2);
    const strength2 = model === "personal" ? Math.min(base2, backing("intel")) : model === "junta" ? 0.75 * base2 + 0.25 * backing("police") : model === "party" ? 0.6 * base2 + 0.4 * backing("bureau") : model === "theocracy" ? 0.7 * base2 + 0.3 * backing("court") : 0.65 * base2 + 0.35 * backing("army");
    return { anchor: anchor2, deficit: Math.max(0, 50 - strength2) };
  }
  function contenders(s, g2) {
    const rule = successionRules[g2.model];
    if (!rule) return [];
    return g2.groups.filter((a) => a.active && rule.some((id2) => id2 === a.id)).map((a) => {
      const l = leaderFor(s, a);
      const nomination = s.nominee === a.id ? g2.model === "personal" ? 24 : 12 : 0;
      const strength2 = a.influence * 0.25 + a.organization * 0.3 + a.legitimacy * 0.2 + a.loyalty * 0.15 + Math.min(10, l.term / 365) + (a.id === rule[0] ? 12 : 0) + nomination;
      return { id: a.id, score: Math.round(strength2) };
    }).sort((a, b) => b.score - a.score);
  }
  function advanceTransition(s, g2, days2, emit2) {
    const active2 = g2.groups.filter((a) => a.active);
    const army = active2.find((a) => a.id === "army");
    const rebels = active2.filter((a) => a.politics.result === "revolt");
    const risk2 = g2.maintenance.deficit + g2.costs.succession;
    for (let day2 = 1; day2 <= integer(days2, 36500); day2++) {
      for (const a of active2) {
        const l = s.leaders[a.id] ??= leaderFor(s, a);
        l.ageDays++;
        l.term++;
        if (l.ageDays >= 75 * 365 || l.term >= 12 * 365) {
          replaceLeader(s, a);
          if (s.nominee === a.id) s.nominee = "";
          emit2("retire", a.id, day2);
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
        emit2(s.phase, "", day2);
        continue;
      }
      s.days = Math.max(0, s.days - 1);
      if (s.phase === "war") {
        s.balance = clamp(
          s.balance + Math.round(
            (g2.coercion + g2.legitimacy + g2.administration - 135 - rebels.length * 12) / 30
          )
        );
        if (s.days % 15 === 0) emit2("attrition", "", day2);
        if (s.days && s.balance > 0 && s.balance < 100) continue;
      } else if (s.days) continue;
      let outcome = "survived", winner = "";
      if (s.phase === "contest") {
        const ranks = contenders(s, g2);
        if (!ranks.length) outcome = "cancelled";
        else if (ranks[1] && ranks[0].score - ranks[1].score < 8 + g2.costs.succession / 3 && g2.control < 50) {
          s.phase = "plot";
          s.days = 10;
          emit2("plot", "", day2);
          continue;
        } else {
          outcome = "transfer";
          winner = ranks[0].id;
        }
      } else if (s.phase === "plot") {
        const force2 = army.organization * 0.45 + (100 - army.loyalty) * 0.55;
        const defence = g2.control * 0.5 + g2.legitimacy * 0.3 + g2.administration * 0.2;
        if (force2 > defence + 25 && rebels.length < 2) {
          outcome = "takeover";
          winner = "army";
        } else if (force2 >= defence - 10 || rebels.length >= 2) {
          s.phase = "war";
          s.days = 90;
          s.balance = 50;
          emit2("war", "", day2);
          continue;
        } else outcome = "foiled";
      } else if (s.balance < 50) outcome = "collapse";
      s.phase = outcome === "collapse" ? "vacant" : "stable";
      s.days = 0;
      s.cooldown = 180;
      s.stress = 0;
      s.nominee = "";
      emit2(outcome, winner, day2);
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
  const score$3 = (v, fallback = 0) => typeof v === "number" && Number.isFinite(v) ? clamp(v) : fallback;
  function restoreIntegrity(data) {
    return Object.fromEntries(
      agencies.map((id2) => {
        const a = data?.[id2];
        return [
          id2,
          {
            ties: Math.floor(score$3(a?.ties)),
            tip: Math.floor(score$3(a?.tip)),
            budget: score$3(a?.budget, 100),
            staff: score$3(a?.staff, 100),
            expertise: score$3(a?.expertise, 100),
            cases: Array.isArray(a?.cases) ? a.cases.filter((c) => c && Object.hasOwn(durations, c.stage)).map((c) => ({
              stage: c.stage,
              proof: score$3(c.proof),
              days: Math.max(1, Math.min(durations[c.stage], Math.ceil(score$3(c.days))))
            })) : a?.finding === "breach" ? [{ stage: "investigation", days: 21, proof: score$3(a.evidence) }] : [],
            level: score$3(a?.level, 15),
            roll: a?.roll === true,
            burden: score$3(a?.burden),
            disruption: Math.ceil(score$3(a?.disruption)),
            pending: Math.min(14, Math.ceil(score$3(a?.pending))),
            evidence: score$3(a?.evidence),
            finding: a && ["clean", "blocked", "breach", "fixed"].includes(a.finding) ? a.finding : "none",
            checked: Math.ceil(score$3(a?.checked)),
            crisis: a?.crisis === true,
            published: a?.published === true
          }
        ];
      })
    );
  }
  function auditOffice(s, id2) {
    const a = s[id2];
    if (a.pending || a.finding === "breach") return;
    a.pending = 14;
    a.evidence = a.roll ? 100 : a.level;
  }
  function remedyOffice(s, id2) {
    const a = s[id2];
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
    const freedom = ctx.censored ? 0 : score$3(ctx.freedom, 50);
    const courts = score$3(ctx.independence, 50);
    const total2 = Number.isFinite(days2) ? clamp(Math.floor(days2), 0, 36500) : 0;
    let offset = 0;
    do {
      const step2 = offset < total2 ? 1 : 0;
      const quality = clamp(0.55 * (100 - s.audit.level) + 0.45 * courts);
      const police = efficiency(s.police);
      const justice = (courts + efficiency(s.court)) / 2;
      const investigation = ctx.independent && freedom >= 50 && s.press.level < 60;
      if (step2) for (const id2 of agencies) {
        const other = partners$1[id2];
        if (id2 > other) continue;
        const a = s[id2], b = s[other];
        const prev = a.ties;
        a.ties = b.ties = Math.min(60, clamp(prev + (Math.min(a.level, b.level) >= 55 ? 1 : -2)));
        if (a.ties < 30) {
          a.tip = b.tip = 0;
          continue;
        }
        if (prev < 30) events.push({ id: id2, kind: "collusion", offset: offset + 1 });
        a.level = clamp(a.level + 0.05);
        b.level = clamp(b.level + 0.05);
        a.tip = b.tip = clamp(a.tip + (investigation ? 3 : courts >= 60 ? 1 : 0));
        if (a.tip >= 100) {
          for (const target2 of [id2, other]) {
            const office2 = s[target2];
            office2.ties = office2.tip = 0;
            auditOffice(s, target2);
            if (office2.pending) office2.evidence = clamp(Math.max(office2.level, office2.evidence) + 15);
            events.push({ id: target2, kind: "whistle", offset: offset + 1 });
          }
        }
      }
      for (const id2 of agencies) {
        const a = s[id2];
        const emit2 = (kind) => events.push({ id: id2, kind, offset });
        if (a.level >= 70 && !a.crisis) {
          a.crisis = true;
          a.published = false;
          if (!a.pending && a.finding !== "breach") auditOffice(s, id2);
          a.evidence = Math.max(a.evidence, a.level);
          emit2("opened");
        }
        if (a.crisis && !a.published && investigation && id2 !== "press") {
          a.published = true;
          emit2("report");
        }
        if (!step2) continue;
        a.disruption = Math.max(0, a.disruption - step2);
        if (id2 !== "election") {
          a.burden = clamp(a.burden + step2 * (a.level + shortage(a) * 0.5 - 50) / 30);
          if (a.burden >= 100) {
            a.burden = 0;
            a.disruption = 60;
            if (id2 === "audit") {
              for (const other of agencies) {
                if (s[other].pending)
                  s[other].pending = Math.min(14, s[other].pending + 5);
              }
            }
            emit2("failure");
          }
        }
        a.checked = Math.max(0, a.checked - step2);
        advanceCases(a, police, justice, (kind) => events.push({ id: id2, kind, offset: offset + 1 }));
        if (a.pending) {
          a.pending = Math.max(0, a.pending - step2);
          if (!a.pending) {
            const independentReview = id2 === "audit" ? courts : Math.max(quality, courts * 0.8);
            a.finding = independentReview - (a.ties >= 30 ? 25 : 0) < 35 ? "blocked" : a.evidence >= 50 ? "breach" : "clean";
            a.checked = a.finding === "blocked" ? 0 : 90;
            events.push({ id: id2, kind: a.finding, offset: offset + step2 });
            if (a.finding === "breach") {
              a.cases.push({ stage: "investigation", days: durations.investigation, proof: a.evidence });
              events.push({ id: id2, kind: "investigation", offset: offset + step2 });
            }
            if (a.roll && a.finding === "breach")
              events.push({ id: id2, kind: "confirmed", offset: offset + step2 });
          }
        }
        const oversight2 = (id2 === "audit" ? courts : quality) * 0.65 + freedom * 0.35;
        const drift2 = (50 - oversight2) / 60 + (ctx.censored ? 0.25 : 0);
        a.level = clamp(a.level + step2 * drift2 / 30);
      }
      if (!step2) break;
      offset += step2;
    } while (offset <= total2);
    return events;
  }
  function institutionalEffects(s) {
    const risk2 = (id2) => s ? (100 - efficiency(s[id2])) / 100 : 0;
    const hidden = (id2) => s?.[id2].checked || s?.[id2].published ? 0 : risk2(id2);
    return {
      administration: 6 * risk2("cabinet") + 5 * risk2("treasury") + 4 * risk2("local"),
      legitimacy: 4 * risk2("assembly") + 3 * risk2("election") + 4 * risk2("court") + (s?.election.crisis ? 6 : 0),
      coercion: 5 * risk2("police") + 5 * risk2("army"),
      information: 6 * risk2("intel") + 6 * risk2("statistics") + 4 * risk2("press") + 4 * risk2("audit"),
      bias: hidden("cabinet") * 10,
      military: hidden("army") * 18,
      growth: hidden("statistics") * 3,
      verified: (id2) => !!(s?.[id2].checked || s?.[id2].published)
    };
  }
  function shortage(a) {
    return (100 - (a.coverage ?? a.budget)) * 0.3 + (100 - a.staff) * 0.4 + (100 - a.expertise) * 0.3;
  }
  function efficiency(a) {
    return clamp(100 - shortage(a) - Math.max(0, a.level - 15) - (a.disruption ? 15 : 0));
  }
  function electionIncident(a, random2, independence = 75) {
    if (a.level < 40 && shortage(a) < 25) return;
    const risk2 = (100 - efficiency(a)) / 100;
    if (random2() >= risk2) return;
    const kind = a.level >= 70 && random2() < risk2 * (0.5 + (75 - independence) / 200) ? "roll" : "shortage";
    const loss2 = Math.max(1, Math.round(risk2 * (kind === "roll" ? 4 : 8)));
    return { kind, loss: loss2 };
  }
  const profiles$2 = {
    purge: [5, 0, 7, 2, 6],
    crackdown: [0, 6, 1, 7, 3],
    fraud: [3, 0, 2, 8, 4],
    exposed: [0, 0, 3, 12, 6],
    patronage: [4, 0, 6, 2, 5]
  };
  function ageCosts(entries, elapsed, now2, between) {
    if (!Array.isArray(entries)) return [];
    const days2 = Number.isFinite(elapsed) ? Math.max(0, Math.floor(elapsed)) : 0;
    return entries.filter(
      (e) => e && typeof e.kind === "string" && Object.hasOwn(profiles$2, e.kind) && (e.key == null || Number.isSafeInteger(e.key)) && Number.isFinite(e.age) && e.age >= 0
    ).map((e) => ({
      ...e,
      age: e.age + (now2 && e.key && between ? clamp(between(e.key, now2) - e.age, 0, days2) : days2)
    })).filter((e) => e.age < 1080).slice(0, 128);
  }
  function politicalCosts(entries = []) {
    let loyalty = 0, coercion = 0, administration = 0, legitimacy2 = 0, succession = 0;
    for (const { kind, age } of entries) {
      const [l, c, a, g2, s] = profiles$2[kind];
      const early = Math.max(0, 1 - age / 90);
      const late = Math.max(0, Math.min((age - 30) / 150, 1, (1080 - age) / 720));
      loyalty += l * early;
      coercion += c * early;
      administration += a * late;
      legitimacy2 += g2 * (kind === "exposed" ? Math.max(early, late) : late);
      succession += s * late;
    }
    return {
      loyalty: clamp(loyalty, 0, 15),
      coercion: clamp(coercion, 0, 15),
      administration: clamp(administration, 0, 35),
      legitimacy: clamp(legitimacy2, 0, 40),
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
  const days$1 = (v, max) => Number.isFinite(v) ? Math.trunc(clamp(v, 0, max)) : 0;
  function readPolitics(s) {
    const result = s?.result && Object.hasOwn(duration, s.result) ? s.result : void 0;
    const remaining = result ? days$1(s.remaining, duration[result]) : 0;
    const waiting = remaining ? 0 : days$1(s?.waiting ?? 0, 14);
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
  function consequence(id2) {
    if (["labor", "bureau", "academia"].includes(id2)) return "strike";
    if (["army", "militia", "underground"].includes(id2)) return "revolt";
    if (["intel", "ruling", "insiders", "royal"].includes(id2)) return "purge";
    return "walkout";
  }
  function finish$1(a, s, accepted) {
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
    if (choice === "accept") return finish$1(a, s, "deal");
    if (choice === "reject") return finish$1(a, s);
    if (choice !== "offer" || s.counter) return;
    if (s.hard < 50) return finish$1(a, s, "partial");
    return { ...s, counter: true, waiting: Math.min(s.waiting, 7) };
  }
  function advanceGroup(a, saved2, elapsed) {
    const s = readPolitics(saved2);
    const n2 = days$1(elapsed, 366);
    if (!a.active || !n2) return s;
    const target2 = clamp(
      40 + (50 - a.satisfaction) * 0.8 + (50 - a.loyalty) * 0.4 + (a.organization + a.autonomy - 100) * 0.15,
      5,
      95
    );
    s.hard += (target2 - s.hard) * (1 - Math.exp(-n2 / 21));
    if (s.remaining) {
      s.remaining = Math.max(0, s.remaining - n2);
      if (!s.remaining) s.result = void 0;
      else return s;
    }
    if (s.waiting) {
      if (a.satisfaction >= 60) return { ...s, waiting: 0, counter: false };
      if (n2 >= s.waiting) return finish$1(a, s);
      s.waiting -= n2;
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
  const index$9 = (value, fallback = 50) => typeof value === "number" && Number.isFinite(value) ? clamp(value) : fallback;
  const scale$1 = (n2, base2, slope) => typeof n2 === "number" ? index$9(50 + (n2 - base2) * slope) : 50;
  function powerGroups(x) {
    const model = resolveModel(x);
    const monarchy = !!x.monarchy || x.regime === "absolute" || model === "absolute" || model === "constitutional";
    const signals = {
      approval: index$9(x.approval),
      cohesion: index$9(x.cohesion),
      local: index$9(x.local),
      military: index$9(x.military),
      order: 100 - index$9(x.tension),
      independence: index$9(x.independence),
      speech: clamp(index$9(x.freedom) - (x.censorship ? 30 : 0)),
      emergency: x.martial ? 100 : 0,
      crown: monarchy ? 100 : 0,
      growth: scale$1(x.growth, 2, 8),
      jobs: scale$1(x.unemployment, 5, -6),
      prices: scale$1(x.inflation, 2, -6)
    };
    const read2 = (k) => k.startsWith("-") ? 100 - index$9(signals[k.slice(1)]) : index$9(signals[k]);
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
    const groups2 = profiles$1.map(
      ([id2, category, primary, secondary, link2, weight2]) => {
        const fixed = category === "base" || id2 === "royal" && monarchy || id2 === "insiders" && model === "personal";
        const sources2 = external[id2] ?? [];
        const active2 = fixed || sources2.length > 0 || x.active?.[id2] === true;
        const t = x.traits?.[id2] ?? {};
        const politics = readPolitics(x.politics?.[id2]);
        const effect2 = politicalEffects(politics);
        const satisfaction2 = clamp(
          effect2.relief + (x.regimeShift?.[id2] ?? 0) + Math.round(
            0.65 * index$9(t.priority, read2(primary)) + 0.35 * index$9(t.secondary, read2(secondary))
          )
        );
        const loyalty = clamp(
          index$9(t.loyalty, index$9(loyalties[id2])) + effect2.loyalty + (x.leaders?.[id2]?.bias ?? 0) + (x.network?.loyalty[id2] ?? 0)
        );
        const organization = index$9(
          t.organization,
          id2 === "citizens" ? 30 : Math.round(weight2 * 0.85)
        );
        const autonomy2 = index$9(
          t.autonomy,
          category === "external" ? 95 : id2 === "court" ? index$9(x.independence) : 50
        );
        const legitimacy2 = index$9(t.legitimacy, id2 === "crime" ? 10 : 50);
        const influence = index$9(t.influence, weight2);
        const stance = 0.7 * satisfaction2 + 0.3 * loyalty - 50;
        return {
          id: id2,
          category,
          fixed,
          sources: sources2,
          active: active2,
          satisfaction: satisfaction2,
          loyalty,
          politics,
          organization: clamp(organization + effect2.organization - (x.network?.damage[id2] ?? 0)),
          autonomy: clamp(autonomy2 + effect2.autonomy),
          legitimacy: legitimacy2,
          influence,
          link: link2,
          stance
        };
      }
    );
    const positions2 = new Map(
      groups2.filter((g2) => g2.active).map((g2) => [g2.id, g2.stance])
    );
    const pairs2 = new Set(groups2.map((g2) => [g2.id, g2.link].sort().join("/")));
    pairs2.add("opposition/ruling");
    pairs2.add("business/labor");
    const net2 = x.network, blend = net2?.weight ?? 0;
    let pressure2 = 0;
    const actors2 = groups2.map((g2) => {
      const pull = (1 - blend) * (positions2.get(g2.link) ?? 0) + blend * (net2?.ties[g2.id] ?? []).reduce((n2, [id2, w]) => n2 + w * (positions2.get(id2) ?? 0), 0);
      const stance = g2.stance + 0.15 * pull;
      const position2 = stance >= 10 ? "support" : stance <= -10 ? "resist" : "neutral";
      let allies = [], rivals = [];
      let backing = 0;
      for (const peer of groups2) {
        if (!g2.active || !peer.active || peer === g2 || !pairs2.has([g2.id, peer.id].sort().join("/"))) continue;
        const align = g2.stance * peer.stance;
        if (Math.min(Math.abs(g2.stance), Math.abs(peer.stance)) < 10) continue;
        const force2 = peer.influence * peer.organization / 500;
        if (align > 0) {
          allies.push(peer.id);
          backing += force2;
        } else {
          rivals.push(peer.id);
          backing -= force2;
        }
      }
      if (g2.active && net2 && blend >= 0.5) {
        allies = net2.allies[g2.id] ?? [];
        rivals = net2.rivals[g2.id] ?? [];
      }
      const support2 = (1 - blend) * clamp(backing, -25, 25) + blend * (net2?.backing[g2.id] ?? 0);
      const organization = clamp(g2.organization + Math.round(support2));
      const leverage = g2.influence / 100 * (organization + g2.legitimacy + g2.autonomy) / 300;
      const impact = g2.active ? stance * leverage / 20 + politicalEffects(g2.politics).control : 0;
      pressure2 += impact;
      return { ...g2, organization, allies, rivals, stance, position: position2, impact };
    });
    return {
      groups: actors2,
      signals,
      groupImpact: Math.round(clamp(pressure2, -10, 10) * 10) / 10
    };
  }
  const score$2 = (v = 50) => Number.isFinite(v) ? clamp(v) : 50;
  function governance(x) {
    const military2 = score$2(x.military);
    const local = score$2(x.local), tension = score$2(x.tension);
    const freedom = score$2(x.freedom), courts = score$2(x.independence);
    const approval = score$2(x.approval);
    const authority = x.martial ? 95 : { civil: 55, council: 60, personal: 90, theocracy: 85, party: 85, junta: 90, absolute: 95 }[x.regime];
    const model = resolveModel(x);
    const groups2 = powerGroups(x);
    const pillars = Object.entries(dependencies[model]).map(([id2, weight2]) => {
      const actor = groups2.groups.find((g2) => g2.id === id2);
      const backing = id2 === "legislature" ? score$2(x.legislature) : actor?.active ? 0.7 * actor.loyalty + 0.3 * actor.satisfaction : 50;
      return { id: id2, weight: weight2, backing };
    });
    const losses = institutionalEffects(x.integrity);
    const costs2 = politicalCosts(x.costs);
    const loyalty = clamp(
      costs2.loyalty + pillars.reduce((sum2, p) => sum2 + p.weight * p.backing / 100, 0)
    );
    const legitimacy2 = clamp(
      0.7 * approval + 0.3 * (100 - tension) - costs2.legitimacy - losses.legitimacy - clamp(x.electionPenalty ?? 0, 0, 20)
    );
    const information = clamp(
      0.7 * freedom + 0.3 * courts - (x.censorship ? 20 : 0) - losses.information - (x.network?.information ?? 0)
    );
    const administration = clamp(
      0.45 * local + 0.35 * information + 0.2 * (100 - tension) - // A purge drives out the able: the delayed cost and the lost talent are one damage seen twice.
      Math.max(costs2.administration, x.network?.talent ?? 0) - losses.administration
    );
    const coercion = clamp(
      0.7 * military2 + 0.3 * administration + costs2.coercion - losses.coercion
    );
    const upkeep2 = maintenance(model, pillars);
    const control = clamp(
      0.45 * loyalty + 0.3 * administration + 0.25 * legitimacy2 + groups2.groupImpact - upkeep2.deficit * 0.25
    );
    const elitePressure = pillars.reduce((acc, { id: id2, weight: weight2, backing }) => {
      const actor = groups2.groups.find((g2) => g2.id === id2);
      if (!actor?.active || !["army", "intel", "insiders", "ruling", "royal"].includes(id2)) return acc;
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
    ].filter((row2) => Number.isFinite(row2.actual)).map((row2) => {
      const actual = row2.actual;
      const verified = losses.verified(row2.id === "food" ? "statistics" : row2.id);
      const margin2 = x.uncertain && !verified ? error + row2.bias : 0;
      const reported2 = row2.id === "food" ? actual * (1 + margin2 / 100) : row2.id === "statistics" ? actual + margin2 / 10 : clamp(actual + margin2 * (100 - actual) / 100);
      return { ...row2, verified, actual, reported: reported2 };
    });
    return {
      reports,
      ...groups2,
      costs: costs2,
      model,
      pillars,
      maintenance: upkeep2,
      models: Object.keys(dependencies),
      authority,
      control,
      legitimacy: legitimacy2,
      coercion,
      administration,
      loyalty,
      information,
      crowdFactor,
      error,
      reportedApproval: Math.round(reports[0].reported),
      elitePressure,
      coupModifier: Math.round(
        clamp((50 - control + elitePressure) * 0.24 + costs2.succession * 0.2, -12, 12)
      )
    };
  }
  const lines$1 = {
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
    return agencies.map((id2) => {
      const [line2, share2] = lines$1[id2];
      const ratio = s[id2].budget / 100;
      const amount = spend ? Math.max(0, spend[line2] ?? 0) * share2 * ratio : null;
      s[id2].coverage = amount === null ? void 0 : clamp(100 * amount / (baseline[line2] * share2));
      return { id: id2, line: line2, amount };
    });
  }
  const valid = (x, base2) => typeof x === "number" && Number.isFinite(x) ? clamp(x) : base2;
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
    const effects2 = [];
    d.age = Math.min(90, d.age + Math.max(0, days2));
    if (d.state === "open" && d.age >= 7)
      effects2.push(d.state = d.risk >= 65 ? "refused" : "accepted");
    if (d.state === "refused" && d.age >= 14) effects2.push(d.state = "protest");
    if ((d.state === "protest" || d.state === "refused") && d.age >= 60)
      effects2.push(d.state = "settled");
    return effects2;
  }
  const ceilings = {
    pain: 3,
    jobs: 0.9,
    purse: values.economicVote.cap,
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
  function monthly(id2, raw, power2) {
    const cap = ceilings[id2];
    return power2 * (cap ? cap * Math.tanh(raw / cap) : raw);
  }
  const neutral$2 = [2, 2, 6];
  function economicState(n2) {
    const current = [n2.growth, n2.infl, n2.unemp];
    return ["trendGrowth", "trendPrices", "trendJobs"].map((key2, i) => Number.isFinite(n2[key2]) ? n2[key2] : Number.isFinite(current[i]) ? current[i] : neutral$2[i]);
  }
  function unemploymentResponse(x) {
    const z2 = samples.center.map((center, j) => Number.isFinite(x[j]) ? clamp((x[j] - center) / samples.scale[j], -3, 3) : 0);
    let mass = 0, effect2 = 0;
    for (const row2 of samples.rows) {
      let distance2 = 0;
      for (let j = 0; j < z2.length; j++) distance2 += (z2[j] - row2[j]) ** 2;
      const w = Math.exp(-distance2 / 2);
      mass += w;
      effect2 += w * row2[z2.length];
    }
    return effect2 / mass;
  }
  function laborResponse(n2, mix2) {
    return unemploymentResponse([...economicState(n2), 100 * mix2.manuf, 100 * mix2.agri, 100 * mix2.old]);
  }
  function economicVote(growth, inflation, unemployment, reference = neutral$2) {
    const [, prices, jobs] = reference;
    const w = values.economicVote;
    return w.growth * (growth - neutral$2[0]) - w.inflation * Math.max(0, inflation - prices - 2) - w.unemployment * Math.max(0, unemployment - jobs);
  }
  function hazard$1(probability, months, power2) {
    return 1 - Math.pow(1 - clamp(probability, 0, 1), months * power2);
  }
  function eventWeight(power2, repeats, depth2) {
    return power2 * Math.pow(0.65, depth2) / (1 + repeats * 0.6);
  }
  function transfers(raw, support2) {
    const result = {};
    const groups2 = [1, -1].map((sign2) => {
      const rows2 = Object.entries(raw).filter(([, v]) => sign2 * v > 0).map(([id2, v]) => {
        const base2 = support2[id2] ?? 0;
        const room2 = sign2 > 0 ? 100 - base2 : base2;
        const limit2 = Math.max(
          0,
          Math.min(3, room2, sign2 < 0 ? base2 * 0.4 : 100)
        );
        return {
          id: id2,
          amount: Math.min(Math.abs(v), Math.floor(limit2 * 100 + 1e-9) / 100)
        };
      });
      return { sign: sign2, rows: rows2, total: rows2.reduce((a, x) => a + x.amount, 0) };
    });
    const cents = Math.round(Math.min(...groups2.map((g2) => g2.total)) * 100);
    if (!cents) return result;
    for (const { rows: rows2, total: total2, sign: sign2 } of groups2) {
      const shares2 = rows2.map(({ id: id2, amount }) => {
        const exact = cents * amount / total2;
        return { id: id2, n: Math.floor(exact), fraction: exact - Math.floor(exact) };
      });
      const left = cents - shares2.reduce((a, x) => a + x.n, 0);
      shares2.sort((a, b) => b.fraction - a.fraction).forEach(({ id: id2, n: n2 }, i) => {
        const value = n2 + Number(i < left);
        if (value) result[id2] = sign2 * value / 100;
      });
    }
    return result;
  }
  function standingEffect(previous, impulse, months) {
    return previous + (4 * impulse - previous) * (1 - Math.pow(0.75, months));
  }
  function politicalContext(structure2, rulingSeats, total2) {
    const model = resolveModel(structure2);
    const pillars = dependencies[model];
    const seats2 = rulingSeats.reduce((n2, x) => n2 + x, 0);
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
    hazard: hazard$1,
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
  const standing$3 = {
    approval: 1.2,
    freedom: 2,
    army: 2,
    cohesion: 2,
    courts: 1.5,
    local: 1.5
  };
  const levels$3 = {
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
  const standingTargets = Object.keys(standing$3);
  function normalize$1(raw) {
    const x = {};
    for (const [key2, value] of Object.entries(raw)) {
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      const [center, width] = key2 in scales$1 ? scales$1[key2] : key2.startsWith("group.") ? [0, 50] : key2.startsWith("weight.") ? [50, 50] : [0, 1];
      x[key2] = clamp((value - center) / width, -1.5, 1.5);
    }
    return x;
  }
  function derived$1(profile2, x) {
    if (!profile2?.derive) return x;
    const out = { ...x };
    for (const [k, v] of Object.entries(profile2.derive(x))) out[`in.${k}`] = Number.isFinite(v) ? clamp(v, -1.5, 1.5) : 0;
    return out;
  }
  function factor$1(x, f2) {
    const sign2 = f2.at(-1);
    if (sign2 === "+" || sign2 === "-") {
      const v = x[f2.slice(0, -1)] ?? 0;
      return Math.max(0, sign2 === "+" ? v : -v);
    }
    return x[f2] ?? 0;
  }
  const contribution$1 = (t, x) => t.on.reduce((n2, f2) => n2 * factor$1(x, f2), t.w);
  function drive$1(profile2, x, to) {
    let n2 = 0;
    for (const t of profile2?.terms ?? []) if (t.to === to) n2 += contribution$1(t, x);
    return Math.tanh(n2);
  }
  const settled$1 = (years) => 1 - Math.exp(-Math.max(0, years) / 0.5);
  function evaluate(profile2, state, strength2 = 1) {
    const x = derived$1(profile2, state);
    const level2 = Object.fromEntries(
      Object.entries(levels$3).map(([k, cap]) => [k, cap * strength2 * drive$1(profile2, x, k)])
    );
    level2.tension = Math.max(0, level2.tension);
    const gain2 = Object.fromEntries(
      gains.map((k) => [k, 2 ** clamp(strength2 * drive$1(profile2, x, `gain.${k}`), -1, 1)])
    );
    const group2 = {};
    for (const t of profile2?.terms ?? []) {
      if (!t.to.startsWith("group.")) continue;
      const id2 = t.to.slice(6);
      group2[id2] ??= GROUP * strength2 * drive$1(profile2, x, t.to);
    }
    const rate2 = Object.fromEntries(
      standingTargets.map((k) => [k, standing$3[k] * strength2 * drive$1(profile2, x, k)])
    );
    return { rate: rate2, level: level2, gain: gain2, group: group2 };
  }
  const DECAY = -Math.log(0.75);
  const DAY = 1 / 30.4;
  function advanceField(profile2, start2, memory, months, strength2 = 1) {
    const u = { ...memory.stock };
    const own2 = Object.entries(profile2?.states ?? {});
    const states = Object.fromEntries(own2.map(([k, s]) => [k, clamp(memory.states[k] ?? s.start ?? 0, -1, 1)]));
    const x = { ...start2 };
    const days2 = Math.round(clamp(months, 0, 12) / DAY);
    const keep = Math.exp(-DECAY * DAY);
    for (let day2 = 0; day2 < days2; day2++) {
      for (const [k] of own2) x[`state.${k}`] = states[k];
      const now2 = derived$1(profile2, x);
      const rates = standingTargets.map((k) => standing$3[k] * strength2 * drive$1(profile2, now2, k));
      for (const [k, { tau }] of own2)
        states[k] += (drive$1(profile2, now2, `state.${k}`) - states[k]) * (1 - Math.exp(-DAY / Math.max(tau, DAY)));
      standingTargets.forEach((k, i) => {
        const before = u[k] ?? 0;
        const after2 = before * keep + rates[i] * (1 - keep) / DECAY;
        u[k] = after2;
        if (x[k] != null) x[k] = clamp(x[k] + (after2 - before) / scales$1[k][1], -1.5, 1.5);
      });
    }
    for (const k of standingTargets) if (Math.abs(u[k] ?? 0) < 1e-5) delete u[k];
    return { stock: u, states };
  }
  function explain$1(profile2, state) {
    const x = derived$1(profile2, state);
    const rows2 = /* @__PURE__ */ new Map();
    for (const t of profile2?.terms ?? []) {
      const value = contribution$1(t, x);
      if (Math.abs(value) < 0.02) continue;
      if (!rows2.has(t.to)) rows2.set(t.to, []);
      rows2.get(t.to).push({ on: t.on, value, basis: t.basis });
    }
    return [...rows2].map(([to, parts2]) => ({
      to,
      parts: parts2.sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    }));
  }
  const regimeField = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    advanceField,
    contribution: contribution$1,
    evaluate,
    explain: explain$1,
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
  const party$1 = {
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
  const pos = (n2 = 0) => Math.max(0, n2);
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
      const n2 = (v) => v ?? 0;
      const hardship = Math.max(0, 0.4 * n2(x.inflation) + 0.4 * n2(x.unemployment) - 0.3 * n2(x.growth));
      const threshold = -0.15 * n2(x["state.clergy"]) + 0.3 * n2(x.freedom) - 0.2 * n2(x.approval);
      return { hardship, momentum: n2(x["state.faith"]) - threshold };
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
  const up = (n2 = 0) => Math.max(0, n2);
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
    party: party$1,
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
    const rules2 = profileOf(identify$1(s))?.institutions ?? ordinary;
    return typeof rules2 === "function" ? rules2(s) : rules2;
  }
  const workKey = (r) => r.doi ?? r.url ?? r.entry + r.journal;
  const byAuthor = (r) => (r.entry + r.journal).replace("& ", "");
  const references$3 = [
    ...new Map(Object.values(profiles).flatMap((p) => p.references).map((r) => [workKey(r), r])).values()
  ].sort((a, b) => byAuthor(a).localeCompare(byAuthor(b), "en"));
  const index$8 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    identify: identify$1,
    institutionsOf,
    profileOf,
    profiles,
    references: references$3
  }, Symbol.toStringTag, { value: "Module" }));
  const nodes = ["leader", ...profiles$1.map((p) => p[0])];
  const known$2 = new Set(nodes);
  const isNode = (id2) => typeof id2 === "string" && known$2.has(id2);
  const stored = ["trust", "fear", "hostility", "collusion", "sharing", "kept", "broken"];
  const derived = ["interest", "ideology", "economic", "personnel", "rivalry", "leverage"];
  const dimensions = [...stored, ...derived];
  const key$1 = (a, b) => a + ">" + b;
  const pairKey = (a, b) => [a, b].sort().join("|");
  const net$1 = (e) => e ? e[0] - e[2] : 0;
  const fine = (n2) => Math.round(n2 * 1e3) / 1e3;
  const MONTH = 30;
  const ILLICIT = 55;
  const GREY = 35;
  const TALENT = 75;
  const fresh = () => ({
    version: 1,
    clock: 0,
    leader: "",
    edges: {},
    pacts: [],
    serial: 0,
    neutral: {},
    withdrawn: {},
    damage: {},
    grudges: {},
    graft: {},
    terror: 0,
    talent: TALENT,
    hidden: 0,
    rest: 0,
    past: {}
  });
  const score$1 = (v, base2 = 0, max = 100) => typeof v === "number" && Number.isFinite(v) ? clamp(v, 0, max) : base2;
  const record$3 = (v) => v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v) : [];
  const isPair = (k, mark) => {
    const ids2 = k.split(mark);
    return ids2.length === 2 && ids2[0] !== ids2[1] && ids2.every(isNode);
  };
  const kinds$3 = ["formal", "informal", "issue", "front", "balance"];
  function restoreNetwork(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    const out = fresh();
    for (const [k, e] of record$3(s.edges))
      if (isPair(k, ">") && Array.isArray(e)) out.edges[k] = stored.map((_, i) => score$1(e[i], i === 0 ? 50 : 0));
    const counters = (v, max) => Object.fromEntries(record$3(v).filter(([k]) => isNode(k)).map(([k, n2]) => [k, score$1(n2, 0, max)]));
    out.clock = Math.floor(score$1(s.clock, 0, 1e7));
    out.leader = typeof s.leader === "string" ? s.leader.slice(0, 120) : "";
    out.neutral = counters(s.neutral, 366);
    out.withdrawn = counters(s.withdrawn, 36500);
    out.damage = counters(s.damage, 40);
    for (const [k, n2] of record$3(s.grudges)) if (isPair(k, ">")) out.grudges[k] = score$1(n2, 0, 366);
    for (const [k, n2] of record$3(s.graft)) if (isPair(k, "|")) out.graft[k] = n2 === 1 ? 1 : 0;
    for (const [k, l] of record$3(s.past))
      if (isPair(k, ">") && Array.isArray(l))
        out.past[k] = l.filter((n2) => Number.isFinite(n2)).map((n2) => clamp(n2, -100, 100)).slice(-12);
    out.serial = Math.floor(score$1(s.serial, 0, 1e9));
    const used = /* @__PURE__ */ new Set();
    for (const p of Array.isArray(s.pacts) ? s.pacts : []) {
      const members2 = [...new Set(Array.isArray(p?.members) ? p.members.filter(isNode) : [])].slice(0, 4);
      if (members2.length < 2 || !kinds$3.includes(p.kind)) continue;
      const id2 = Number.isInteger(p.id) && p.id > 0 && p.id <= out.serial && !used.has(p.id) ? p.id : ++out.serial;
      used.add(id2);
      out.pacts.push({
        id: id2,
        kind: p.kind,
        members: members2,
        age: score$1(p.age, 0, 36500),
        left: score$1(p.left, 0, 3650),
        ...isNode(p.target) && !members2.includes(p.target) ? { target: p.target } : {}
      });
    }
    out.terror = score$1(s.terror);
    out.hidden = score$1(s.hidden);
    out.talent = score$1(s.talent, TALENT);
    out.rest = Math.ceil(score$1(s.rest, 0, 366));
    return out;
  }
  const pactsOf = (s, id2) => s.pacts.filter((p) => p.members.includes(id2));
  const bonds = { formal: 1, informal: 0.55, front: 0.5, balance: 0.5, issue: 0.3 };
  const bond = (s, a, b) => s.pacts.reduce((n2, p) => p.members.includes(a) && p.members.includes(b) ? Math.max(n2, bonds[p.kind]) : n2, 0);
  const part = (n2, base2 = 50) => clamp(Number.isFinite(n2) ? n2 : base2) / 100;
  const sigmoid = (z2) => 1 / (1 + Math.exp(-z2));
  function setting(c) {
    const law = part(c.independence), open2 = part((c.freedom ?? 50) - (c.censorship ? 30 : 0));
    const martial = c.martial ? 1 : 0;
    return {
      law: law * (1 - 0.35 * martial),
      open: open2 * (1 - 0.35 * martial),
      closed: 1 - open2,
      martial,
      tension: part(c.tension, 20),
      coercion: part(c.coercion),
      audit: part(c.audit, 70),
      market: clamp(c.market ?? 0.6, 0, 1),
      personal: clamp(c.personal ?? 0.2, 0, 1),
      local: c.autonomy === false ? 0 : 1
    };
  }
  const oversight = (s) => 0.4 * s.law + 0.3 * s.open + 0.3 * s.audit;
  const overlaps = [
    ["growth", "jobs", 0.6],
    ["growth", "prices", 0.2],
    ["jobs", "prices", 0.3],
    ["approval", "jobs", 0.3],
    ["approval", "growth", 0.3],
    ["approval", "cohesion", 0.4],
    ["cohesion", "order", 0.3],
    ["order", "growth", 0.3],
    ["speech", "independence", 0.6],
    ["speech", "emergency", -0.6],
    ["independence", "emergency", -0.5],
    ["independence", "local", 0.2],
    ["local", "emergency", -0.3],
    ["military", "order", 0.4],
    ["military", "emergency", 0.3],
    ["order", "emergency", 0.2],
    ["crown", "military", 0.3],
    ["crown", "emergency", 0.2],
    ["crown", "speech", -0.2],
    ["dependence", "independence", -0.4],
    ["dependence", "cooperation", 0.4],
    ["concession", "military", -0.6],
    ["concession", "dependence", 0.3],
    ["cooperation", "growth", 0.3]
  ];
  const overlap = new Map(overlaps.flatMap(([a, b, v]) => [[a + b, v], [b + a, v]]));
  function wants(id2, signals) {
    const row2 = profiles$1.find((p) => p[0] === id2);
    const keys = row2 ? [[row2[2], 0.65], [row2[3], 0.35]] : [["approval", 0.5], ["order", 0.3], ["cohesion", 0.2]];
    return keys.map(([k, w]) => {
      const against = k.startsWith("-"), name = against ? k.slice(1) : k;
      const level2 = part(signals[name]);
      return [name, (against ? -w : w) * (0.5 + (against ? level2 : 1 - level2))];
    });
  }
  const dot = (a, b) => a.reduce((n2, [x, v]) => n2 + b.reduce((m, [y, w]) => m + v * w * (x === y ? 1 : overlap.get(x + y) ?? 0), 0), 0);
  const beliefs = {
    army: [0.2, 0.7, 0.4, 0.7],
    police: [0.1, 0.7, 0.3, 0.4],
    intel: [0.1, 0.8, 0.1, 0.6],
    bureau: [0, 0.2, 0, 0],
    court: [0, -0.3, 0.1, -0.1],
    business: [0.8, 0.1, 0.1, -0.4],
    labor: [-0.8, -0.2, -0.1, 0.1],
    religion: [0.1, 0.3, 0.9, 0.2],
    press: [0, -0.7, -0.3, -0.3],
    local: [0, -0.1, 0.2, 0.2],
    citizens: [-0.2, -0.1, 0, 0.1],
    royal: [0.4, 0.6, 0.8, 0.3],
    ethnic: [-0.1, -0.3, 0.4, -0.1],
    militia: [0.1, 0.5, 0.4, 0.8],
    crime: [0.5, -0.2, 0, 0],
    insiders: [0.3, 0.7, 0, 0.2],
    academia: [-0.2, -0.6, -0.5, -0.5],
    civic: [-0.3, -0.7, -0.3, -0.4],
    underground: [-0.6, -0.5, -0.5, 0],
    suzerain: [0.1, 0.3, 0, -0.5],
    ally: [0.1, 0, 0, -0.4],
    enemy: [0, 0.3, 0, -0.8],
    org: [-0.1, -0.6, -0.2, -0.9],
    capital: [0.9, 0, 0, -0.9]
  };
  const party = (lean2, order2) => [lean2, clamp(0.8 * lean2 * lean2 + order2, -1, 1), 0.6 * lean2, 0.4 * lean2];
  function positions(c, s, actors2) {
    const lean2 = clamp(c.ruling ?? 0, -1, 1);
    const at2 = {
      ...beliefs,
      ruling: party(lean2, 0.5 * s.closed - 0.2),
      opposition: party(clamp(c.opposition ?? -lean2, -1, 1), -0.3)
    };
    const base2 = (c.pillars ?? []).filter((p) => at2[p.id]);
    const total2 = base2.reduce((n2, p) => n2 + p.weight, 0);
    at2.leader = at2.ruling.map((v, k) => 0.5 * v + 0.5 * (total2 ? base2.reduce((n2, p) => n2 + p.weight * at2[p.id][k], 0) / total2 : v));
    return actors2.map((a) => at2[a.id].map((v) => v * (1 + (a.hard - 40) / 150)));
  }
  const payments = [
    ["bureau", "leader", 60, 0, "market"],
    ["army", "leader", 65, 0, "market"],
    ["police", "leader", 60, 0, "market"],
    ["intel", "leader", 65, 0, "market"],
    ["court", "leader", 35, 0, "market"],
    ["local", "leader", 40, 20, "planned"],
    ["ruling", "leader", 25, 20, "closed"],
    ["insiders", "leader", 65, 0, "market"],
    ["royal", "leader", 40, 0, "market"],
    ["academia", "leader", 40, 20, "planned"],
    ["militia", "leader", 20, 0, "market"],
    ["religion", "leader", 10, 15, "closed"],
    ["press", "leader", 5, 45, "closed"],
    ["business", "leader", 15, 65, "planned"],
    ["labor", "leader", 10, 55, "planned"],
    ["citizens", "leader", 20, 35, "planned"],
    ["ethnic", "leader", 20, 0, "market"],
    ["leader", "business", 10, 40, "market"],
    ["leader", "citizens", 25, 0, "market"],
    ["leader", "capital", 5, 35, "foreign"],
    ["leader", "suzerain", 20, 60, "foreign"],
    ["leader", "ally", 10, 30, "foreign"],
    ["labor", "business", 0, 65, "market"],
    ["business", "labor", 15, 30, "market"],
    ["press", "business", 0, 55, "market"],
    ["business", "capital", 10, 45, "foreign"],
    ["capital", "business", 30, 0, "market"],
    ["local", "business", 0, 40, "market"],
    ["business", "bureau", 25, 25, "planned"],
    ["ruling", "business", 0, 40, "market"],
    ["opposition", "business", 0, 20, "market"],
    ["opposition", "labor", 20, 0, "market"],
    ["citizens", "business", 0, 40, "market"],
    ["business", "citizens", 0, 35, "market"],
    ["army", "business", 15, 0, "market"],
    ["insiders", "business", 0, 35, "market"],
    ["militia", "local", 30, 0, "market"],
    ["militia", "crime", 15, 0, "market"],
    ["crime", "business", 25, 0, "market"],
    ["religion", "citizens", 30, 0, "market"],
    ["civic", "citizens", 25, 0, "market"],
    ["underground", "citizens", 20, 0, "market"]
  ];
  const appointed = {
    bureau: () => 0.6,
    army: () => 0.7,
    police: () => 0.7,
    intel: () => 0.8,
    insiders: () => 0.9,
    ruling: () => 0.4,
    court: (s) => 0.8 * (1 - s.law),
    local: (s) => 0.7 - 0.5 * s.local,
    press: (s) => 0.6 * s.closed,
    academia: (s) => 0.1 + 0.4 * s.closed,
    religion: (s) => 0.3 * s.closed
  };
  const fields$1 = {
    leader: [0.4, 1, 0.3, 0.2, 0.1],
    ruling: [0, 1, 0.2, 0.3, 0.1],
    opposition: [0, 1, 0, 0.5, 0.1],
    army: [1, 0.2, 0.3, 0, 0.1],
    police: [0.8, 0, 0.1, 0, 0.2],
    intel: [0.8, 0.3, 0, 0.2, 0],
    bureau: [0, 0.5, 0.4, 0, 0.3],
    court: [0, 0.3, 0, 0.1, 0],
    business: [0, 0.1, 1, 0.1, 0],
    labor: [0, 0.1, 0.9, 0.3, 0],
    religion: [0, 0.1, 0.1, 0.7, 0.1],
    press: [0, 0.1, 0.1, 1, 0],
    local: [0, 0.3, 0.3, 0, 0.9],
    citizens: [0, 0.1, 0.5, 0.3, 0.1],
    royal: [0.1, 0.8, 0.2, 0.1, 0.1],
    ethnic: [0, 0.2, 0.1, 0.2, 0.8],
    militia: [0.8, 0, 0.1, 0, 0.6],
    crime: [0.4, 0, 0.6, 0, 0.5],
    insiders: [0.1, 0.9, 0.3, 0, 0],
    academia: [0, 0, 0.2, 0.6, 0],
    civic: [0, 0.1, 0, 0.7, 0.1],
    underground: [0.3, 0.7, 0, 0.4, 0.1],
    suzerain: [0.3, 0.7, 0.3, 0, 0.2],
    ally: [0.3, 0, 0, 0, 0],
    enemy: [0.7, 0.4, 0, 0.2, 0.4],
    org: [0, 0.2, 0.1, 0.3, 0],
    capital: [0, 0, 1, 0, 0]
  };
  const inner = (a, b) => a.reduce((n2, v, i) => n2 + v * b[i], 0);
  const strength$1 = (a) => clamp(a.influence) * (0.5 + clamp(a.organization) / 200);
  function structure$1(actors2, climate) {
    const n2 = actors2.length, s = setting(climate);
    const out = Object.fromEntries(derived.map((d) => [d, new Float64Array(n2 * n2)]));
    const at2 = new Map(actors2.map((a, i) => [a.id, i]));
    const cell = (a, b) => at2.has(a) && at2.has(b) ? at2.get(a) * n2 + at2.get(b) : -1;
    const signals = climate.signals ?? {}, want = actors2.map((a) => wants(a.id, signals)), norm = want.map((w) => Math.sqrt(Math.max(dot(w, w), 1e-9)));
    const where = positions(climate, s, actors2), power2 = actors2.map(strength$1);
    const foreign = part(signals.dependence, 30);
    const share2 = { market: s.market, planned: 1 - s.market, closed: s.closed, foreign };
    const axes = [0.7 + (1 - part(signals.jobs)) + 0.5 * (1 - part(signals.prices)), 0.7 + s.tension + 0.6 * s.martial, 0.6, 0.4 + foreign];
    const mass = axes.reduce((a, b) => a + b, 0);
    for (const [from, to, base2, slope, factor2] of payments) {
      const k = cell(from, to);
      if (k >= 0) out.economic[k] = clamp(base2 + slope * share2[factor2]);
    }
    const pillars = climate.pillars ?? [];
    const total2 = pillars.reduce((a, p) => a + p.weight, 0) || 1;
    const seats2 = /* @__PURE__ */ new Map();
    for (const p of pillars) {
      const id2 = p.id === "legislature" ? "ruling" : p.id;
      seats2.set(id2, (seats2.get(id2) ?? 0) + p.weight / total2);
    }
    actors2.forEach((a, i) => {
      const held2 = appointed[a.id]?.(s) ?? 0;
      actors2.forEach((b, j) => {
        if (i === j) return;
        const k = i * n2 + j, weight2 = seats2.get(b.id) ?? 0;
        out.personnel[k] = a.id === "leader" ? clamp(100 * weight2) : b.id === "leader" ? 100 * held2 * (0.5 + 0.5 * s.personal) : clamp(120 * held2 * weight2 * (1 - 0.5 * s.law));
        out.interest[k] = 50 + 50 * clamp(dot(want[i], want[j]) / (norm[i] * norm[j]), -1, 1);
        const gap2 = where[i].reduce((m, v, x) => m + axes[x] * (v - where[j][x]) ** 2, 0);
        out.ideology[k] = clamp(100 * Math.sqrt(gap2 / mass) / 1.3);
        const same2 = inner(fields$1[a.id], fields$1[b.id]) / Math.sqrt(inner(fields$1[a.id], fields$1[a.id]) * inner(fields$1[b.id], fields$1[b.id]));
        const both = power2[i] + power2[j];
        const parity = both ? 1 - Math.abs(power2[i] - power2[j]) / both : 0;
        out.rivalry[k] = clamp(85 * same2 * (0.35 + 0.65 * parity) * (0.7 + (both ? 0.6 * power2[j] / both : 0.3)));
      });
    });
    for (let i = 0; i < n2; i++)
      for (let j = 0; j < n2; j++) {
        if (i === j) continue;
        const k = i * n2 + j, r = j * n2 + i;
        const need2 = out.economic[r] + out.personnel[r] - out.economic[k] - out.personnel[k];
        out.leverage[k] = 100 * sigmoid((power2[i] - power2[j]) / 25 + need2 / 60);
      }
    return out;
  }
  const pace$2 = {
    trust: [14, 5],
    fear: [2, 8],
    hostility: [5, 10],
    collusion: [12, 8],
    sharing: [3, 3],
    kept: [12, 24],
    broken: [12, 48]
  };
  const daily = Object.fromEntries(Object.entries(pace$2).map(([d, l]) => [d, l.map((t) => 1 - Math.exp(-1 / (MONTH * t)))]));
  const office = {
    leader: 1,
    ruling: 0.8,
    bureau: 0.9,
    court: 0.6,
    police: 0.7,
    army: 0.7,
    intel: 0.6,
    local: 0.8,
    insiders: 0.8,
    royal: 0.5
  };
  const offer = {
    business: 1,
    capital: 0.9,
    crime: 0.8,
    suzerain: 0.7,
    press: 0.6,
    leader: 0.5,
    ruling: 0.5,
    religion: 0.5,
    insiders: 0.5,
    labor: 0.4,
    army: 0.4,
    local: 0.4,
    bureau: 0.3,
    police: 0.3,
    militia: 0.4,
    royal: 0.4
  };
  const exchange = (a, b) => Math.max((office[a] ?? 0) * (offer[b] ?? 0), (office[b] ?? 0) * (offer[a] ?? 0));
  const isPublic = (a) => (office[a] ?? 0) > 0;
  const menace = {
    leader: 1,
    army: 0.8,
    police: 0.7,
    intel: 0.75,
    militia: 0.6,
    crime: 0.5,
    insiders: 0.5,
    suzerain: 0.7,
    enemy: 0.6,
    underground: 0.3,
    ruling: 0.3,
    royal: 0.3
  };
  const isOrgan = (id2) => ["leader", "army", "police", "intel", "insiders"].includes(id2);
  const sound = (v, base2 = 50) => Number.isFinite(v) ? clamp(v) : base2;
  function frame(input) {
    const actors2 = input.actors.map((a) => ({
      ...a,
      influence: sound(a.influence),
      organization: sound(a.organization),
      satisfaction: sound(a.satisfaction),
      hard: sound(a.hard)
    }));
    const climate = Object.fromEntries(Object.entries(input.climate).filter(([, v]) => typeof v !== "number" || Number.isFinite(v)));
    const s = setting(climate);
    return {
      actors: actors2,
      ids: actors2.map((a) => a.id),
      n: actors2.length,
      s,
      oversight: oversight(s),
      climate,
      power: actors2.map(strength$1),
      fixed: structure$1(actors2, climate)
    };
  }
  const blank = (n2) => Object.fromEntries(stored.map((d) => [d, new Float64Array(n2 * n2)]));
  function read$1(f2, s) {
    const m = blank(f2.n);
    f2.ids.forEach((a, i) => f2.ids.forEach((b, j) => {
      const e = i === j ? void 0 : s.edges[key$1(a, b)];
      if (e) stored.forEach((d, x) => {
        m[d][i * f2.n + j] = e[x];
      });
    }));
    return m;
  }
  function write(f2, s, m) {
    f2.ids.forEach((a, i) => f2.ids.forEach((b, j) => {
      if (i !== j) s.edges[key$1(a, b)] = stored.map((d) => fine(m[d][i * f2.n + j]));
    }));
  }
  function balance(n2, m) {
    const sign2 = new Float64Array(n2 * n2), out = new Float64Array(n2 * n2);
    for (let i = 0; i < n2; i++) {
      let mean = 0;
      for (let j = 0; j < n2; j++) if (j !== i) mean += (m.trust[i * n2 + j] - m.hostility[i * n2 + j]) / (100 * (n2 - 1));
      for (let j = 0; j < n2; j++) if (j !== i) sign2[i * n2 + j] = (m.trust[i * n2 + j] - m.hostility[i * n2 + j]) / 100 - mean;
    }
    for (let i = 0; i < n2; i++)
      for (let j = 0; j < n2; j++) {
        if (i === j) continue;
        let sum2 = 0;
        for (let k = 0; k < n2; k++) if (k !== i && k !== j) sum2 += sign2[i * n2 + k] * sign2[k * n2 + j];
        out[i * n2 + j] = n2 > 2 ? sum2 / (n2 - 2) : 0;
      }
    return out;
  }
  function bondsOf(f2, s) {
    const out = new Float64Array(f2.n * f2.n);
    f2.ids.forEach((a, i) => f2.ids.forEach((b, j) => {
      if (i !== j) out[i * f2.n + j] = bond(s, a, b);
    }));
    return out;
  }
  const forced = ["trust", "hostility", "fear", "sharing", "collusion"];
  function weigh$1(f2, s, m, ties, circle, i, j, add) {
    const { n: n2, s: c, fixed: x } = f2, k = i * n2 + j, r = j * n2 + i, a = f2.actors[i], b = f2.actors[j];
    const interest2 = (x.interest[k] - 50) / 50, distance2 = (x.ideology[k] - 42) / 42, rivalry = x.rivalry[k] / 100;
    const need2 = (x.economic[k] + x.personnel[k]) / 100, mutual = Math.min(1.5, need2 + (x.economic[r] + x.personnel[r]) / 100);
    const kept = m.kept[k] / 50, broken = m.broken[k] / 50, tie = ties[k], third = Math.tanh(3 * circle[k]);
    const content2 = b.id === "leader" ? (a.satisfaction - 50) / 35 : a.id === "leader" ? (b.satisfaction - 50) / 70 : 0;
    const calm = (m.trust[k] - 50) / 50, scared = m.fear[k] / 100, shady = m.collusion[k] / 100;
    const held2 = (menace[b.id] ?? 0.05) * (b.id === "leader" ? 0.4 + 0.6 * c.coercion : 1);
    add("trust", "base", 0.1);
    add("trust", "interest", 1.3 * interest2);
    add("trust", "ideology", -(0.4 + 0.8 * c.open) * distance2);
    add("trust", "need", 0.5 * Math.min(1.2, need2));
    add("trust", "kept", (1.1 - 0.4 * c.law) * kept);
    add("trust", "broken", -1.6 * broken);
    add("trust", "pact", 0.7 * tie);
    add("trust", "rivalry", -(2.9 - 1.1 * c.law) * rivalry);
    add("trust", "collusion", 0.6 * shady);
    add("trust", "fear", -0.6 * scared);
    add("trust", "circle", 0.9 * third);
    add("trust", "content", content2);
    add("hostility", "base", -2.3);
    add("hostility", "rivalry", 3.4 * (1 - 0.35 * c.law) * rivalry);
    add("hostility", "ideology", 1.1 * (0.6 + 0.6 * c.tension) * distance2);
    add("hostility", "interest", -0.7 * interest2);
    add("hostility", "broken", 1.6 * broken);
    add("hostility", "kept", -0.6 * kept);
    add("hostility", "fear", 0.8 * scared);
    add("hostility", "mutual", -0.4 * mutual);
    add("hostility", "pact", -0.9 * tie);
    add("hostility", "circle", -0.8 * third);
    add("hostility", "content", -0.8 * content2);
    add("fear", "menace", 1.5 * held2 * (f2.power[j] / 70) * (1 - 0.8 * c.law) * (1 + 0.5 * c.martial) * (1.2 - 0.6 * (x.leverage[k] / 100)));
    add("fear", "terror", isOrgan(b.id) ? s.terror / 55 * (1 - 0.5 * c.law) : 0);
    add("sharing", "base", -0.9);
    add("sharing", "trust", 2.2 * calm);
    add("sharing", "pact", 1.2 * tie);
    add("sharing", "collusion", shady);
    add("sharing", "open", 0.8 * (c.open - 0.5));
    add("sharing", "fear", -1.4 * scared);
    add("sharing", "need", 1.1 * (x.personnel[k] / 100));
    add("collusion", "base", -3.3);
    add("collusion", "exchange", 3.3 * exchange(a.id, b.id));
    add("collusion", "mutual", 0.9 * mutual);
    add("collusion", "trust", 0.9 * calm);
    add("collusion", "oversight", -4 * (f2.oversight - 0.4));
    add("collusion", "lockin", 1.2 * Math.max(0, m.collusion[k] - 25) / 75);
    add("collusion", "hostility", -1.1 * (m.hostility[k] / 100));
  }
  const settleAt = (d, sum2) => 100 * (d === "fear" ? 1 - Math.exp(-Math.max(0, sum2)) : sigmoid(sum2 * (d === "collusion" ? 1.3 : 1)));
  function goals(f2, s, m, ties, circle, i, j) {
    const sum2 = { trust: 0, hostility: 0, fear: 0, sharing: 0, collusion: 0 };
    weigh$1(f2, s, m, ties, circle, i, j, (d, _, v) => {
      sum2[d] += v;
    });
    for (const d of forced) sum2[d] = settleAt(d, sum2[d]);
    return sum2;
  }
  function stepDay(f2, s, m, ties) {
    const { n: n2 } = f2, circle = balance(n2, m), next = blank(n2);
    for (let i = 0; i < n2; i++)
      for (let j = 0; j < n2; j++) {
        if (i === j) continue;
        const k = i * n2 + j, to = goals(f2, s, m, ties, circle, i, j);
        for (const d of stored) {
          const now2 = m[d][k];
          const goal = d === "kept" ? Math.max(40 * ties[k], 0) : d === "broken" ? 0 : to[d];
          next[d][k] = fine(clamp(now2 + (goal - now2) * daily[d][goal > now2 ? 0 : 1]));
        }
      }
    for (const d of stored) m[d].set(next[d]);
  }
  function stepMood(f2, s, m) {
    s.terror = fine(s.terror * Math.exp(-1 / (MONTH * 9)));
    s.hidden = fine(s.hidden * Math.exp(-1 / (MONTH * 24)));
    let posts = 0, graft = 0;
    for (let k = 0; k < f2.n * f2.n; k++) {
      const w = f2.fixed.personnel[k];
      posts += w;
      graft += w * Math.max(0, m.collusion[k] - GREY) / (100 - GREY);
    }
    const goal = clamp(TALENT - 45 * (posts ? graft / posts : 0) - 0.5 * s.terror);
    s.talent = fine(s.talent + (goal - s.talent) * (1 - Math.exp(-1 / (MONTH * 24))));
    for (const [id2, v] of Object.entries(s.damage)) {
      const left = fine(v * Math.exp(-1 / (MONTH * 3)));
      if (left < 0.05) delete s.damage[id2];
      else s.damage[id2] = left;
    }
  }
  function settle$3(f2, s) {
    const m = blank(f2.n), ties = bondsOf(f2, s);
    m.trust.fill(50);
    for (let round2 = 0; round2 < 12; round2++) {
      const circle = balance(f2.n, m), next = blank(f2.n);
      for (let i = 0; i < f2.n; i++)
        for (let j = 0; j < f2.n; j++) {
          if (i === j) continue;
          const k = i * f2.n + j, to = goals(f2, s, m, ties, circle, i, j);
          for (const d of forced) next[d][k] = fine((m[d][k] + to[d]) / 2);
        }
      for (const d of stored) m[d].set(next[d]);
    }
    for (let k = 0; k < m.collusion.length; k++) m.collusion[k] = Math.min(m.collusion[k], GREY);
    return m;
  }
  function ensure(f2, s) {
    const ids2 = new Set(f2.ids);
    const gone = (k, mark) => k.split(mark).some((id2) => !ids2.has(id2));
    for (const k of Object.keys(s.edges)) if (gone(k, ">")) delete s.edges[k];
    for (const k of Object.keys(s.past)) if (gone(k, ">")) delete s.past[k];
    for (const k of Object.keys(s.grudges)) if (gone(k, ">")) delete s.grudges[k];
    for (const k of Object.keys(s.graft)) if (gone(k, "|")) delete s.graft[k];
    for (const o of [s.neutral, s.withdrawn, s.damage]) for (const k of Object.keys(o)) if (!ids2.has(k)) delete o[k];
    s.pacts = s.pacts.map((p) => ({ ...p, members: p.members.filter((id2) => ids2.has(id2)) })).filter((p) => p.members.length > 1 && (!p.target || ids2.has(p.target)));
    let start2;
    f2.ids.forEach((a, i) => f2.ids.forEach((b, j) => {
      if (i === j || s.edges[key$1(a, b)]) return;
      start2 ??= settle$3(f2, s);
      s.edges[key$1(a, b)] = stored.map((d) => start2[d][i * f2.n + j]);
    }));
  }
  function remember(s) {
    for (const [k, e] of Object.entries(s.edges)) s.past[k] = [...s.past[k] ?? [], Math.round(net$1(e))].slice(-12);
  }
  function explain(s, input, a, b) {
    const f2 = frame(input), i = f2.ids.indexOf(a), j = f2.ids.indexOf(b);
    if (i < 0 || j < 0 || i === j) return;
    const m = read$1(f2, s), k = i * f2.n + j;
    const parts2 = { trust: [], hostility: [], fear: [], sharing: [], collusion: [] };
    weigh$1(f2, s, m, bondsOf(f2, s), balance(f2.n, m), i, j, (d, id2, value) => parts2[d].push({ id: id2, value }));
    const account = (d) => ({
      now: m[d][k],
      goal: settleAt(d, parts2[d].reduce((n2, p) => n2 + p.value, 0)),
      parts: parts2[d].filter((p) => p.id !== "base" && Math.abs(p.value) >= 0.05).sort((x, y) => Math.abs(y.value) - Math.abs(x.value))
    });
    const values2 = Object.fromEntries([
      ...stored.map((d) => [d, m[d][k]]),
      ...Object.entries(f2.fixed).map(([d, v]) => [d, v[k]])
    ]);
    return { values: values2, trust: account("trust"), hostility: account("hostility"), collusion: account("collusion"), fear: account("fear"), sharing: account("sharing") };
  }
  const bump = (m, d, k, v) => {
    m[d][k] = fine(clamp(m[d][k] + v));
  };
  function nudge(s, a, b, change) {
    const e = s.edges[key$1(a, b)];
    if (!e) return;
    stored.forEach((d, x) => {
      if (change[d]) e[x] = fine(clamp(e[x] + change[d]));
    });
  }
  const top = (rows2) => rows2.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id2]) => id2);
  const LIMIT$4 = 3;
  const aloof = { court: 1, bureau: 0.8, army: 0.8, police: 0.8, intel: 0.8, press: 0.5 };
  const terms$3 = { formal: 0, informal: 0, issue: 180, front: 540, balance: 540 };
  function addPact(s, kind, members2, target2) {
    const pact = { id: ++s.serial, kind, members: members2, age: 0, left: terms$3[kind], ...target2 ? { target: target2 } : {} };
    s.pacts.push(pact);
    return pact;
  }
  function leave$2(s, pact, id2) {
    pact.members = pact.members.filter((x) => x !== id2);
    if (pact.members.length < 2) s.pacts = s.pacts.filter((p) => p !== pact);
  }
  function blocs(f2, s) {
    const sum2 = f2.power.reduce((a, b) => a + b, 0) || 1;
    return f2.ids.map((id2, i) => {
      const friends = /* @__PURE__ */ new Set([id2]);
      for (const p of pactsOf(s, id2)) if (p.kind === "formal" || p.kind === "front") p.members.forEach((x) => friends.add(x));
      return { id: id2, i, friends, share: [...friends].reduce((n2, x) => n2 + (f2.power[f2.ids.indexOf(x)] ?? 0), 0) / sum2 };
    });
  }
  function decide$1(f2, s, m, random2, emit2) {
    for (const [i, id2] of f2.ids.entries()) {
      if (id2 === "leader") continue;
      if ((s.clock + nodes.indexOf(id2)) % MONTH === 0) turn(f2, s, m, i, random2, emit2);
    }
  }
  function turn(f2, s, m, i, random2, emit2) {
    const { n: n2, ids: ids2 } = f2, id2 = ids2[i], me = f2.actors[i], at2 = (j) => i * n2 + j;
    const boss = ids2.indexOf("leader");
    if (boss >= 0) {
      const k = at2(boss), all = f2.power.reduce((a, b) => a + b, 0) - f2.power[boss] || 1;
      const gone = Object.keys(s.withdrawn).filter((x) => x !== id2).reduce((a, x) => a + (f2.power[ids2.indexOf(x)] ?? 0), 0) / all;
      const tied2 = (f2.fixed.economic[k] + f2.fixed.personnel[k]) / 100;
      const reasons2 = [
        ["trust", (45 - m.trust[k]) / 15],
        ["broken", m.broken[k] / 35],
        ["content", (45 - me.satisfaction) / 25],
        ["cascade", 3 * gone]
      ];
      const held2 = m.fear[k] / 35 + m.collusion[k] / 50 + 0.8 * tied2;
      const urge = reasons2.reduce((a, [, v]) => a + v, 0) - held2;
      if (s.withdrawn[id2] == null) {
        if (random2() < 0.7 * sigmoid(4 * (urge - 1.7))) {
          s.withdrawn[id2] = 0;
          bump(m, "hostility", k, 12);
          for (const p of pactsOf(s, id2)) if (p.members.includes("leader")) leave$2(s, p, id2);
          emit2({ kind: "withdraw", a: id2, b: "leader", why: top(reasons2) });
          return;
        }
      } else if (s.withdrawn[id2] > 60 && random2() < 0.4 * sigmoid(4 * (-urge - 0.1))) {
        delete s.withdrawn[id2];
        emit2({ kind: "endorse", a: id2, b: "leader" });
        return;
      }
    }
    for (let j = 0; j < n2; j++) {
      const other2 = ids2[j], k = at2(j), r = j * n2 + i;
      if (j === i || j === boss || m.broken[k] < 30 || s.grudges[key$1(id2, other2)]) continue;
      const nerve = (m.broken[k] - 40) / 20 + (f2.fixed.leverage[k] - 50) / 25 + (me.hard - 45) / 30 - m.fear[k] / 50;
      if (random2() >= 0.5 * sigmoid(nerve)) continue;
      s.grudges[key$1(id2, other2)] = 360;
      s.damage[other2] = clamp((s.damage[other2] ?? 0) + 4 + 8 * (f2.fixed.leverage[k] / 100), 0, 30);
      s.damage[id2] = clamp((s.damage[id2] ?? 0) + 3, 0, 30);
      bump(m, "broken", k, -12);
      bump(m, "broken", r, 10);
      bump(m, "hostility", r, 12);
      bump(m, "trust", r, -10);
      emit2({ kind: "retaliate", a: id2, b: other2, why: ["broken"] });
      return;
    }
    for (const pact of pactsOf(s, id2)) {
      if (pact.members.includes("leader") || pact.age < 60) continue;
      const others = pact.members.filter((x) => x !== id2).map((x) => ids2.indexOf(x));
      const [j] = others.sort((a, b) => m.trust[at2(a)] - m.hostility[at2(a)] - m.trust[at2(b)] + m.hostility[at2(b)]);
      const k = at2(j), r = j * n2 + i, enemy = pact.target ? ids2.indexOf(pact.target) : -1;
      const value = (m.trust[k] - 42) / 15 + (f2.fixed.interest[k] - 50) / 35 - m.hostility[k] / 30 + m.collusion[k] / 90 + (enemy >= 0 ? (m.hostility[at2(enemy)] - 35) / 20 : 0.6);
      if (random2() >= 0.35 * sigmoid(-1.5 * value - 0.5)) continue;
      const why = [
        ["trust", (50 - m.trust[k]) / 50],
        ["interest", (50 - f2.fixed.interest[k]) / 50],
        ["hostility", m.hostility[k] / 60],
        ["ideology", (f2.fixed.ideology[k] - 40) / 60],
        ["rivalry", (f2.fixed.rivalry[k] - 30) / 60]
      ];
      const tempt = (f2.fixed.leverage[k] - 50) / 20 + (me.hard - 50) / 25 + m.hostility[k] / 40 - m.kept[k] / 35 - 1.2 * f2.s.law + 0.1;
      const betrays = pact.kind !== "issue" && random2() < sigmoid(tempt);
      leave$2(s, pact, id2);
      if (betrays) {
        const size2 = pact.kind === "formal" ? 1 : 0.7;
        for (const o of others) {
          const back = o * n2 + i;
          bump(m, "broken", back, 50 * size2);
          bump(m, "trust", back, -35 * size2);
          bump(m, "hostility", back, 28 * size2);
          bump(m, "kept", back, -20 * size2);
        }
        for (let w = 0; w < n2; w++) if (w !== i && !others.includes(w))
          bump(m, "trust", w * n2 + i, -10 * size2 * Math.max(...others.map((o) => m.sharing[o * n2 + w])) / 100);
        emit2({ kind: "betray", a: id2, b: ids2[j], members: others.map((o) => ids2[o]), why: top(why) });
      } else {
        bump(m, "trust", r, -5);
        emit2({ kind: "exit", a: id2, b: ids2[j], why: top(why) });
      }
      return;
    }
    if (s.neutral[id2]) return;
    const order2 = ids2.map((_, j) => j).filter((j) => j !== i && j !== boss);
    const friends = order2.filter((j) => m.trust[at2(j)] >= 50);
    const split2 = friends.some((a) => friends.some((b) => a < b && m.hostility[a * n2 + b] + m.hostility[b * n2 + a] > 90));
    if (split2 && !pactsOf(s, id2).length && random2() < 0.06) {
      s.neutral[id2] = 180;
      emit2({ kind: "neutral", a: id2, why: ["crossfire"] });
      return;
    }
    for (const j of order2) {
      const k = at2(j), r = j * n2 + i;
      if (m.hostility[k] < 45 || m.kept[k] > 20 || m.broken[k] > 30 || m.broken[r] > 30) continue;
      const shared = order2.some((t) => t !== j && m.hostility[at2(t)] > 55 && m.hostility[j * n2 + t] > 55);
      const wish = (f2.fixed.interest[k] - 60) / 15 + (shared ? 1 : 0) + (f2.fixed.economic[k] + f2.fixed.economic[r]) / 120 - 2.2;
      if (random2() >= 0.15 * sigmoid(wish)) continue;
      for (const e of [k, r]) {
        bump(m, "hostility", e, -20);
        bump(m, "kept", e, 12);
        bump(m, "trust", e, 8);
      }
      emit2({ kind: "reconcile", a: id2, b: ids2[j], why: shared ? ["enemy"] : ["interest"] });
      return;
    }
    if (pactsOf(s, id2).length >= LIMIT$4) return;
    const camps = blocs(f2, s), giant = camps.filter((c) => c.id !== "leader" && !c.friends.has(id2)).sort((a, b) => b.share - a.share)[0];
    const fair = 1 / Math.max(3, n2 / 2.5);
    const plans = [];
    for (const j of order2) {
      const k = at2(j), r = j * n2 + i, other2 = ids2[j];
      if (s.neutral[other2] || pactsOf(s, other2).length >= LIMIT$4 || pactsOf(s, id2).some((p) => p.members.includes(other2))) continue;
      const crowd = pactsOf(s, id2).length + pactsOf(s, other2).length;
      const trust = Math.min(m.trust[k], m.trust[r]), hate = Math.max(m.hostility[k], m.hostility[r]);
      const interest2 = (f2.fixed.interest[k] - 50) / 25, both = (trust - 55) / 12 - hate / 35 - 0.9 * crowd;
      const lawful = f2.s.open + 0.4 * f2.s.law - 0.5, duty = f2.s.law * ((aloof[id2] ?? 0) + (aloof[other2] ?? 0));
      plans.push({ kind: "formal", j, wish: both + interest2 + lawful - 1.6 - 2 * duty - f2.fixed.ideology[k] / 50, why: ["trust", "interest"] });
      plans.push({ kind: "informal", j, wish: both + 0.6 * interest2 + m.collusion[k] / 60 - 1.3 - 0.5 * lawful - duty, why: m.collusion[k] > 35 ? ["collusion", "trust"] : ["trust"] });
      plans.push({ kind: "issue", j, wish: 1.5 * interest2 + (trust - 40) / 20 - hate / 40 - 3.2 - 0.7 * crowd, why: ["interest"] });
      for (const t of order2) {
        if (t === j || pactsOf(s, other2).some((p) => p.members.includes(ids2[t])) || pactsOf(s, id2).some((p) => p.members.includes(ids2[t]))) continue;
        const anger = Math.min(m.hostility[at2(t)], m.hostility[j * n2 + t]);
        if (anger > 40 && duty < 0.8) plans.push({ kind: "front", j, target: ids2[t], wish: (anger - 50) / 12 + f2.power[t] / 60 + (trust - 40) / 20 - hate / 30 - 1.5 - 0.5 * crowd, why: ["enemy"] });
      }
      if (giant && giant.share > 1.5 * fair && !giant.friends.has(other2))
        plans.push({ kind: "balance", j, target: giant.id, wish: 8 * (giant.share - 1.5 * fair) + (trust - 40) / 20 - hate / 40 + (m.fear[at2(giant.i)] + m.hostility[at2(giant.i)]) / 80 - 2.3 - 0.5 * crowd, why: ["threat"] });
    }
    const best = plans.sort((a, b) => b.wish - a.wish)[0];
    if (!best || random2() >= 0.25 * sigmoid(2 * best.wish)) return;
    const other = ids2[best.j];
    const joined = best.target && s.pacts.find((p) => p.kind === best.kind && p.target === best.target && p.members.length < 4 && p.members.includes(other) && !p.members.includes(id2));
    if (joined) joined.members.push(id2);
    else addPact(s, best.kind, [id2, other], best.target);
    for (const k of [at2(best.j), best.j * n2 + i]) bump(m, "kept", k, 6);
    emit2({ kind: best.kind, a: id2, b: other, ...best.target ? { target: best.target } : {}, why: best.why });
  }
  function tick(s, emit2) {
    for (const p of [...s.pacts]) {
      p.age++;
      if (!p.left || --p.left > 0) continue;
      s.pacts = s.pacts.filter((x) => x !== p);
      emit2({ kind: "lapse", a: p.members[0], b: p.members[1], members: p.members });
    }
    for (const k of Object.keys(s.neutral)) if (--s.neutral[k] <= 0) delete s.neutral[k];
    for (const k of Object.keys(s.withdrawn)) s.withdrawn[k]++;
    for (const k of Object.keys(s.grudges)) if (--s.grudges[k] <= 0) delete s.grudges[k];
    if (s.rest > 0) s.rest--;
  }
  const agencyOf = {
    leader: "cabinet",
    ruling: "assembly",
    bureau: "statistics",
    court: "court",
    police: "police",
    army: "army",
    intel: "intel",
    local: "local",
    press: "press",
    insiders: "cabinet",
    royal: "cabinet"
  };
  const groupOf = {
    cabinet: "leader",
    assembly: "ruling",
    election: "bureau",
    audit: "bureau",
    treasury: "bureau",
    statistics: "bureau",
    prosecution: "court",
    court: "court",
    police: "police",
    intel: "intel",
    army: "army",
    local: "local",
    press: "press"
  };
  const depth = (k) => (Math.max(0, k - GREY) / (100 - GREY)) ** 1.5;
  function pairs$1(f2, m) {
    const out = [];
    for (let i = 0; i < f2.n; i++)
      for (let j = i + 1; j < f2.n; j++)
        if (isPublic(f2.ids[i]) || isPublic(f2.ids[j]))
          out.push({ i, j, a: f2.ids[i], b: f2.ids[j], key: pairKey(f2.ids[i], f2.ids[j]), level: Math.min(m.collusion[i * f2.n + j], m.collusion[j * f2.n + i]) });
    return out;
  }
  function costs(f2, m) {
    const raw = {};
    let waste = 0;
    for (const p of pairs$1(f2, m)) {
      const d = depth(p.level);
      if (!d) continue;
      waste += d * exchange(p.a, p.b) * (Math.max(f2.fixed.economic[p.i * f2.n + p.j], f2.fixed.economic[p.j * f2.n + p.i]) / 100);
      for (const id2 of [p.a, p.b]) if (agencyOf[id2]) raw[agencyOf[id2]] = (raw[agencyOf[id2]] ?? 0) + d;
      raw.audit = (raw.audit ?? 0) + 0.3 * d;
    }
    return {
      waste: 0.8 * Math.tanh(waste / 1.5),
      agencies: Object.fromEntries(Object.entries(raw).map(([id2, v]) => [id2, 1.5 * Math.tanh(v)]))
    };
  }
  const scrutiny = (f2) => 0.5 * f2.s.law + 0.3 * f2.s.open + 0.2 * f2.s.audit;
  function collapse$1(f2, s, m, p, emit2, kind) {
    const size2 = p.level / 100, people = f2.ids.indexOf("citizens");
    for (const k of [p.i * f2.n + p.j, p.j * f2.n + p.i]) {
      m.collusion[k] *= 0.25;
      bump(m, "trust", k, -15);
      bump(m, "hostility", k, 12);
      bump(m, "broken", k, 10);
    }
    if (people >= 0) {
      for (const x of [p.i, p.j]) if (x !== people) bump(m, "broken", people * f2.n + x, 20 * size2);
    }
    s.graft[p.key] = 1;
    emit2({ kind, a: p.a, b: p.b });
  }
  function expose(f2, s, m, first, random2, emit2) {
    const all = pairs$1(f2, m), queue2 = all.filter((p) => p.key === first), seen2 = new Set(queue2.map((p) => p.key));
    let count2 = 0;
    while (queue2.length && count2 < 6) {
      const p = queue2.shift();
      collapse$1(f2, s, m, p, emit2, count2++ ? "chain" : "scandal");
      for (const q of all) {
        if (seen2.has(q.key) || q.level < GREY || ![q.a, q.b].some((x) => x === p.a || x === p.b)) continue;
        seen2.add(q.key);
        if (random2() < (0.1 + 0.5 * scrutiny(f2)) * (q.level / 100)) queue2.push(q);
      }
    }
    return count2;
  }
  function monthlyGraft(f2, s, m, random2, emit2) {
    if (s.clock % MONTH !== MONTH / 2) return;
    for (const p of pairs$1(f2, m)) {
      if (p.level >= ILLICIT && s.graft[p.key] !== 0) {
        s.graft[p.key] = 0;
        emit2({ kind: "graft", a: p.a, b: p.b, why: ["exchange", "oversight"] });
      } else if (p.level < GREY && s.graft[p.key] === 0) {
        delete s.graft[p.key];
        emit2({ kind: "graftEnd", a: p.a, b: p.b });
      }
      if (p.level < 45) continue;
      let witness = 0, dread = 0;
      for (const x of [p.i, p.j])
        for (let w = 0; w < f2.n; w++) {
          if (w === p.i || w === p.j) continue;
          witness = Math.max(witness, m.sharing[x * f2.n + w] * m.hostility[w * f2.n + x] / 1e4);
          dread = Math.max(dread, m.fear[w * f2.n + x] / 100);
        }
      const chance = (8e-3 + 0.05 * f2.s.open * f2.s.law + 0.03 * f2.s.audit * f2.s.law + 0.06 * witness) * (p.level / 60) * (1 - 0.6 * dread);
      if (random2() >= chance) continue;
      emit2({ kind: "whistle", a: p.a, b: p.b });
      if (random2() < 0.1 + scrutiny(f2)) expose(f2, s, m, p.key, random2, emit2);
      else {
        s.hidden = clamp(s.hidden + 12 * (p.level / 60));
        s.terror = clamp(s.terror + 4);
        emit2({ kind: "coverup", a: p.a, b: p.b });
      }
      return;
    }
  }
  const MAX_DAYS = 3660;
  function advance$4(s, input, days2, random2) {
    const events = [], f2 = frame(input);
    const bill = { waste: 0, agencies: {} };
    const span = Number.isFinite(days2) ? Math.floor(clamp(days2, 0, MAX_DAYS)) : 0;
    if (!span || f2.n < 2) return { events, bill };
    ensure(f2, s);
    succeed(s, input.leader ?? "", events);
    const m = read$1(f2, s);
    let stamp = "", ties = bondsOf(f2, s), due2 = costs(f2, m);
    for (let day2 = 1; day2 <= span; day2++) {
      const emit2 = (e) => events.push({ ...e, offset: day2 });
      s.clock++;
      const now2 = s.serial + ":" + s.pacts.map((p) => p.id + "." + p.members.length).join();
      if (now2 !== stamp) {
        stamp = now2;
        ties = bondsOf(f2, s);
      }
      stepDay(f2, s, m, ties);
      stepMood(f2, s, m);
      tick(s, emit2);
      decide$1(f2, s, m, random2, emit2);
      monthlyGraft(f2, s, m, random2, emit2);
      if (day2 === 1 || s.clock % MONTH === 0) due2 = costs(f2, m);
      bill.waste += due2.waste / 365;
      for (const [id2, v] of Object.entries(due2.agencies)) bill.agencies[id2] = (bill.agencies[id2] ?? 0) + v / MONTH;
      if (s.clock % MONTH === 0) {
        write(f2, s, m);
        remember(s);
      }
    }
    write(f2, s, m);
    return { events, bill };
  }
  function succeed(s, leader2, events) {
    const before = s.leader;
    s.leader = leader2;
    if (!before || !leader2 || before === leader2) return;
    for (const [k, e] of Object.entries(s.edges)) {
      if (!k.split(">").includes("leader")) continue;
      e[0] = Math.round((50 + (e[0] - 50) * 0.5) * 1e3) / 1e3;
      for (const d of [2, 5, 6]) e[d] = Math.round(e[d] * 350) / 1e3;
    }
    s.withdrawn = {};
    s.pacts = s.pacts.filter((p) => !p.members.includes("leader"));
    events.push({ kind: "successor", a: "leader", offset: 1 });
  }
  function note$1(s, kind, id2, law = 0.5, weight2 = 1) {
    const groups2 = Object.keys(s.edges).map((k) => k.split(">")[0]);
    const all = [...new Set(groups2)].filter((x) => x !== "leader");
    const a = all.find((x) => x === id2), w = clamp(weight2, 0, 1);
    const blame = (who, broken, hostility = broken * 0.6) => nudge(s, who, "leader", { broken: broken * w, hostility: hostility * w, trust: -broken * 0.5 * w });
    const thank = (who, v) => nudge(s, who, "leader", { kept: v * w, trust: v * 0.5 * w });
    if (kind === "crackdown" || kind === "fraud") {
      for (const who of all) if (["citizens", "civic", "opposition", "labor", "press", "academia", "underground"].includes(who)) blame(who, kind === "fraud" ? 14 : 10);
      if (kind === "crackdown") s.terror = clamp(s.terror + 15 * (1 - 0.5 * law) * w);
      return true;
    }
    if (!a) return false;
    if (kind === "deal" || kind === "partial") {
      thank(a, kind === "deal" ? 18 : 8);
      for (const who of all) if (who !== a && (s.edges[key$1(who, a)]?.[2] ?? 0) > 50) blame(who, kind === "deal" ? 6 : 2);
      return true;
    }
    const wrong = { walkout: 10, strike: 10, revolt: 18, shakeup: 12, purge: 32 };
    if (!wrong[kind]) return false;
    blame(a, wrong[kind]);
    if (kind === "shakeup") s.terror = clamp(s.terror + 10 * (1 - law) * w);
    if (kind === "purge") {
      s.terror = clamp(s.terror + 35 * (1 - 0.5 * law) * w);
      for (const who of all) {
        if (who === a) continue;
        const pact = pactsOf(s, who).some((p) => p.members.includes(a)), e = s.edges[key$1(who, a)];
        if (pact) blame(who, 14);
        else if ((e?.[2] ?? 0) > 55) thank(who, 5);
        nudge(s, who, "leader", { fear: 12 * (1 - 0.5 * law) * w });
      }
      s.pacts = s.pacts.filter((p) => !(p.members.includes(a) && p.members.includes("leader")));
    }
    return true;
  }
  function outside(s, e) {
    const group2 = (v) => typeof v === "string" ? groupOf[v] ?? v : void 0;
    const a = group2(e.actor), b = group2(e.target), w = typeof e.weight === "number" && Number.isFinite(e.weight) ? clamp(e.weight, 0, 1) : 0.5;
    const both = (x, y, v) => {
      if (x && y && x !== y) nudge(s, x, y, v);
    };
    switch (e.kind) {
      case "plan-enacted":
        both("opposition", a ?? "ruling", { broken: 14 * w, hostility: 10 * w });
        return true;
      case "plan-struck":
        both(a ?? "ruling", "court", { broken: 8 * w, hostility: 10 * w });
        both("opposition", "court", { trust: 6 * w });
        return true;
      case "charge":
        both(b, a ?? "court", { hostility: 10 * w, trust: -6 * w, fear: 6 * w });
        return true;
      case "conviction":
        both(b, a ?? "court", { hostility: 14 * w, broken: 10 * w });
        both("citizens", b, { trust: -8 * w });
        return true;
      case "acquittal":
        both(b, a ?? "court", { hostility: -6 * w, trust: 6 * w });
        return true;
      case "pardon":
        both(b, "leader", { kept: 14 * w });
        both("court", "leader", { broken: 12 * w });
        return true;
      case "commission-capture":
        for (const [x, y] of [["bureau", "leader"], ["leader", "bureau"]]) both(x, y, { collusion: 16 * w });
        return true;
      case "commission-whistle":
        both("bureau", "leader", { trust: -12 * w, hostility: 8 * w });
        both("citizens", "leader", { broken: 10 * w });
        return true;
    }
    return false;
  }
  const kinds$2 = [
    "withdraw",
    "endorse",
    "retaliate",
    "betray",
    "exit",
    "neutral",
    "reconcile",
    "formal",
    "informal",
    "issue",
    "front",
    "balance",
    "lapse",
    "graft",
    "graftEnd",
    "whistle",
    "coverup",
    "scandal",
    "chain",
    "favour",
    "pledge",
    "refused",
    "mediated",
    "mediateFail",
    "divided",
    "plotKnown",
    "nothing",
    "blockedProbe",
    "successor",
    "purge"
  ];
  const actions$1 = ["favour", "pledge", "mediate", "divide", "expose", "purge"];
  const REST = 30;
  function odds$1(s, input, action, a, b) {
    const f2 = frame(input), e = (x, y) => s.edges[key$1(x, y)] ?? [50, 0, 0, 0, 0, 0, 0];
    const p = (v) => Math.round(100 * clamp(v, 0.03, 0.97)) / 100;
    const actor = input.actors.find((x) => x.id === a);
    if (action === "pledge") return p(0.1 + e(a, "leader")[0] / 120 + ((actor?.satisfaction ?? 50) - 50) / 120 - e(a, "leader")[6] / 100);
    if (action === "mediate" && b) return p(0.1 + (e(a, "leader")[0] + e(b, "leader")[0]) / 260 - (e(a, b)[6] + e(b, a)[6]) / 160);
    if (action === "divide") return p(0.75 - 0.35 * f2.s.open - 0.25 * (e(a, b ?? "")[4] / 100));
    if (action === "expose") return p(0.25 + 0.5 * (0.5 * f2.s.law + 0.3 * f2.s.open + 0.2 * f2.s.audit) + 0.2 * (e("leader", a)[4] / 100));
    return 1;
  }
  function intervene(s, input, action, a, b, random2) {
    const events = [], emit2 = (e) => events.push({ ...e, offset: 0 });
    const fail2 = (reason) => ({ ok: false, reason, events });
    const f2 = frame(input);
    if (s.rest > 0) return fail2("rest");
    if (a === "leader" || !f2.ids.includes(a) || !actions$1.includes(action)) return fail2("target");
    const pair = action === "mediate" || action === "divide" || action === "expose";
    if (pair && (!b || b === a || !f2.ids.includes(b))) return fail2("pair");
    if (b === "leader" && action !== "expose") return fail2("pair");
    ensure(f2, s);
    const chance = odds$1(s, input, action, a, b), m = read$1(f2, s);
    const k = (x, y) => f2.ids.indexOf(x) * f2.n + f2.ids.indexOf(y);
    const rivals = (x) => f2.ids.filter((w) => w !== "leader" && w !== x && m.hostility[k(w, x)] > 50);
    if (action === "favour") {
      bump(m, "kept", k(a, "leader"), 14);
      bump(m, "trust", k(a, "leader"), 6);
      for (const e of [k(a, "leader"), k("leader", a)]) bump(m, "collusion", e, 10 * (1.2 - f2.oversight));
      for (const w of rivals(a)) {
        bump(m, "broken", k(w, "leader"), 7);
        bump(m, "trust", k(w, "leader"), -4);
      }
      emit2({ kind: "favour", a, b: "leader", members: rivals(a) });
    } else if (action === "pledge") {
      if (pactsOf(s, a).length >= LIMIT$4 || pactsOf(s, a).some((p) => p.members.includes("leader"))) return fail2("pact");
      if (random2() < chance) {
        addPact(s, "formal", [a, "leader"]);
        delete s.withdrawn[a];
        for (const w of rivals(a)) bump(m, "broken", k(w, "leader"), 5);
        emit2({ kind: "pledge", a, b: "leader" });
      } else {
        bump(m, "trust", k(a, "leader"), -4);
        emit2({ kind: "refused", a, b: "leader" });
      }
    } else if (action === "mediate") {
      const good2 = random2() < chance;
      for (const e of [k(a, b), k(b, a)]) {
        bump(m, "hostility", e, good2 ? -25 : 4);
        if (good2) {
          bump(m, "kept", e, 10);
          bump(m, "broken", e, -12);
        }
      }
      for (const x of [a, b]) bump(m, good2 ? "kept" : "broken", k(x, "leader"), 4);
      emit2({ kind: good2 ? "mediated" : "mediateFail", a, b });
    } else if (action === "divide") {
      for (const e of [k(a, b), k(b, a)]) {
        bump(m, "trust", e, -18);
        bump(m, "hostility", e, 15);
      }
      if (random2() < chance) emit2({ kind: "divided", a, b });
      else {
        for (const x of [a, b]) {
          bump(m, "broken", k(x, "leader"), 25);
          bump(m, "trust", k(x, "leader"), -15);
          bump(m, "hostility", k(x, "leader"), 12);
        }
        emit2({ kind: "plotKnown", a, b });
      }
    } else if (action === "expose") {
      const p = pairs$1(f2, m).find((x) => x.key === pairKey(a, b));
      if (!p || p.level < GREY_MIN) {
        emit2({ kind: "nothing", a, b });
        for (const x of [a, b]) if (x !== "leader") bump(m, "broken", k(x, "leader"), 8);
      } else if (random2() < chance) {
        expose(f2, s, m, p.key, random2, emit2);
        for (const x of [a, b]) if (x !== "leader") {
          bump(m, "broken", k(x, "leader"), 15);
          bump(m, "hostility", k(x, "leader"), 12);
        }
        if (f2.ids.includes("citizens")) bump(m, "kept", k("citizens", "leader"), 8);
      } else {
        for (const x of [a, b]) if (x !== "leader") bump(m, "broken", k(x, "leader"), 10);
        s.hidden = clamp(s.hidden + 6);
        emit2({ kind: "blockedProbe", a, b });
      }
    }
    write(f2, s, m);
    s.rest = REST;
    return { ok: true, events, chance };
  }
  const GREY_MIN = 35;
  const at = (s, a, b) => s.edges[key$1(a, b)];
  const closeness$1 = (s, a, b) => clamp((net$1(at(s, a, b)) + net$1(at(s, b, a))) / 200 + 0.4 * bond(s, a, b), -1, 1);
  const ramp = (clock) => 1 - Math.exp(-clock / 90);
  const defected = 14;
  function networkEffect(s, peers, power2 = 1) {
    if (!s.clock) return;
    const weight2 = ramp(s.clock), active2 = peers.filter((p) => p.active);
    const out = { weight: weight2, backing: {}, ties: {}, loyalty: {}, damage: {}, allies: {}, rivals: {}, information: 0, talent: 0 };
    for (const p of active2) {
      const rows2 = active2.filter((q) => q !== p).map((q) => ({ q, c: closeness$1(s, p.id, q.id) })).filter((r) => Math.abs(r.c) > 0.2);
      const sum2 = rows2.reduce((n2, r) => n2 + Math.abs(r.c), 0);
      out.ties[p.id] = rows2.map((r) => [r.q.id, r.c / Math.max(1, sum2)]);
      out.backing[p.id] = clamp(rows2.reduce((n2, r) => n2 + r.c * r.q.influence * r.q.organization / 500, 0) * 0.6, -25, 25);
      out.allies[p.id] = rows2.filter((r) => r.c >= 0.3).sort((a, b) => b.c - a.c).map((r) => r.q.id);
      out.rivals[p.id] = rows2.filter((r) => r.c <= -0.3).sort((a, b) => a.c - b.c).map((r) => r.q.id);
      const e = at(s, p.id, "leader");
      if (e) {
        const graft = Math.min(e[3], at(s, "leader", p.id)?.[3] ?? 0);
        const shift2 = 8 * Math.tanh((e[5] - 1.5 * e[6]) / 50) + 6 * bond(s, p.id, "leader") + 5 * Math.max(0, graft - GREY) / (100 - GREY) - (s.withdrawn[p.id] != null ? defected : 0);
        out.loyalty[p.id] = weight2 * clamp(shift2 * power2, -22, 14);
      }
      if (s.damage[p.id]) out.damage[p.id] = s.damage[p.id];
    }
    out.information = weight2 * (10 * (1 - Math.exp(-s.terror / 40)) + 0.06 * s.hidden);
    out.talent = weight2 * clamp(0.3 * (TALENT - s.talent), 0, 14);
    return out;
  }
  function coalition(pillars, withdrawn = {}) {
    const all = pillars.reduce((n22, p) => n22 + p.weight, 0) || 1, n2 = pillars.length;
    const quota = all / 2, factorial = (k) => k < 2 ? 1 : k * factorial(k - 1);
    const stands = (p) => p.backing >= 50 && withdrawn[p.id] == null;
    const behind = pillars.filter(stands).reduce((a, p) => a + p.weight, 0);
    const rows2 = pillars.map((p, i) => {
      let pivot = 0;
      for (let set = 0; set < 1 << n2; set++) {
        if (set & 1 << i) continue;
        const members2 = pillars.filter((_, j) => set & 1 << j), w = members2.reduce((a, q) => a + q.weight, 0);
        if (w <= quota && w + p.weight > quota) pivot += factorial(members2.length) * factorial(n2 - members2.length - 1) / factorial(n2);
      }
      const support2 = stands(p);
      return { ...p, support: support2, pivot, vital: support2 && behind > quota && behind - p.weight <= quota };
    });
    const needed2 = [];
    let have = 0;
    for (const p of [...rows2].sort((a, b) => b.pivot - a.pivot || b.backing - a.backing)) {
      if (have > quota) break;
      needed2.push(p.id);
      have += p.weight;
    }
    return { rows: rows2, behind: 100 * behind / all, margin: 100 * (behind - quota) / all, needed: needed2 };
  }
  function reported$1(s, a, b, information) {
    const e = at(s, a, b) ?? [50, 0, 0, 0, 0, 0, 0], r = at(s, b, a), clear = clamp(information) / 100;
    const fear = (at(s, a, "leader")?.[1] ?? 0) / 100;
    const exact = a === "leader";
    const mask = b === "leader" ? fear * (1 - clear) : 0;
    const blur = exact ? 1 : b === "leader" ? 1 : 0.35 + 0.65 * clear;
    const pact = s.pacts.filter((p) => p.members.includes(a) && p.members.includes(b)).sort((x, y) => bondRank(y.kind) - bondRank(x.kind))[0]?.kind ?? "";
    const watch = (at(s, "intel", "leader")?.[4] ?? 0) / 100;
    const secret = pact === "informal" && !(exact || b === "leader") && Math.max(clear, watch) < 0.6;
    const level2 = Math.min(e[3], r?.[3] ?? e[3]), known2 = exact || b === "leader" || s.graft[pairKey(a, b)] === 1;
    return {
      trust: exact ? e[0] : 50 + (e[0] - 50) * blur + mask * 0.9 * (100 - e[0]),
      hostility: exact ? e[2] : e[2] * (1 - 0.85 * mask) * blur,
      collusion: known2 ? level2 : level2 * (0.2 + 0.7 * clear * clear),
      pact: secret ? "" : pact,
      hidden: secret || !known2 && level2 >= ILLICIT && level2 * (0.2 + 0.7 * clear * clear) < ILLICIT
    };
  }
  const bondRank = (k) => ["issue", "front", "balance", "informal", "formal"].indexOf(k);
  const standing$2 = (v, pact) => pact === "formal" || pact === "informal" ? "ally" : v >= 30 ? "friendly" : v <= -35 ? "hostile" : v <= -10 ? "tense" : "neutral";
  const ref$1 = (id2, entry2, journal, pages, doi) => ({ id: id2, entry: entry2, journal, pages, doi });
  const references$2 = [
    ref$1("coalition", "Acemoglu, D., Egorov, G., & Sonin, K. (2008). Coalition formation in non-democracies.", "The Review of Economic Studies, 75", "(4), 987–1009.", "10.1111/j.1467-937X.2008.00503.x"),
    ref$1("reciprocity", "Axelrod, R., & Hamilton, W. D. (1981). The evolution of cooperation.", "Science, 211", "(4489), 1390–1396.", "10.1126/science.7466396"),
    ref$1("negativity", "Baumeister, R. F., Bratslavsky, E., Finkenauer, C., & Vohs, K. D. (2001). Bad is stronger than good.", "Review of General Psychology, 5", "(4), 323–370.", "10.1037/1089-2680.5.4.323"),
    ref$1("capture", "Besley, T., & Prat, A. (2006). Handcuffs for the grabbing hand? Media capture and government accountability.", "American Economic Review, 96", "(3), 720–736.", "10.1257/aer.96.3.720"),
    ref$1("sharing", "Boix, C., & Svolik, M. W. (2013). The foundations of limited authoritarian government: Institutions, commitment, and power-sharing in dictatorships.", "The Journal of Politics, 75", "(2), 300–316.", "10.1017/S0022381613000029"),
    ref$1("balance", "Cartwright, D., & Harary, F. (1956). Structural balance: A generalization of Heider’s theory.", "Psychological Review, 63", "(5), 277–293.", "10.1037/h0046049"),
    ref$1("whistle", "Dyck, A., Morse, A., & Zingales, L. (2010). Who blows the whistle on corporate fraud?", "The Journal of Finance, 65", "(6), 2213–2253.", "10.1111/j.1540-6261.2010.01614.x"),
    ref$1("firms", "Faccio, M. (2006). Politically connected firms.", "American Economic Review, 96", "(1), 369–386.", "10.1257/000282806776157704"),
    ref$1("audits", "Ferraz, C., & Finan, F. (2008). Exposing corrupt politicians: The effects of Brazil’s publicly released audits on electoral outcomes.", "The Quarterly Journal of Economics, 123", "(2), 703–745.", "10.1162/qjec.2008.123.2.703"),
    ref$1("threshold", "Granovetter, M. (1978). Threshold models of collective behavior.", "American Journal of Sociology, 83", "(6), 1420–1443.", "10.1086/226707"),
    ref$1("clientelism", "Hicken, A. (2011). Clientelism.", "Annual Review of Political Science, 14", ", 289–310.", "10.1146/annurev.polisci.031908.220508"),
    ref$1("falsification", "Kuran, T. (1991). Now out of never: The element of surprise in the East European revolution of 1989.", "World Politics, 44", "(1), 7–48.", "10.2307/2010422"),
    ref$1("pivot", "Shapley, L. S., & Shubik, M. (1954). A method for evaluating the distribution of power in a committee system.", "American Political Science Review, 48", "(3), 787–792.", "10.2307/1951053"),
    ref$1("purges", "Sudduth, J. K. (2017). Strategic logic of elite purges in dictatorships.", "Comparative Political Studies, 50", "(13), 1768–1801.", "10.1177/0010414016688004"),
    ref$1("institutional", "Thompson, D. F. (2018). Theories of institutional corruption.", "Annual Review of Political Science, 21", ", 495–513.", "10.1146/annurev-polisci-120117-110316"),
    ref$1("threat", "Walt, S. M. (1985). Alliance formation and the balance of world power.", "International Security, 9", "(4), 3–43.", "10.2307/2538540"),
    ref$1("dilemma", "Wintrobe, R. (1990). The tinpot and the totalitarian: An economic theory of dictatorship.", "American Political Science Review, 84", "(3), 849–872.", "10.2307/1962769"),
    ref$1("patronage", "Xu, G. (2018). The costs of patronage: Evidence from the British Empire.", "American Economic Review, 108", "(11), 3170–3198.", "10.1257/aer.20171339")
  ];
  const index$7 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    GREY,
    ILLICIT,
    REST,
    TALENT,
    actions: actions$1,
    advance: advance$4,
    bond,
    closeness: closeness$1,
    coalition,
    derived,
    dimensions,
    ensure,
    explain,
    frame,
    fresh,
    groupOf,
    intervene,
    isNode,
    isPublic,
    key: key$1,
    kinds: kinds$2,
    net: net$1,
    networkEffect,
    nodes,
    note: note$1,
    odds: odds$1,
    outside,
    pactsOf,
    pairKey,
    references: references$2,
    reported: reported$1,
    restoreNetwork,
    standing: standing$2,
    stored
  }, Symbol.toStringTag, { value: "Module" }));
  function release$1(stock, impulse, years, meanMonths) {
    const [start2, pending2] = stock ?? [0, 0];
    const first = start2 + impulse;
    const t = years * 24 / meanMonths;
    const survival = Math.exp(-t);
    const next = [first * survival, (pending2 + first * t) * survival];
    return { next, realized: first + pending2 - next[0] - next[1] };
  }
  function policyStep(previous, years, spendingChange, taxBase, confidence, rateTarget, gain2 = 1) {
    const multiplier = gain2 * (0.7 + 2e-3 * Math.max(0, Math.min(100, confidence)));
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
    const gap2 = (previous?.rate ?? 0) - rateTarget;
    const decay2 = Math.exp(-years / 0.75);
    const monetary = rateTarget * years + gap2 * 0.75 * (1 - decay2);
    const state = {
      spending: spend.next,
      taxation: tax.next,
      taxBase,
      rate: rateTarget + gap2 * decay2
    };
    return { state, fiscal: spend.realized + tax.realized, monetary };
  }
  const mergeFx = (...list2) => {
    const on = list2.filter((x) => !!x);
    if (on.length < 2) return on[0] ?? null;
    return on.reduce((a, b) => ({ level: a.level + b.level, inflation: a.inflation + b.inflation, confidence: a.confidence + b.confidence, unemployment: (a.unemployment ?? 0) + (b.unemployment ?? 0), potential: b.potential ?? a.potential }));
  };
  function step$1(S2, r, opts, inputs) {
    const o = opts || {};
    const {
      DT: DT2,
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
    const dt = DT2[S2.unit] || 0.25, N = S2.nat;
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
    const pot = (world?.potential ?? potentialGrowth(100 * NN.old)) + (regime2?.level.growth ?? 0) + assetEffect(S2, "growth") + 0.8 * (sys - 0.5) - (N.conf < 25 ? 1 : 0);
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
    const fx2 = -0.06 * (N.cur - (S2.prevCur ?? N.cur)) * NN.manuf * 2;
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
      S2.wave += gauss(r) * values.cycle * (0.5 + 0.7 * sys) * lvl * Math.sqrt(dt);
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
    const un = 3 + 4 * sys + assetEffect(S2, "unemp") + (regime2?.level.unemployment ?? 0) + (world?.unemployment ?? 0);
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
      const dln = pot * dt + fiscal2 * fis + monetary * rs + money + fx2 * fs + taxSide + noise + wave + local + hyperDrag + evG + zoneG(k2);
      dlnBy[k2] = dln;
      d.gdp *= Math.exp(dln / 100);
      const unK = un + jobs - agriJobs + agriJobs * d.ind[0] * 8 + (d.uBase || 0) * 0.8 + ev.u;
      const uc = response2 * (dln - pot * dt - 0.8 * zoneG(k2)), norm = Number.isFinite(d.uNorm) ? d.uNorm : unK, shift2 = (unK - norm) * (1 - Math.exp(-0.8 * dt)), up2 = shift2 + (norm + shift2 - d.unemp) * (1 - Math.exp(-values.jobsReturn * dt)), uw = d.pop || 1;
      d.uNorm = norm + shift2;
      uPart.cyc += uc * uw;
      uPart.pull += up2 * uw;
      uPart.w += uw;
      d.unemp = clamp(d.unemp + uc + up2, 0.5, 60);
    });
    if (previousAgriculture > 0) {
      N.foodIndex = (N.foodIndex ?? 100) * (agriculture() / previousAgriculture);
    } else delete N.foodIndex;
    const after2 = sum$1(keys.map((k2) => S2.dist[k2].gdp));
    const dlnNat = Math.log(after2 / before) * 100;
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
    N.gdp = after2;
    const w = clamp(N.conf / 100 + (S2.settings.indep ? 0.15 : 0), 0, 1);
    const inflE = w * 2 + (1 - w) * (0.6 * N.infl + 0.4 * Math.max(-2, m - pot));
    const dCur = N.cur - (S2.prevCur ?? N.cur);
    const pGap = 0.35 * N.gap + 0.06 * Math.max(0, N.gap) ** 2, pMoney = moneyInflation(m - pot), pImport = clamp(-0.3 * dCur / dt * 0.25, -10, 30);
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
    let balance2 = rev - disc - mand, shutdown = false;
    if (S2.ceiling != null && N.debt >= S2.ceiling && balance2 < 0) {
      disc = Math.max(0, disc + balance2);
      balance2 = rev - disc - mand;
      if (balance2 < 0) balance2 = 0;
      shutdown = true;
    }
    const nominal = (N.growth + N.infl) / 100;
    if (balance2 > 0) {
      if (S2.autoRepay) N.debt = Math.max(0, N.debt - balance2 * dt);
      else N.reserves += balance2 * dt;
    } else N.debt += -balance2 * dt;
    N.debt = Math.max(0, N.debt / (1 + nominal * dt));
    N.reserves = Math.max(0, N.reserves / (1 + nominal * dt));
    N.balance = balance2;
    N.rev = rev;
    N.spend = disc + mand;
    S2.prevG = G;
    S2.prevRev = rev;
    const ad = assetDefs(), cyc = new Set(S2._cyc || []);
    ad.forEach((a) => {
      const items = itemDefs().filter((d) => d.asset === a.id);
      let gain2 = 0;
      items.forEach((d) => {
        const c = 50 * a.decay / Math.pow(Math.max(d.s0, 0.1), d.eff || 0.6) / Math.max(1, items.length);
        gain2 += c * Math.pow(Math.max(0, spend[d.id] ?? d.s0), d.eff || 0.6);
      });
      const cross2 = sum$1(
        ad.filter(
          (x) => x.id !== a.id && (x.effects || {})[a.id] && !(cyc.has(x.id) && cyc.has(a.id))
        ).map((x) => ((S2.assets[x.id] ?? 50) - 50) * x.effects[a.id])
      );
      const A = S2.assets[a.id] ?? 50;
      S2.assets[a.id] = clamp(
        A * (1 - a.decay * dt) + (items.length ? gain2 : a.decay * 50) * dt + cross2 * dt,
        0,
        200
      );
    });
    const safeX = inflSafeExtra(growthTrend(N));
    const Cstar = 77 - 0.25 * Math.max(0, N.debt - 60) - 1.2 * Math.max(0, N.infl - 4 - safeX) - 1.5 * Math.max(0, -balance2 - 3) + 0.12 * (N.mood - 50) - 0.6 * Math.max(0, m - 10) + (S2.settings.indep ? 5 : 0) + assetEffect(S2, "conf") - (shutdown ? 10 : 0) + ev.cs + (world ? world.confidence : 0) + (regime2?.level.confidence ?? 0);
    N.conf = clamp(N.conf + (Cstar - N.conf) * (1 - Math.exp(-1.4 * dt)), 0, 100);
    N.yield = Math.max(
      0,
      rate2 + Math.max(0, (65 - N.conf) / 6) + // Bounded: a premium that grows with debt without limit sends debt to infinity within a century.
      clamp((N.debt - 90) / 20, 0, 15) + premAdj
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
    const update2 = 1 - Math.exp(-dt / 3);
    N.trendGrowth = previousState[0] + update2 * (N.growth - previousState[0]);
    N.trendPrices = previousState[1] + update2 * (N.infl - previousState[1]);
    N.trendJobs = previousState[2] + update2 * (N.unemp - previousState[2]);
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
          fx: fx2 / dt,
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
    mergeFx,
    step: step$1
  }, Symbol.toStringTag, { value: "Module" }));
  function transfer(map, known2, changes, accept = () => true) {
    if (!Array.isArray(changes) || changes.some(
      (c) => !c || !known2.has(c.key) || typeof c.to !== "string" || c.to && !accept(c.to)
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
  function assign(subjects, independent2, key2, id2) {
    if (!id2) {
      delete subjects[key2];
      return;
    }
    transfer(subjects, /* @__PURE__ */ new Set([key2]), [{ key: key2, to: id2 }]);
    delete independent2[key2];
  }
  function release(country2, keys, subjects, independent2, free) {
    const { id: id2, name, color: color2, kind } = country2;
    free.push({ id: id2, name, color: color2, kind });
    for (const key2 of keys) {
      delete subjects[key2];
      independent2[key2] = id2;
    }
  }
  function restore$3(country2, keys, subjects, independent2, parliament) {
    for (const key2 of keys) assign(subjects, independent2, key2, country2.id);
    const { id: id2, name, color: color2, kind } = country2;
    return { id: id2, name, color: color2, kind, parliament };
  }
  function excluded(subject, independent2) {
    return independent2 || !!(subject && !subject.homeVote);
  }
  function recognize(rows2, country2, id2) {
    if (rows2.some((r) => r.name === country2.name)) return;
    rows2.push({
      id: id2(),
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
    restore: restore$3,
    transfer
  }, Symbol.toStringTag, { value: "Module" }));
  function setGovernment(parties2, coalitions2, leader2) {
    parties2.forEach((p) => p.isRuling = p === leader2);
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
          (id2) => ui.allies[id2] && String(id2) !== String(p.id) && active2(id2)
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
      const n2 = largestRemainder(
        list2.map((x) => Math.max(1, support2(x.id))),
        total2
      );
      list2.forEach((x, i) => {
        x[key2] = n2[i];
        (x.factions || []).forEach((f2) => {
          f2[key2] = 0;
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
        const n2 = i === allyList.length - 1 ? allyTotal - given : Math.round(allyTotal * w[i] / sw);
        a[key2] = n2;
        given += n2;
      });
      (p.factions || []).forEach((f2) => {
        f2[key2] = 0;
      });
    });
  }
  function frontShares(base2, { partyId, allies = [] }) {
    const total2 = Object.values(base2).reduce((a, b) => a + b, 0) || 1;
    const weights = allies.map((id2) => Math.max(total2 / 100, base2[id2] || 0));
    const all = weights.reduce((a, b) => a + b, 0);
    const out = { [partyId]: all ? total2 * 0.85 : total2 };
    allies.forEach((id2, i) => {
      out[id2] = total2 * 0.15 * weights[i] / all;
    });
    return out;
  }
  function acclamation(x, random2) {
    const turnout = 99 + random2() * 0.9;
    const yes = 97 + random2() * 2.9;
    const actual = Math.min(turnout, 45 + 0.35 * x.approval + 0.2 * x.cohesion + (random2() - 0.5) * 4);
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
  const isRow$3 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const rows$2 = (v) => Array.isArray(v) ? v.filter(isRow$3) : [];
  const okSeats = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 || typeof v === "string" && /^\d+$/.test(v);
  function schemaOf(state) {
    const n2 = isRow$3(state) && isRow$3(state.meta) ? state.meta.schema : void 0;
    return typeof n2 === "number" && Number.isInteger(n2) && n2 > 0 ? n2 : 0;
  }
  const STEPS = [
    // 0 → 1: 봉투 정리 — 예전 앱 식별자(DATANET)와 예전 의회 칸 이름(data)
    (s) => {
      s.meta = { ...isRow$3(s.meta) ? s.meta : {}, app: APP_ID };
      if (!s.parliament && isRow$3(s.data)) s.parliament = s.data;
    }
  ];
  function fatalIssues(state) {
    if (!isRow$3(state)) return [{ code: "notObject", path: "" }];
    const p = state.parliament || state.data;
    if (!isRow$3(p)) return [{ code: "noParliament", path: "parliament" }];
    return ["parties", "ideologies", "coalitions"].filter((k) => !Array.isArray(p[k])).map((k) => ({ code: "noList", path: "parliament." + k }));
  }
  function liveIssues(p) {
    const out = [];
    for (const k of ["parties", "ideologies", "coalitions"]) {
      const v = p[k];
      if (!Array.isArray(v)) out.push({ code: "noList", path: k });
      else if (!v.every(isRow$3)) out.push({ code: "badEntry", path: k });
    }
    return out;
  }
  function inspectSave(state) {
    const out = fatalIssues(state);
    if (out.length) return out;
    const s = state;
    const p = s.parliament || s.data;
    const leg = isRow$3(s.legislation) ? s.legislation : {};
    const cfg = isRow$3(s.config) ? s.config : {};
    const ids2 = (list2, kind) => {
      const seen2 = /* @__PURE__ */ new Set();
      for (const r of rows$2(list2)) {
        if (r.id == null) continue;
        const id2 = String(r.id);
        if (seen2.has(id2)) out.push({ code: "duplicateId", path: `${kind}:${id2}` });
        seen2.add(id2);
      }
      return seen2;
    };
    const parties2 = ids2(p.parties, "party");
    const ideologies = ids2(p.ideologies, "ideology");
    for (const i of rows$2(p.ideologies)) for (const sub of rows$2(i.subs)) ideologies.add(String(sub.id));
    ids2(p.coalitions, "coalition");
    const independents = ids2(p.independents, "member");
    const bills = ids2(leg.bills, "bill");
    for (const a of rows$2(p.parties)) {
      if (a.ideologyId != null && a.ideologyId !== "" && String(a.ideologyId) !== "9999" && !ideologies.has(String(a.ideologyId)))
        out.push({ code: "danglingRef", path: `party:${a.id}.ideologyId` });
      for (const k of SEATS)
        if (a[k] !== void 0 && !okSeats(a[k])) out.push({ code: "badNumber", path: `party:${a.id}.${k}` });
    }
    const known2 = (m) => parties2.has(String(m).split("__")[0]) || independents.has(String(m));
    for (const c of rows$2(p.coalitions))
      for (const k of ["members", "externalSupporters"])
        if (Array.isArray(c[k])) {
          for (const m of c[k])
            if (!known2(m)) out.push({ code: "danglingRef", path: `coalition:${c.id}.${k}:${String(m)}` });
        }
    const lists = isRow$3(p.listMembers) ? p.listMembers : {};
    for (const c of CHAMBERS$1)
      for (const key2 of Object.keys(isRow$3(lists[c]) ? lists[c] : {}))
        if (!parties2.has(key2)) out.push({ code: "danglingRef", path: `listMembers.${c}.${key2}` });
    for (const b of rows$2(leg.bills))
      if (b.parentBillId != null && !bills.has(String(b.parentBillId)))
        out.push({ code: "danglingRef", path: `bill:${b.id}.parentBillId` });
    for (const post of [cfg.president, cfg.pm, ...rows$2(cfg.deputyPms), ...rows$2(cfg.cabinetMembers)])
      if (isRow$3(post) && post.partyId != null && post.partyId !== "" && !known2(post.partyId) && String(post.partyId) !== "9999")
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
    const lists = [p.parties, p.ideologies, p.coalitions, p.independents, isRow$3(s.legislation) ? s.legislation.bills : void 0];
    if (lists.some((l) => Array.isArray(l) && !l.every(isRow$3))) return true;
    const seated = (r) => SEATS.some((k) => r[k] !== void 0 && !okSeats(r[k]));
    if (rows$2(p.parties).some((a) => seated(a) || rows$2(a.factions).some(seated))) return true;
    let bad = false;
    walkNumbers(s, "", () => bad = true);
    return bad;
  }
  function repair(state, notes2) {
    const s = structuredClone(state);
    const p = s.parliament || s.data;
    const clean = (owner, key2, path2) => {
      const list2 = owner[key2];
      if (!Array.isArray(list2) || list2.every(isRow$3)) return;
      notes2.push({ code: "removedEmpty", path: path2 });
      owner[key2] = list2.filter(isRow$3);
    };
    for (const k of ["parties", "ideologies", "coalitions", "independents"]) clean(p, k, "parliament." + k);
    if (isRow$3(s.legislation)) clean(s.legislation, "bills", "legislation.bills");
    for (const a of rows$2(p.parties))
      for (const r of [a, ...rows$2(a.factions)])
        for (const k of SEATS)
          if (r[k] !== void 0 && !okSeats(r[k])) {
            notes2.push({ code: "fixedSeats", path: `party:${a.id}.${k}` });
            r[k] = 0;
          }
    const finite2 = (v, path2) => {
      if (!v || typeof v !== "object") return;
      for (const k in v) {
        const x = v[k];
        const at2 = path2 ? path2 + "." + k : k;
        if (typeof x === "number" && !Number.isFinite(x)) {
          v[k] = null;
          notes2.push({ code: "notFinite", path: at2 });
        } else finite2(x, at2);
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
  const backupDue = (last, now2, force2 = false) => force2 || last === void 0 || now2 - last >= BACKUP_GAP_MS;
  const otherSchema = (json) => !new RegExp(`"schema":${SAVE_SCHEMA}[,}]`).test(json.slice(0, 400));
  const sequenceOf = (id2) => Number(id2.match(/-(\d+)$/)?.[1] ?? 0);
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
    capture(owner, previous, keep, force2 = false) {
      if (!previous || typeof indexedDB === "undefined") return Promise.resolve(false);
      const upgrade = otherSchema(previous);
      const now2 = Date.now();
      if (!upgrade && (keep <= 0 || !backupDue(taken.get(owner), now2, force2))) return Promise.resolve(false);
      const before = taken.get(owner);
      taken.set(owner, now2);
      const job = queue.then(async () => {
        try {
          const have = await rowsOf(owner);
          const kind = upgrade && !have.some((r) => r.kind === "upgrade") ? "upgrade" : "auto";
          if (kind === "auto" && keep <= 0) return false;
          let text2 = previous;
          let packed = false;
          const z2 = zip();
          if (z2 && typeof CompressionStream === "function") {
            text2 = await z2.zipText(previous);
            packed = true;
          }
          const id2 = `${owner}|${now2}-${sequence++}`;
          await run("readwrite", (s) => s.put({ id: id2, owner, at: now2, kind, packed, text: text2 }));
          for (const old2 of pruneList([...have, { id: id2, at: now2, kind }], keep)) await run("readwrite", (s) => s.delete(old2));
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
      return (await rowsOf(owner)).map(({ id: id2, at: at2, kind }) => ({ id: id2, at: at2, kind })).sort(newestFirst);
    },
    async read(id2) {
      await queue;
      const row2 = await run("readonly", (s) => s.get(id2));
      if (!row2) return null;
      return row2.packed ? zip()?.unzipText(row2.text) ?? null : row2.text;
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
  const isRow$2 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const CHAMBERS = ["house", "senate", "third"];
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
      const [, name, tail2] = /^([a-z-]+)(?:@(\d+))?$/.exec(value.format) ?? [];
      const known2 = name && Object.hasOwn(FORMATS, name) ? FORMATS[name] : void 0;
      if (known2) {
        const version = Number(tail2 ?? value.version ?? 1) || 1;
        return { kind: known2.kind, version, newer: version > known2.latest };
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
    let at2 = 0;
    for (; ; ) {
      token.lastIndex = at2;
      const m = token.exec(text2);
      space.lastIndex = at2;
      space.exec(text2);
      const start2 = space.lastIndex;
      if (!m) {
        if (want === "end" && start2 === text2.length) return null;
        at2 = start2;
        break;
      }
      const [mark, string] = [m[1], m[2]];
      const top2 = stack[stack.length - 1];
      const isValue = want === "value" || want === "first";
      if ((mark === "{" || mark === "[") && isValue) {
        stack.push(mark);
        want = mark === "{" ? "open" : "first";
      } else if (mark === "}" && top2 === "{" && (want === "open" || want === "next") || mark === "]" && top2 === "[" && (want === "first" || want === "next")) {
        stack.pop();
        want = stack.length ? "next" : "end";
      } else if (mark === "," && want === "next") want = top2 === "{" ? "key" : "value";
      else if (mark === ":" && want === "colon") want = "value";
      else if (string && (want === "key" || want === "open")) want = "colon";
      else if (!mark && isValue) want = stack.length ? "next" : "end";
      else {
        at2 = start2;
        break;
      }
      at2 = token.lastIndex;
    }
    const before = text2.slice(0, at2).split("\n");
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
  const messageKey = (code2) => (LATER.has(code2) ? "compat." : "maker.content.") + code2;
  const MAX_DEPTH = 200;
  function tooDeep(value, max = MAX_DEPTH) {
    let level2 = [value];
    for (let depth2 = 0; level2.length; depth2++) {
      if (depth2 > max) return true;
      const next = [];
      for (const v of level2) if (v && typeof v === "object") for (const k in v) {
        const x = v[k];
        if (x && typeof x === "object") next.push(x);
      }
      level2 = next;
    }
    return false;
  }
  function readContent(text2, expected2) {
    const no = (code2, values2 = {}) => ({ ok: false, code: code2, values: values2 });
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
    const found2 = identify(value);
    if (!found2) return no("unknown");
    if (tooDeep(value)) return no("tooDeep", { max: MAX_DEPTH });
    if (!expected2.includes(found2.kind)) return no("wrongKind", { kind: found2.kind });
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
    if (!isRow$2(value)) return [{ path: "", code: "unknown", level: "error" }];
    const list2 = (owner, spec, base2) => {
      const strings = spec.endsWith("*");
      const key2 = strings ? spec.slice(0, -1) : spec;
      const v = owner[key2];
      const path2 = base2 ? `${base2}.${key2}` : key2;
      if (v == null) return;
      if (!Array.isArray(v)) {
        out.push({ path: path2, code: "notList", level: "error" });
        return;
      }
      v.forEach((item, i) => {
        if (strings ? typeof item !== "string" : !isRow$2(item)) out.push({ path: `${path2}.${i}`, code: "badItem", level: "error" });
        else if (isRow$2(item)) for (const inner2 of INNER[key2] ?? []) list2(item, inner2, `${path2}.${i}`);
      });
    };
    for (const key2 of LISTS[kind] ?? []) list2(value, key2, "");
    if (value.variables != null && !isRow$2(value.variables)) out.push({ path: "variables", code: "notObject", level: "error" });
    if (kind === "challenge" && value.start != null && !isRow$2(value.start)) out.push({ path: "start", code: "notObject", level: "error" });
    return out;
  }
  function dateShape(text2) {
    const m = /^-?\d{1,5}(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/.exec(text2.trim());
    if (!m) return "bad";
    const month2 = Number(m[1] ?? 1);
    const day2 = Number(m[2] ?? 1);
    return day2 >= 1 && day2 <= ([31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month2 - 1] ?? 0) ? "ok" : "odd";
  }
  function inspectChallenge(value) {
    const out = structureIssues("challenge", value);
    if (out.length || !isRow$2(value)) return out;
    const d = value;
    const text2 = (v) => typeof v === "string" && v.trim() !== "";
    if (!text2(d.title)) out.push({ path: "title", code: "noTitle", level: "warning" });
    const start2 = isRow$2(d.start) ? d.start : {};
    if (start2.kind === "save") {
      if (!isRow$2(start2.state)) out.push({ path: "start", code: "noStartSave", level: "error" });
      else if (fatalIssues(start2.state).length) out.push({ path: "start", code: "saveBroken", level: "error", values: { path: fatalIssues(start2.state)[0].path } });
    } else if (!text2(start2.preset)) out.push({ path: "start", code: "noStart", level: "error" });
    const deadline = d.deadline == null ? "" : String(d.deadline);
    const date = deadline.trim() ? dateShape(deadline) : "ok";
    if (date !== "ok") out.push({ path: "deadline", code: date === "bad" ? "badDate" : "oddDate", level: date === "bad" ? "error" : "warning", values: { value: deadline } });
    if (d.surviveToDeadline && !deadline.trim()) out.push({ path: "deadline", code: "noDeadline", level: "error" });
    const goals2 = rows$1(d.goals);
    if (!goals2.length) out.push({ path: "goals", code: "noGoals", level: "warning" });
    for (const key2 of ["goals", "failures"]) {
      const first = /* @__PURE__ */ new Map();
      rows$1(d[key2]).forEach((g2, i) => {
        const id2 = String(g2.id ?? "");
        if (id2 && first.has(id2)) out.push({ path: `${key2}.${i}`, code: "duplicateId", level: "error", values: { id: id2, n: (first.get(id2) ?? 0) + 1 } });
        else if (id2) first.set(id2, i);
        if (g2.condition == null) out.push({ path: `${key2}.${i}`, code: "badCondition", level: "error" });
        else if (isRow$2(g2.condition) && !Object.keys(g2.condition).length) out.push({ path: `${key2}.${i}`, code: "emptyCondition", level: "warning" });
      });
    }
    return out;
  }
  function inspectMap(value) {
    if (!isRow$2(value) || !isRow$2(value.district)) return [{ path: "district", code: "noDistrict", level: "error" }];
    const out = [];
    const d = value.district;
    const keys = /* @__PURE__ */ new Set();
    if (d.mapMode === "svg" || isRow$2(d.svgMap)) {
      const map = isRow$2(d.svgMap) ? d.svgMap : {};
      if (!Array.isArray(map.shapes) || !map.shapes.length) return [{ path: "district.svgMap.shapes", code: "noShapes", level: "error" }];
      const first = /* @__PURE__ */ new Map();
      map.shapes.forEach((s, i) => {
        const path2 = `district.svgMap.shapes.${i}`;
        const key2 = isRow$2(s) && (typeof s.key === "string" || typeof s.key === "number") ? String(s.key) : "";
        if (!isRow$2(s) || !key2.trim()) out.push({ path: path2, code: "noKey", level: "error", values: { n: i + 1 } });
        else if (first.has(key2)) out.push({ path: path2, code: "duplicateKey", level: "error", values: { id: key2, n: (first.get(key2) ?? 0) + 1, m: i + 1 } });
        else if (s.attrs != null && !isRow$2(s.attrs)) out.push({ path: `${path2}.attrs`, code: "badShape", level: "error", values: { id: key2 } });
        else {
          const why = shapeProblem(s);
          if (why) out.push({ path: `${path2}.attrs`, code: why, level: "warning", values: { id: key2 } });
        }
        first.set(key2, first.get(key2) ?? i);
        keys.add(key2);
      });
      if (map.viewBox != null) {
        const box2 = String(map.viewBox).trim().split(/[\s,]+/).map(Number);
        if (box2.length !== 4 || !box2.every(Number.isFinite) || box2[2] <= 0 || box2[3] <= 0) out.push({ path: "district.svgMap.viewBox", code: "badViewBox", level: "error" });
      }
    } else {
      const grid = isRow$2(d.grid) ? d.grid : {};
      for (const c of CHAMBERS) for (const k of Object.keys(isRow$2(grid[c]) ? grid[c] : {})) keys.add(k);
      if (!keys.size) return [{ path: "district.grid", code: "noShapes", level: "error" }];
    }
    for (const [key2, seats2] of Object.entries(isRow$2(d.seatCounts) ? d.seatCounts : {}))
      for (const c of CHAMBERS) {
        const n2 = isRow$2(seats2) ? seats2[c] : void 0;
        if (n2 != null && !(typeof n2 === "number" && Number.isInteger(n2) && n2 >= 0)) out.push({ path: `district.seatCounts.${key2}.${c}`, code: "badSeats", level: "error", values: { id: key2 } });
      }
    const people = isRow$2(d.population) ? d.population : {};
    for (const c of CHAMBERS)
      for (const [key2, n2] of Object.entries(isRow$2(people[c]) ? people[c] : {}))
        if (n2 != null && n2 !== "" && !(Number.isFinite(Number(n2)) && Number(n2) >= 0)) out.push({ path: `district.population.${c}.${key2}`, code: "badPopulation", level: "warning", values: { id: key2 } });
    const regions = isRow$2(value.regions) ? value.regions : {};
    for (const c of CHAMBERS) {
      const known2 = new Set(rows$1(isRow$2(regions.regions) ? regions.regions[c] : []).map((r) => String(r.id)));
      const map = isRow$2(regions.districtRegionMap) ? regions.districtRegionMap[c] : {};
      for (const [key2, id2] of Object.entries(isRow$2(map) ? map : {}))
        if (id2 != null && id2 !== "" && !known2.has(String(id2))) out.push({ path: `regions.districtRegionMap.${c}.${key2}`, code: "missingRegion", level: "warning", values: { id: key2, region: String(id2) } });
    }
    return out;
  }
  const rows$1 = (v) => Array.isArray(v) ? v.filter(isRow$2) : [];
  function unknownFields(from, known2) {
    if (!isRow$2(from)) return {};
    return Object.fromEntries(Object.entries(from).filter(([k]) => !known2.includes(k) && k !== "__proto__"));
  }
  const DISTRICT = ["mapMode", "view", "grid", "names", "abbr", "population", "order", "seatCounts", "svgMap", "svgSplit", "svgMaps"];
  const SVG = ["viewBox", "strokeColor", "abbrStrokeColor", "strokeMode", "strokeRel", "abbrStrokeMode", "abbrStrokeRel", "shapes"];
  function keepMapExtras(opened, next) {
    if (!isRow$2(opened)) return next;
    const was = isRow$2(opened.district) ? opened.district : {};
    const now2 = isRow$2(next.district) ? next.district : {};
    const oldSvg = isRow$2(was.svgMap) ? was.svgMap : {};
    const svg = isRow$2(now2.svgMap) ? now2.svgMap : {};
    const extras = new Map(rows$1(oldSvg.shapes).map((s) => [String(s.key), unknownFields(s, ["key", "tag", "attrs"])]));
    return {
      ...unknownFields(opened, ["format", "version", "meta", "district", "regions", "worldMap", "economicRegions"]),
      ...next,
      meta: { ...unknownFields(opened.meta, []), ...isRow$2(next.meta) ? next.meta : {} },
      district: {
        ...unknownFields(was, DISTRICT),
        ...now2,
        svgMap: {
          ...unknownFields(oldSvg, SVG),
          ...svg,
          shapes: rows$1(svg.shapes).map((s) => ({ ...extras.get(String(s.key)), ...s }))
        }
      },
      regions: { ...unknownFields(opened.regions, ["regions", "districtRegionMap"]), ...isRow$2(next.regions) ? next.regions : {} }
    };
  }
  const toJsxAttr = (text2) => String(text2 ?? "").replace(/&(?=(?:amp|lt|gt|quot);)/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/`/g, "\\`");
  const fromJsxAttr = (text2) => text2.replace(/\\`/g, "`").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const SHAPE_TAGS = ["path", "polygon", "polyline", "rect", "circle", "ellipse"];
  const SHAPE_ATTRS = /* @__PURE__ */ new Set(["d", "points", "cx", "cy", "r", "x", "y", "width", "height", "rx", "ry", "transform", "fill-rule"]);
  const shapeTag = (tag) => String(tag ?? "path").replace(/^[\w-]+:/, "").toLowerCase();
  function drawable(shape2) {
    const tag = shapeTag(shape2.tag);
    if (!SHAPE_TAGS.includes(tag)) return { tag: "path", attrs: {} };
    const attrs = {};
    for (const [k, v] of Object.entries(isRow$2(shape2.attrs) ? shape2.attrs : {}))
      if (SHAPE_ATTRS.has(k) && (typeof v === "string" || typeof v === "number")) attrs[k] = String(v);
    return { tag, attrs };
  }
  const ARITY = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0 };
  const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g;
  function shapeProblem(shape2) {
    const a = isRow$2(shape2.attrs) ? shape2.attrs : {};
    const n2 = (k) => a[k] == null || a[k] === "" ? 0 : Number(a[k]);
    const size2 = (...keys) => keys.some((k) => !Number.isFinite(n2(k)) || n2(k) < 0) ? "oddShape" : keys.some((k) => n2(k) === 0) ? "flatShape" : null;
    switch (shapeTag(shape2.tag)) {
      case "rect":
        return Number.isFinite(n2("x")) && Number.isFinite(n2("y")) ? size2("width", "height") : "oddShape";
      case "circle":
        return Number.isFinite(n2("cx")) && Number.isFinite(n2("cy")) ? size2("r") : "oddShape";
      case "ellipse":
        return Number.isFinite(n2("cx")) && Number.isFinite(n2("cy")) ? size2("rx", "ry") : "oddShape";
      case "polygon":
      case "polyline": {
        const text2 = String(a.points ?? "");
        const p = (text2.match(NUMBER) ?? []).map(Number);
        if (p.length % 2 || text2.replace(NUMBER, "").trim().replace(/[\s,]/g, "") || !p.every(Number.isFinite)) return "oddShape";
        return new Set(Array.from({ length: p.length / 2 }, (_, i) => `${p[i * 2]},${p[i * 2 + 1]}`)).size < 3 ? "flatShape" : null;
      }
      case "path": {
        const d = String(a.d ?? "").trim();
        if (!d) return "flatShape";
        if (!/^[Mm]/.test(d) || /[^MmLlHhVvCcSsQqTtAaZz\d\s,.eE+-]/.test(d)) return "oddShape";
        let points2 = 0;
        for (const [, letter, rest] of d.matchAll(/([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)/g)) {
          const key2 = letter.toUpperCase();
          const need2 = ARITY[key2];
          const nums = rest.match(NUMBER) ?? [];
          if (nums.some((x) => !Number.isFinite(Number(x)))) return "oddShape";
          if (key2 === "A" ? !nums.length : need2 ? !nums.length || nums.length % need2 : nums.length) return "oddShape";
          points2 += key2 === "A" ? 2 : need2 ? nums.length / need2 : 0;
        }
        return points2 < 3 ? "flatShape" : null;
      }
      default:
        return null;
    }
  }
  const contentFormat = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    MAX_DEPTH,
    SHAPE_TAGS,
    dateShape,
    drawable,
    fromJsxAttr,
    identify,
    inspectChallenge,
    inspectMap,
    jsonErrorAt,
    keepMapExtras,
    messageKey,
    readContent,
    shapeProblem,
    shapeTag,
    structureIssues,
    toJsxAttr,
    tooDeep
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
  const neutral$1 = {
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
  const traits = Object.keys(neutral$1);
  const trait = (c, key2) => c.profile[key2] ?? neutral$1[key2];
  function profile$1(input = {}) {
    const out = { gdp: 25 };
    const size2 = Number(input?.gdp);
    if (input?.gdp != null && Number.isFinite(size2)) out.gdp = clamp(size2, ...limits.gdp);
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
  const stateVector = (c) => scales.map(([key2, scale2, read2]) => ({ key: key2, value: read2(c) / scale2 }));
  function similarity(a, b) {
    const x = stateVector(a), y = stateVector(b);
    const gap2 = x.reduce((n2, v, i) => n2 + (v.value - y[i].value) ** 2, 0) / x.length;
    return 100 * Math.exp(-gap2 / 2);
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
  function country$1(id2, input = {}) {
    const row2 = (v, max) => Object.fromEntries(
      Object.entries(v && typeof v === "object" ? v : {}).filter(([, n2]) => Number.isFinite(n2)).map(([k, n2]) => [k, clamp(Number(n2), 0, max)])
    );
    const p = profile$1(input.profile);
    const steps2 = ["executive", "legislature", "super", "referendum", "head"];
    return {
      id: String(id2),
      bloc: typeof input.bloc === "string" ? input.bloc : "",
      profile: p,
      neighbors: Array.isArray(input.neighbors) ? [...new Set(input.neighbors.map(String))].filter((n2) => n2 !== String(id2)) : [],
      ratify: Array.isArray(input.ratify) && input.ratify.length ? input.ratify.filter((s) => steps2.includes(s)) : null,
      capacity: row2(input.capacity, 20),
      reserve: row2(input.reserve, 24),
      tariff: Number.isFinite(input.tariff) ? clamp(input.tariff, 0, 200) : 5,
      auto: input.auto !== false,
      rest: {
        approval: clamp(Number(input.rest?.approval ?? p.approval ?? neutral$1.approval) || 0),
        stability: clamp(Number(input.rest?.stability ?? p.stability ?? neutral$1.stability) || 0)
      },
      estimated: Array.isArray(input.estimated) ? input.estimated.filter((k) => k in neutral$1) : []
    };
  }
  function draw$1(w) {
    let t = w.seed + Math.imul(++w.draws, 1831565813) | 0;
    t = Math.imul(t ^ t >>> 15, 1 | t);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  const nextId = (w, prefix) => prefix + (++w.serial).toString(36);
  const logistic$2 = (z2) => 1 / (1 + Math.exp(-z2));
  function emit(w, event, out) {
    const e = { month: w.month, ...event };
    w.log.unshift(e);
    if (w.log.length > 460) {
      let own2 = 0, other = 0;
      w.log = w.log.filter((x) => x.actor === w.home || x.target === w.home ? ++own2 <= 280 : ++other <= 120);
    }
    out?.push(e);
    if (e.impact) applyImpact(w, event.bearer ?? event.actor, e.impact);
    return e;
  }
  function applyImpact(w, id2, impact) {
    const p = w.countries[id2]?.profile;
    if (!p || id2 === w.home) return;
    p.approval = clamp((p.approval ?? neutral$1.approval) + (impact.approval ?? 0));
    p.stability = clamp((p.stability ?? neutral$1.stability) + 0.3 * ((impact.army ?? 0) + (impact.civic ?? 0) + (impact.business ?? 0)));
  }
  const key = (a, b) => a + ">" + b;
  const relationKeys = (w, id2) => Object.keys(w.relations).filter((k) => {
    const [a, b] = k.split(">");
    return a === id2 || b === id2;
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
  const lordOf = (w, id2) => w.dependencies.find((d) => d.subject === id2)?.lord ?? "";
  const linkOf = (w, id2) => w.dependencies.find((d) => d.subject === id2);
  const autonomy = (d) => rightIds.reduce((n2, k) => n2 + d.rights[k], 0) / rightIds.length;
  const right = (w, id2, k) => linkOf(w, id2)?.rights[k] ?? 100;
  function linkError(w, lord, subject) {
    if (!w.countries[lord] || !w.countries[subject]) return "country";
    if (lord === subject) return "self";
    if (lordOf(w, subject)) return "taken";
    for (let at2 = lord, n2 = 0; at2; at2 = lordOf(w, at2)) {
      if (at2 === subject || ++n2 > w.dependencies.length + 1) return "cycle";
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
    const size2 = subject.profile.gdp / (lord.profile.gdp + subject.profile.gdp);
    return [
      { key: "autonomy", value: (60 - free) * 0.35 },
      { key: "identity", value: (60 - closeness(lord, subject)) * 0.22 },
      { key: "size", value: size2 * 45 },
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
    return logistic$2(-1.2 + (trait(lord, "democracy") - 50) / 30 + r.affinity / 60 + (d.independence - 60) / 25 - (trait(lord, "military") - 50) / 60 - (d.demand === "independence" ? 0.9 : 0));
  }
  function answer$1(w, d, how, out) {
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
    const one = (p, q) => logistic$2(-4 + closeness(w.countries[p], w.countries[q]) / 28 + (relation(w, p, q).trust - 50) / 18 + relation(w, p, q).affinity / 45 - (linkOf(w, p)?.independence ?? 40) / 30);
    return { p: Math.min(one(a, b), one(b, a)), similar: closeness(x, y) };
  }
  function advanceDependencies(w, out) {
    for (const d of [...w.dependencies]) {
      if (!w.dependencies.includes(d)) continue;
      const goal = clamp(25 + pressure(w, d).reduce((n2, p) => n2 + p.value, 0));
      d.independence += (goal - d.independence) * 0.05;
      d.loyal += (clamp(80 - goal * 0.8) - d.loyal) * 0.05;
      const subject = w.countries[d.subject].profile;
      subject.stability = clamp((subject.stability ?? 55) - Math.max(0, d.independence - 60) * 0.01);
      if (d.demand && d.lord !== w.home) {
        if (draw$1(w) < 0.4) answer$1(w, d, draw$1(w) < concede(w, d) ? "grant" : draw$1(w) < 0.5 ? "negotiate" : "refuse", out);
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
    const list2 = [...new Set(senders)].filter((id2) => id2 !== target2 && w.countries[id2] && linkOf(w, id2)?.lord !== target2);
    const rows2 = measures2.filter((m) => m.type !== "embargo" || w.goods.some((g2) => g2.id === m.good)).map((m) => ({ ...m, level: clamp(m.level, 1, 100) }));
    if (!list2.length || !w.countries[target2] || !rows2.length) return null;
    const s = { id: nextId(w, "s"), target: target2, senders: list2, measures: rows2, since: w.month, until: null, reason: "", org: "", ...input };
    w.sanctions.push(s);
    const weight2 = Math.max(...rows2.map((m) => m.level)) / 100;
    for (const id2 of list2) {
      shift(w, target2, id2, { trust: -10 * weight2 - 3, affinity: -14 * weight2 - 3, tension: 12 * weight2 + 2 });
      if (rows2.some((m) => m.type === "diplomatic")) touch(w, id2, target2).embassy = false;
      note(w, id2, target2, "sanction");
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
    s.senders = s.senders.filter((id2) => !gone.includes(id2));
    if (!s.senders.length) w.sanctions = w.sanctions.filter((x) => x !== s);
    for (const id2 of gone) {
      shift(w, s.target, id2, { trust: 4, affinity: 5, tension: -7 });
      note(w, id2, s.target, "sanction:lifted");
    }
    emit(w, { kind: "sanction", how: "lifted", actor: gone[0], target: s.target, ref: s.id, impact: { business: 1 } }, out);
    return true;
  }
  function barrier(w, seller, buyer, good2, index2) {
    const out = { log: 0, tariff: 0, ban: 0 };
    for (const [sender, target2] of [[seller, buyer], [buyer, seller]]) {
      let level2 = 0, partial = 0;
      const many = index2[sender + ">" + target2] ?? [];
      let multilateral = false;
      for (const s of many) {
        multilateral ||= s.senders.length > 2 || !!s.org;
        for (const m of s.measures) {
          const selling = sender === seller;
          if (broad.includes(m.type) && !(m.type === "import" && selling) && !(m.type === "export" && !selling)) {
            if (m.type !== "embargo") level2 = Math.max(level2, m.level / 100);
            else if (m.good === good2.id) out.ban = Math.max(out.ban, m.level / 100);
          }
          if (m.type === "arms" && good2.id === "arms") out.ban = Math.max(out.ban, m.level / 100);
          if (m.type === "tech" && selling && good2.source === "tech") out.ban = Math.max(out.ban, m.level / 100);
          if (m.type === "tariff" && !selling) out.tariff += m.level;
          if (m.type === "finance" || m.type === "freeze") partial = Math.max(partial, m.level / 100);
        }
      }
      const k = multilateral ? "multilateral" : "unilateral";
      if (level2) out.log += tradeEffect.partial[k] + (tradeEffect.complete[k] - tradeEffect.partial[k]) * level2 * level2;
      else if (partial) out.log += tradeEffect.partial[k] * (0.5 + partial);
    }
    return out;
  }
  function sanctionIndex(w) {
    const index2 = {};
    for (const s of w.sanctions) for (const id2 of s.senders) (index2[id2 + ">" + s.target] ??= []).push(s);
    return index2;
  }
  const sanctionsOn = (w, id2) => w.sanctions.filter((s) => s.target === id2);
  function financePressure(w, id2) {
    let v = 0;
    for (const s of sanctionsOn(w, id2)) {
      const tie = s.senders.reduce((n2, x) => n2 + dependence(w, id2, x), 0);
      for (const m of s.measures) if (["finance", "freeze", "invest"].includes(m.type))
        v += tie / 100 * m.level / 100 * (m.type === "finance" ? 6 : m.type === "freeze" ? 4 : 3);
    }
    return clamp(v, 0, 12);
  }
  function politicalEffect(w, id2, hardship) {
    const rows2 = sanctionsOn(w, id2);
    if (!rows2.length) return { rally: 0, hardship: 0, net: 0 };
    const c = w.countries[id2];
    const age = w.month - Math.min(...rows2.map((s) => s.since));
    const senders = new Set(rows2.flatMap((s) => s.senders));
    const tie = clamp([...senders].reduce((n2, x) => n2 + dependence(w, id2, x), 0)) / 100;
    const threat = Math.max(...[...senders].map((x) => relation(w, id2, x).threat)) / 100;
    const claim = (trait(c, "approval") + trait(c, "stability")) / 200;
    const rally = 2.2 * claim * (1 - tie) * (0.4 + threat) * Math.exp(-age / 9);
    const cost = 0.22 * Math.max(0, hardship);
    return { rally, hardship: cost, net: rally - cost };
  }
  function estimate(w, senders, target2, measures2, months = 12) {
    const plain2 = simulate(w, [], months);
    const change = simulate(w, [{ id: "trial", target: target2, senders, measures: measures2, since: w.month, until: null, reason: "", org: "" }], months);
    return [target2, ...senders].map((id2) => {
      const a = plain2[id2], b = change[id2];
      const lost = [...id2 === target2 ? senders : [target2]].reduce((n2, x) => n2 + Math.max(0, (a.partners[x] ?? 0) - (b.partners[x] ?? 0)), 0);
      const found2 = Math.max(0, b.trade - (a.trade - lost));
      return {
        id: id2,
        output: 100 * (b.output / a.output - 1),
        prices: 100 * (b.prices / a.prices - 1),
        trade: 100 * (b.trade / Math.max(1e-9, a.trade) - 1),
        exports: 100 * (b.exports / Math.max(1e-9, a.exports) - 1),
        shortage: Object.keys(b.shortage).map((good2) => ({ good: good2, value: 100 * (b.shortage[good2] - a.shortage[good2]) })).filter((x) => x.value > 1).sort((x, y) => y.value - x.value).slice(0, 5),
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
      for (const id2 of [...s.senders]) if (automatic(id2) && w.month - s.since > 6) {
        const r = relation(w, id2, s.target);
        const wish = (r.affinity + 10) / 40 - (r.tension - 25) / 30 + dependence(w, id2, s.target) / 35 + hardship(id2) / 12 - (s.org ? 0.6 : 0);
        if (wish > 1.4) lift(w, s, id2, out);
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
  const total$2 = (row2) => Object.values(row2).reduce((n2, v) => n2 + v, 0);
  function cleanInputs(goods2, inputs) {
    const ids2 = new Set(goods2.map((g2) => g2.id));
    const out = {};
    for (const g2 of goods2) {
      const row2 = Object.fromEntries(Object.entries(inputs[g2.id] ?? {}).filter(([k, v]) => ids2.has(k) && Number.isFinite(v) && v > 0).map(([k, v]) => [k, Math.min(0.9, v)]));
      const all = total$2(row2);
      if (all > 0.9) for (const k of Object.keys(row2)) row2[k] *= 0.9 / all;
      if (Object.keys(row2).length) out[g2.id] = row2;
    }
    return out;
  }
  function requirements(goods2, inputs, demand, rounds = 60) {
    const all = {};
    let layer = Object.fromEntries(goods2.map((g2) => [g2.id, demand[g2.id] ?? 0]));
    for (let i = 0; i < rounds; i++) {
      const next = {};
      for (const g2 of goods2) {
        const q = layer[g2.id] ?? 0;
        all[g2.id] = (all[g2.id] ?? 0) + q;
        if (q) for (const [k, a] of Object.entries(inputs[g2.id] ?? {})) next[k] = (next[k] ?? 0) + a * q;
      }
      layer = next;
      if (total$2(layer) < 1e-10) break;
    }
    return all;
  }
  const lands = /* @__PURE__ */ new WeakMap();
  function geography(w, ids2, goods2) {
    const sign2 = ids2.map((id2) => {
      const c = w.countries[id2];
      return `${id2},${c.profile.x},${c.profile.y},${c.neighbors.join("+")}`;
    }).join(";") + "|" + goods2.map((g2) => g2.bulk + "," + g2.tradable).join(";");
    const cached = lands.get(w);
    if (cached?.sign === sign2) return cached.land;
    const n2 = ids2.length, land2 = new Float32Array(n2 * n2 * goods2.length);
    for (let b = 0; b < n2; b++) for (let s = 0; s < n2; s++) {
      if (b === s) continue;
      const x = w.countries[ids2[b]], y = w.countries[ids2[s]];
      const far3 = Math.log(distance(x, y) / 0.1), near = adjacent(x, y) ? gravity.contiguity : 0;
      for (let g2 = 0; g2 < goods2.length; g2++)
        land2[(g2 * n2 + b) * n2 + s] = Math.exp(gravity.distance * goods2[g2].bulk * far3 + near) * goods2[g2].tradable;
    }
    lands.set(w, { sign: sign2, land: land2 });
    return land2;
  }
  function links$1(w, ids2) {
    const n2 = ids2.length, at2 = new Map(ids2.map((id2, i) => [id2, i])), tie = new Float64Array(n2 * n2);
    const deal = new Float64Array(n2 * n2), money = new Uint8Array(n2 * n2);
    const pair = (parties2, v, currency) => {
      for (const a of parties2) for (const b of parties2) {
        const i = at2.get(a), j = at2.get(b);
        if (i == null || j == null || i === j) continue;
        deal[i * n2 + j] = Math.max(deal[i * n2 + j], v);
        if (currency) money[i * n2 + j] = 1;
      }
    };
    const depth2 = (cs) => cs.includes("free") || cs.includes("customs") || cs.includes("union") ? gravity.agreement : cs.includes("tariff") || cs.includes("invest") ? gravity.agreement / 2 : 0;
    for (const t of w.treaties) if (t.stage === "force") pair(t.parties, depth2(t.clauses), t.clauses.includes("currency"));
    for (const o of w.organizations) if (o.policies.length)
      pair(Object.keys(o.members).filter((id2) => o.members[id2].status === "full"), depth2(o.policies), o.policies.includes("currency"));
    for (let i = 0; i < n2; i++) for (let j = 0; j < n2; j++) if (i !== j)
      tie[i * n2 + j] = deal[i * n2 + j] + (money[i * n2 + j] ? gravity.currency : 0) + 0.15 * (trait(w.countries[ids2[i]], "infra") + trait(w.countries[ids2[j]], "infra") - 100) / 100;
    for (const d of w.dependencies) {
      const i = at2.get(d.lord), j = at2.get(d.subject);
      if (i != null && j != null) {
        tie[i * n2 + j] += gravity.colonial;
        tie[j * n2 + i] += gravity.colonial;
      }
    }
    for (const [k, r] of Object.entries(w.relations)) {
      const [a, b] = k.split(">"), i = at2.get(a), j = at2.get(b);
      if (i == null || j == null) continue;
      const v = 0.2 * (r.trust - 45) / 50 - (r.severed || !r.recognized ? 0.4 : 0) - (r.manual === "war" ? 2.5 : 0);
      tie[i * n2 + j] += v / 2;
      tie[j * n2 + i] += v / 2;
    }
    return tie;
  }
  function board(w, extra = []) {
    const ids2 = Object.keys(w.countries), goods2 = w.goods, n2 = ids2.length, m = goods2.length;
    const at2 = new Map(ids2.map((id2, i) => [id2, i])), gi = new Map(goods2.map((g2, i) => [g2.id, i]));
    const shares2 = goods2.reduce((v, g2) => v + Math.max(0, g2.final), 0) || 1;
    const make = () => new Float64Array(n2 * m);
    const b = {
      ids: ids2,
      goods: goods2,
      n: n2,
      m,
      gdp: Float64Array.from(ids2, (id2) => w.countries[id2].profile.gdp / 12),
      growth: new Float64Array(n2),
      cap: make(),
      stock: make(),
      price: make(),
      orders: make(),
      buy: make(),
      reserve: make(),
      made: make(),
      tariff: Float64Array.from(ids2, (id2) => w.countries[id2].tariff / 100),
      currency: Float64Array.from(ids2, (id2) => Math.sqrt(trait(w.countries[id2], "currency") / 100)),
      level: Float64Array.from(ids2, (id2) => w.market.level[id2] ?? 1),
      exchange: new Float64Array(n2),
      final: Float64Array.from(goods2, (g2) => Math.max(0, g2.final) / shares2),
      io: goods2.map((g2) => Object.entries(w.inputs[g2.id] ?? {}).flatMap(([k, a]) => gi.has(k) ? [[gi.get(k), a]] : [])),
      load: make().fill(1),
      ration: make().fill(1),
      demand: make(),
      land: geography(w, ids2, goods2),
      tie: links$1(w, ids2),
      limits: /* @__PURE__ */ new Map(),
      contracts: [],
      pair: new Float64Array(n2 * n2),
      flows: new Float64Array(n2 * n2 * m),
      reports: []
    };
    ids2.forEach((id2, i) => goods2.forEach((g2, k) => {
      const c = w.market.cells[id2]?.[g2.id], x = i * m + k;
      b.cap[x] = c?.cap ?? 0;
      b.stock[x] = c?.stock ?? 0;
      b.price[x] = c?.price ?? 1;
      b.orders[x] = c?.orders ?? 0;
      b.buy[x] = w.market.reports[id2]?.[g2.id]?.buy ?? 1;
      b.reserve[x] = w.countries[id2].reserve[g2.id] ?? 0;
    }));
    for (const [id2, s] of Object.entries(w.strain ?? {})) {
      const i = at2.get(id2);
      if (i == null) continue;
      goods2.forEach((g2, k) => {
        b.load[i * m + k] = s.load * (s.goods[g2.id] ?? 1);
        b.ration[i * m + k] = s.ration[g2.id] ?? 1;
        b.demand[i * m + k] = s.demand[g2.id] ?? 0;
      });
      const cut2 = Math.log(Math.max(0.01, s.shipping));
      if (cut2 < 0) {
        for (let j = 0; j < n2; j++) if (j !== i && !adjacent(w.countries[id2], w.countries[ids2[j]])) {
          b.tie[i * n2 + j] += cut2;
          b.tie[j * n2 + i] += cut2;
        }
      }
    }
    const index2 = sanctionIndex(extra.length ? { ...w, sanctions: [...w.sanctions, ...extra] } : w);
    for (const k of Object.keys(index2)) {
      const [p, q] = k.split(">"), i = at2.get(p), j = at2.get(q);
      if (i == null || j == null) continue;
      for (const [s, t] of [[i, j], [j, i]]) if (!b.limits.has(t * n2 + s))
        b.limits.set(t * n2 + s, goods2.map((g2) => barrier(w, ids2[s], ids2[t], g2, index2)));
    }
    const contract = (from, to, good2, share2) => {
      const f2 = at2.get(from), t = at2.get(to), g2 = gi.get(good2);
      if (f2 != null && t != null && g2 != null) b.contracts.push({ from: f2, to: t, good: g2, share: share2 / 100 });
    };
    for (const t of w.treaties) if (t.stage === "force" && t.supply) contract(t.supply.from, t.supply.to, t.supply.good, t.supply.share);
    for (const d of w.dependencies) if (d.supply) contract(d.subject, d.lord, d.supply.good, d.supply.share);
    return b;
  }
  function month$1(b, invest = 1) {
    const { n: n2, m, goods: goods2, io } = b;
    for (let i = 0; i < n2; i++) b.exchange[i] = b.currency[i] * b.level[i];
    const size2 = n2 * m, planned = new Float64Array(size2), need2 = new Float64Array(size2);
    const hold = new Float64Array(size2), want = new Float64Array(size2), left = new Float64Array(size2), offer2 = new Float64Array(size2);
    const imports = new Float64Array(size2), exports2 = new Float64Array(size2), own2 = new Float64Array(size2), paid = new Float64Array(size2);
    const asked = new Float64Array(size2);
    for (let x = 0; x < size2; x++) {
      const storable = goods2[x % m].storable;
      const gap2 = storable ? (b.orders[x] * 2.2 - b.stock[x]) / 4 : 0;
      planned[x] = clamp(b.orders[x] * 1.03 + gap2 + b.demand[x] * 1.5, 0, b.cap[x] * b.load[x]);
    }
    for (let i = 0; i < n2; i++) for (let g2 = 0; g2 < m; g2++) {
      const x = i * m + g2;
      need2[x] += b.ration[x] * b.final[g2] * b.gdp[i] * Math.pow(clamp(b.buy[x], 0.2, 8), -goods2[g2].elasticity);
      for (const [k, a] of io[g2]) need2[i * m + k] += planned[x] * a;
    }
    for (let x = 0; x < size2; x++) {
      hold[x] = goods2[x % m].storable ? b.reserve[x] * need2[x] : 0;
      want[x] = need2[x] + 0.2 * Math.max(0, hold[x] - b.stock[x]);
      offer2[x] = left[x] = Math.max(0, b.stock[x] - hold[x]);
    }
    b.flows.fill(0);
    b.pair.fill(0);
    const send = (s, t, g2, q) => {
      const from = s * m + g2, to = t * m + g2;
      left[from] -= q;
      want[to] -= q;
      const limit2 = b.limits.get(t * n2 + s)?.[g2];
      const p = b.price[from] * b.exchange[s];
      if (s === t) {
        own2[to] += q;
        paid[to] += q * b.price[from];
      } else {
        imports[to] += q;
        exports2[from] += q;
        paid[to] += q * p / b.exchange[t] * (1 + b.tariff[t] + (limit2?.tariff ?? 0) / 100);
        b.pair[t * n2 + s] += q;
        b.flows[(g2 * n2 + t) * n2 + s] += q;
      }
    };
    for (const c of b.contracts) {
      const limit2 = b.limits.get(c.to * n2 + c.from)?.[c.good];
      const q = Math.min(left[c.from * m + c.good], c.share * need2[c.to * m + c.good]) * (1 - (limit2?.ban ?? 0));
      if (q > 0) {
        send(c.from, c.to, c.good, q);
        asked[c.from * m + c.good] += q;
      }
    }
    const pull = new Float64Array(n2 * n2), base2 = new Float64Array(n2), ask = new Float64Array(n2);
    const reach2 = b.tie.map(Math.exp);
    const power2 = b.exchange.map((v) => Math.pow(v, -gravity.price / 2));
    const cut2 = n2 > 40 ? 4e-3 : 0;
    for (let g2 = 0; g2 < m; g2++) {
      const plain2 = b.tariff.map((v) => Math.pow(1 + v, gravity.price));
      for (let s = 0; s < n2; s++) base2[s] = b.cap[s * m + g2] * Math.pow(Math.max(0.05, b.price[s * m + g2] * b.exchange[s]), gravity.price / 2);
      for (let t = 0; t < n2; t++) {
        let best = 0;
        for (let s = 0; s < n2; s++) {
          let v = 0;
          if (left[s * m + g2] > 0) {
            if (s === t) v = b.cap[s * m + g2] * Math.pow(Math.max(0.05, b.price[s * m + g2]), gravity.price / 2) * Math.exp(gravity.home);
            else {
              const limit2 = b.limits.get(t * n2 + s)?.[g2];
              v = base2[s] * b.land[(g2 * n2 + t) * n2 + s] * reach2[t * n2 + s];
              v *= power2[t];
              if (!limit2) v *= plain2[t];
              else v *= Math.pow(1 + b.tariff[t] + limit2.tariff / 100, gravity.price) * Math.exp(limit2.log) * (1 - limit2.ban);
            }
          }
          pull[t * n2 + s] = v;
          if (v > best) best = v;
        }
        if (cut2) {
          for (let s = 0; s < n2; s++) if (pull[t * n2 + s] < best * cut2) pull[t * n2 + s] = 0;
        }
      }
      for (let round2 = 0; round2 < passes$1; round2++) {
        ask.fill(0);
        const sums2 = new Float64Array(n2);
        for (let t = 0; t < n2; t++) {
          if (want[t * m + g2] <= 1e-12) continue;
          let v = 0;
          for (let s = 0; s < n2; s++) if (left[s * m + g2] > 1e-12) v += pull[t * n2 + s];
          sums2[t] = v;
          if (v > 0) {
            for (let s = 0; s < n2; s++) if (left[s * m + g2] > 1e-12) ask[s] += want[t * m + g2] * pull[t * n2 + s] / v;
          }
        }
        if (!round2) for (let s = 0; s < n2; s++) asked[s * m + g2] += ask[s];
        const ration = Float64Array.from(ask, (q, s) => q > 0 ? Math.min(1, left[s * m + g2] / q) : 0);
        const open2 = Uint8Array.from(ask, (_, s) => Number(left[s * m + g2] > 1e-12));
        for (let t = 0; t < n2; t++) {
          const wish = want[t * m + g2];
          if (!sums2[t] || wish <= 1e-12) continue;
          for (let s = 0; s < n2; s++) if (open2[s] && pull[t * n2 + s]) {
            const q = Math.min(left[s * m + g2], wish * pull[t * n2 + s] / sums2[t] * ration[s]);
            if (q > 1e-12) send(s, t, g2, q);
          }
        }
      }
    }
    b.reports = [];
    const fill = new Float64Array(size2), used = new Float64Array(size2), rest = new Float64Array(size2);
    for (let x = 0; x < size2; x++) {
      const got = own2[x] + imports[x];
      used[x] = Math.min(need2[x], got + Math.max(0, b.stock[x] - own2[x] - exports2[x]));
      fill[x] = need2[x] > 1e-12 ? used[x] / need2[x] : 1;
      rest[x] = Math.max(0, b.stock[x] + imports[x] - exports2[x] - used[x]);
      if (got > 1e-12) b.buy[x] = paid[x] / got;
    }
    for (let i = 0; i < n2; i++) for (let g2 = 0; g2 < m; g2++) {
      const x = i * m + g2;
      let run2 = 1, cost = 1;
      for (const [k, a] of io[g2]) {
        run2 = Math.min(run2, 1 - goods2[k].specific * (1 - fill[i * m + k]));
        cost += a * (b.buy[i * m + k] - 1);
      }
      const made = planned[x] * run2, loss2 = rest[x] * goods2[g2].loss;
      const end = rest[x] - loss2 + made;
      const short = offer2[x] > 1e-12 ? clamp(asked[x] / offer2[x] - 1, 0, 1.5) : asked[x] > 1e-12 ? 1.5 : 0;
      const unmet2 = 1 - fill[x];
      b.price[x] = clamp(b.price[x] + (cost * (1 + 0.8 * short + unmet2) - b.price[x]) * 0.3, 0.3, 8);
      if (!(own2[x] + imports[x] > 1e-12)) b.buy[x] = clamp(b.buy[x] + (1 + 2 * unmet2 - b.buy[x]) * 0.3, 0.3, 8);
      b.orders[x] += (Math.max(asked[x], 0) - b.orders[x]) * 0.5;
      const slow = goods2[g2].source === "resources" ? 0.35 : 1;
      if (b.cap[x] > 0) b.cap[x] *= 1 + clamp((b.orders[x] / b.cap[x] - 0.9) * 0.05, -6e-3, 0.012) * slow * invest + b.growth[i];
      b.made[x] = made;
      b.reports.push({ start: b.stock[x], made, imports: imports[x], used: used[x], exports: exports2[x], loss: loss2, end, need: need2[x], unmet: need2[x] - used[x], planned: planned[x], buy: b.buy[x] });
      b.stock[x] = end;
    }
    rebalance$1(b);
  }
  function rebalance$1(b, rate2 = 0.12) {
    let mean = 0, size2 = 0;
    for (let i = 0; i < b.n; i++) {
      let net2 = 0;
      for (let g2 = 0; g2 < b.m; g2++) {
        const r = b.reports[i * b.m + g2];
        net2 += r.exports - r.imports;
      }
      b.level[i] = clamp(b.level[i] * Math.exp(rate2 * clamp(net2 / b.gdp[i], -0.5, 0.5)), 0.2, 5);
      mean += Math.log(b.level[i]) * b.gdp[i];
      size2 += b.gdp[i];
    }
    for (let i = 0; i < b.n; i++) b.level[i] *= Math.exp(-mean / size2);
  }
  const added$1 = (b, g2) => 1 - b.io[g2].reduce((n2, [, a]) => n2 + a, 0);
  function summary(b, i) {
    let output = 0, prices = 0, exports2 = 0, imports = 0;
    for (let g2 = 0; g2 < b.m; g2++) {
      const x = i * b.m + g2;
      output += added$1(b, g2) * b.made[x];
      prices += b.final[g2] * b.buy[x];
      exports2 += b.reports[x].exports;
      imports += b.reports[x].imports;
    }
    return { output, prices, exports: exports2, imports };
  }
  function store(w, b) {
    const cells = {}, reports = {}, flows = {};
    const top2 = b.n > 60 ? 4 : b.n > 24 ? 8 : b.n;
    const tidy2 = (v) => v < 1e-9 ? 0 : v;
    b.ids.forEach((id2, i) => {
      cells[id2] = {};
      reports[id2] = {};
      flows[id2] = {};
      b.goods.forEach((g2, k) => {
        const x = i * b.m + k;
        cells[id2][g2.id] = { cap: b.cap[x], stock: tidy2(b.stock[x]), price: b.price[x], orders: tidy2(b.orders[x]) };
        reports[id2][g2.id] = b.reports[x];
        const row2 = [], at2 = (k * b.n + i) * b.n;
        for (let s = 0; s < b.n; s++) if (b.flows[at2 + s] > 1e-9) row2.push([s, b.flows[at2 + s]]);
        row2.sort((p, q) => q[1] - p[1]);
        if (row2.length > top2) row2.length = top2;
        if (row2.length) flows[id2][g2.id] = row2.map(([s, q]) => [b.ids[s], q]);
      });
    });
    w.market = { ...w.market, cells, reports, flows, level: Object.fromEntries(b.ids.map((id2, i) => [id2, b.level[i]])) };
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
      const all = weight2.reduce((n2, v) => n2 + v, 0) || 1;
      list2.forEach((c, i) => {
        const q = gross[g2.id] * weight2[i] / all;
        cells[c.id][g2.id] = { cap: q * 1.12, stock: q * (g2.storable ? 2.2 : 1.05), price: 1, orders: q };
      });
    }
    w.market = { cells, reports: {}, flows: {}, base: {}, level: {} };
    const b = board(w);
    const base2 = b.ids.map(() => ({ output: 0, prices: 0, gdp: 0, exports: 0, imports: 0 }));
    const tail2 = Math.min(6, months);
    for (let t = 0; t < months; t++) {
      month$1(b, t < months - 12 ? 8 : 1);
      if (t >= months - tail2) b.ids.forEach((_, i) => {
        const s = summary(b, i);
        for (const k of ["output", "prices", "exports", "imports"]) base2[i][k] += s[k] / tail2;
      });
    }
    store(w, b);
    b.ids.forEach((id2, i) => {
      w.market.base[id2] = { ...base2[i], gdp: w.countries[id2].profile.gdp };
    });
  }
  function setSize(w, id2, gdp) {
    const c = w.countries[id2], ratio = gdp / c.profile.gdp;
    if (!(ratio > 0) || !Number.isFinite(ratio)) return;
    for (const cell of Object.values(w.market.cells[id2] ?? {})) cell.cap *= ratio;
    c.profile.gdp = gdp;
  }
  function advanceTrade(w, growth = 0.02 / 12) {
    for (const id2 of Object.keys(w.countries)) if (!w.market.cells[id2]) {
      addCells(w, id2);
    }
    for (const c of Object.values(w.countries)) if (c.id !== w.home) c.profile.gdp *= 1 + growth;
    const b = board(w);
    b.ids.forEach((id2, i) => {
      if (id2 !== w.home) b.growth[i] = growth;
    });
    month$1(b);
    store(w, b);
    b.ids.forEach((id2, i) => {
      const s = summary(b, i), p = w.market.base[id2], scale2 = w.countries[id2].profile.gdp / p.gdp;
      p.output += (s.output / scale2 - p.output) * 0.01;
      p.prices += (s.prices - p.prices) * 0.01;
      p.exports += (s.exports / scale2 - p.exports) * 0.01;
      p.imports += (s.imports / scale2 - p.imports) * 0.01;
    });
  }
  function addCells(w, id2) {
    const c = w.countries[id2], old2 = Object.keys(w.market.cells).filter((k) => w.countries[k]);
    const size2 = old2.reduce((n2, k) => n2 + w.countries[k].profile.gdp, 0) || 1;
    const scale2 = c.profile.gdp / size2;
    w.market.cells[id2] = Object.fromEntries(w.goods.map((g2) => {
      const sum22 = (k) => old2.reduce((n2, o) => n2 + w.market.cells[o][g2.id][k], 0);
      return [g2.id, { cap: sum22("cap") * scale2 * (c.capacity[g2.id] ?? 1), stock: sum22("stock") * scale2, price: 1, orders: sum22("orders") * scale2 }];
    }));
    const base2 = old2.map((k) => w.market.base[k]).filter(Boolean);
    const sum2 = (k) => base2.reduce((n2, v) => n2 + v[k], 0) * scale2;
    w.market.base[id2] = { output: sum2("output") || c.profile.gdp / 12, prices: base2.reduce((n2, v) => n2 + v.prices, 0) / (base2.length || 1) || 1, gdp: c.profile.gdp, exports: sum2("exports"), imports: sum2("imports") };
  }
  function simulate(w, extra, months) {
    const b = board(w, extra), out = {};
    const tail2 = Math.min(3, months);
    for (const id2 of b.ids) out[id2] = { output: 0, exports: 0, prices: 0, trade: 0, partners: {}, shortage: {} };
    for (let t = 0; t < months; t++) {
      month$1(b);
      if (t < months - tail2) continue;
      b.ids.forEach((id2, i) => {
        const s = summary(b, i), o = out[id2];
        o.output += s.output / tail2;
        o.exports += s.exports / tail2;
        o.prices += s.prices / tail2;
        o.trade += (s.imports + s.exports) / tail2;
        for (let j = 0; j < b.n; j++) {
          const q = (b.pair[i * b.n + j] + b.pair[j * b.n + i]) / tail2;
          if (q) o.partners[b.ids[j]] = (o.partners[b.ids[j]] ?? 0) + q;
        }
        b.goods.forEach((g2, k) => {
          const r = b.reports[i * b.m + k];
          o.shortage[g2.id] = (o.shortage[g2.id] ?? 0) + (r.need > 1e-12 ? r.unmet / r.need / tail2 : 0);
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
    for (const [to, goods2] of Object.entries(flows)) for (const rows2 of Object.values(goods2))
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
  function partners(w, id2) {
    const rows2 = {};
    const at2 = (k) => rows2[k] ??= { imports: 0, exports: 0 };
    for (const list2 of Object.values(w.market.flows[id2] ?? {})) for (const [k, q] of list2) at2(k).imports += q;
    for (const [to, goods2] of Object.entries(w.market.flows)) if (to !== id2) {
      for (const list2 of Object.values(goods2)) for (const [k, q] of list2) if (k === id2) at2(to).exports += q;
    }
    return Object.entries(rows2).map(([k, v]) => ({ id: k, ...v, total: v.imports + v.exports })).sort((a, b) => b.total - a.total);
  }
  function complement(w, a, b) {
    const x = w.market.cells[a], y = w.market.cells[b];
    if (!x || !y) return 0;
    const one = (row2) => {
      const s = w.goods.map((g2) => g2.source === "services" ? 0 : row2[g2.id]?.cap ?? 0), all = s.reduce((n2, v) => n2 + v, 0) || 1;
      return s.map((v) => v / all);
    };
    const p = one(x), q = one(y);
    return clamp(p.reduce((n2, v, i) => n2 + Math.abs(v - q[i]), 0) / 2, 0, 1);
  }
  function conditions(w, id2) {
    const base2 = w.market.base[id2], rows2 = w.market.reports[id2];
    if (!base2 || !rows2) return { output: 0, prices: 0, hardship: 0, exports: 0, imports: 0 };
    const shares2 = w.goods.reduce((v, g2) => v + Math.max(0, g2.final), 0) || 1;
    let output = 0, prices = 0, exports2 = 0, imports = 0, lack = 0;
    for (const g2 of w.goods) {
      const r = rows2[g2.id];
      if (!r) continue;
      output += (1 - total$2(w.inputs[g2.id] ?? {})) * r.made;
      prices += Math.max(0, g2.final) / shares2 * r.buy;
      exports2 += r.exports;
      imports += r.imports;
      if (g2.essential && r.need > 1e-12) lack = Math.max(lack, 100 * r.unmet / r.need);
    }
    const scale2 = w.countries[id2].profile.gdp / base2.gdp;
    const gap2 = (v, ref2) => ref2 > 1e-12 && v > 0 ? 100 * Math.log(v / ref2) : 0;
    const o = clamp(gap2(output, base2.output * scale2), -60, 30), p = clamp(gap2(prices, base2.prices), -40, 80);
    return {
      output: o,
      prices: p,
      exports: gap2(exports2, base2.exports * scale2),
      imports: gap2(imports, base2.imports * scale2),
      // Lost exports hurt employers even when total output holds.
      hardship: Math.max(0, -o) * 0.8 + Math.max(0, -gap2(exports2, base2.exports * scale2) - 5) * 0.06 + Math.max(0, p) * 0.7 + lack * 0.25
    };
  }
  function supplyRisk(w, id2, good2) {
    const r = w.market.reports[id2]?.[good2], g2 = w.goods.find((x) => x.id === good2);
    if (!r || !g2) return null;
    const rows2 = w.market.flows[id2]?.[good2] ?? [], all = rows2.reduce((n2, [, q]) => n2 + q, 0);
    const reliance = r.need > 1e-12 ? clamp(100 * r.imports / (r.imports + Math.max(0, r.made - r.exports) + 1e-12)) : 0;
    const concentration = all ? rows2.reduce((n2, [, q]) => n2 + (q / all) ** 2, 0) : 0;
    const top2 = rows2[0]?.[0] ?? "";
    const spare = Object.keys(w.countries).filter((k) => k !== id2 && k !== top2 && !rows2.some(([x]) => x === k) && (w.market.reports[k]?.[good2]?.exports ?? 0) > 0.02 * r.need).length;
    const months = r.need > 1e-12 ? r.end / r.need : 0;
    const users = w.goods.filter((x) => (w.inputs[x.id]?.[good2] ?? 0) > 0).map((x) => x.id);
    return {
      good: good2,
      need: r.need,
      self: r.need > 1e-12 ? 100 * r.made / r.need : 100,
      reliance,
      concentration,
      top: top2,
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
  const active$1 = (t) => t.stage === "force";
  const pending = (t) => ["negotiating", "agreed", "ratifying"].includes(t.stage);
  function inForce(w, a, b) {
    return w.treaties.filter((t) => t.stage === "force" && t.parties.includes(a) && t.parties.includes(b));
  }
  function ruleFor(w, id2, clauses) {
    const c = w.countries[id2];
    if (c.ratify) return c.ratify;
    const d = trait(c, "democracy");
    if (d < 30) return ["head"];
    const deep = clauses.some((x) => sovereign.includes(x));
    if (d < 45) return deep ? ["legislature", "head"] : ["executive"];
    return deep ? ["super", "head"] : ["legislature"];
  }
  function treatyError(w, parties2, clauses) {
    const ids2 = [...new Set(parties2)];
    if (ids2.length < 2 || ids2.length !== parties2.length || ids2.some((p) => !w.countries[p])) return "parties";
    if (!clauses.length) return "clauses";
    for (const id2 of ids2) {
      const lord = lordOf(w, id2);
      if (lord && !ids2.includes(lord) && right(w, id2, "treaty") < 40) return "rights";
    }
    if (!clauses.includes("peace")) {
      for (let i = 0; i < ids2.length; i++) for (let j = i + 1; j < ids2.length; j++)
        if (!tied(w, ids2[i], ids2[j])) return "closed";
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
  const record$2 = (w, t, kind, by, detail) => {
    t.history.push({ month: w.month, kind, by, ...detail ? { detail } : {} });
    if (t.history.length > 60) t.history.splice(1, 1);
  };
  function appraise(w, t, id2) {
    const me = w.countries[id2], others = t.parties.filter((p) => p !== id2);
    const mean = (f2) => others.reduce((n2, p) => n2 + f2(p), 0) / Math.max(1, others.length);
    const trust = mean((p) => (relation(w, id2, p).trust - 45) / 25);
    const threat = mean((p) => (relation(w, id2, p).threat - 35) / 30);
    const tension = mean((p) => relation(w, id2, p).tension / 45);
    const credit = mean((p) => (relation(w, id2, p).credit - 50) / 25);
    const strength2 = mean((p) => might(w.countries[p]) / (might(me) + might(w.countries[p])));
    const trade = mean((p) => dependence(w, id2, p) / 30);
    const fit2 = mean((p) => complement(w, id2, p));
    const close2 = mean((p) => (closeness(me, w.countries[p]) - 55) / 30);
    let danger = 0;
    for (const k of Object.keys(w.relations)) {
      const [a, x] = k.split(">");
      if (a !== id2 || others.includes(x)) continue;
      const both = mean((p) => w.relations[p + ">" + x]?.threat ?? 25);
      danger = Math.max(danger, (Math.min(w.relations[k].threat, both) - 30) / 25);
    }
    const values2 = {
      nonaggression: 0.5 + 0.4 * threat + 0.3 * credit,
      defense: -0.9 + 1.1 * danger + 1.5 * strength2 + 0.7 * trust + 0.4 * credit,
      offense: -1.7 + 0.9 * danger + 0.8 * trust + 0.5 * close2,
      tariff: 0.3 + 0.5 * trade + 0.6 * fit2,
      free: -0.2 + 0.5 * trade + 0.7 * fit2 - 0.4 * Math.max(0, strength2 - 0.75),
      customs: -0.5 + 0.4 * trade + 0.5 * close2,
      union: -0.9 + 0.5 * trade + 0.8 * close2 + 0.4 * trust,
      currency: -1.2 + 0.6 * trade + 0.8 * close2 + 0.5 * trust,
      invest: 0.3 + 0.3 * trade + 0.3 * credit,
      supply: !t.supply ? 0 : t.supply.to === id2 ? 0.9 : t.supply.from === id2 ? 0.2 + 0.3 * trade - t.supply.share / 60 : 0,
      base: -1.4 + 0.7 * danger + 0.8 * trust + 0.6 * strength2,
      transit: -0.7 + 0.8 * trust - 0.4 * threat,
      tech: 0.2 + 0.4 * trust + 0.4 * strength2,
      border: 0.3 + 0.3 * trust + 0.4 * threat,
      peace: mean((p) => w.engaged?.[id2 + ">" + p] ?? 0.4 + 0.5 * threat + 0.3 * tension)
    };
    const parts2 = t.clauses.map((c) => ({ key: c, value: values2[c] }));
    if (!t.parties.includes(lordOf(w, id2)) && lordOf(w, id2)) parts2.push({ key: "overlord", value: -0.6 });
    parts2.push({ key: "trust", value: 0.5 * trust });
    parts2.push({ key: "tension", value: t.clauses.includes("peace") ? 0 : -0.7 * Math.max(0, tension - 0.5) });
    parts2.push({ key: "length", value: t.term === 0 || t.term > 180 ? -0.15 : 0.05 });
    return { value: parts2.reduce((n2, p) => n2 + p.value, 0), parts: parts2 };
  }
  function domesticSupport(w, t, id2) {
    const c = w.countries[id2], v = appraise(w, t, id2).value;
    const government2 = trait(c, "legislature");
    const other = clamp(100 * logistic$2(v - 0.7 + (trait(c, "approval") - 50) / 40));
    const loyal = clamp(100 * logistic$2(2 + v * 0.5 + (trait(c, "stability") - 50) / 35));
    return {
      legislature: (government2 * loyal + (100 - government2) * other) / 100,
      people: clamp(100 * logistic$2(v * 0.6 + (trait(c, "approval") - 48) / 30))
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
    record$2(w, t, "amended", by);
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
    record$2(w, t, how, by);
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
    record$2(w, t, "signed", by);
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
  const nextStep = (t, id2) => {
    const r = t.ratified[id2];
    return t.stage === "ratifying" && r && !r.result ? r.steps[r.done.length] : void 0;
  };
  function ratify(w, t, id2, step2, pass, out) {
    if (nextStep(t, id2) !== step2) return false;
    const r = t.ratified[id2];
    record$2(w, t, pass ? "ratified" : "unratified", id2, step2);
    if (!pass) {
      r.result = "fail";
      if (t.parties.length > 2 && id2 !== t.proposer) {
        t.parties = t.parties.filter((p) => p !== id2);
        shift(w, t.proposer, id2, { trust: -4, credit: -3 });
        emit(w, { kind: "treaty", how: "left", actor: id2, target: t.proposer, ref: t.id, impact: { approval: -0.6, opposition: 0.5 } }, out);
      } else return reject(w, t, id2, "unratified", out);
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
    record$2(w, t, "force", t.proposer);
    const military2 = t.clauses.some((c) => security.includes(c));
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
      impact: { approval: 0.8, army: military2 ? 2 : 0, civic: military2 ? -1 : 1, business: military2 ? 0 : 2 }
    }, out);
  }
  function terminate(w, t, by, out) {
    if (!active$1(t) && t.stage !== "breached") return false;
    const rest = t.parties.filter((p) => p !== by);
    for (const p of rest) shift(w, p, by, { trust: -9, affinity: -7, credit: -6 });
    record$2(w, t, "terminated", by);
    if (rest.length > 1) t.parties = rest;
    else t.stage = "terminated";
    emit(w, { kind: "treaty", how: "terminated", actor: by, target: rest[0], ref: t.id, impact: { approval: -0.8, opposition: 0.6 } }, out);
    return true;
  }
  function breach(w, t, by, out) {
    if (!active$1(t)) return false;
    t.stage = "breached";
    t.breach = { by, month: w.month };
    record$2(w, t, "breached", by);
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
    record$2(w, t, "restored", by);
    for (const p of t.parties) if (p !== by) shift(w, by, p, { trust: 5, affinity: 5 });
    emit(w, { kind: "treaty", how: "restored", actor: by, target: t.parties.find((p) => p !== by), ref: t.id }, out);
    return true;
  }
  function breachRisk(w, t, id2) {
    const c = w.countries[id2], o = t.origin[id2];
    const others = t.parties.filter((p) => p !== id2);
    const trust = others.reduce((n2, p) => n2 + relation(w, id2, p).trust, 0) / Math.max(1, others.length);
    const change = o ? Math.abs(trait(c, "democracy") - o.democracy) / 30 + Math.abs(Math.log(might(c) / o.might)) : 0;
    const share2 = might(c) / t.parties.reduce((n2, p) => n2 + might(w.countries[p]), 0);
    return clamp(6e-4 * Math.exp(1.1 * change + (50 - trait(c, "democracy")) / 45 + (share2 - 0.5) * 1.2 + (45 - trust) / 20), 0, 0.2);
  }
  function advanceTreaties(w, automatic, out) {
    for (const t of [...w.treaties]) {
      if (t.stage === "negotiating") {
        t.rounds++;
        let ready = true;
        for (const id2 of t.parties) {
          if (!automatic(id2)) {
            if (!t.signed[id2]) ready = false;
            continue;
          }
          const v = appraise(w, t, id2);
          if (v.value >= 0.25) continue;
          ready = false;
          const worst = v.parts.filter((p) => t.clauses.includes(p.key)).sort((a, b) => a.value - b.value)[0];
          if (v.value < -2.2 || t.rounds >= 6) {
            reject(w, t, id2, "rejected", out);
            break;
          }
          if (t.clauses.length > 1 && worst.value < -0.3) amend(w, t, id2, { clauses: t.clauses.filter((c) => c !== worst.key) }, out);
          else if (t.term === 0 || t.term > 60) amend(w, t, id2, { term: 60 }, out);
          else {
            reject(w, t, id2, "rejected", out);
          }
          break;
        }
        if (t.stage === "negotiating" && ready) {
          t.stage = "agreed";
          t.signed = {};
          record$2(w, t, "agreed", t.proposer);
          emit(w, { kind: "treaty", how: "agreed", actor: t.proposer, target: t.parties.find((p) => p !== t.proposer), ref: t.id }, out);
        } else if (t.stage === "negotiating" && t.rounds >= 12) reject(w, t, t.proposer, "lapsed", out);
      } else if (t.stage === "agreed") {
        for (const id2 of t.parties) if (automatic(id2)) sign(w, t, id2, out);
      } else if (t.stage === "ratifying") {
        for (const id2 of [...t.parties]) {
          const step2 = nextStep(t, id2);
          if (!step2 || !automatic(id2)) continue;
          const s = domesticSupport(w, t, id2), swing = (draw$1(w) - 0.5) * 12;
          const ok = step2 === "legislature" || step2 === "super" ? passes(s.legislature + swing, step2) : step2 === "referendum" ? s.people + swing > 50 : appraise(w, t, id2).value > -0.4;
          ratify(w, t, id2, step2, ok, out);
          if (t.stage !== "ratifying") break;
        }
      } else if (active$1(t)) {
        if (t.until != null && w.month >= t.until) {
          const keep = t.renewable && t.parties.every((p) => automatic(p) ? appraise(w, t, p).value > 0 : !t.signed["end:" + p]);
          if (keep) {
            t.until = w.month + t.term;
            record$2(w, t, "renewed", t.proposer);
            emit(w, { kind: "treaty", how: "renewed", actor: t.proposer, target: t.parties.find((p) => p !== t.proposer), ref: t.id }, out);
          } else {
            t.stage = "expired";
            record$2(w, t, "expired", t.proposer);
            emit(w, { kind: "treaty", how: "expired", actor: t.proposer, target: t.parties.find((p) => p !== t.proposer), ref: t.id }, out);
          }
          continue;
        }
        for (const id2 of t.parties) if (id2 !== w.home && draw$1(w) < breachRisk(w, t, id2)) {
          breach(w, t, id2, out);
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
    const close2 = closeness(x, y);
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
      trust: clamp(28 + 0.3 * close2 + 10 * bloc + 14 * secure + 0.12 * trade + 16 * Number(manual === "ally") - 24 * hostile),
      affinity: clamp(-25 + 0.5 * close2 + 14 * bloc - 12 * rival + 0.2 * trade + 25 * Number(manual === "ally") - 45 * hostile, -100, 100),
      threat: clamp(100 * logistic$2(-3.1 + 3 * share2 + 1.1 * near + (50 - close2) / 28 - 1.3 * secure - 0.8 * bloc + 1.6 * hostile)),
      tension: clamp(8 + 0.42 * (100 - close2) * (0.3 + 0.7 * near) + 10 * rival - 10 * secure - 0.1 * trade + 32 * hostile),
      influence: clamp(55 * share2 + 0.4 * dependence(w, a, b) - 14),
      credit: clamp(50 + 0.2 * (trait(y, "democracy") - 50) + 0.2 * (trait(y, "stability") - 50))
    };
  }
  const measures = ["trust", "affinity", "threat", "tension", "influence", "credit"];
  const round = (v) => Math.round(v * 100) / 100;
  function relation(w, a, b) {
    const stored2 = w.relations[key(a, b)];
    if (stored2) return stored2;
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
  function settle$2(w) {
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
  function obstacle(w, id2, actor, goal, third) {
    if (!w.countries[actor] || !w.countries[goal] || actor === goal) return "country";
    const r = relation(w, actor, goal), open2 = tied(w, actor, goal);
    if (right(w, actor, "diplomacy") < 35 && lordOf(w, actor) !== goal && id2 !== "protest") return "rights";
    if (id2 === "recognize") return r.recognized ? "already" : "";
    if (id2 === "unrecognize") return r.recognized ? "" : "already";
    if (!r.recognized && !["protest", "ultimatum"].includes(id2)) return "recognition";
    if (id2 === "establish") return open2 ? "already" : relation(w, goal, actor).recognized ? "" : "recognition";
    if (id2 === "sever") return r.severed ? "already" : "";
    if (id2 === "embassy") return r.embassy ? "already" : open2 ? "" : "closed";
    if (id2 === "closeEmbassy") return r.embassy ? "" : "already";
    if (id2 === "mediate") {
      if (!third || !w.countries[third] || [actor, goal].includes(third)) return "third";
      return relation(w, goal, third).tension < 15 ? "calm" : open2 ? "" : "closed";
    }
    return open2 || ["protest", "support", "relief", "ultimatum"].includes(id2) ? "" : "closed";
  }
  function response(w, id2, actor, goal) {
    const a = actions[id2], r = relation(w, goal, actor), c = w.countries[goal];
    const values2 = [
      ["trust", (r.trust - 45) / 25],
      ["affinity", r.affinity / 45],
      ["dependence", dependence(w, goal, actor) / 40],
      ["threat", (r.threat - 45) / 30],
      ["domestic", (trait(c, "approval") + trait(c, "stability") - 100) / 45]
    ];
    const parts2 = [
      { key: "base", value: a.bias },
      ...values2.map(([k, v], i) => ({ key: k, value: v * a.w[i] })),
      { key: "tension", value: a.kind === "demand" ? 0 : -Math.max(0, r.tension - 35) / 30 }
    ];
    return { p: a.kind === "free" ? 1 : logistic$2(parts2.reduce((n2, x) => n2 + x.value, 0)), parts: parts2 };
  }
  function perform(w, id2, actor, goal, third, out) {
    const reason = obstacle(w, id2, actor, goal, third);
    if (reason) return { ok: false, reason, cost: 0 };
    const a = actions[id2];
    let { p } = response(w, id2, actor, goal);
    if (id2 === "mediate") p *= response(w, id2, actor, third).p;
    const accepted = a.kind === "free" || draw$1(w) < p;
    const r = touch(w, actor, goal), back = touch(w, goal, actor);
    if (accepted) {
      shift(w, goal, actor, a.done);
      if (a.actor) shift(w, actor, goal, a.actor);
      if (id2 === "establish") r.severed = back.severed = false;
      if (id2 === "recognize") r.recognized = true;
      if (id2 === "unrecognize") {
        r.recognized = r.embassy = false;
      }
      if (id2 === "sever") {
        r.severed = true;
        r.embassy = back.embassy = false;
      }
      if (id2 === "embassy") r.embassy = true;
      if (id2 === "closeEmbassy") r.embassy = false;
      if (id2 === "arms") {
        const x = w.countries[goal].profile;
        x.military = clamp((x.military ?? 50) + 1);
      }
      if (id2 === "aid" || id2 === "relief") applyImpact(w, goal, { approval: 0.6 });
      if (id2 === "mediate") {
        for (const [x, y] of [[goal, third], [third, goal]])
          shift(w, x, y, { tension: -14, affinity: 5, trust: 3 });
        shift(w, third, actor, a.done);
      }
      if (["sever", "unrecognize"].includes(id2)) shift(w, actor, goal, { trust: -8, affinity: -10, tension: 8 });
      if (id2 === "ultimatum") applyImpact(w, goal, { approval: -4, army: -3 });
    } else {
      if (a.refused) shift(w, goal, actor, a.refused);
      if (id2 === "ultimatum") {
        shift(w, actor, goal, { tension: 22, affinity: -14 });
        applyImpact(w, goal, { approval: 2 });
      }
    }
    const failed = !accepted;
    const impact = failed ? { approval: id2 === "ultimatum" ? -1.5 : id2 === "summit" ? -0.5 : 0, opposition: id2 === "ultimatum" ? 1.2 : 0.3 } : a.impact;
    note(w, actor, goal, id2 + (failed ? ":refused" : ""));
    const event = emit(w, { kind: "action", how: failed ? "refused" : "accepted", actor, target: goal, detail: id2, impact }, out);
    return { ok: true, accepted, p, cost: a.cost, event };
  }
  function salient(w, id2, limit2 = 8) {
    const c = w.countries[id2], score2 = {};
    const add = (k, v) => {
      if (k !== id2 && w.countries[k]) score2[k] = (score2[k] ?? 0) + v;
    };
    for (const n2 of c.neighbors) add(n2, 3);
    for (const rows2 of Object.values(w.market.flows[id2] ?? {}))
      for (const [k, q] of rows2) add(k, Math.min(2, 60 * q / c.profile.gdp));
    for (const t of w.treaties) if (t.parties.includes(id2)) for (const p of t.parties) add(p, 1.5);
    for (const d of w.dependencies) if (d.lord === id2 || d.subject === id2) add(d.lord === id2 ? d.subject : d.lord, 4);
    for (const s of w.sanctions) if (s.target === id2) s.senders.forEach((k) => add(k, 2));
    add(w.home, 0.4);
    return Object.entries(score2).sort((a, b) => b[1] - a[1]).slice(0, limit2).map(([k]) => k);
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
    for (const id2 of invite) if (w.countries[id2] && id2 !== founder) o.members[id2] = { status: "full", since: w.month, weight: 1 };
    emit(w, { kind: "org", how: "founded", actor: founder, target: founder, ref: o.id, impact: { approval: 0.4 } }, out);
    return o;
  }
  const status = (o, id2) => o.members[id2]?.status;
  const membersOf = (o, s = "full") => Object.keys(o.members).filter((id2) => o.members[id2].status === s);
  const membershipsOf = (w, id2) => w.organizations.filter((o) => o.members[id2] && o.members[id2].status !== "observer");
  const voters = (o) => membersOf(o).filter((id2) => !o.council || o.permanent.includes(id2) || o.rotating.includes(id2));
  const vetoers = (o) => o.veto ? membersOf(o).filter((id2) => o.permanent.includes(id2)) : [];
  function voteWeight(w, o, id2) {
    const c = w.countries[id2];
    const dues2 = c.profile.gdp * o.dues;
    return Math.max(0, o.weight === "population" ? trait(c, "population") : o.weight === "economy" ? c.profile.gdp : o.weight === "dues" ? dues2 || c.profile.gdp : o.weight === "custom" ? o.members[id2]?.weight ?? 1 : 1);
  }
  function tally$1(w, o, votes) {
    const ids2 = voters(o);
    const sum2 = (v) => ids2.reduce((n2, id2) => n2 + (!v || votes[id2] === v ? voteWeight(w, o, id2) : 0), 0);
    const people = (v) => ids2.reduce((n2, id2) => n2 + (!v || votes[id2] === v ? trait(w.countries[id2], "population") : 0), 0);
    const heads = tally$4(ids2, () => true, (id2) => votes[id2]);
    const total2 = sum2(), yea = sum2("yea"), nay = sum2("nay"), abs = total2 - yea - nay;
    const share2 = clamp(o.threshold, 0, 100) / 100;
    const vetoed = vetoers(o).filter((id2) => votes[id2] === "nay");
    const equal = o.weight === "equal";
    const over = (value, all, part2) => all > 0 && (part2 >= 1 ? value >= all - 1e-9 : value > all * part2 + 1e-9);
    const limit2 = o.pass === "simple" ? 0.5 : o.pass === "unanimous" ? 1 : share2;
    const required2 = equal ? requiredSeats(heads.total, limit2) : total2 * limit2;
    let pass = heads.total > 0;
    if (o.pass === "unanimous") pass &&= heads.nay === 0 && heads.yea > 0;
    else if (o.pass === "double") pass &&= heads.yea >= requiredSeats(heads.total, share2) && people("yea") >= people() * o.people / 100;
    else pass &&= equal ? heads.yea >= required2 : over(yea, total2, limit2);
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
  function position$1(w, o, r, id2) {
    const c = w.countries[id2];
    if (id2 === r.proposer) return 2;
    const p = relation(w, id2, r.proposer), proposer = p.affinity / 45 + (p.trust - 45) / 40;
    const t = r.target && r.target !== id2 && w.countries[r.target] ? relation(w, id2, r.target) : null;
    const to = t ? t.affinity / 40 + (t.trust - 45) / 35 : r.target === id2 ? 3 : 0;
    const need2 = t ? dependence(w, id2, r.target) / 22 : 0;
    const danger = t ? (t.threat - 35) / 30 : 0;
    if (r.kind === "sanction" || r.kind === "suspend" || r.kind === "expel")
      return 0.45 * proposer - 0.9 * to - need2 + 0.5 * danger - 0.1;
    if (r.kind === "admit") return w.countries[r.target] ? 0.4 + 0.5 * to + 0.25 * proposer - 0.4 * danger + Math.min(0, (trait(w.countries[r.target], "democracy") - o.join.democracy) / 10) + Math.min(0, ((t?.trust ?? 50) - o.join.trust) / 12) : -2;
    if (r.kind === "lift" || r.kind === "restore") return 0.9 * to + need2 + 0.2 * proposer - 0.4 * danger;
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
  function cast(o, r, id2, vote) {
    if (r.result || !voters(o).includes(id2)) return false;
    r.votes[id2] = vote;
    return true;
  }
  function poll(w, o, r, automatic) {
    for (const id2 of voters(o)) if (!r.votes[id2] && automatic(id2)) {
      const v = position$1(w, o, r, id2) + (draw$1(w) - 0.5) * 0.6;
      r.votes[id2] = v > 0.12 ? "yea" : v < -0.12 ? "nay" : "abs";
    }
  }
  function resolve$1(w, o, r, out) {
    if (r.result) return r.result;
    r.result = tally$1(w, o, r.votes);
    if (r.result.pass) {
      const m = o.members[r.target];
      if (r.kind === "admit") admit(w, o, r.target, r.value || "full");
      if (r.kind === "suspend" && m) m.status = "suspended";
      if (r.kind === "restore" && m) m.status = "full";
      if (r.kind === "expel" && m) remove$1(o, r.target);
      if (r.kind === "chair" && m?.status === "full") o.chair = r.target;
      if (r.kind === "budget") o.dues = clamp(Number(r.value) || 0, 0, 5);
      if (r.kind === "policy" && r.value) {
        const c = r.value;
        o.policies = o.policies.includes(c) ? o.policies.filter((x) => x !== c) : [...o.policies, c];
      }
      if (r.kind === "sanction") impose(w, voters(o).filter((id2) => id2 !== r.target && r.votes[id2] === "yea"), r.target, r.measures, { org: o.id, reason: r.title }, out);
      if (r.kind === "lift") for (const s of w.sanctions.filter((x) => x.org === o.id && x.target === r.target)) lift(w, s, "", out);
      if (["suspend", "expel", "sanction"].includes(r.kind)) {
        for (const id2 of voters(o)) if (r.votes[id2] === "yea") shift(w, r.target, id2, { affinity: -6, trust: -4, tension: 3 });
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
  function admit(w, o, id2, s = "full") {
    if (!w.countries[id2]) return false;
    o.members[id2] = { status: ["full", "associate", "observer"].includes(s) ? s : "full", since: w.month, weight: o.members[id2]?.weight ?? 1 };
    return true;
  }
  function joinError(w, o, id2) {
    if (!w.countries[id2]) return "country";
    if (o.members[id2]) return "member";
    if (right(w, id2, "diplomacy") < 35) return "rights";
    return trait(w.countries[id2], "democracy") < o.join.democracy ? "democracy" : "";
  }
  function remove$1(o, id2) {
    delete o.members[id2];
    o.permanent = o.permanent.filter((x) => x !== id2);
    o.rotating = o.rotating.filter((x) => x !== id2);
    if (o.chair === id2) o.chair = membersOf(o)[0] ?? "";
  }
  function leave$1(w, o, id2, out) {
    if (!o.members[id2]) return false;
    const rest = membersOf(o).filter((x) => x !== id2);
    remove$1(o, id2);
    for (const x of rest) shift(w, x, id2, { trust: -5, affinity: -4 });
    emit(w, { kind: "org", how: "left", actor: id2, target: id2, ref: o.id, impact: { business: -1, approval: -0.3 } }, out);
    if (!Object.keys(o.members).length) w.organizations = w.organizations.filter((x) => x !== o);
    return true;
  }
  const dues = (w, id2) => w.organizations.reduce((n2, o) => n2 + (o.members[id2]?.status === "full" ? o.dues : o.members[id2]?.status === "associate" ? o.dues / 2 : 0), 0);
  function advanceOrganizations(w, automatic, out) {
    for (const o of [...w.organizations]) {
      for (const id2 of Object.keys(o.members)) if (o.members[id2].status === "full")
        o.budget += w.countries[id2].profile.gdp * o.dues / 1200;
      o.budget *= 0.97;
      if (w.month % 24 === 0) {
        const pool2 = membersOf(o).filter((id2) => !o.permanent.includes(id2));
        if (o.council && pool2.length) {
          const n2 = Math.max(1, Math.min(10, Math.round(pool2.length / 4))), start2 = Math.floor(w.month / 24) * n2;
          o.rotating = Array.from({ length: Math.min(n2, pool2.length) }, (_, i) => pool2[(start2 + i) % pool2.length]);
        }
      }
      for (const r of o.resolutions) if (!r.result) {
        poll(w, o, r, automatic);
        const waiting = voters(o).some((id2) => !r.votes[id2]);
        if (!waiting || w.month - r.month >= 2) resolve$1(w, o, r, out);
      }
    }
  }
  const g = (id2, final, source, bulk, tradable, elasticity, extra = {}) => ({ id: id2, name: "", final, elasticity, bulk, tradable, storable: true, loss: 2e-3, strategic: false, essential: false, specific: 0.5, source, ...extra });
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
    const others = (id2) => Object.keys(w.countries).filter((k) => k !== id2);
    const orgs = (a, b, c) => w.organizations.filter((o) => o.members[a]?.status === "full" && o.members[b]?.status === "full" && o.policies.includes(c));
    const duty = (id2, toward, clause) => {
      if (id2 === toward || !w.countries[id2] || !w.countries[toward]) return null;
      const t = inForce(w, id2, toward).find((x) => x.clauses.includes(clause));
      if (t) return { id: id2, toward, basis: "treaty", ref: t.id, kind: clause };
      const o = orgs(id2, toward, clause)[0];
      if (o) return { id: id2, toward, basis: "organization", ref: o.id, kind: clause };
      const d = linkOf(w, id2);
      if (d?.lord === toward && d.war) return { id: id2, toward, basis: "dependency", ref: d.id, kind: clause };
      const s = linkOf(w, toward);
      return clause === "defense" && s?.lord === id2 && s.rights.military < 50 ? { id: id2, toward, basis: "dependency", ref: s.id, kind: clause } : null;
    };
    const stock = (id2, good2) => {
      const r = w.market.reports[id2]?.[good2];
      const quantity = w.market.cells[id2]?.[good2]?.stock ?? 0;
      return { good: good2, quantity, months: r && r.need > 1e-12 ? quantity / r.need : 0 };
    };
    const allies = (id2) => others(id2).filter((k) => status$1(w, id2, k) === "ally" || !!duty(k, id2, "defense") || !!duty(id2, k, "defense"));
    const hostile = (id2) => others(id2).filter((k) => ["hostile", "war"].includes(status$1(w, id2, k)));
    return {
      allies,
      hostile,
      neutral: (id2) => {
        const used = /* @__PURE__ */ new Set([...allies(id2), ...hostile(id2)]);
        return others(id2).filter((k) => !used.has(k));
      },
      transit: (mover, owner) => {
        if (mover === owner) return true;
        if (inForce(w, mover, owner).some((t) => t.clauses.includes("transit") || t.clauses.includes("base"))) return true;
        const d = linkOf(w, owner);
        return d?.lord === mover && (d.garrison || d.rights.military < 50) || orgs(mover, owner, "transit").length > 0;
      },
      defends: (id2, attacked) => duty(id2, attacked, "defense"),
      joins: (id2, attacker) => duty(id2, attacker, "offense"),
      obligations: (attacked, attacker) => others(attacked).filter((k) => k !== attacker).flatMap((k) => {
        const d = duty(k, attacked, "defense");
        return d ? [d] : [];
      }),
      bases: (id2) => w.treaties.filter((t) => t.stage === "force" && t.clauses.includes("base") && t.parties.includes(id2)).flatMap((t) => t.parties.filter((p) => p !== id2).map((host) => ({ host, treaty: t.id }))),
      arms: (id2) => {
        const r = w.market.reports[id2]?.arms;
        return { imports: r?.imports ?? 0, exports: r?.exports ?? 0, suppliers: [...w.market.flows[id2]?.arms ?? []] };
      },
      reserves: (id2, good2) => w.goods.filter((g2) => good2 ? g2.id === good2 : g2.strategic).map((g2) => stock(id2, g2.id)),
      fuel: (id2) => ["oil", "gas", "coal"].filter((k) => w.goods.some((g2) => g2.id === k)).map((k) => stock(id2, k)),
      armsCapacity: (id2) => ({
        capacity: w.market.cells[id2]?.arms?.cap ?? 0,
        output: w.market.reports[id2]?.arms?.made ?? 0,
        limitedBy: Object.keys(w.inputs.arms ?? {}).filter((k) => {
          const r = w.market.reports[id2]?.[k];
          return r && r.unmet > 0.02 * r.need;
        })
      }),
      suppliers: (id2, good2) => (w.market.flows[id2]?.[good2] ?? []).map(([k, quantity]) => ({ id: k, quantity })),
      militaryAutonomy: (id2) => right(w, id2, "military"),
      sanctions: (id2) => sanctionsOn(w, id2).map(({ id: ref2, senders, since, org }) => ({ id: ref2, senders: [...senders], since, org }))
    };
  }
  function coupReaction(w, id2, fall) {
    const depth2 = Math.min(1, Math.max(0, fall) / 50);
    let total2 = 0, n2 = 0;
    for (const [other, c] of Object.entries(w.countries)) {
      const weight2 = Math.max(0, (trait(c, "democracy") - 50) / 50) * depth2;
      if (other === id2 || !weight2) continue;
      shift(w, other, id2, { trust: -20 * weight2, affinity: -20 * weight2, tension: 8 * weight2 });
      total2 -= 20 * weight2;
      n2++;
    }
    return n2 ? total2 / n2 : 0;
  }
  const beyond = (v, band) => Math.sign(v) * Math.max(0, Math.abs(v) - band);
  function economyInput$1(w, passed, dt) {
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
  function budgetCost$1(w, spent = 0, dt = 1) {
    const home = w.countries[w.home];
    let cost = dues(w, w.home) + spent / dt;
    for (const d of w.dependencies) {
      if (d.subject === w.home) cost += d.tribute;
      if (d.lord === w.home && w.countries[d.subject]) cost -= d.tribute * w.countries[d.subject].profile.gdp / home.profile.gdp;
    }
    const imports = Object.values(w.market.reports[w.home] ?? {}).reduce((n2, r) => n2 + r.imports, 0);
    return cost - (home.tariff - 5) * imports * 12 / home.profile.gdp;
  }
  const obj$2 = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
  const arr$2 = (v) => Array.isArray(v) ? v : [];
  const str$1 = (v, max = 200) => typeof v === "string" ? v.slice(0, max) : "";
  const num$3 = (v, d, a = -1e9, b = 1e9) => typeof v === "number" && Number.isFinite(v) ? clamp(v, a, b) : d;
  const noMarket = () => ({ cells: {}, reports: {}, flows: {}, base: {}, level: {} });
  function createWorld(input) {
    const w = {
      version: 1,
      seed: Math.floor(num$3(input.seed, 1)) | 0,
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
    for (const c of input.countries) if (c.id) w.countries[c.id] = country$1(c.id, c);
    if (input.estimate) fillProfiles(w, Object.keys(w.countries));
    openMarket(w);
    return w;
  }
  function fillProfiles(w, ids2) {
    const centers = {};
    for (const c of Object.values(w.countries)) if (c.bloc && !ids2.includes(c.id))
      centers[c.bloc] ??= { democracy: trait(c, "democracy"), ideology: trait(c, "ideology") };
    const spread2 = () => (draw$1(w) + draw$1(w) + draw$1(w) - 1.5) / 0.5;
    for (const id2 of ids2) {
      const c = w.countries[id2], p = c.profile, z2 = spread2();
      const center = c.bloc ? centers[c.bloc] ??= { democracy: 50 + spread2() * 24, ideology: spread2() * 38 } : { democracy: 50, ideology: 0 };
      const set = (k, v) => {
        if (p[k] != null) return;
        p[k] = Math.round(clamp(v, ...limits[k]) * 10) / 10;
        c.estimated.push(k);
      };
      set("democracy", center.democracy + spread2() * (c.bloc ? 9 : 24));
      set("ideology", center.ideology + spread2() * (c.bloc ? 12 : 34));
      set("percapita", 46 + 6 * Math.log(p.gdp / 40) + z2 * 24);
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
    const ids2 = new Set(list2.map((r) => String(r.id)));
    let changed2 = false;
    const home = String(list2.find((r) => r.self)?.id ?? "");
    if (home && home !== w.home) {
      if (!w.countries[home] && w.countries[w.home] && !ids2.has(w.home)) renameId(w, w.home, home);
      w.home = home;
      changed2 = true;
    }
    const fresh2 = [];
    for (const r of list2) {
      const id2 = String(r.id), score2 = num$3(Number(r.score), 0, 0, 1e5), bloc = str$1(r.bloc);
      const old2 = w.synced[id2], c = w.countries[id2];
      if (!c) {
        w.countries[id2] = country$1(id2, { bloc, profile: { gdp: sizeOf(score2) } });
        fresh2.push(id2);
      } else if (old2 && old2.score !== score2 && id2 !== w.home) {
        setSize(w, id2, clamp(c.profile.gdp * sizeOf(score2) / sizeOf(old2.score), ...limits.gdp));
        changed2 = true;
      }
      if (w.countries[id2].bloc !== bloc) {
        w.countries[id2].bloc = bloc;
        changed2 = true;
      }
    }
    for (const id2 of Object.keys(w.countries)) if (!ids2.has(id2) && id2 !== w.home) {
      removeCountry(w, id2);
      changed2 = true;
    }
    if (fresh2.length) {
      fillProfiles(w, fresh2);
      changed2 = true;
    }
    for (const r of list2) {
      const id2 = String(r.id), now2 = str$1(r.relation), old2 = w.synced[id2]?.relation ?? "";
      w.synced[id2] = { score: num$3(Number(r.score), 0, 0, 1e5), relation: now2, bloc: str$1(r.bloc) };
      if (id2 === w.home || now2 === old2) continue;
      changed2 = true;
      for (const d of w.dependencies.filter((d2) => d2.source === "ranking" && [d2.lord, d2.subject].includes(id2) && [d2.lord, d2.subject].includes(w.home)))
        w.dependencies = w.dependencies.filter((x) => x !== d);
      if (now2 === "overlord") link(w, id2, w.home, "dependent", { source: "ranking", since: w.month });
      else if (now2 === "subject") link(w, w.home, id2, "dependent", { source: "ranking", since: w.month });
      else {
        const m = manualOf(now2);
        if (m != null) setManual(w, w.home, id2, m);
      }
    }
    for (const id2 of Object.keys(w.synced)) if (!ids2.has(id2)) delete w.synced[id2];
    return changed2;
  }
  function labelledRows(w, rows2) {
    return rows2.map((r) => {
      const id2 = String(r.id);
      if (!w.countries[id2]) return r;
      if (id2 === w.home) {
        const text2 = str$1(r.memberships, 4e3), names2 = membershipsOf(w, id2).map((o) => o.name || o.kind);
        return names2.length ? { ...r, memberships: [text2, ...names2].filter(Boolean).join("\n") } : r;
      }
      const s = status$1(w, w.home, id2);
      const investor = r.investor === true || dependence(w, w.home, id2) >= 30;
      return s === (r.relation ?? "") && investor === (r.investor === true) ? r : { ...r, relation: s, investor };
    });
  }
  function removeCountry(w, id2) {
    delete w.countries[id2];
    delete w.synced[id2];
    for (const k of relationKeys(w, id2)) delete w.relations[k];
    for (const c of Object.values(w.countries)) c.neighbors = c.neighbors.filter((n2) => n2 !== id2);
    w.dependencies = w.dependencies.filter((d) => d.lord !== id2 && d.subject !== id2);
    w.treaties = w.treaties.filter((t) => {
      if (!t.parties.includes(id2)) return true;
      t.parties = t.parties.filter((p) => p !== id2);
      delete t.signed[id2];
      delete t.ratified[id2];
      delete t.origin[id2];
      if (t.proposer === id2) t.proposer = t.parties[0] ?? "";
      if (t.breach?.by === id2) {
        t.breach = null;
        if (t.stage === "breached") t.stage = "force";
      }
      if (t.supply && (t.supply.from === id2 || t.supply.to === id2)) {
        t.supply = null;
        t.clauses = t.clauses.filter((c) => c !== "supply");
      }
      return t.parties.length > 1 && t.clauses.length > 0;
    });
    enforceTreaties(w);
    for (const o of w.organizations) {
      delete o.members[id2];
      o.permanent = o.permanent.filter((x) => x !== id2);
      o.rotating = o.rotating.filter((x) => x !== id2);
      if (o.chair === id2) o.chair = Object.keys(o.members).find((x) => o.members[x].status === "full") ?? "";
      o.resolutions = o.resolutions.filter((r) => r.proposer !== id2 && r.target !== id2);
      for (const r of o.resolutions) delete r.votes[id2];
    }
    w.organizations = w.organizations.filter((o) => Object.keys(o.members).length);
    for (const s of w.sanctions) s.senders = s.senders.filter((x) => x !== id2);
    w.sanctions = w.sanctions.filter((s) => s.target !== id2 && s.senders.length);
    w.log = w.log.filter((e) => e.actor !== id2 && e.target !== id2);
    const { cells, reports, flows, base: base2, level: level2 } = w.market;
    for (const row2 of [cells, reports, flows, base2, level2]) delete row2[id2];
    w.market.flows = Object.fromEntries(Object.entries(flows).map(([k, goods2]) => [
      k,
      Object.fromEntries(Object.entries(goods2).map(([g2, list2]) => [g2, list2.filter(([x]) => x !== id2)]))
    ]));
  }
  function renameId(w, from, to) {
    const swap = (v) => Array.isArray(v) ? v.map(swap) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k === from ? to : k.includes(">") ? k.split(">").map((p) => p === from ? to : p).join(">") : k, swap(x)])) : v === from ? to : v;
    const { goods: goods2, inputs, ...rest } = w;
    Object.assign(w, swap(rest), { goods: goods2, inputs });
  }
  function mergeCountries(w, from, into) {
    const a = w.countries[from], b = w.countries[into];
    if (!a || !b || from === into) return false;
    const size2 = a.profile.gdp + b.profile.gdp;
    for (const k of Object.keys(neutral$1)) if (k !== "x" && k !== "y") {
      if (a.profile[k] == null && b.profile[k] == null) continue;
      b.profile[k] = k === "population" ? clamp(trait(a, k) + trait(b, k), ...limits[k]) : (trait(a, k) * a.profile.gdp + trait(b, k) * b.profile.gdp) / size2;
    }
    b.profile.gdp = clamp(size2, ...limits.gdp);
    b.neighbors = [.../* @__PURE__ */ new Set([...a.neighbors, ...b.neighbors])].filter((x) => x !== from && x !== into);
    for (const c of Object.values(w.countries)) if (c.neighbors.includes(from) && c.id !== into)
      c.neighbors = [...new Set(c.neighbors.map((n2) => n2 === from ? into : n2))];
    const swap = (x) => x === from ? into : x;
    w.dependencies = w.dependencies.filter((d) => d.subject !== from);
    for (const d of w.dependencies) d.lord = swap(d.lord);
    w.dependencies = w.dependencies.filter((d) => d.lord !== d.subject);
    for (const t of w.treaties) if (t.parties.includes(from) && !t.parties.includes(into)) {
      t.parties = t.parties.map(swap);
      t.proposer = swap(t.proposer);
      for (const row2 of [t.signed, t.ratified, t.origin]) if (from in row2) {
        row2[into] = row2[from];
        delete row2[from];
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
    const { cells, base: base2 } = w.market;
    if (cells[from] && cells[into]) for (const g2 of w.goods) {
      const x = cells[from][g2.id], y = cells[into][g2.id];
      if (!x || !y) continue;
      y.price = (x.price * x.cap + y.price * y.cap) / (x.cap + y.cap || 1);
      y.cap += x.cap;
      y.stock += x.stock;
      y.orders += x.orders;
    }
    if (base2[from] && base2[into]) {
      const share2 = base2[from].gdp / (base2[from].gdp + base2[into].gdp);
      base2[into].prices += (base2[from].prices - base2[into].prices) * share2;
      for (const k of ["output", "gdp", "exports", "imports"]) base2[into][k] += base2[from][k];
    }
    removeCountry(w, from);
    for (const d of [...w.dependencies]) {
      w.dependencies = w.dependencies.filter((x) => x !== d);
      if (!linkError(w, d.lord, d.subject)) w.dependencies.push(d);
    }
    return true;
  }
  function cleanGood(input) {
    const base2 = defaultGoods.find((g2) => g2.id === input.id);
    const v = { ...base2, ...input };
    return {
      id: str$1(input.id, 40),
      name: str$1(v.name, 60),
      final: num$3(v.final, 1, 0, 1e3),
      elasticity: num$3(v.elasticity, 0.5, 0, 4),
      bulk: num$3(v.bulk, 1, 0, 4),
      tradable: num$3(v.tradable, 0.9, 0, 1),
      storable: v.storable !== false,
      loss: v.storable === false ? 1 : num$3(v.loss, 2e-3, 0, 1),
      strategic: !!v.strategic,
      essential: !!v.essential,
      specific: num$3(v.specific, 0.5, 0, 1),
      source: ["agri", "resources", "manuf", "tech", "services"].includes(v.source) ? v.source : "manuf"
    };
  }
  function setGoods(w, goods2, inputs) {
    const list2 = goods2.filter((g2, i) => g2.id && goods2.findIndex((x) => x.id === g2.id) === i).map(cleanGood);
    if (!list2.length || !list2.some((g2) => g2.final > 0)) return false;
    const ids2 = new Set(list2.map((g2) => g2.id));
    w.goods = list2;
    w.inputs = cleanInputs(list2, inputs);
    for (const t of w.treaties) if (t.supply && !ids2.has(t.supply.good)) {
      t.supply = null;
      t.clauses = t.clauses.filter((c) => c !== "supply");
    }
    w.treaties = w.treaties.filter((t) => t.clauses.length);
    for (const d of w.dependencies) if (d.supply && !ids2.has(d.supply.good)) d.supply = null;
    for (const s of w.sanctions) s.measures = s.measures.filter((m) => !m.good || ids2.has(m.good));
    w.sanctions = w.sanctions.filter((s) => s.measures.length);
    for (const c of Object.values(w.countries)) for (const row2 of [c.capacity, c.reserve])
      for (const k of Object.keys(row2)) if (!ids2.has(k)) delete row2[k];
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
    for (const id2 of Object.keys(w.countries)) {
      if (draw$1(w) > 0.06) continue;
      const near = salient(w, id2, 6);
      const b = near[Math.floor(draw$1(w) * near.length)];
      if (!b || lordOf(w, id2) === b || lordOf(w, b) === id2) continue;
      const t = target(w, id2, b), r = relation(w, id2, b);
      const risk2 = 0.1 + t.threat / 130 + (100 - closeness(w.countries[id2], w.countries[b])) / 160 + complementarity(w, id2, b) - (inForce(w, id2, b).length ? 0.25 : 0) - r.trust / 250;
      if (draw$1(w) > risk2) continue;
      const near2 = w.countries[id2].neighbors.includes(b);
      const kindsOf = near2 ? ["border", "spy", "trade", "remarks"] : ["spy", "trade", "remarks"];
      const detail = kindsOf[Math.floor(draw$1(w) * kindsOf.length)], size2 = 14 + draw$1(w) * 26;
      for (const [x, y] of [[id2, b], [b, id2]])
        shift(w, x, y, { tension: size2, affinity: -size2 * 0.8, trust: -size2 * 0.35 });
      note(w, id2, b, "incident:" + detail);
      emit(w, { kind: "incident", how: detail, actor: id2, target: b }, out);
    }
  }
  const complementarity = (w, a, b) => 0.15 * (1 - complement(w, a, b));
  function decide(w, id2, limited, out) {
    const me = w.countries[id2], list2 = [{ value: 1.6, run: () => void 0 }];
    for (const b of salient(w, id2, 6)) {
      const r = relation(w, id2, b), you = w.countries[b], need2 = dependence(w, id2, b);
      const strength2 = might(me) / (might(me) + might(you));
      const act = (k, value, third2) => {
        if (value > 0 && (!limited || routine.includes(k)) && !obstacle(w, k, id2, b, third2))
          list2.push({ value, run: () => perform(w, k, id2, b, third2, out) });
      };
      act("improve", (r.tension - 18) / 25 + need2 / 35 - Math.max(0, -r.affinity - 40) / 30);
      act("summit", 0.2 + r.trust / 90 + r.affinity / 90 + need2 / 60);
      act("embassy", 0.9 + r.affinity / 50);
      act("establish", 0.5 + r.affinity / 60 + need2 / 40);
      act("protest", (r.tension - 25) / 30 - r.affinity / 80);
      act("support", r.affinity / 45 - 0.3);
      act("relief", (45 - trait(you, "stability")) / 14 + r.affinity / 80);
      act("aid", (trait(me, "percapita") - trait(you, "percapita")) / 28 + r.affinity / 70 - 0.7);
      act("arms", r.affinity / 50 + trait(me, "military") / 80 - 1);
      act("sever", (-r.affinity - 62) / 14 + (r.tension - 68) / 18);
      act("ultimatum", (r.tension - 62) / 18 + (strength2 - 0.62) * 4 - trait(me, "democracy") / 120);
      act("recognize", r.affinity / 25 + 0.2);
      const third = me.neighbors.find((x) => x !== b && w.countries[x] && (w.relations[key(b, x)]?.tension ?? 0) > 38);
      if (third) act("mediate", r.trust / 60 + relation(w, id2, third).trust / 60 - 0.8, third);
      if (limited) continue;
      if (right(w, id2, "treaty") >= 40 && !w.treaties.some((t) => pending(t) && t.parties.includes(id2) && t.parties.includes(b))) {
        const have = new Set(inForce(w, id2, b).flatMap((t) => t.clauses));
        const names2 = r.manual === "war" ? ["peace"] : Object.keys(treatyKinds).filter((k) => k !== "custom" && k !== "peace");
        const kind = names2[Math.floor(draw$1(w) * names2.length)];
        const clauses = treatyKinds[kind].clauses;
        if (!clauses.every((c) => have.has(c)) && kind !== "resource") {
          const t = { clauses, parties: [id2, b], supply: null, term: treatyKinds[kind].term };
          const mine = appraise(w, t, id2).value, theirs = appraise(w, t, b).value;
          if (mine > 0.4 && theirs > 0) list2.push({ value: 0.6 + Math.min(1.5, mine * 0.5), run: () => propose(w, id2, [id2, b], kind, {}, out) });
        }
      }
      if (!w.sanctions.some((s) => s.target === b && s.senders.includes(id2)) && lordOf(w, id2) !== b) {
        const v = (r.tension - 52) / 16 - (r.affinity + 30) / 28 - need2 / 14 - 0.6;
        if (v > 0) list2.push({ value: v, run: () => {
          const org = membershipsOf(w, id2).find((o) => o.members[id2].status === "full" && Object.keys(o.members).length > 2);
          const measures2 = [{ type: r.tension > 78 ? "import" : "finance", level: 60 }, { type: "arms", level: 100 }];
          if (!org || !motion(w, org, id2, { kind: "sanction", target: b, measures: measures2 })) impose(w, [id2], b, measures2, {}, out);
        } });
      }
    }
    if (!limited && w.organizations.length) {
      const o = w.organizations[Math.floor(draw$1(w) * w.organizations.length)];
      if (!joinError(w, o, id2)) {
        const members2 = Object.keys(o.members);
        const warm = members2.reduce((n2, x) => n2 + relation(w, id2, x).affinity, 0) / Math.max(1, members2.length);
        list2.push({ value: 0.3 + warm / 40, run: () => void motion(w, o, id2, { kind: "admit", target: id2 }) });
      }
    }
    const options2 = list2.filter((x) => x.value > 0);
    let at2 = draw$1(w) * options2.reduce((n2, x) => n2 + Math.exp(x.value), 0);
    for (const x of options2) if ((at2 -= Math.exp(x.value)) <= 0) {
      x.run();
      return;
    }
  }
  function advance$3(w, options2) {
    const out = [];
    w.month++;
    drift(w);
    settle$2(w);
    incidents(w, out);
    advanceTreaties(w, options2.auto, out);
    advanceDependencies(w, out);
    advanceOrganizations(w, options2.auto, out);
    advanceSanctions(w, options2.auto, (id2) => conditions(w, id2).hardship, out);
    if (options2.trade !== false) advanceTrade(w, options2.growth);
    for (const id2 of Object.keys(w.countries)) if (options2.auto(id2) && draw$1(w) < 0.16) decide(w, id2, id2 === w.home, out);
    return out;
  }
  function restore$2(value) {
    const s = obj$2(value);
    if (s.version !== 1 || !Object.keys(obj$2(s.countries)).length) return null;
    const w = {
      version: 1,
      seed: Math.floor(num$3(s.seed, 1)) | 0,
      draws: Math.floor(num$3(s.draws, 0, 0)),
      serial: Math.floor(num$3(s.serial, 0, 0)),
      month: Math.floor(num$3(s.month, 0, 0)),
      home: str$1(s.home),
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
    for (const [id2, c] of Object.entries(obj$2(s.countries))) w.countries[id2] = country$1(id2, obj$2(c));
    const known2 = (v) => typeof v === "string" && !!w.countries[v];
    if (!known2(w.home)) w.home = Object.keys(w.countries)[0];
    for (const c of Object.values(w.countries)) c.neighbors = c.neighbors.filter(known2);
    const goods2 = arr$2(s.goods).map((g2) => obj$2(g2)).filter((g2) => str$1(g2.id)).map((g2) => cleanGood(g2));
    w.goods = goods2.some((g2) => g2.final > 0) ? goods2 : structuredClone(defaultGoods);
    const inputs = Object.fromEntries(Object.entries(obj$2(s.inputs)).map(([k, v]) => [k, obj$2(v)]));
    w.inputs = cleanInputs(w.goods, s.inputs ? inputs : defaultInputs);
    const goodIds = new Set(w.goods.map((g2) => g2.id));
    const supply = (v) => {
      const x = obj$2(v);
      return goodIds.has(str$1(x.good)) ? { good: str$1(x.good), share: num$3(x.share, 10, 1, 60) } : null;
    };
    for (const [k, v] of Object.entries(obj$2(s.relations))) {
      const [a, b] = k.split(">"), r = obj$2(v);
      if (!known2(a) || !known2(b) || a === b) continue;
      const base2 = relation(w, a, b);
      w.relations[k] = {
        trust: num$3(r.trust, base2.trust, 0, 100),
        affinity: num$3(r.affinity, base2.affinity, -100, 100),
        threat: num$3(r.threat, base2.threat, 0, 100),
        tension: num$3(r.tension, base2.tension, 0, 100),
        influence: num$3(r.influence, base2.influence, 0, 100),
        credit: num$3(r.credit, base2.credit, 0, 100),
        recognized: r.recognized !== false,
        embassy: r.embassy !== false,
        severed: r.severed === true,
        manual: manualOf(str$1(r.manual)) ?? "",
        events: arr$2(r.events).map(obj$2).filter((e) => known2(e.by)).slice(0, 24).map((e) => ({ month: num$3(e.month, 0), kind: str$1(e.kind, 60), by: str$1(e.by) }))
      };
    }
    for (const v of arr$2(s.dependencies)) {
      const d = obj$2(v), lord = str$1(d.lord), subject = str$1(d.subject), kind = str$1(d.kind);
      const rights = obj$2(d.rights), preset2 = kinds$1[kind] ?? kinds$1.custom;
      if (linkError(w, lord, subject) || !str$1(d.id)) continue;
      w.dependencies.push({
        id: str$1(d.id),
        lord,
        subject,
        kind: kinds$1[kind] ? kind : "custom",
        label: str$1(d.label, 60),
        rights: Object.fromEntries(rightIds.map((k, i) => [k, num$3(rights[k], preset2[0][i], 0, 100)])),
        garrison: d.garrison === true,
        tribute: num$3(d.tribute, 0, -10, 20),
        supply: supply(d.supply),
        war: d.war === true,
        loyal: num$3(d.loyal, 40, 0, 100),
        independence: num$3(d.independence, 25, 0, 100),
        demand: d.demand === "autonomy" || d.demand === "independence" ? d.demand : "",
        since: num$3(d.since, 0),
        source: d.source === "ranking" ? "ranking" : "game"
      });
    }
    const stages2 = ["negotiating", "agreed", "ratifying", "force", "rejected", "breached", "terminated", "expired"];
    const steps2 = ["executive", "legislature", "super", "referendum", "head"];
    for (const v of arr$2(s.treaties)) {
      const t = obj$2(v), parties2 = [...new Set(arr$2(t.parties).filter(known2))];
      const own2 = supply(t.supply), route2 = obj$2(t.supply);
      const cargo = own2 && parties2.includes(str$1(route2.from)) && parties2.includes(str$1(route2.to)) && route2.from !== route2.to ? { from: str$1(route2.from), to: str$1(route2.to), ...own2 } : null;
      const clauses = clauseIds.filter((c) => arr$2(t.clauses).includes(c) && (c !== "supply" || cargo));
      if (parties2.length < 2 || !clauses.length || !str$1(t.id) || !stages2.includes(str$1(t.stage))) continue;
      const mine = (row2, read2) => Object.fromEntries(Object.entries(obj$2(row2)).flatMap(([k, x]) => {
        const y = parties2.includes(k) || k.startsWith("end:") ? read2(x) : null;
        return y == null ? [] : [[k, y]];
      }));
      const breach2 = obj$2(t.breach);
      const treaty = {
        id: str$1(t.id),
        kind: treatyKinds[str$1(t.kind)] ? str$1(t.kind) : "custom",
        name: str$1(t.name, 80),
        proposer: parties2.includes(str$1(t.proposer)) ? str$1(t.proposer) : parties2[0],
        parties: parties2,
        clauses,
        supply: cargo,
        term: num$3(t.term, 0, 0, 1200),
        renewable: t.renewable !== false,
        stage: str$1(t.stage),
        rounds: num$3(t.rounds, 0, 0),
        opened: num$3(t.opened, 0),
        signed: mine(t.signed, (x) => x === true ? true : null),
        ratified: mine(t.ratified, (x) => {
          const r = obj$2(x), list2 = arr$2(r.steps).filter((k) => steps2.includes(k));
          return { steps: list2, done: list2.slice(0, arr$2(r.done).length), result: r.result === "pass" || r.result === "fail" ? r.result : "" };
        }),
        since: typeof t.since === "number" ? t.since : null,
        until: typeof t.until === "number" ? t.until : null,
        origin: mine(t.origin, (x) => ({ democracy: num$3(obj$2(x).democracy, 50, 0, 100), might: num$3(obj$2(x).might, 1, 1e-6) })),
        breach: known2(breach2.by) ? { by: breach2.by, month: num$3(breach2.month, 0) } : null,
        history: arr$2(t.history).map(obj$2).filter((h) => known2(h.by)).map((h) => ({ month: num$3(h.month, 0), kind: str$1(h.kind, 40), by: str$1(h.by), ...h.detail ? { detail: str$1(h.detail, 80) } : {} }))
      };
      if (treaty.stage === "breached" && !treaty.breach) treaty.stage = "terminated";
      if (treaty.stage === "ratifying" && parties2.some((p) => !treaty.ratified[p]?.steps.length)) treaty.stage = "agreed";
      w.treaties.push(treaty);
    }
    const measures2 = (v) => arr$2(v).map(obj$2).filter((m) => measureIds.includes(m.type) && (m.type !== "embargo" || goodIds.has(str$1(m.good)))).map((m) => ({ type: m.type, level: num$3(m.level, 50, 1, 100), ...goodIds.has(str$1(m.good)) ? { good: str$1(m.good) } : {} }));
    for (const v of arr$2(s.organizations)) {
      const o = obj$2(v), members2 = {};
      for (const [k, x] of Object.entries(obj$2(o.members))) if (known2(k)) {
        const m = obj$2(x);
        members2[k] = { status: ["full", "associate", "observer", "suspended"].includes(str$1(m.status)) ? str$1(m.status) : "full", since: num$3(m.since, 0), weight: num$3(m.weight, 1, 0, 1e6) };
      }
      if (!str$1(o.id) || !Object.keys(members2).length) continue;
      const join2 = obj$2(o.join), own2 = (x) => arr$2(x).filter((k) => known2(k) && !!members2[k]);
      w.organizations.push({
        id: str$1(o.id),
        kind: str$1(o.kind, 40),
        name: str$1(o.name, 80),
        purpose: str$1(o.purpose, 500),
        charter: str$1(o.charter, 4e3),
        members: members2,
        chair: members2[str$1(o.chair)] ? str$1(o.chair) : Object.keys(members2)[0],
        permanent: own2(o.permanent),
        rotating: own2(o.rotating),
        veto: o.veto === true,
        weight: ["equal", "population", "economy", "dues", "custom"].includes(str$1(o.weight)) ? str$1(o.weight) : "equal",
        pass: ["simple", "super", "unanimous", "double"].includes(str$1(o.pass)) ? str$1(o.pass) : "simple",
        threshold: num$3(o.threshold, 50, 0, 100),
        people: num$3(o.people, 65, 0, 100),
        dues: num$3(o.dues, 0, 0, 5),
        budget: num$3(o.budget, 0, 0),
        policies: clauseIds.filter((c) => arr$2(o.policies).includes(c)),
        council: o.council === true,
        join: { democracy: num$3(join2.democracy, 0, 0, 100), trust: num$3(join2.trust, 0, 0, 100) },
        resolutions: arr$2(o.resolutions).map(obj$2).filter((r) => str$1(r.id) && known2(r.proposer) && (!r.target || known2(r.target))).slice(0, 60).map((r) => ({
          id: str$1(r.id),
          kind: str$1(r.kind, 20),
          title: str$1(r.title, 120),
          proposer: str$1(r.proposer),
          target: str$1(r.target),
          value: str$1(r.value, 40),
          measures: measures2(r.measures),
          month: num$3(r.month, 0),
          votes: Object.fromEntries(Object.entries(obj$2(r.votes)).filter(([k, x]) => known2(k) && ["yea", "nay", "abs"].includes(x))),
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
            vetoed: arr$2(obj$2(r.result).vetoed).filter(known2)
          } : null
        }))
      });
    }
    for (const v of arr$2(s.sanctions)) {
      const x = obj$2(v), target2 = str$1(x.target), senders = [...new Set(arr$2(x.senders).filter(known2))].filter((k) => k !== target2), list2 = measures2(x.measures);
      if (!str$1(x.id) || !known2(target2) || !senders.length || !list2.length) continue;
      w.sanctions.push({
        id: str$1(x.id),
        target: target2,
        senders,
        measures: list2,
        since: num$3(x.since, 0),
        until: typeof x.until === "number" ? x.until : null,
        reason: str$1(x.reason, 200),
        org: w.organizations.some((o) => o.id === x.org) ? str$1(x.org) : ""
      });
    }
    for (const [id2, v] of Object.entries(obj$2(s.synced))) if (known2(id2)) {
      const x = obj$2(v);
      w.synced[id2] = { score: num$3(x.score, 0, 0, 1e5), relation: str$1(x.relation), bloc: str$1(x.bloc) };
    }
    w.log = arr$2(s.log).map(obj$2).filter((e) => known2(e.actor) && known2(e.target)).slice(0, 460);
    w.market = readMarket(w, s.market);
    if (!Object.keys(w.market.cells).length) openMarket(w);
    return w;
  }
  const cellKeys = ["cap", "stock", "price", "orders"];
  const reportKeys = ["start", "made", "imports", "used", "exports", "loss", "end", "need", "unmet", "planned", "buy"];
  function readMarket(w, value) {
    const m = obj$2(value), out = noMarket();
    const fine2 = (v, keys) => keys.every((k) => typeof obj$2(v)[k] === "number" && Number.isFinite(obj$2(v)[k]) && obj$2(v)[k] >= 0);
    const open2 = (v, keys) => {
      const list2 = Array.isArray(v) && v.length === keys.length ? v : [];
      return list2.length && list2.every((x) => typeof x === "number" && Number.isFinite(x) && x >= 0) ? Object.fromEntries(keys.map((k, i) => [k, list2[i]])) : null;
    };
    for (const id2 of Object.keys(w.countries)) {
      const row2 = obj$2(obj$2(m.cells)[id2]), base2 = obj$2(m.base)[id2], rep = obj$2(obj$2(m.reports)[id2]), flow = obj$2(obj$2(m.flows)[id2]);
      if (!w.goods.every((g2) => open2(row2[g2.id], cellKeys)) || !fine2(base2, ["output", "prices", "gdp", "exports", "imports"])) return noMarket();
      out.cells[id2] = Object.fromEntries(w.goods.map((g2) => [g2.id, open2(row2[g2.id], cellKeys)]));
      out.base[id2] = { ...base2 };
      out.reports[id2] = Object.fromEntries(w.goods.flatMap((g2) => {
        const r = open2(rep[g2.id], reportKeys);
        return r ? [[g2.id, r]] : [];
      }));
      out.level[id2] = num$3(obj$2(m.level)[id2], 1, 0.2, 5);
      out.flows[id2] = Object.fromEntries(w.goods.flatMap((g2) => {
        const list2 = arr$2(flow[g2.id]).filter((x) => Array.isArray(x) && !!w.countries[x[0]] && x[0] !== id2 && num$3(x[1], -1) > 0);
        return list2.length ? [[g2.id, list2.map(([k, q]) => [k, q])]] : [];
      }));
    }
    return out;
  }
  function saved$1(w) {
    const pack2 = (rows2, keys) => Object.fromEntries(Object.entries(rows2).map(([id2, row2]) => [id2, Object.fromEntries(Object.entries(row2).map(([g2, v]) => [g2, keys.map((k) => v[k])]))]));
    const { strain: _, engaged: __, ...kept } = w;
    const market = { ...w.market, cells: pack2(w.market.cells, cellKeys), reports: pack2(w.market.reports, reportKeys) };
    return JSON.parse(JSON.stringify({ ...kept, market }, (_k, v) => typeof v === "number" && !Number.isInteger(v) ? Number(v.toPrecision(7)) : v));
  }
  const index$6 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    actionIds,
    actions,
    admit,
    advance: advance$3,
    advanceTrade,
    agree,
    amend,
    answer: answer$1,
    appraise,
    autonomy,
    breach,
    breachRisk,
    budgetCost: budgetCost$1,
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
    economyInput: economyInput$1,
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
    leave: leave$1,
    lift,
    limits,
    link,
    linkError,
    linkOf,
    logistic: logistic$2,
    lordOf,
    makeCountry: country$1,
    measureIds,
    memberStatus: status,
    membersOf,
    membershipsOf,
    mergeCountries,
    might,
    motion,
    neutral: neutral$1,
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
    position: position$1,
    pressure,
    profile: profile$1,
    propose,
    ratify,
    reject,
    relation,
    removeCountry,
    requirements,
    resolutionKinds,
    resolve: resolve$1,
    response,
    restore: restore$2,
    right,
    rightIds,
    ruleFor,
    salient,
    sanctionsOn,
    saved: saved$1,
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
  const unit$2 = (id2, branch, v) => ({ id: id2, branch, men: 1, gear: 1, attack: 1, defense: 1, speed: 1, supply: 1, fuel: {}, ...v });
  const defaultCatalog = {
    version: 1,
    units: [
      unit$2("infantry", "land", { attack: 0.8, defense: 1.15, gear: 0.6, supply: 0.8, terrain: { mountain: 1.15, forest: 1.15, urban: 1.2 } }),
      unit$2("mechanized", "land", { attack: 1.2, defense: 1.1, gear: 1.6, speed: 1.6, supply: 1.3, fuel: { oil: 1 }, terrain: { mountain: 0.8, marsh: 0.75 } }),
      unit$2("armor", "land", { men: 0.6, attack: 2.2, defense: 1.3, gear: 4, speed: 1.7, supply: 1.8, fuel: { oil: 2 }, terrain: { mountain: 0.55, forest: 0.7, marsh: 0.5, urban: 0.65 } }),
      unit$2("artillery", "land", { men: 0.5, attack: 2, defense: 1.5, gear: 2.5, speed: 0.8, supply: 1.7, fuel: { oil: 0.4 } }),
      unit$2("fleet", "sea", { men: 0.5, attack: 1, defense: 1, gear: 8, speed: 2.5, supply: 1.2, fuel: { oil: 2 } }),
      unit$2("submarine", "sea", { men: 0.2, attack: 1.3, defense: 0.6, gear: 9, speed: 2, supply: 0.7, fuel: { oil: 0.7 } }),
      unit$2("fighter", "air", { men: 0.3, attack: 0.7, defense: 1.4, gear: 10, speed: 8, supply: 1.3, range: 4, fuel: { oil: 2 } }),
      unit$2("bomber", "air", { men: 0.3, attack: 1.5, defense: 0.5, gear: 12, speed: 7, supply: 1.6, range: 6, fuel: { oil: 2.6 } })
    ],
    terrains: [
      { id: "plains", move: 1, defense: 1, width: 1, supply: 1 },
      { id: "hills", move: 1.35, defense: 1.2, width: 0.8, supply: 0.85 },
      { id: "mountain", move: 2.1, defense: 1.5, width: 0.5, supply: 0.6 },
      { id: "forest", move: 1.5, defense: 1.25, width: 0.75, supply: 0.8 },
      { id: "marsh", move: 1.9, defense: 1.2, width: 0.65, supply: 0.6 },
      { id: "desert", move: 1.4, defense: 1, width: 1, supply: 0.55 },
      { id: "urban", move: 1.1, defense: 1.4, width: 0.6, supply: 1.2 }
    ]
  };
  const n$1 = (v, d, a, b) => typeof v === "number" && Number.isFinite(v) ? clamp(v, a, b) : d;
  const text$1 = (v, max = 60) => typeof v === "string" ? v.slice(0, max) : "";
  const row = (v, max) => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([, x]) => typeof x === "number" && Number.isFinite(x) && x >= 0).map(([k, x]) => [k, Math.min(max, x)]));
  function cleanCatalog(value) {
    const v = value && typeof value === "object" ? value : {};
    const seen2 = /* @__PURE__ */ new Set();
    const units2 = [];
    for (const u of Array.isArray(v.units) ? v.units : []) {
      const id2 = text$1(u?.id);
      if (!id2 || seen2.has(id2) || !["land", "sea", "air"].includes(u.branch)) continue;
      seen2.add(id2);
      units2.push({
        id: id2,
        name: text$1(u.name),
        branch: u.branch,
        men: n$1(u.men, 1, 0.01, 20),
        gear: n$1(u.gear, 1, 0, 100),
        attack: n$1(u.attack, 1, 0, 50),
        defense: n$1(u.defense, 1, 0, 50),
        speed: n$1(u.speed, 1, 0.1, 50),
        supply: n$1(u.supply, 1, 0, 20),
        fuel: row(u.fuel, 50),
        arms: text$1(u.arms) || "arms",
        range: n$1(u.range, 4, 0.5, 100),
        terrain: row(u.terrain, 5),
        requires: Array.isArray(u.requires) ? u.requires.map(String) : []
      });
    }
    const list2 = units2.some((u) => u.branch === "land") ? units2 : defaultCatalog.units.map((u) => ({ arms: "arms", ...u }));
    const places = new Map(defaultCatalog.terrains.map((t) => [t.id, t]));
    for (const t of Array.isArray(v.terrains) ? v.terrains : []) if (text$1(t?.id))
      places.set(t.id, { id: text$1(t.id), name: text$1(t.name), move: n$1(t.move, 1, 0.2, 10), defense: n$1(t.defense, 1, 0.2, 5), width: n$1(t.width, 1, 0.1, 5), supply: n$1(t.supply, 1, 0.1, 5) });
    return { version: 1, units: list2, terrains: [...places.values()] };
  }
  function content(provider = null) {
    const c = cleanCatalog(provider ? provider.catalog() : defaultCatalog);
    const units2 = new Map(c.units.map((u) => [u.id, u])), terrains = new Map(c.terrains.map((t) => [t.id, t]));
    for (const u of defaultCatalog.units) if (!units2.has(u.id)) units2.set(u.id, { arms: "arms", ...u });
    return {
      id: provider?.id ?? "",
      units: c.units,
      terrains: c.terrains,
      unit: (id2) => units2.get(id2) ?? c.units.find((u) => u.branch === "land"),
      terrain: (id2) => terrains.get(id2) ?? terrains.get("plains"),
      allowed: (country2) => {
        const list2 = provider?.access?.(country2);
        const own2 = list2 ? c.units.filter((u) => list2.includes(u.id)) : c.units;
        return own2.some((u) => u.branch === "land") ? own2 : [...own2, c.units.find((u) => u.branch === "land")];
      },
      mods: (country2) => {
        const m = provider?.modifiers?.(country2) ?? {};
        const read2 = (v) => n$1(v, 1, 0.1, 10);
        return { attack: read2(m.attack), defense: read2(m.defense), speed: read2(m.speed), supply: read2(m.supply), organization: read2(m.organization) };
      }
    };
  }
  const numbers$1 = (s) => (s.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
  const mix = (a, b, t) => a + (b - a) * t;
  function outline$1(d) {
    const out = [];
    let line2 = [], x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, last = "";
    const put = (a, b) => {
      line2.push([a, b]);
      x = a;
      y = b;
    };
    const bend = (c) => {
      const [x1, y1, x2, y2, x3, y3] = c, x0 = x, y0 = y;
      for (let k = 1; k <= 5; k++) {
        const t = k / 5, u = 1 - t;
        line2.push([
          u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
          u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3
        ]);
      }
      x = x3;
      y = y3;
      px = x2;
      py = y2;
    };
    for (const [, c, rest] of d.matchAll(/([mlhvcsqtaz])([^mlhvcsqtaz]*)/gi)) {
      const C = c.toUpperCase(), rel = c !== C;
      const v = C === "A" ? numbers$1(rest.replace(/((?:[-+]?[\d.]+(?:e[-+]?\d+)?[\s,]+){3})([01])[\s,]*([01])[\s,]*/gi, "$1 $2 $3 ")) : numbers$1(rest);
      const X = (n2) => rel ? x + n2 : n2, Y = (n2) => rel ? y + n2 : n2;
      if (C === "Z") {
        if (line2.length) {
          line2.push([sx, sy]);
          x = sx;
          y = sy;
        }
      }
      const size2 = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }[C];
      for (let i = 0; size2 && i + size2 <= v.length; i += size2) {
        const a = v.slice(i, i + size2);
        if (C === "M" && i === 0) {
          if (line2.length > 1) out.push(line2);
          const p = [X(a[0]), Y(a[1])];
          line2 = [];
          put(...p);
          sx = x;
          sy = y;
        } else if (C === "M" || C === "L") put(X(a[0]), Y(a[1]));
        else if (C === "H") put(X(a[0]), y);
        else if (C === "V") put(x, Y(a[0]));
        else if (C === "C") bend([X(a[0]), Y(a[1]), X(a[2]), Y(a[3]), X(a[4]), Y(a[5])]);
        else if (C === "S") {
          const r = /[CS]/i.test(last);
          bend([r ? 2 * x - px : x, r ? 2 * y - py : y, X(a[0]), Y(a[1]), X(a[2]), Y(a[3])]);
        } else if (C === "Q" || C === "T") {
          const r = /[QT]/i.test(last);
          const q = C === "Q" ? [X(a[0]), Y(a[1])] : [r ? 2 * x - px : x, r ? 2 * y - py : y];
          const e = C === "Q" ? [X(a[2]), Y(a[3])] : [X(a[0]), Y(a[1])];
          bend([mix(x, q[0], 2 / 3), mix(y, q[1], 2 / 3), mix(e[0], q[0], 2 / 3), mix(e[1], q[1], 2 / 3), ...e]);
          px = q[0];
          py = q[1];
        } else put(X(a[5]), Y(a[6]));
        last = C;
      }
      last = C;
    }
    if (line2.length > 1) out.push(line2);
    return out;
  }
  function transform$1(text2) {
    let m = [1, 0, 0, 1, 0, 0];
    for (const [, name, args] of (text2 ?? "").matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
      const v = numbers$1(args), r = (v[0] || 0) * Math.PI / 180;
      let n2 = [1, 0, 0, 1, 0, 0];
      if (name === "matrix" && v.length === 6) n2 = v;
      else if (name === "translate") n2 = [1, 0, 0, 1, v[0] || 0, v[1] || 0];
      else if (name === "scale") n2 = [v[0], 0, 0, v[1] ?? v[0], 0, 0];
      else if (name === "skewX") n2 = [1, 0, Math.tan(r), 1, 0, 0];
      else if (name === "skewY") n2 = [1, Math.tan(r), 0, 1, 0, 0];
      else if (name === "rotate") {
        const c2 = Math.cos(r), s = Math.sin(r), a2 = v[1] || 0, b2 = v[2] || 0;
        n2 = [c2, s, -s, c2, a2 - c2 * a2 + s * b2, b2 - s * a2 - c2 * b2];
      }
      const [a, b, c, d, e, f2] = m;
      m = [a * n2[0] + c * n2[1], b * n2[0] + d * n2[1], a * n2[2] + c * n2[3], b * n2[2] + d * n2[3], a * n2[4] + c * n2[5] + e, b * n2[4] + d * n2[5] + f2];
    }
    return m;
  }
  function points(s) {
    const a = s.attrs, v = (k) => Number(a[k]) || 0;
    let rows2 = [];
    if (s.tag === "path") rows2 = outline$1(a.d || "");
    else if (s.tag === "polygon" || s.tag === "polyline") {
      const p = numbers$1(a.points || ""), line2 = [];
      for (let i = 0; i + 1 < p.length; i += 2) line2.push([p[i], p[i + 1]]);
      if (line2.length) {
        line2.push(line2[0]);
        rows2 = [line2];
      }
    } else if (s.tag === "rect") {
      const [x, y, w, h] = [v("x"), v("y"), v("width"), v("height")];
      rows2 = [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]];
    } else {
      const rx = v("rx") || v("r"), ry = v("ry") || v("r");
      rows2 = [Array.from({ length: 25 }, (_, i) => [v("cx") + rx * Math.cos(i / 24 * 2 * Math.PI), v("cy") + ry * Math.sin(i / 24 * 2 * Math.PI)])];
    }
    if (!a.transform) return rows2;
    const m = transform$1(a.transform);
    return rows2.map((l) => l.map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]));
  }
  function middle(rows2) {
    let area = 0, best = 0, cx = 0, cy = 0;
    for (const l of rows2) {
      let s = 0, x = 0, y = 0;
      for (let i = 0; i + 1 < l.length; i++) {
        const ax = l[i][0] - l[0][0], ay = l[i][1] - l[0][1], bx = l[i + 1][0] - l[0][0], by = l[i + 1][1] - l[0][1];
        const c = ax * by - bx * ay;
        s += c;
        x += (ax + bx) * c;
        y += (ay + by) * c;
      }
      area += Math.abs(s) / 2;
      if (Math.abs(s) >= best && l.length) {
        best = Math.abs(s);
        if (best > 1e-12) {
          cx = l[0][0] + x / (3 * s);
          cy = l[0][1] + y / (3 * s);
        } else {
          cx = l.reduce((n2, p) => n2 + p[0], 0) / l.length;
          cy = l.reduce((n2, p) => n2 + p[1], 0) / l.length;
        }
      }
    }
    return { area, x: cx, y: cy };
  }
  const median$1 = (v) => v.length ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] : 0;
  const level = (v, d, max) => typeof v === "number" && Number.isFinite(v) ? clamp(v, 0, max) : d;
  function provinceData(s) {
    return s.province && typeof s.province === "object" && !Array.isArray(s.province) ? s.province : {};
  }
  const signature = (shapes, viewBox) => {
    let h = 2166136261;
    const eat = (t) => {
      for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
    };
    eat(viewBox.join(" "));
    for (const s of shapes) {
      eat(s.key);
      eat(s.attrs.d ?? JSON.stringify(s.attrs));
      if (s.attrs.transform) eat(s.attrs.transform);
      if (s.province) eat(JSON.stringify(s.province));
    }
    return shapes.length + ":" + (h >>> 0).toString(36);
  };
  function buildGraph$1(shapes, viewBox) {
    const big = Math.max(viewBox[2], viewBox[3]) || 1, n2 = shapes.length;
    const rows2 = shapes.map(points), mid = rows2.map(middle);
    const typical = Math.sqrt(median$1(mid.map((m) => m.area))) || big / 20;
    const tol = clamp(typical * 0.12, big / 4e3, big / 300);
    const grid = /* @__PURE__ */ new Map(), width = Math.ceil(big / tol) * 4 + 7;
    const cell = (x, y) => (Math.floor((y - viewBox[1]) / tol) + 2) * width + Math.floor((x - viewBox[0]) / tol) + 2;
    const walk = (i, f2) => {
      for (const l of rows2[i]) for (let k = 0; k + 1 < l.length; k++) {
        const [x, y] = l[k], [u, v] = l[k + 1], parts2 = Math.min(5e3, Math.max(1, Math.ceil(Math.hypot(u - x, v - y) / tol)));
        for (let s = 0; s < parts2; s++) f2(mix(x, u, s / parts2), mix(y, v, s / parts2));
      }
    };
    const visited = [];
    for (let i = 0; i < n2; i++) {
      const own2 = /* @__PURE__ */ new Set();
      walk(i, (x, y) => own2.add(cell(x, y)));
      visited.push([...own2]);
      for (const c of own2) {
        const at22 = grid.get(c);
        if (at22) at22.push(i);
        else grid.set(c, [i]);
      }
    }
    const touch2 = shapes.map(() => /* @__PURE__ */ new Map()), open2 = new Array(n2).fill(0);
    for (let i = 0; i < n2; i++) for (const c of visited[i]) {
      const near = /* @__PURE__ */ new Set();
      for (const dy of [-width, 0, width]) for (const dx of [-1, 0, 1]) for (const j of grid.get(c + dy + dx) ?? []) if (j !== i) near.add(j);
      if (!near.size) open2[i]++;
      for (const j of near) touch2[i].set(j, (touch2[i].get(j) ?? 0) + 1);
    }
    const at2 = new Map(shapes.map((s, i) => [s.key, i])), land2 = shapes.map(() => /* @__PURE__ */ new Set()), sea = shapes.map(() => /* @__PURE__ */ new Set());
    const join2 = (set, a, b) => {
      if (a !== b) {
        set[a].add(b);
        set[b].add(a);
      }
    };
    for (let i = 0; i < n2; i++) for (const [j, k] of touch2[i]) {
      const both = Math.min(k, touch2[j].get(i) ?? 0), edge2 = Math.min(visited[i].length, visited[j].length);
      if (both >= Math.min(5, Math.max(2, edge2 * 0.15))) join2(land2, i, j);
    }
    const data = shapes.map(provinceData);
    const keys = (v) => (Array.isArray(v) ? v : []).flatMap((k) => {
      const i = at2.get(String(k));
      return i == null ? [] : [i];
    });
    data.forEach((d, i) => {
      for (const j of keys(d.land)) join2(land2, i, j);
      for (const j of keys(d.cut)) {
        land2[i].delete(j);
        land2[j].delete(i);
      }
    });
    const far3 = (a, b) => Math.hypot(mid[a].x - mid[b].x, mid[a].y - mid[b].y);
    const hops = [];
    for (let i = 0; i < n2; i++) for (const j of land2[i]) if (j > i) hops.push(far3(i, j));
    const step2 = median$1(hops) || typical * 1.1;
    const coast = data.map((d, i) => typeof d.coast === "boolean" ? d.coast : open2[i] >= Math.max(2, visited[i].length * 0.12));
    const shores = [...coast.keys()].filter((i) => coast[i]);
    for (const i of shores) {
      const near = shores.filter((j) => j !== i && !land2[i].has(j) && far3(i, j) < step2 * 5).sort((a, b) => far3(i, a) - far3(i, b) || a - b);
      for (const j of near.slice(0, 3)) join2(sea, i, j);
    }
    data.forEach((d, i) => {
      for (const j of keys(d.sea)) {
        join2(sea, i, j);
        coast[i] = coast[j] = true;
      }
      for (const j of keys(d.cut)) {
        sea[i].delete(j);
        sea[j].delete(i);
      }
    });
    bridge(n2, land2, sea, coast, far3);
    const all = mid.reduce((s, m) => s + m.area, 0) || 1, people = data.map((d) => level(d.people, 0, 1e12));
    const known2 = people.some((v) => v > 0), sum2 = people.reduce((s, v) => s + v, 0) || 1;
    let assumed2 = 0;
    const list2 = shapes.map((s, i) => {
      const d = data[i];
      if (!d.terrain || d.infra == null) assumed2++;
      return {
        key: s.key,
        i,
        x: mid[i].x,
        y: mid[i].y,
        size: mid[i].area / all,
        people: known2 ? people[i] / sum2 : Math.sqrt(mid[i].area / all),
        terrain: typeof d.terrain === "string" ? d.terrain : "plains",
        infra: level(d.infra, 50, 100),
        coast: coast[i],
        port: coast[i] ? level(d.port, 1, 3) : 0,
        city: Math.round(level(d.city, 0, 3)),
        land: [...land2[i]].sort((a, b) => a - b),
        sea: [...sea[i]].sort((a, b) => a - b)
      };
    });
    if (!known2) {
      const s = list2.reduce((v, p) => v + p.people, 0) || 1;
      for (const p of list2) p.people /= s;
    }
    return { sign: signature(shapes, viewBox), list: list2, at: at2, step: step2, assumed: assumed2 };
  }
  function bridge(n2, land2, sea, coast, far3) {
    const root = [...Array(n2).keys()];
    const find2 = (i) => {
      while (root[i] !== i) i = root[i] = root[root[i]];
      return i;
    };
    for (let i = 0; i < n2; i++) for (const s of [land2[i], sea[i]]) for (const j of s) root[find2(i)] = find2(j);
    for (let round2 = 0; round2 < 32; round2++) {
      const groups2 = /* @__PURE__ */ new Map();
      for (let i = 0; i < n2; i++) {
        const r = find2(i);
        const g2 = groups2.get(r);
        if (g2) g2.push(i);
        else groups2.set(r, [i]);
      }
      if (groups2.size < 2) return;
      const best = /* @__PURE__ */ new Map();
      const gates = [...groups2].map(([r, g2]) => [r, g2.some((i) => coast[i]) ? g2.filter((i) => coast[i]) : g2]);
      for (let p = 0; p < gates.length; p++) for (let q = p + 1; q < gates.length; q++) for (const i of gates[p][1]) for (const j of gates[q][1]) {
        const d = far3(i, j);
        for (const r of [gates[p][0], gates[q][0]]) {
          const b = best.get(r);
          if (!b || d < b[2]) best.set(r, [i, j, d]);
        }
      }
      for (const [i, j] of best.values()) {
        if (find2(i) === find2(j)) continue;
        root[find2(i)] = find2(j);
        sea[i].add(j);
        sea[j].add(i);
        coast[i] = coast[j] = true;
      }
    }
  }
  function sketchMap(countries, seed, title) {
    let s = seed | 0;
    const random2 = () => {
      s = s + 1831565813 | 0;
      let t = Math.imul(s ^ s >>> 15, 1 | s);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    const list2 = [...countries].sort((a, b) => Number(!!b.self) - Number(!!a.self) || b.weight - a.weight).slice(0, 40);
    const top2 = Math.max(...list2.map((c) => c.weight), 1e-9);
    const quota = list2.map((c) => Math.round(3 + 9 * Math.sqrt(Math.max(0, c.weight) / top2)));
    const total2 = quota.reduce((n2, v) => n2 + v, 0), cols = Math.ceil(Math.sqrt(total2 * 2.6)), lines2 = Math.ceil(total2 * 1.55 / cols);
    const key2 = (c, r) => c + "," + r, owner = /* @__PURE__ */ new Map();
    const near = (c, r) => [[c - 1, r], [c + 1, r], ...[-1, 1].flatMap((d) => [[c + (r & 1 ? 0 : -1), r + d], [c + (r & 1 ? 1 : 0), r + d]])].filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < lines2);
    const water = /* @__PURE__ */ new Set(), want = cols * lines2 - total2;
    while (water.size < want * 0.6) {
      let c = Math.floor(random2() * cols), r = random2() < 0.5 ? 0 : lines2 - 1;
      for (let k = 0; k < lines2 && water.size < want * 0.6; k++) {
        water.add(key2(c, r));
        const p = near(c, r);
        [c, r] = p[Math.floor(random2() * p.length)];
      }
    }
    const free = () => {
      const out = [];
      for (let r = 0; r < lines2; r++) for (let c = 0; c < cols; c++) if (!owner.has(key2(c, r)) && !water.has(key2(c, r))) out.push([c, r]);
      return out;
    };
    list2.forEach((country2, i) => {
      const open2 = free();
      if (!open2.length) return;
      const target2 = i ? Math.floor(random2() * open2.length) : open2.reduce((b, p, k) => Math.hypot(p[0] - cols / 2, p[1] - lines2 / 2) < Math.hypot(open2[b][0] - cols / 2, open2[b][1] - lines2 / 2) ? k : b, 0);
      const beside = open2.filter(([c, r]) => near(c, r).some(([x, y]) => owner.has(key2(x, y))));
      const start2 = i && beside.length ? beside[Math.floor(random2() * beside.length)] : open2[target2];
      const mine = [start2];
      owner.set(key2(...start2), country2.id);
      while (mine.length < quota[i]) {
        const edge2 = mine.flatMap(([c, r]) => near(c, r)).filter(([c, r]) => !owner.has(key2(c, r)) && !water.has(key2(c, r)));
        if (!edge2.length) break;
        const score2 = (p) => near(...p).filter(([x, y]) => owner.get(key2(x, y)) === country2.id).length;
        const next = edge2.map((p) => [p, score2(p) + random2()]).sort((a, b) => b[1] - a[1])[0][0];
        owner.set(key2(...next), country2.id);
        mine.push(next);
      }
    });
    const R = 30, W = R * Math.sqrt(3), shapes = [], owners = {}, names2 = {}, count2 = {};
    for (let r = 0; r < lines2; r++) for (let c = 0; c < cols; c++) {
      const id2 = owner.get(key2(c, r));
      if (!id2) continue;
      const x = W * (c + 1 + (r & 1) / 2), y = R * (1.5 * r + 1.5), k = "h" + c + "_" + r, t = random2();
      const p = Array.from({ length: 6 }, (_, j) => [x + R * Math.cos((j * 60 - 30) * Math.PI / 180), y + R * Math.sin((j * 60 - 30) * Math.PI / 180)].map((v) => v.toFixed(2)).join(","));
      shapes.push({ key: k, tag: "polygon", attrs: { points: p.join(" ") }, province: { terrain: t < 0.5 ? "plains" : t < 0.66 ? "hills" : t < 0.82 ? "forest" : t < 0.93 ? "mountain" : t < 0.97 ? "marsh" : "desert", infra: Math.round(35 + random2() * 35) } });
      owners[k] = id2;
      count2[id2] = (count2[id2] ?? 0) + 1;
      names2[k] = (list2.find((q) => q.id === id2).name + " " + count2[id2]).trim();
    }
    return {
      format: "hemicycle-districts",
      version: 1,
      meta: { name: title },
      district: { svgMap: { viewBox: `0 0 ${Math.ceil(W * (cols + 1.5))} ${Math.ceil(R * (1.5 * lines2 + 1.5))}`, shapes }, names: { house: names2 } },
      worldMap: { version: 1, owners, colors: {}, countries: countries.map((c) => ({ id: c.id, name: c.name, self: !!c.self })) }
    };
  }
  function createTheatre(seed, home, people = 1e6) {
    return {
      version: 1,
      seed: seed | 0,
      draws: 0,
      serial: 0,
      day: 0,
      home,
      people,
      control: {},
      damage: {},
      unrest: {},
      claims: {},
      depots: [],
      grants: [],
      units: [],
      commanders: [],
      forces: {},
      wars: [],
      fronts: [],
      battles: [],
      calls: [],
      payments: [],
      barred: [],
      log: []
    };
  }
  const cache = /* @__PURE__ */ new WeakMap();
  const edge = (x, i, j) => i < j ? i * x.g.list.length + j : j * x.g.list.length + i;
  function index$5(t, e) {
    const old2 = cache.get(t);
    if (old2 && old2.g === e.g && old2.owners === e.owners) {
      if (old2.month !== e.w.month) {
        old2.month = e.w.month;
        old2.view = warView(e.w);
        old2.pass.clear();
      }
      return old2;
    }
    const { g: g2 } = e, known2 = (id2) => id2 && e.w.countries[id2] ? id2 : "";
    const own2 = g2.list.map((p) => known2(e.owners[p.key]));
    const x = {
      g: g2,
      owners: e.owners,
      own: own2,
      ctl: g2.list.map((p, i) => known2(t.control[p.key]) || own2[i]),
      line: /* @__PURE__ */ new Set(),
      units: /* @__PURE__ */ new Map(),
      foes: /* @__PURE__ */ new Map(),
      friends: /* @__PURE__ */ new Map(),
      rev: 1,
      stale: true,
      changed: /* @__PURE__ */ new Set(),
      supply: /* @__PURE__ */ new Map(),
      capital: /* @__PURE__ */ new Map(),
      held: /* @__PURE__ */ new Map(),
      view: warView(e.w),
      month: e.w.month,
      pass: /* @__PURE__ */ new Map()
    };
    cache.set(t, x);
    for (const u of t.units) if (g2.at.has(u.at)) seat(x, u, g2.at.get(u.at));
    sides(t, x);
    return x;
  }
  const forget = (t) => cache.delete(t);
  const serial = (u) => parseInt(u.id.slice(1), 36) || 0;
  function seat(x, u, i) {
    const l = x.units.get(i);
    if (!l) {
      x.units.set(i, [u]);
      return;
    }
    let k = l.length;
    while (k && serial(l[k - 1]) > serial(u)) k--;
    l.splice(k, 0, u);
  }
  function place$1(x, u, i) {
    const from = x.g.at.get(u.at), list2 = from == null ? void 0 : x.units.get(from);
    if (list2) {
      const k = list2.indexOf(u);
      if (k >= 0) list2.splice(k, 1);
      if (!list2.length) x.units.delete(from);
    }
    u.at = x.g.list[i].key;
    seat(x, u, i);
  }
  function remove(t, x, u) {
    const i = x.g.at.get(u.at), list2 = i == null ? void 0 : x.units.get(i);
    if (list2) {
      const k2 = list2.indexOf(u);
      if (k2 >= 0) list2.splice(k2, 1);
      if (!list2.length) x.units.delete(i);
    }
    const k = t.units.indexOf(u);
    if (k >= 0) t.units.splice(k, 1);
  }
  function sides(t, x) {
    x.foes.clear();
    x.friends.clear();
    for (const w of t.wars) if (w.status !== "ended") {
      for (const [p, q] of [[w.a, w.b], [w.b, w.a]]) for (const id2 of p) {
        const f2 = x.foes.get(id2) ?? /* @__PURE__ */ new Map(), m = x.friends.get(id2) ?? /* @__PURE__ */ new Set();
        for (const k of q) if (!f2.has(k) || w.status === "active") f2.set(k, w);
        for (const k of p) if (k !== id2) m.add(k);
        x.foes.set(id2, f2);
        x.friends.set(id2, m);
      }
    }
    x.line.clear();
    x.g.list.forEach((_, i) => scan(x, i));
    x.rev++;
    x.stale = true;
    x.held.clear();
    x.supply.clear();
  }
  function scan(x, i) {
    for (const j of x.g.list[i].land) {
      const k = edge(x, i, j);
      if (x.ctl[i] && x.ctl[j] && x.foes.get(x.ctl[i])?.has(x.ctl[j])) x.line.add(k);
      else x.line.delete(k);
    }
  }
  function seize(t, x, i, to) {
    const key2 = x.g.list[i].key;
    if (x.ctl[i] === to) return;
    x.ctl[i] = to;
    if (to === x.own[i] || !to) delete t.control[key2];
    else t.control[key2] = to;
    if (to === x.own[i]) delete t.unrest[key2];
    else t.unrest[key2] ??= 25;
    scan(x, i);
    x.changed.add(key2);
    x.held.clear();
    x.rev++;
    x.stale = true;
  }
  const warOf = (x, a, b) => x.foes.get(a)?.get(b);
  const fighting = (x, a, b) => warOf(x, a, b)?.status === "active";
  const allied = (x, a, b) => a === b || !!x.friends.get(a)?.has(b);
  function held(x, id2) {
    if (!x.held.size) x.ctl.forEach((c, i) => {
      const l = x.held.get(c);
      if (l) l.push(i);
      else x.held.set(c, [i]);
    });
    return x.held.get(id2) ?? [];
  }
  function mayPass(t, x, id2, i) {
    const c = x.ctl[i];
    if (!c || allied(x, id2, c)) return true;
    const k = id2 + ">" + c;
    let v = x.pass.get(k);
    if (v == null) x.pass.set(k, v = t.grants.includes(k) || x.view.transit(id2, c));
    return v;
  }
  const mayEnter = (t, x, id2, i) => mayPass(t, x, id2, i) || fighting(x, id2, x.ctl[i]) && !(id2 === t.home && x.own[i] !== id2 && t.barred.includes(warOf(x, id2, x.ctl[i]).id));
  function tell(t, out, kind, a, b, more2 = {}) {
    const e = { day: t.day, kind, a, b, ...more2 };
    t.log.unshift(e);
    if (t.log.length > 420) t.log.length = 360;
    out?.push(e);
    return e;
  }
  function capital(x, id2) {
    const c = x.capital.get(id2);
    if (c != null) return c;
    const mine = x.own.flatMap((o, i) => o === id2 ? [i] : []), P = x.g.list;
    let best = mine.find((i) => P[i].city === 3) ?? -1;
    if (best < 0 && mine.length) {
      const left = new Set(mine);
      let main = [], top2 = -1;
      while (left.size) {
        const part2 = [left.values().next().value];
        left.delete(part2[0]);
        for (let k = 0; k < part2.length; k++) for (const j of P[part2[k]].land) if (left.delete(j)) part2.push(j);
        const size2 = part2.reduce((n2, i) => n2 + P[i].people, 0);
        if (size2 > top2) {
          top2 = size2;
          main = part2;
        }
      }
      const cx = main.reduce((n2, i) => n2 + P[i].x, 0) / main.length, cy = main.reduce((n2, i) => n2 + P[i].y, 0) / main.length;
      best = main.reduce((b, i) => {
        const v = Math.hypot(P[i].x - cx, P[i].y - cy) / x.g.step - P[i].city * 1.5;
        return v < b[1] ? [i, v] : b;
      }, [main[0], Infinity])[0];
    }
    x.capital.set(id2, best);
    return best;
  }
  const citizens = (c, people) => Math.max(1e3, trait(c, "population") * people);
  const customary = (c) => 0.8 + trait(c, "military") / 28;
  function standing$1(c, people) {
    return citizens(c, people) * (1e-3 + 1e-4 * trait(c, "military"));
  }
  function enlist(t, e, id2) {
    if (t.forces[id2]) return t.forces[id2];
    const c = e.w.countries[id2], x = index$5(t, e);
    if (!c) return null;
    const men = standing$1(c, t.people), rich = trait(c, "percapita"), mil = trait(c, "military");
    const mine = x.own.flatMap((o, i) => o === id2 && x.ctl[i] === id2 ? [i] : []);
    const allowed = e.c.allowed(id2), pick2 = (b) => allowed.filter((u) => u.branch === b);
    const coast = mine.filter((i) => x.g.list[i].port > 0);
    const f2 = t.forces[id2] = {
      id: id2,
      people: t.people,
      pool: men * 0.15,
      reserve: men * (1 + mil / 40),
      kit: 0,
      level: 0,
      target: 0,
      economy: "civil",
      ration: 0,
      posture: "balance",
      rule: trait(c, "democracy") > 50 ? "lenient" : "military",
      rebuild: 0.5,
      convoy: 60,
      support: 50,
      exhaustion: 0,
      legitimacy: 50,
      rally: 0,
      loyalty: clamp(45 + (trait(c, "stability") - 50) * 0.5 + (mil - 50) * 0.15),
      influence: clamp(20 + (50 - trait(c, "democracy")) * 0.35 + (mil - 50) * 0.3),
      graft: clamp(0.35 - trait(c, "democracy") / 400 - rich / 500, 0.03, 0.5),
      dead: 0,
      wounded: 0,
      captured: 0,
      month: 0,
      last: 0,
      hidden: 0,
      cost: customary(c),
      budget: customary(c),
      debt: 0,
      due: 0,
      refugees: 0,
      hosted: 0,
      food: 1,
      fuel: 1,
      arms: 1,
      orders: {},
      audited: 0,
      disarmed: 0
    };
    if (!mine.length) return f2;
    const sea = coast.length ? pick2("sea") : [], air2 = pick2("air");
    const land2 = pick2("land").sort((a, b) => a.gear - b.gear);
    const count2 = clamp(Math.round(2 + Math.sqrt(men / 9e3)), 2, Math.min(16, Math.max(3, mine.length * 2)));
    const heavy = clamp(0.1 + (rich - 30) / 130, 0.05, 0.6);
    const plan = Array.from({ length: count2 }, (_, k) => {
      const r = (k + 0.5) / count2;
      return r < 1 - heavy || land2.length < 2 ? land2[0] : land2[1 + Math.floor((r - 1 + heavy) / heavy * (land2.length - 1) * 0.999)];
    });
    const ships = sea.length ? clamp(Math.round(Math.pow(c.profile.gdp, 0.4) / 2), 1, 5) : 0;
    const wings = air2.length ? clamp(Math.round(Math.pow(c.profile.gdp, 0.4) * (0.4 + rich / 120) / 2), 1, 5) : 0;
    const base2 = men / (plan.reduce((n2, u) => n2 + u.men, 0) + 0.25 * (ships + wings) + 0.1);
    f2.kit = c.profile.gdp * 0.012 * (0.5 + mil / 100) / Math.max(1, base2 * (plan.reduce((n2, u) => n2 + u.men * u.gear, 0) + 0.25 * 4 * (ships + wings)));
    const exposed = (i) => x.g.list[i].land.reduce((n2, j) => {
      const o = x.ctl[j];
      return o && o !== id2 ? n2 + 1 + (e.w.relations[id2 + ">" + o]?.threat ?? 30) / 40 : n2;
    }, 0);
    const posts = [...mine].sort((a, b) => exposed(b) - exposed(a) || a - b).slice(0, Math.max(1, Math.ceil(count2 * 0.7)));
    const cap = capital(x, id2);
    plan.forEach((u, k) => raise(t, x, e, id2, u.id, k % 4 === 3 ? cap : posts[k % posts.length], { men: base2 * u.men, ready: true }));
    for (let k = 0; k < ships; k++) raise(t, x, e, id2, sea[k % sea.length].id, coast[k % coast.length], { men: base2 * sea[k % sea.length].men, ready: true });
    for (let k = 0; k < wings; k++) raise(t, x, e, id2, air2[k % air2.length].id, cap, { men: base2 * air2[k % air2.length].men, ready: true });
    command$1(t, e, id2);
    return f2;
  }
  function raise(t, x, e, owner, type, i, o) {
    const c = e.w.countries[owner], f2 = t.forces[owner], k = t.units.filter((u2) => u2.owner === owner && u2.type === type).length + 1;
    const u = {
      id: nextId(t, "u"),
      owner,
      type,
      name: o.name ?? "",
      at: x.g.list[i].key,
      sea: false,
      men: o.ready ? o.men * 0.92 : 0,
      full: o.men,
      gear: o.ready ? 0.9 : 0,
      training: o.ready ? clamp(35 + trait(c, "military") * 0.4) : 12,
      morale: clamp(50 + (f2.loyalty - 50) * 0.3),
      org: o.ready ? 80 : 0,
      supply: 1,
      dug: 0,
      path: [],
      progress: 0,
      auto: o.auto ?? true,
      front: "",
      commander: "",
      orders: "hold"
    };
    if (!u.name) u.name = "#" + k;
    t.units.push(u);
    seat(x, u, i);
    return u;
  }
  function command$1(t, e, id2) {
    const own2 = t.commanders.filter((c) => c.owner === id2);
    if (id2 === t.home) for (const o of e.home.officers.slice(0, 12)) {
      const old2 = own2.find((c) => c.source === o.id);
      if (old2) {
        old2.name = o.name;
        old2.loyalty = o.loyalty;
        continue;
      }
      t.commanders.push({ id: nextId(t, "g"), owner: id2, name: o.name, skill: Math.round(35 + draw$1(t) * 45), loyalty: o.loyalty, ambition: Math.round(20 + draw$1(t) * 65), source: o.id });
    }
    let n2 = t.commanders.filter((c) => c.owner === id2).length;
    const want = Math.min(6, Math.ceil(t.units.filter((u) => u.owner === id2 && e.c.unit(u.type).branch === "land").length / 3));
    while (n2 < want) {
      n2++;
      t.commanders.push({ id: nextId(t, "g"), owner: id2, name: "", skill: Math.round(30 + draw$1(t) * 45), loyalty: Math.round(clamp(t.forces[id2].loyalty + (draw$1(t) - 0.5) * 30)), ambition: Math.round(20 + draw$1(t) * 65), source: "" });
    }
    const staff = t.commanders.filter((c) => c.owner === id2);
    const free = t.units.filter((u) => u.owner === id2 && !staff.some((c) => c.id === u.commander));
    free.forEach((u, k) => {
      u.commander = staff.length && e.c.unit(u.type).branch === "land" ? staff[k % staff.length].id : "";
    });
  }
  const leader = (t, u) => t.commanders.find((c) => c.id === u.commander);
  function strength(t, e, u, role) {
    const k = e.c.unit(u.type), m = e.c.mods(u.owner), c = leader(t, u);
    const skill = c ? 1 + (c.skill - 50) / 250 - Math.max(0, 40 - c.loyalty) / 200 : 0.94;
    return u.men / 1e3 * (0.3 + 0.7 * Math.min(1.1, u.gear)) * (role === "attack" ? k.attack * m.attack : k.defense * m.defense) * (0.6 + 0.8 * u.training / 100) * (0.5 + 0.7 * u.morale / 100) * (0.25 + 0.75 * u.org / 100) * (0.4 + 0.6 * u.supply) * skill;
  }
  function branchPower(t, e, id2, branch) {
    let n2 = 0;
    for (const u of t.units) if (u.owner === id2 && e.c.unit(u.type).branch === branch)
      n2 += (strength(t, e, u, "attack") + strength(t, e, u, "defense")) * (branch === "sea" && u.orders !== "patrol" && !u.sea ? 0.35 : 1);
    return n2;
  }
  function seaShare(t, e, x, id2) {
    const foes = [...x.foes.get(id2) ?? []].filter(([, w]) => w.status === "active").map(([k]) => k);
    if (!foes.length) return 1;
    const sum2 = (l) => l.reduce((n2, k) => n2 + branchPower(t, e, k, "sea"), 0);
    const us = sum2([id2, ...x.friends.get(id2) ?? []]), them = sum2(foes);
    return them <= 0 ? 1 : us / (us + them);
  }
  const hash = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    h ^= h >>> 15;
    h = Math.imul(h, 2246822507);
    return ((h ^ h >>> 13) >>> 0) / 4294967296;
  };
  const pace$1 = 4;
  const sailing = 1.2, boarding = 2;
  const roads = (infra, damage2) => (1.5 - infra / 125) * (1 + 0.8 * damage2);
  const far = (x, i, j) => {
    const p = x.g.list[i], q = x.g.list[j];
    return Math.min(4, Math.max(0.35, Math.hypot(p.x - q.x, p.y - q.y) / (x.g.step || 1)));
  };
  const march = (t, e, x, i, j) => {
    const p = x.g.list[j];
    return pace$1 * far(x, i, j) * e.c.terrain(p.terrain).move * roads(p.infra, t.damage[p.key] ?? 0);
  };
  function stepDays(t, e, x, u, step2 = u.path[0]) {
    const i = x.g.at.get(u.at), sign2 = step2[0], j = x.g.at.get(sign2 === "~" || sign2 === "^" ? step2.slice(1) : step2);
    if (i == null || j == null) return Infinity;
    const k = e.c.unit(u.type), speed2 = k.speed * e.c.mods(u.owner).speed * (0.5 + 0.5 * u.supply);
    if (sign2 === "^") return Math.max(1, pace$1 * far(x, i, j) / speed2);
    if (sign2 === "~") return k.branch === "sea" ? pace$1 * far(x, i, j) / speed2 : sailing * far(x, i, j) + (u.sea ? 0 : boarding);
    if (u.sea) return x.g.list[j].port > 0 && mayPass(t, x, u.owner, j) ? 1 : 4;
    return march(t, e, x, i, j) / speed2 * (mayPass(t, x, u.owner, j) ? 1 : 1.4);
  }
  class Heap {
    a = [];
    k = [];
    push(v, k) {
      const { a, k: q } = this;
      let i = a.length;
      a.push(v);
      q.push(k);
      while (i) {
        const p = i - 1 >> 1;
        if (q[p] <= k) break;
        a[i] = a[p];
        q[i] = q[p];
        i = p;
      }
      a[i] = v;
      q[i] = k;
    }
    pop() {
      const { a, k: q } = this, top2 = a[0], v = a.pop(), k = q.pop();
      if (a.length) {
        let i = 0;
        for (; ; ) {
          let c = 2 * i + 1;
          if (c >= a.length) break;
          if (c + 1 < a.length && q[c + 1] < q[c]) c++;
          if (q[c] >= k) break;
          a[i] = a[c];
          q[i] = q[c];
          i = c;
        }
        a[i] = v;
        q[i] = k;
      }
      return top2;
    }
  }
  function spread$1(n2, from, next, stop2 = -1) {
    const d = new Float64Array(n2).fill(Infinity), prev = new Int32Array(n2).fill(-1), h = new Heap(), done = new Uint8Array(n2);
    for (const [i, c] of from) if (c < d[i]) {
      d[i] = c;
      h.push(i, c);
    }
    while (h.a.length) {
      const i = h.pop();
      if (done[i]) continue;
      done[i] = 1;
      if (i === stop2) break;
      next(i, (j, c) => {
        const v = d[i] + c;
        if (v < d[j]) {
          d[j] = v;
          prev[j] = i;
          h.push(j, v);
        }
      });
    }
    return { d, prev };
  }
  const routes = /* @__PURE__ */ new WeakMap();
  function route$1(t, e, x, u, to) {
    const P = x.g.list, n2 = P.length, from = x.g.at.get(u.at);
    if (from == null || !P[to]) return null;
    const k = e.c.unit(u.type);
    if (from === to && !u.sea) return [];
    if (k.branch === "air") return mayPass(t, x, u.owner, to) && far2(x, from, to) <= (k.range ?? 4) * 2.5 ? ["^" + P[to].key] : null;
    let c = routes.get(x);
    if (!c || c.rev !== x.rev || c.day !== t.day || c.map.size > 4e3) routes.set(x, c = { rev: x.rev, day: t.day, map: /* @__PURE__ */ new Map() });
    const id2 = [u.owner, k.branch, from, u.sea ? 1 : 0, to].join();
    const old2 = c.map.get(id2);
    if (old2 !== void 0) return old2 && [...old2];
    let out = null;
    if (k.branch === "sea") {
      if (P[to].coast) {
        const r = spread$1(n2, [[from, 0]], (i, go) => {
          for (const j of P[i].sea) go(j, far(x, i, j));
        }, to);
        if (r.d[to] < Infinity) {
          out = [];
          for (let i = to; i !== from; i = r.prev[i]) out.unshift("~" + P[i].key);
        }
      }
    } else if (mayEnter(t, x, u.owner, to)) {
      const open2 = (j) => j === to || mayEnter(t, x, u.owner, j);
      const r = spread$1(2 * n2, [[u.sea ? n2 + from : from, 0]], (v, go) => {
        if (v < n2) {
          for (const j of P[v].land) if (open2(j)) go(j, march(t, e, x, v, j) * (mayPass(t, x, u.owner, j) ? 1 : 3));
          if (P[v].port > 0 && mayPass(t, x, u.owner, v)) for (const j of P[v].sea) go(n2 + j, 1.5 * boarding + sailing * far(x, v, j));
        } else {
          const i = v - n2;
          for (const j of P[i].sea) go(n2 + j, sailing * far(x, i, j));
          if (open2(i)) go(i, mayPass(t, x, u.owner, i) ? P[i].port > 0 ? 1 : 4 : 16);
        }
      }, to);
      if (r.d[to] < Infinity) {
        out = [];
        for (let v = to; r.prev[v] >= 0; v = r.prev[v]) out.unshift(v >= n2 ? "~" + P[v - n2].key : P[v].key);
      }
    }
    c.map.set(id2, out);
    return out && [...out];
  }
  const far2 = (x, i, j) => Math.hypot(x.g.list[i].x - x.g.list[j].x, x.g.list[i].y - x.g.list[j].y) / (x.g.step || 1);
  const gap = far2;
  function order(t, e, id2, to, queue2 = false) {
    const x = index$5(t, e), u = t.units.find((v) => v.id === id2), j = x.g.at.get(to);
    if (!u || j == null) return "unit";
    const k = e.c.unit(u.type);
    if (queue2 && u.path.length) {
      const last = u.path[u.path.length - 1], ghost = { ...u, at: last.replace(/^[~^]/, ""), sea: last[0] === "~" && k.branch === "land" };
      const more2 = route$1(t, e, x, ghost, j);
      if (!more2?.length) return more2 ? "same" : "route";
      u.path.push(...more2);
      return "";
    }
    const path2 = route$1(t, e, x, u, j);
    if (!path2) return k.branch === "air" ? "range" : k.branch === "land" && !mayEnter(t, x, u.owner, j) ? "access" : "route";
    if (!path2.length) {
      stop(u);
      return "same";
    }
    if (u.path[0] !== path2[0]) u.progress = 0;
    u.path = path2;
    u.orders = "move";
    return "";
  }
  function stop(u) {
    u.path = [];
    u.progress = 0;
    u.orders = u.sea ? "patrol" : "hold";
  }
  const arrival = (t, e, x, u) => {
    let days2 = -u.progress;
    const ghost = { ...u };
    for (const s of u.path) {
      days2 += stepDays(t, e, x, ghost, s);
      ghost.at = s.replace(/^[~^]/, "");
      ghost.sea = s[0] === "~";
    }
    return Math.max(1, Math.ceil(days2));
  };
  const defenders = (e, x, j, of) => (x.units.get(j) ?? []).filter((u) => !u.sea && e.c.unit(u.type).branch === "land" && fighting(x, of, u.owner));
  function heir(x, by, j) {
    const o = x.own[j];
    return o && allied(x, by, o) ? o : by;
  }
  function march1(t, e, x, out) {
    for (const u of [...t.units]) {
      if (!u.path.length || u.orders === "attack") continue;
      u.dug = 0;
      if (++u.progress < stepDays(t, e, x, u) - 1e-9) continue;
      const step2 = u.path[0], sign2 = step2[0], j = x.g.at.get(sign2 === "~" || sign2 === "^" ? step2.slice(1) : step2), b = e.c.unit(u.type).branch;
      if (j == null) {
        stop(u);
        continue;
      }
      const done = () => {
        u.path.shift();
        u.progress = 0;
        if (!u.path.length) u.orders = u.sea ? "patrol" : "hold";
      };
      if (sign2 === "^") {
        if (mayPass(t, x, u.owner, j)) {
          place$1(x, u, j);
          done();
        } else stop(u);
        continue;
      }
      if (sign2 === "~") {
        const last = u.path.length === 1;
        place$1(x, u, j);
        u.sea = b === "land" || !(last && x.g.list[j].port > 0 && mayPass(t, x, u.owner, j));
        done();
        continue;
      }
      if (!mayEnter(t, x, u.owner, j)) {
        stop(u);
        continue;
      }
      if (!mayPass(t, x, u.owner, j)) {
        if (defenders(e, x, j, u.owner).length) {
          u.orders = "attack";
          continue;
        }
        const from = x.ctl[j], war = warOf(x, u.owner, from);
        for (const v of [...x.units.get(j) ?? []]) if (v !== u && !v.sea && fighting(x, u.owner, v.owner)) escape(t, e, x, v);
        const landed = u.sea;
        u.sea = false;
        place$1(x, u, j);
        seize(t, x, j, heir(x, u.owner, j));
        tell(t, out, landed ? "landing" : x.own[j] && allied(x, u.owner, x.own[j]) ? "freed" : "taken", u.owner, from, { at: step2, ref: war?.id, n: x.g.list[j].people });
        done();
        continue;
      }
      u.sea = false;
      place$1(x, u, j);
      done();
    }
  }
  function escape(t, e, x, u) {
    const b = e.c.unit(u.type).branch, i = x.g.at.get(u.at);
    let best = -1, d = Infinity;
    for (const j of held(x, u.owner)) if (j !== i && (b !== "sea" || x.g.list[j].port > 0) && far2(x, i, j) < d) {
      d = far2(x, i, j);
      best = j;
    }
    u.gear *= 0.75;
    u.org *= 0.5;
    if (best >= 0) place$1(x, u, best);
    else if (b === "sea") u.sea = true;
    else u.men = 0;
    stop(u);
  }
  function rehome(t, e) {
    const lost = (k) => !e.g.at.has(k.replace(/^[~^]/, ""));
    if (!t.units.some((u) => lost(u.at) || u.path.some(lost)) && !t.battles.some((b) => lost(b.at)) && ![t.control, t.damage, t.unrest, t.claims].some((r) => Object.keys(r).some(lost)) && !t.depots.some(lost)) return false;
    for (const r of [t.control, t.damage, t.unrest, t.claims]) for (const k of Object.keys(r)) if (lost(k)) delete r[k];
    t.depots = t.depots.filter((k) => !lost(k));
    t.battles = t.battles.filter((b) => !lost(b.at));
    forget(t);
    const x = index$5(t, e);
    for (const u of [...t.units]) {
      if (u.path.some(lost)) stop(u);
      if (!lost(u.at)) continue;
      stop(u);
      u.sea = false;
      const sea = e.c.unit(u.type).branch === "sea", base2 = held(x, u.owner).filter((i) => !sea || x.g.list[i].port > 0), cap = capital(x, u.owner);
      const to = base2.includes(cap) ? cap : base2[0];
      if (to != null) place$1(x, u, to);
      else {
        const f2 = t.forces[u.owner];
        if (f2) f2.reserve += u.men;
        remove(t, x, u);
      }
    }
    return true;
  }
  function remap(t, merged, split2 = {}) {
    const to = (k) => merged[k] ?? k, step2 = (s) => /^[~^]/.test(s) ? s[0] + to(s.slice(1)) : to(s);
    for (const r of [t.control, t.damage, t.unrest, t.claims]) {
      for (const [k, from] of Object.entries(split2)) if (r[from] !== void 0) r[k] = structuredClone(r[from]);
      for (const k of Object.keys(r)) if (merged[k]) {
        const v = r[k], old2 = r[merged[k]];
        r[merged[k]] = typeof v === "number" && typeof old2 === "number" ? Math.max(v, old2) : Array.isArray(v) && Array.isArray(old2) ? [.../* @__PURE__ */ new Set([...old2, ...v])] : old2 ?? v;
        delete r[k];
      }
    }
    t.depots = [...new Set(t.depots.map(to))];
    for (const u of t.units) {
      u.at = to(u.at);
      u.path = u.path.map(step2).filter((s, i, l) => s.replace(/^[~^]/, "") !== (l[i - 1] ?? u.at).replace(/^[~^]/, ""));
    }
    for (const b of t.battles) {
      b.at = to(b.at);
      b.from = [...new Set(b.from.map(to))].filter((k) => k !== b.at);
    }
    for (const f2 of t.fronts) f2.cells = f2.cells.map((c) => [...new Set(c.map(to))]);
    forget(t);
  }
  function repatriate(t, e, x) {
    for (const u of t.units) {
      const i = x.g.at.get(u.at);
      if (i == null) continue;
      const base2 = held(x, u.owner), b = e.c.unit(u.type).branch;
      if (!u.sea && mayEnter(t, x, u.owner, i)) {
        if (u.path.length) stop(u);
        continue;
      }
      if (u.sea && b === "sea") {
        if (u.path.length) stop(u);
        continue;
      }
      let best = -1, d = Infinity;
      for (const j of base2) if (far2(x, i, j) < d && (b !== "sea" || x.g.list[j].port > 0)) {
        d = far2(x, i, j);
        best = j;
      }
      if (best < 0) continue;
      u.sea = false;
      place$1(x, u, best);
      stop(u);
    }
  }
  const levels$2 = [1, 1.6, 2.6, 4];
  const arming = { civil: 1, partial: 1.7, total: 2.6 }, civilian = { civil: 1, partial: 0.87, total: 0.68 };
  const decay = 3.2;
  function hubs(t, e, x, id2) {
    const P = x.g.list, mine = held(x, id2).filter((i) => x.own[i] === id2), cap = capital(x, id2);
    const root = cap >= 0 && x.ctl[cap] === id2 ? cap : mine.reduce((b, i) => b < 0 || P[i].city * 50 + P[i].infra > P[b].city * 50 + P[b].infra ? i : b, -1);
    if (root < 0) return [];
    const list2 = [root], want = Math.min(14, 1 + Math.floor(mine.length / 8));
    const d = new Map(mine.map((i) => [i, Math.hypot(P[i].x - P[root].x, P[i].y - P[root].y)]));
    while (list2.length < want) {
      let best = -1, top2 = 0;
      for (const i of mine) {
        const v = d.get(i) * (1 + P[i].city * 0.25 + P[i].infra / 200);
        if (v > top2) {
          top2 = v;
          best = i;
        }
      }
      if (best < 0) break;
      list2.push(best);
      for (const i of mine) d.set(i, Math.min(d.get(i), Math.hypot(P[i].x - P[best].x, P[i].y - P[best].y)));
    }
    const on = /* @__PURE__ */ new Set([root]), stack = [root];
    while (stack.length) for (const j of P[stack.pop()].land) if (!on.has(j) && x.ctl[j] && mayPass(t, x, id2, j)) {
      on.add(j);
      stack.push(j);
    }
    const ports = mine.some((i) => on.has(i) && P[i].port > 0), sea = seaShare(t, e, x, id2);
    const out = list2.map((i) => [i, i === root ? 1 : on.has(i) ? 0.95 : 0.3]);
    for (const k of id2 === t.home ? t.depots : []) {
      const i = x.g.at.get(k);
      if (i != null && allied(x, id2, x.ctl[i])) out.push([i, on.has(i) ? 0.95 : 0.3]);
    }
    if (ports) {
      for (const i of held(x, id2)) if (P[i].port > 0 && !on.has(i)) out.push([i, 0.35 + 0.5 * sea * Math.min(1, P[i].port / 2)]);
    }
    return out;
  }
  function reach$2(t, e, x, id2) {
    const old2 = x.supply.get(id2);
    if (old2) return old2;
    const P = x.g.list;
    const r = spread$1(P.length, hubs(t, e, x, id2).map(([i, s]) => [i, -Math.log(s)]), (i, go) => {
      for (const j of P[i].land) if (mayPass(t, x, id2, j)) {
        const p = P[j], far3 = Math.min(3, Math.hypot(p.x - P[i].x, p.y - P[i].y) / (x.g.step || 1));
        const rough = Math.sqrt(e.c.terrain(p.terrain).move) * (1.5 - p.infra / 110) * (1 + (t.damage[p.key] ?? 0) + (t.unrest[p.key] ?? 0) / 90);
        go(j, far3 * rough / decay / 1.6);
      }
    });
    const out = r.d.map((v) => Math.exp(-v));
    x.supply.set(id2, out);
    return out;
  }
  function room(t, e, x, i) {
    const p = x.g.list[i];
    return (2.5 + p.infra / 14 + p.port * 0.8) * e.c.terrain(p.terrain).supply * (1 - 0.7 * (t.damage[p.key] ?? 0));
  }
  const appetite = (e, u) => e.c.unit(u.type).supply * (0.35 + 0.65 * u.men / Math.max(1, u.full)) / e.c.mods(u.owner).supply;
  const find = (w, want, test) => w.goods.find((g2) => g2.id === want)?.id ?? w.goods.find(test)?.id ?? "";
  const foodGood = (w) => find(w, "food", (g2) => g2.source === "agri" && g2.storable);
  const armsGood = (w, want = "arms") => find(w, want, (g2) => g2.id === "arms") || find(w, want, (g2) => g2.source === "manuf" && g2.storable);
  function take(w, f2, good2, q) {
    const c = w.market.cells[f2.id]?.[good2];
    if (!good2 || !c || !(q > 0)) return 1;
    const got = Math.min(q, c.stock * (0.12 + 0.35 * f2.convoy / 100));
    c.stock -= got;
    f2.orders[good2] = (f2.orders[good2] ?? 0) + q;
    return got / q;
  }
  const active = (t, f2) => t.units.reduce((n2, u) => u.owner === f2.id ? n2 + u.men : n2, f2.pool);
  function supplyWeek(t, e, x, out) {
    const { w } = e, food = foodGood(w);
    x.supply.clear();
    const load = /* @__PURE__ */ new Map();
    for (const u of t.units) if (!u.sea) load.set(u.at, (load.get(u.at) ?? 0) + appetite(e, u));
    for (const f2 of Object.values(t.forces)) {
      const c = w.countries[f2.id];
      if (!c) continue;
      const own2 = t.units.filter((u) => u.owner === f2.id), men = active(t, f2), gdp = c.profile.gdp;
      const war = !!x.foes.get(f2.id)?.size;
      for (const g2 of Object.keys(f2.orders)) if ((f2.orders[g2] *= 0.767) < 1e-9) delete f2.orders[g2];
      const ate = take(w, f2, food, men / citizens(c, t.people) * gdp / 12 * 0.085 * 1.2 * 7 / 30);
      const fuel = {}, shells = {};
      for (const u of own2) {
        const k = e.c.unit(u.type), busy = u.orders === "attack" || t.battles.some((b) => b.at === u.at) ? 1 : u.path.length || u.orders === "patrol" ? 0.7 : war ? 0.25 : 0.08;
        for (const [g2, v] of Object.entries(k.fuel)) fuel[g2] = (fuel[g2] ?? 0) + u.men * v * f2.kit * 0.05 * busy * 7 / 30;
        if (busy === 1) {
          const g2 = armsGood(w, k.arms);
          shells[g2] = (shells[g2] ?? 0) + u.men * Math.sqrt(k.gear) * f2.kit * 0.05 * 7 / 30;
        }
      }
      const fill = (rows2) => {
        let need2 = 0, got = 0;
        for (const [g2, q] of Object.entries(rows2)) {
          const s = take(w, f2, g2, q);
          need2 += q;
          got += q * s;
          f2.due += 100 * q * s / gdp;
        }
        return need2 > 0 ? got / need2 : 1;
      };
      const burnt = fill(fuel), shot = fill(shells);
      f2.food += (ate - f2.food) * 0.5;
      f2.fuel += (burnt - f2.fuel) * 0.5;
      f2.arms += (shot - f2.arms) * 0.5;
      const stock = 0.45 + 0.55 * Math.min(1, 0.5 * f2.food + 0.2 * f2.fuel + 0.3 * f2.arms);
      const maps = [[reach$2(t, e, x, f2.id), 1], ...[...x.friends.get(f2.id) ?? []].map((k) => [reach$2(t, e, x, k), 0.85])];
      const sea = seaShare(t, e, x, f2.id);
      for (const u of own2) {
        const i = x.g.at.get(u.at), k = e.c.unit(u.type);
        if (i == null) continue;
        const path2 = u.sea ? 0.45 + 0.5 * sea : maps.reduce((m, [r, s]) => Math.max(m, r[i] * s), 0);
        const space = u.sea ? 1 : Math.min(1, room(t, e, x, i) / Math.max(0.1, load.get(u.at) ?? 1));
        const dry = Object.keys(k.fuel).length ? 0.7 + 0.3 * f2.fuel : 1;
        const goal = clamp(path2 * 1.15, 0, 1) * (0.3 + 0.7 * space) * stock * dry;
        const before = u.supply;
        u.supply += (goal - u.supply) * (goal < u.supply ? 0.45 : 0.6);
        if (u.supply < 0.3 && before >= 0.3 && f2.id === t.home) tell(t, out, "starving", f2.id, "", { at: u.at, ref: u.id });
        if (u.supply < 0.25) {
          const lost = u.men * (0.25 - u.supply) * 0.12;
          u.men -= lost;
          f2.dead += lost * 0.3;
          f2.month += lost * 0.3;
          f2.wounded += lost * 0.7;
        }
      }
      replace(t, e, x, f2);
    }
    strain$1(t, e, x);
  }
  function replace(t, e, x, f2) {
    const { w } = e, c = w.countries[f2.id], own2 = t.units.filter((u) => u.owner === f2.id);
    const wish = own2.reduce((n2, u) => n2 + Math.max(0, u.full - u.men), 0);
    const share2 = wish > 0 ? Math.min(1, f2.pool / wish) : 0;
    for (const u of own2) {
      const i = x.g.at.get(u.at), k = e.c.unit(u.type);
      if (i == null || u.orders === "attack" || !u.sea && !allied(x, f2.id, x.ctl[i]) && !mayPass(t, x, f2.id, i)) continue;
      const add = Math.min(u.full - u.men, u.full * 0.14 * u.supply, (u.full - u.men) * share2, f2.pool);
      if (add > 0) {
        u.training = (u.training * u.men + 15 * add) / (u.men + add);
        u.gear = u.gear * u.men / (u.men + add);
        u.men += add;
        f2.pool -= add;
      }
      const up2 = Math.min(1 - u.gear, 0.1 * u.supply);
      if (up2 > 1e-3 && k.gear > 0) {
        const q = up2 * u.men * k.gear * f2.kit, s = take(w, f2, armsGood(w, k.arms), q);
        u.gear += up2 * s;
        f2.due += 100 * q * s / c.profile.gdp;
      }
    }
  }
  function strain$1(t, e, x) {
    const { w } = e, next = {};
    const P = x.g.list, all = /* @__PURE__ */ new Map();
    x.own.forEach((id2, i) => {
      if (!id2) return;
      const v = all.get(id2) ?? [0, 0, 0];
      v[0] += P[i].people;
      if (x.ctl[i] !== id2) v[1] += P[i].people;
      v[2] += P[i].people * (t.damage[P[i].key] ?? 0);
      all.set(id2, v);
    });
    for (const [id2, c] of Object.entries(w.countries)) {
      const f2 = t.forces[id2], [people, lost, hurt2] = all.get(id2) ?? [1, 0, 0];
      const extra = f2 ? Math.max(0, active(t, f2) - standing$1(c, t.people) * 1.15) / (citizens(c, t.people) * 0.45) : 0;
      const load = clamp((1 - 1.1 * extra) * (1 - 0.9 * lost / people) * (1 - 0.45 * hurt2 / people), 0.15, 1);
      const goods2 = {}, ration = {};
      if (f2 && f2.economy !== "civil") for (const g2 of w.goods) {
        if (g2.id === armsGood(w)) goods2[g2.id] = arming[f2.economy];
        else if ((g2.source === "manuf" || g2.source === "tech") && !g2.strategic && !g2.essential) goods2[g2.id] = civilian[f2.economy];
      }
      if (f2?.ration) {
        for (const g2 of w.goods) if (g2.essential || g2.id === "oil") ration[g2.id] = 1 - 0.07 * f2.ration;
      }
      const demand = f2 ? { ...f2.orders } : {};
      const shipping = blockade(t, e, x, id2);
      if (load < 0.998 || Object.keys(goods2).length || Object.keys(ration).length || Object.keys(demand).length || shipping < 0.99) next[id2] = { load, goods: goods2, demand, ration, shipping };
    }
    if (Object.keys(next).length) w.strain = next;
    else delete w.strain;
  }
  function blockade(t, e, x, id2) {
    const foes = [...x.foes.get(id2) ?? []].filter(([, w]) => w.status === "active").map(([k]) => k);
    if (!foes.length) return 1;
    let raid = 0, guard = 0;
    const side = /* @__PURE__ */ new Set([id2, ...x.friends.get(id2) ?? []]);
    for (const u of t.units) {
      const k = e.c.unit(u.type);
      if (k.branch !== "sea") continue;
      const v = u.men * u.gear * (u.orders === "patrol" ? 1 : 0.2) * (0.3 + 0.7 * u.org / 100);
      if (side.has(u.owner)) guard += v * k.defense;
      else if (fighting(x, id2, u.owner)) raid += v * k.attack;
    }
    return raid > 0 ? clamp(1 - 0.85 * (raid / (raid + guard + 1e-9)) ** 1.5, 0.1, 1) : 1;
  }
  function upkeep$1(t, e, f2, war) {
    const c = e.w.countries[f2.id];
    const size2 = active(t, f2) / Math.max(1, standing$1(c, t.people));
    return customary(c) * Math.pow(Math.max(0.05, size2), 0.9) * (war ? 1.35 : 1);
  }
  const loss = 7e-3, wear$1 = 2.1;
  function air(t, e, x, at2, id2) {
    let n2 = 0;
    for (const u of t.units) {
      const k = e.c.unit(u.type);
      if (k.branch !== "air" || !allied(x, id2, u.owner)) continue;
      const i = x.g.at.get(u.at);
      if (i != null && gap(x, i, at2) <= (k.range ?? 4)) n2 += strength(t, e, u, "attack") + 0.5 * strength(t, e, u, "defense");
    }
    return n2;
  }
  function line(list2, width) {
    let used = 0, sum2 = 0;
    for (const [u, v] of [...list2].sort((a, b) => b[1] - a[1])) {
      const fit2 = clamp((width - used) / Math.max(1, u.men), 0, 1);
      sum2 += v * (fit2 + 0.3 * (1 - fit2));
      used += u.men;
    }
    return sum2;
  }
  function odds(t, e, x, at2, attack, defense, drift2 = 0) {
    const p = x.g.list[at2], ground = e.c.terrain(p.terrain), all = [...attack, ...defense];
    const mean = all.reduce((n2, u) => n2 + u.full, 0) / Math.max(1, all.length);
    const from = new Set(attack.map((u) => (u.sea ? "~" : "") + u.at)).size;
    const width = mean * 3 * ground.width * (1 + 0.5 * Math.max(0, from - 1));
    const fit2 = (u) => e.c.unit(u.type).terrain?.[p.terrain] ?? 1;
    const landing = attack.length && attack.every((u) => u.sea) ? 0.55 : 1;
    const dug = defense.length ? defense.reduce((n2, u) => n2 + u.dug, 0) / defense.length : 0;
    const fort = ground.defense * (1 + 0.45 * dug) * (1 + 0.08 * p.city);
    let A = line(attack.map((u) => [u, strength(t, e, u, "attack") * fit2(u) * (u.sea ? 0.55 : 1)]), width);
    let D = line(defense.map((u) => [u, strength(t, e, u, "defense") * fit2(u)]), width) * fort;
    const base2 = A + D || 1;
    const sky = attack.length && defense.length ? Math.tanh(1.5 * (air(t, e, x, at2, attack[0].owner) - air(t, e, x, at2, defense[0].owner)) / base2) : 0;
    A *= 1 + 0.3 * Math.max(0, sky);
    D *= 1 + 0.3 * Math.max(0, -sky);
    const raw = (l, f2) => l.reduce((n2, u) => n2 + f2(u) * u.men, 0) / Math.max(1, l.reduce((n2, u) => n2 + u.men, 0));
    const rate2 = (f2) => Math.log(Math.max(0.05, raw(attack, f2)) / Math.max(0.05, raw(defense, f2)));
    return {
      attack: A,
      defense: D,
      ratio: Math.log(Math.max(1e-6, A) / Math.max(1e-6, D)) + drift2,
      parts: !attack.length || !defense.length ? [] : [
        { key: "men", value: Math.log(Math.max(1, attack.reduce((n2, u) => n2 + u.men, 0)) / Math.max(1, defense.reduce((n2, u) => n2 + u.men, 0))) },
        { key: "gear", value: rate2((u) => 0.3 + 0.7 * u.gear) + rate2((u) => e.c.unit(u.type).gear ** 0.3) },
        { key: "training", value: rate2((u) => 0.6 + 0.8 * u.training / 100) },
        { key: "morale", value: rate2((u) => 0.5 + 0.7 * u.morale / 100) },
        { key: "org", value: rate2((u) => 0.25 + 0.75 * u.org / 100) },
        { key: "supply", value: rate2((u) => 0.4 + 0.6 * u.supply) },
        { key: "ground", value: -Math.log(fort) + Math.log(landing) },
        { key: "air", value: Math.log((1 + 0.3 * Math.max(0, sky)) / (1 + 0.3 * Math.max(0, -sky))) },
        { key: "chance", value: drift2 }
      ]
    };
  }
  const attackers = (t, x, b) => {
    const w = t.wars.find((v) => v.id === b.war), side = w?.[b.side] ?? [];
    return t.units.filter((u) => u.orders === "attack" && u.path[0] === b.at && side.includes(u.owner));
  };
  function hurt(t, u, men) {
    const n2 = Math.min(u.men, men), f2 = t.forces[u.owner];
    u.men -= n2;
    if (!f2) return n2;
    f2.dead += n2 * 0.25;
    f2.month += n2 * 0.25;
    f2.wounded += n2 * 0.65;
    f2.captured += n2 * 0.1;
    return n2;
  }
  function surrender(t, x, u, to, out) {
    const f2 = t.forces[u.owner];
    if (f2) f2.captured += u.men;
    tell(t, out, "surrender", u.owner, to, { at: u.at, n: Math.round(u.men), ref: u.id });
    remove(t, x, u);
  }
  function retreat(t, e, x, u, foe, out) {
    const i = x.g.at.get(u.at), P = x.g.list;
    let best = -1, top2 = -Infinity;
    for (const j of P[i].land) if (mayPass(t, x, u.owner, j) && x.ctl[j] && !defenders(e, x, j, u.owner).length) {
      const danger = P[j].land.filter((k) => fighting(x, u.owner, x.ctl[k])).length;
      const v = -danger + Number(x.ctl[j] === u.owner) + P[j].infra / 100;
      if (v > top2) {
        top2 = v;
        best = j;
      }
    }
    if (best < 0) return surrender(t, x, u, foe, out);
    u.gear *= 0.92;
    u.org = Math.min(u.org, 12);
    u.morale = Math.max(5, u.morale - 4);
    place$1(x, u, best);
    stop(u);
    u.orders = "retreat";
  }
  function fight(t, e, x, out) {
    for (const u of t.units) if (u.orders === "attack") {
      const j = x.g.at.get(u.path[0] ?? ""), d = j == null ? [] : defenders(e, x, j, u.owner);
      if (!d.length) {
        u.orders = u.path.length ? "move" : "hold";
        continue;
      }
      if (!t.battles.some((b) => b.at === u.path[0])) {
        const war = warOf(x, u.owner, d[0].owner);
        t.battles.push({ id: nextId(t, "b"), war: war.id, at: u.path[0], from: [], side: war.a.includes(u.owner) ? "a" : "b", start: t.day, progress: 0, drift: 0, losses: [0, 0], ratio: 0 });
        if (u.owner === t.home || d.some((v) => v.owner === t.home)) tell(t, out, "battle", u.owner, d[0].owner, { at: u.path[0], ref: war.id });
      }
    }
    for (const b of [...t.battles]) {
      const j = x.g.at.get(b.at), A = attackers(t, x, b), end = () => {
        t.battles = t.battles.filter((v) => v !== b);
      };
      if (j == null || !A.length) {
        end();
        continue;
      }
      const D = defenders(e, x, j, A[0].owner);
      if (!D.length) {
        end();
        for (const u of A) u.orders = "move";
        continue;
      }
      b.from = [...new Set(A.map((u) => u.at))];
      b.drift = 0.85 * b.drift + 0.12 * (draw$1(t) + draw$1(t) - 1);
      const o = odds(t, e, x, j, A, D, b.drift), r = clamp(o.ratio, -2.5, 2.5);
      b.ratio = o.ratio;
      b.progress = clamp(b.progress + clamp(r * 5, -7, 7), -100, 100);
      const wa = Math.exp(-0.6 * r), wd = Math.exp(0.6 * r);
      const small = Math.min(1, 2 * Math.min(A.reduce((n2, u) => n2 + u.men, 0), D.reduce((n2, u) => n2 + u.men, 0)) / Math.max(1, D.reduce((n2, u) => n2 + u.men, 0)));
      const hit = (u, k, s) => {
        const n2 = hurt(t, u, u.men * clamp(loss * s, 5e-4, 0.04));
        b.losses[k] += n2;
        u.gear = Math.max(0.05, u.gear - 6e-3 * s);
        u.org = clamp(u.org - wear$1 * Math.sqrt(s) * (1.2 - 0.4 * u.training / 100) * (1.35 - 0.5 * u.supply));
        u.morale = clamp(u.morale - 0.12 * s, 3, 100);
        u.training = Math.min(85, u.training + 0.06);
      };
      for (const u of A) hit(u, 0, wa);
      for (const u of D) hit(u, 1, wd * small);
      t.damage[b.at] = Math.min(0.95, (t.damage[b.at] ?? 0) + 6e-3);
      const foe = D[0].owner, me = A[0].owner;
      const broken = b.progress >= 100 || D.every((u) => u.org < 10);
      for (const u of D) if (broken || u.org < 6 || u.men < u.full * 0.08) retreat(t, e, x, u, me, out);
      if (!defenders(e, x, j, me).length) {
        const win = [...A].sort((p, q) => q.men - p.men)[0];
        seize(t, x, j, heir(x, win.owner, j));
        for (const u of A) {
          place$1(x, u, j);
          u.sea = false;
          u.path.shift();
          u.progress = 0;
          u.orders = u.path.length ? "move" : "hold";
          u.morale = Math.min(95, u.morale + 2);
        }
        for (const v of [...x.units.get(j) ?? []]) if (!v.sea && fighting(x, me, v.owner)) retreatBase(t, e, x, v, me, out);
        tell(t, out, "won", win.owner, foe, { at: b.at, n: Math.round(b.losses[0]), ref: b.war, detail: String(Math.round(b.losses[1])) });
        end();
        continue;
      }
      for (const u of A) if (u.org < 14 || u.men < u.full * 0.15 || b.progress <= -75) stop(u);
      if (!A.some((u) => u.orders === "attack")) {
        tell(t, out, "repelled", me, foe, { at: b.at, n: Math.round(b.losses[0]), ref: b.war, detail: String(Math.round(b.losses[1])) });
        end();
      }
    }
  }
  function retreatBase(t, e, x, u, to, out) {
    const i = x.g.at.get(u.at), b = e.c.unit(u.type).branch;
    let best = -1, d = Infinity;
    x.ctl.forEach((c, j) => {
      if (c && allied(x, u.owner, c) && (b !== "sea" || x.g.list[j].port > 0) && gap(x, i, j) < d) {
        d = gap(x, i, j);
        best = j;
      }
    });
    if (best < 0) return surrender(t, x, u, to, out);
    u.gear *= 0.75;
    u.org *= 0.5;
    place$1(x, u, best);
    stop(u);
  }
  function skirmish(t, e, x, out) {
    for (const branch of ["sea", "air"]) for (const w of t.wars) {
      if (w.status !== "active") continue;
      const open2 = (u) => branch === "sea" ? u.orders === "patrol" || u.path.length ? 1 : 0.15 : 0.5;
      const side = (ids2) => t.units.filter((u) => ids2.includes(u.owner) && e.c.unit(u.type).branch === branch);
      const A = side(w.a), B = side(w.b);
      const sum2 = (l) => l.reduce((n2, u) => n2 + open2(u) * (strength(t, e, u, "attack") + strength(t, e, u, "defense")), 0);
      const a = sum2(A), b = sum2(B);
      if (a <= 0 || b <= 0) continue;
      const heat2 = 0.03 * (0.6 + 0.8 * draw$1(t)) * Math.min(1, 3 * Math.min(a, b) / Math.max(a, b));
      for (const [list2, foe, own2] of [[A, b, a], [B, a, b]]) for (const u of list2) {
        const s = heat2 * open2(u) * clamp(Math.pow(foe / own2, 0.7), 0.2, 3);
        hurt(t, u, u.men * s * 0.4);
        u.gear = Math.max(0.02, u.gear - s);
        u.org = clamp(u.org - 60 * s);
        if (u.gear < 0.12 && u.orders === "patrol" && branch === "sea") {
          tell(t, u.owner === t.home || w.a[0] === t.home || w.b[0] === t.home ? out : void 0, "sunk", u.owner, (list2 === A ? w.b : w.a)[0], { at: u.at, ref: w.id });
          let best = -1, d = Infinity;
          const i = x.g.at.get(u.at);
          x.ctl.forEach((c, j) => {
            if (c && allied(x, u.owner, c) && x.g.list[j].port > 0 && gap(x, i, j) < d) {
              d = gap(x, i, j);
              best = j;
            }
          });
          if (best >= 0) {
            place$1(x, u, best);
            u.sea = false;
            stop(u);
          }
        }
      }
    }
    for (const u of t.units) if (u.sea && e.c.unit(u.type).branch === "land") {
      const s = seaRisk(t, e, x, u.owner);
      if (s > 0) {
        hurt(t, u, u.men * 0.12 * s);
        u.org = clamp(u.org - 15 * s);
      }
    }
    for (const u of [...t.units]) if (u.full > 0 && u.men < 1 && e.c.unit(u.type).branch !== "land" && u.gear < 0.03) remove(t, x, u);
  }
  function seaRisk(t, e, x, id2) {
    let us = 0, them = 0;
    for (const u of t.units) if (e.c.unit(u.type).branch === "sea") {
      const v = strength(t, e, u, "attack") * (u.orders === "patrol" ? 1 : 0.35);
      if (allied(x, id2, u.owner)) us += v;
      else if (fighting(x, id2, u.owner)) them += v;
    }
    return them > 0 ? them / (us + them) : 0;
  }
  function recover(t, e, x) {
    const hot = new Set(t.battles.map((b) => b.at));
    for (const u of t.units) {
      const f2 = t.forces[u.owner];
      if (!f2) continue;
      const m = e.c.mods(u.owner), busy = u.orders === "attack" || hot.has(u.at);
      const top2 = clamp(30 + 0.4 * u.morale + 0.35 * u.training + 10 * m.organization, 20, 100);
      if (!busy) {
        if (u.org < top2) u.org = Math.min(top2, u.org + (u.path.length ? 1 : 2.6) * u.supply * m.organization);
        if (u.orders === "retreat" && u.org > 30) u.orders = "hold";
        if (!u.path.length) u.dug = Math.min(1, u.dug + 0.04);
      } else u.dug = Math.max(0.2, u.dug - 0.01);
      const mood2 = clamp(50 + (f2.support - 50) * 0.3 + (f2.loyalty - 50) * 0.2 + (u.supply - 0.7) * 45 - f2.exhaustion * 0.2, 5, 95);
      u.morale += (mood2 - u.morale) * 0.012;
    }
  }
  function refront(t, x) {
    const n2 = x.g.list.length, pairs2 = /* @__PURE__ */ new Map();
    for (const k of x.line) {
      let i = Math.floor(k / n2), j = k % n2;
      if (x.ctl[i] > x.ctl[j]) [i, j] = [j, i];
      const id2 = x.ctl[i] + ">" + x.ctl[j], l = pairs2.get(id2);
      if (l) l.push([i, j]);
      else pairs2.set(id2, [[i, j]]);
    }
    const old2 = t.fronts, next = [];
    for (const [id2, edges] of [...pairs2].sort((p, q) => p[0] < q[0] ? -1 : 1)) {
      const [a, b] = id2.split(">"), left = new Set(edges.flat()), mine = new Set(edges.map((v) => v[0]));
      for (const s of [...left].sort((p, q) => p - q)) {
        if (!left.delete(s)) continue;
        const part2 = [s];
        for (let k = 0; k < part2.length; k++) for (const j of x.g.list[part2[k]].land) if (left.delete(j)) part2.push(j);
        const keys = (f22) => part2.filter(f22).map((i) => x.g.list[i].key);
        const f2 = { id: "", a, b, cells: [keys((i) => mine.has(i)), keys((i) => !mine.has(i))], plan: {} };
        if (f2.cells[0].length && f2.cells[1].length) next.push(f2);
      }
    }
    const used = /* @__PURE__ */ new Set();
    for (const f2 of next) {
      const all = /* @__PURE__ */ new Set([...f2.cells[0], ...f2.cells[1]]);
      let best, top2 = 0;
      for (const o of old2) if (o.a === f2.a && o.b === f2.b && !used.has(o.id)) {
        const v = [...o.cells[0], ...o.cells[1]].filter((k) => all.has(k)).length + 0.1;
        if (v > top2) {
          top2 = v;
          best = o;
        }
      }
      if (best) {
        f2.id = best.id;
        f2.plan = best.plan;
      } else {
        let k = 1;
        while (used.has(`${f2.a}>${f2.b}#${k}`) || old2.some((o) => o.id === `${f2.a}>${f2.b}#${k}`)) k++;
        f2.id = `${f2.a}>${f2.b}#${k}`;
      }
      used.add(f2.id);
    }
    t.fronts = next;
    x.stale = false;
  }
  function frontPower(t, e, x, f2, id2) {
    const cells = new Set(f2.cells[f2.a === id2 ? 0 : 1]);
    let n2 = 0, units2 = 0;
    for (const u of t.units) if (cells.has(u.at) && !u.sea && allied(x, id2, u.owner) && e.c.unit(u.type).branch === "land") {
      n2 += strength(t, e, u, "attack") + strength(t, e, u, "defense");
      units2++;
    }
    return { power: n2, units: units2 };
  }
  const landPower = (t, e, id2) => t.units.reduce((n2, u) => u.owner === id2 && e.c.unit(u.type).branch === "land" ? n2 + strength(t, e, u, "attack") + strength(t, e, u, "defense") : n2, 0);
  const boldness = { defend: 1.05, balance: 0.42, attack: 0.05 };
  function command(t, e, x, id2) {
    const f2 = t.forces[id2], P = x.g.list;
    const own2 = t.units.filter((u) => u.owner === id2 && (u.auto || id2 === t.home && e.direct === false)), land2 = own2.filter((u) => e.c.unit(u.type).branch === "land");
    if (!own2.length) return;
    const war = [...x.foes.get(id2) ?? []].some(([, w]) => w.status === "active");
    const cap = capital(x, id2), at2 = (u) => x.g.at.get(u.at) ?? -1;
    sail(t, e, x, id2, own2, war);
    if (!war) {
      for (const u of land2) if (!u.path.length && u.orders === "attack") stop(u);
      return;
    }
    for (const b of t.battles) {
      const mine = land2.filter((u) => u.orders === "attack" && u.path[0] === b.at);
      if (b.ratio < -0.55 && mine.length) mine.forEach(stop);
    }
    const fronts = t.fronts.filter((v) => allied(x, id2, v.a) || allied(x, id2, v.b));
    const side = (v) => allied(x, id2, v.a) ? 0 : 1;
    const weight2 = fronts.map((v) => {
      const k = side(v), lead = k ? v.b : v.a, foe = k ? v.a : v.b;
      if (v.plan[id2]?.mode === "withdraw") return 0;
      const danger = frontPower(t, e, x, v, foe).power / Math.max(1, landPower(t, e, foe));
      return (v.plan[id2]?.weight ?? 1) * (1 + 3 * danger + v.cells[k].length / 6) * (lead === id2 ? 1 : 0.45);
    });
    const all = weight2.reduce((n2, v) => n2 + v, 0);
    const free = land2.filter((u) => u.orders !== "attack" && !(u.orders === "retreat"));
    const load = /* @__PURE__ */ new Map();
    for (const u of t.units) if (!u.sea && e.c.unit(u.type).branch === "land" && allied(x, id2, u.owner)) {
      const end = u.path.length && u.path[u.path.length - 1][0] !== "~" ? x.g.at.get(u.path[u.path.length - 1]) ?? at2(u) : at2(u);
      load.set(end, (load.get(end) ?? 0) + 1);
    }
    const guard = fronts.length && free.length > 4 ? [...free].sort((p, q) => p.org - q.org)[0] : void 0;
    const quota = new Map(fronts.map((v, i) => [v.id, all ? Math.round((free.length - Number(!!guard)) * weight2[i] / all) : 0]));
    const count2 = /* @__PURE__ */ new Map();
    for (const u of free) if (u.front && quota.has(u.front)) count2.set(u.front, (count2.get(u.front) ?? 0) + 1);
    else u.front = "";
    for (const u of free) {
      if (u === guard) {
        u.front = "";
        if (at2(u) !== cap && !u.path.length && cap >= 0 && x.ctl[cap] === id2) order(t, e, u.id, P[cap].key);
        continue;
      }
      if (u.front && (count2.get(u.front) ?? 0) > quota.get(u.front) + 1) {
        count2.set(u.front, count2.get(u.front) - 1);
        u.front = "";
      }
      if (!u.front) {
        let best, top2 = -Infinity;
        for (const v of fronts) {
          const c = x.g.at.get(v.cells[side(v)][0]);
          const lack = quota.get(v.id) - (count2.get(v.id) ?? 0);
          const s = lack * 2 - gap(x, at2(u), c) * 0.3;
          if (lack > -1 && s > top2) {
            top2 = s;
            best = v;
          }
        }
        if (best) {
          u.front = best.id;
          count2.set(best.id, (count2.get(best.id) ?? 0) + 1);
        }
      }
    }
    const busy = /* @__PURE__ */ new Set();
    fronts.forEach((v) => {
      const k = side(v), cells = v.cells[k].map((c) => x.g.at.get(c)), other = new Set(v.cells[1 - k].map((c) => x.g.at.get(c)));
      const plan = v.plan[id2]?.mode ?? "", team = free.filter((u) => u.front === v.id);
      if (plan === "withdraw") {
        for (const u of team) if (cells.includes(at2(u))) {
          const back = P[at2(u)].land.find((j) => x.ctl[j] === id2 && !cells.includes(j));
          if (back != null && !u.path.length) order(t, e, u.id, P[back].key);
        }
        return;
      }
      const bold = plan === "attack" ? 0.05 : plan === "hold" ? 9 : boldness[f2.posture] + Math.max(0, f2.exhaustion - 50) / 120 + (trait(e.w.countries[id2], "democracy") - 50) / 400;
      const ready = team.filter((u) => !u.path.length && u.org > 45 && u.supply > 0.4 && u.men > u.full * 0.4 && cells.includes(at2(u)));
      let focus = -1;
      if (bold < 5) {
        const goals2 = [...other].map((j) => {
          const from = ready.filter((u) => !busy.has(u) && P[j].land.includes(at2(u)));
          const D = defenders(e, x, j, id2);
          const r = !from.length ? -9 : D.length ? odds(t, e, x, j, from, D).ratio : 3;
          const prize = (x.own[j] && allied(x, id2, x.own[j]) ? 0.5 : 0) + P[j].city * 0.15 + (t.claims[P[j].key]?.includes(id2) ? 0.4 : 0);
          return { j, from, D, r, v: r + prize };
        });
        if (f2.posture === "attack" || plan === "attack") focus = goals2.reduce((m, g2) => {
          const s = g2.v > -8 ? g2.v : -3 - g2.D.length;
          return s > m[1] ? [g2.j, s] : m;
        }, [-1, -Infinity])[0];
        const open2 = goals2.filter((g2) => g2.r > bold).sort((p, q) => q.v - p.v || p.j - q.j);
        let left = Math.max(1, Math.ceil(open2.length * (f2.posture === "attack" || plan === "attack" ? 0.7 : 0.4)));
        for (const g2 of open2) {
          if (!left) break;
          const from = g2.from.filter((u) => !busy.has(u)).sort((p, q) => strength(t, e, q, "attack") - strength(t, e, p, "attack"));
          const send = [];
          for (const u of from) {
            const stay = (load.get(at2(u)) ?? 1) - send.filter((s) => at2(s) === at2(u)).length;
            if (stay <= 1 && g2.D.length && !(g2.r > bold + 0.5)) continue;
            send.push(u);
            if (!g2.D.length || odds(t, e, x, g2.j, send, g2.D).ratio > bold + 0.45 && send.length > 1) break;
          }
          if (!send.length || g2.D.length && odds(t, e, x, g2.j, send, g2.D).ratio < bold) continue;
          for (const u of send) if (!order(t, e, u.id, P[g2.j].key)) busy.add(u);
          left--;
        }
      }
      for (const u of team) {
        if (busy.has(u) || u.path.length) continue;
        const i = at2(u), here = cells.includes(i);
        if (here && ((load.get(i) ?? 1) <= 1 + Math.floor(team.length / Math.max(1, cells.length)) ? focus < 0 || (load.get(i) ?? 1) < 2 : false)) continue;
        let best = -1, top2 = Infinity;
        for (const c of cells) {
          if (!mayPass(t, x, id2, c)) continue;
          const danger = P[c].land.reduce((n2, j) => n2 + (other.has(j) ? 0.15 + defenders(e, x, j, id2).length * 0.35 : 0), 0) + P[c].city * 0.2 + (focus >= 0 && P[c].land.includes(focus) ? 3.4 : 0);
          const s = (load.get(c) ?? 0) * 1.6 - danger + gap(x, i, c) * 0.25;
          if (s < top2) {
            top2 = s;
            best = c;
          }
        }
        if (best < 0 || best === i || here && top2 > (load.get(i) ?? 1) * 1.6 - 2.2) continue;
        if (!order(t, e, u.id, P[best].key)) {
          load.set(i, (load.get(i) ?? 1) - 1);
          load.set(best, (load.get(best) ?? 0) + 1);
        }
      }
    });
    if (!fronts.length || f2.posture === "attack" && free.length > 6) invade(t, e, x, id2, free.filter((u) => !busy.has(u) && !u.path.length));
  }
  function sail(t, e, x, id2, own2, war) {
    const P = x.g.list;
    for (const u of own2) {
      const k = e.c.unit(u.type), i = x.g.at.get(u.at);
      if (k.branch === "land" || u.path.length) continue;
      if (k.branch === "sea") {
        const fit2 = u.gear > 0.45 && u.org > 35;
        if (war && fit2 && !u.sea && P[i].sea.length) {
          u.sea = true;
          u.orders = "patrol";
        } else if (u.sea && (!war || !fit2)) {
          let best2 = -1, d = Infinity;
          for (const j of held(x, id2)) if (P[j].port > 0 && gap(x, i, j) < d) {
            d = gap(x, i, j);
            best2 = j;
          }
          if (best2 === i) {
            u.sea = false;
            stop(u);
          } else if (best2 >= 0) order(t, e, u.id, P[best2].key);
        }
        continue;
      }
      if (!war || !t.fronts.length) continue;
      const range2 = k.range ?? 4, near = (j) => t.fronts.reduce((n2, v) => allied(x, id2, v.a) || allied(x, id2, v.b) ? Math.min(n2, gap(x, j, x.g.at.get(v.cells[0][0]))) : n2, Infinity);
      const now2 = near(i);
      if (now2 <= range2 * 0.8 || now2 === Infinity) continue;
      let best = -1, top2 = now2;
      for (const j of held(x, id2)) {
        const d = near(j);
        if (d < top2 && d > 1.2 && P[j].infra >= 30 && route$1(t, e, x, u, j)?.length) {
          top2 = d;
          best = j;
        }
      }
      if (best >= 0) order(t, e, u.id, P[best].key);
    }
  }
  function invade(t, e, x, id2, free) {
    const f2 = t.forces[id2], P = x.g.list;
    if (f2.posture === "defend" || seaShare(t, e, x, id2) < 0.58 || free.length < 3 || t.units.some((u) => u.owner === id2 && u.sea && e.c.unit(u.type).branch === "land")) return;
    const wars = t.wars.filter((w) => w.status === "active" && (w.a.includes(id2) || w.b.includes(id2)));
    if (!wars.some((w) => w.a.includes(id2) ? w.goal !== "punish" || f2.posture === "attack" : w.score > 10 || f2.posture === "attack")) return;
    const ready = free.filter((u) => u.org > 60 && u.supply > 0.5 && u.men > u.full * 0.7);
    const team = ready.slice(0, Math.max(2, Math.ceil(ready.length * 0.45)));
    if (team.length < 2) return;
    const from = x.g.at.get(team[0].at);
    let best = -1, top2 = -Infinity;
    P.forEach((p, j) => {
      if (!p.coast || !x.ctl[j] || !fighting(x, id2, x.ctl[j])) return;
      const v = p.port * 0.5 + p.city * 0.3 - defenders(e, x, j, id2).length * 2 - gap(x, from, j) * 0.12 + (x.own[j] === id2 ? 1 : 0);
      if (v > top2) {
        top2 = v;
        best = j;
      }
    });
    if (best >= 0) for (const u of team) order(t, e, u.id, P[best].key);
  }
  function govern$1(t, e, x, id2) {
    const f2 = t.forces[id2];
    e.w.countries[id2];
    const foes = [...x.foes.get(id2) ?? []];
    const war = foes.some(([, w]) => w.status === "active");
    if (!war) {
      if (!foes.length) {
        f2.target = 0;
        f2.economy = "civil";
        f2.ration = 0;
        f2.posture = "balance";
      }
      return;
    }
    const us = landPower(t, e, id2) + [...x.friends.get(id2) ?? []].reduce((n2, k) => n2 + landPower(t, e, k), 0);
    const them = foes.reduce((n2, [k]) => n2 + landPower(t, e, k), 0);
    const ratio = Math.log((us + 1) / (them + 1)), home = held(x, id2).filter((i) => x.own[i] === id2).length / Math.max(1, x.own.filter((o) => o === id2).length);
    const need2 = (ratio < 0.5 ? 1 : 0) + (ratio < -0.2 ? 1 : 0) + (home < 0.85 ? 1 : 0) + (foes[0]?.[1] && t.day - foes[0][1].start > 200 ? 1 : 0);
    const cap = f2.support < 25 || f2.exhaustion > 75 ? 1 : f2.support < 40 ? 2 : 3;
    f2.target = Math.max(f2.level - 1, Math.min(cap, id2 === t.home ? e.cap ?? 3 : 3, Math.max(1, need2)));
    f2.economy = f2.target >= 3 && f2.exhaustion < 70 ? "total" : f2.target >= 1 ? "partial" : "civil";
    f2.ration = f2.food < 0.6 ? 3 : f2.food < 0.8 ? 2 : f2.economy === "total" ? 1 : 0;
    f2.convoy = clamp(60 + 25 * (1 - home) - f2.exhaustion * 0.15, 30, 95);
    f2.posture = home < 0.8 || ratio < -0.35 || f2.exhaustion > 65 ? "defend" : f2.support > 20 && (ratio > 0.45 || ratio > -0.25 && f2.exhaustion < 40 && foes.some(([, w]) => w.a[0] === id2 && w.goal !== "defense")) ? "attack" : "balance";
    expand(t, e, x, id2);
  }
  function expand(t, e, x, id2) {
    const f2 = t.forces[id2], own2 = t.units.filter((u) => u.owner === id2);
    const lack = own2.reduce((n2, u) => n2 + Math.max(0, u.full - u.men), 0), cap = capital(x, id2);
    if (own2.length >= 40 || cap < 0) return;
    const types = e.c.allowed(id2).filter((u) => u.branch === "land").sort((a, b) => a.gear - b.gear);
    const at2 = x.ctl[cap] === id2 ? cap : [...held(x, id2)].sort((a, b) => x.g.list[b].city - x.g.list[a].city || a - b)[0];
    for (let k = 0; k < 3 && at2 != null; k++) {
      const kind = f2.arms > 0.75 && draw$1(t) < 0.35 ? types[Math.floor(draw$1(t) * types.length)] : types[0];
      const men = kind.men * size(t, e, id2);
      if (f2.pool - lack <= men * (0.8 + k) || f2.arms < 0.35) break;
      raise(t, x, e, id2, kind.id, at2, { men });
    }
  }
  function size(t, e, id2) {
    const l = t.units.filter((u) => u.owner === id2 && e.c.unit(u.type).branch === "land");
    return l.length ? l.reduce((n2, u) => n2 + u.full, 0) / l.reduce((n2, u) => n2 + e.c.unit(u.type).men, 0) : Math.max(50, standing$1(e.w.countries[id2], t.people) / 5);
  }
  function muster(t, e, x, id2) {
    const f2 = t.forces[id2], c = e.w.countries[id2], war = [...x.foes.get(id2) ?? []].length > 0;
    if (f2.level < f2.target) f2.level++;
    else if (f2.level > f2.target) f2.level--;
    const goal = standing$1(c, t.people) * levels$2[f2.level], gapTo = goal - active(t, f2);
    const pace2 = (0.18 + 0.2 * trait(c, "infra") / 100) * (0.55 + 0.45 * clamp(f2.support) / 50 * 0.9) * (1 - 0.5 * f2.graft);
    if (gapTo > 0 && (!war || held(x, id2).length)) {
      const n2 = Math.min(f2.reserve, gapTo * clamp(pace2, 0.05, 0.6));
      f2.reserve -= n2;
      f2.pool += n2;
    } else if (gapTo < 0) {
      const spare = Math.min(f2.pool, -gapTo);
      f2.pool -= spare;
      f2.reserve += spare;
      if (f2.level === 0 && !war) {
        for (const u of t.units) if (u.owner === id2 && u.full > 0) {
          const cut2 = Math.min(u.men * 0.12, Math.max(0, active(t, f2) - goal) * u.men / Math.max(1, active(t, f2)));
          u.men -= cut2;
          f2.reserve += cut2;
        }
      }
    }
    const back = f2.wounded * 0.12;
    f2.wounded -= back;
    f2.pool += back * 0.7;
    f2.reserve += back * 0.1;
    const ceiling2 = standing$1(c, t.people) * 1.6 * (1 + trait(c, "military") / 60);
    f2.reserve += Math.max(0, ceiling2 - f2.reserve) * 6e-3;
    if (f2.level === 0) f2.pool = Math.max(0, f2.pool);
  }
  const basis = { attack: 88, treaty: 72, ally: 66, rights: 52, claim: 44, incident: 34, none: 12 };
  function legitimacy(t, e, a, b, cause, goal) {
    const c = e.w.countries[a], d = e.w.countries[b], r = relation(e.w, a, b);
    const parts2 = [
      { key: "cause", value: basis[cause] },
      { key: "threat", value: (r.threat - 40) * 0.25 },
      { key: "kinship", value: -(closeness(c, d) - 50) * 0.18 * (trait(c, "democracy") / 60) },
      { key: "goal", value: goal === "defense" ? 8 : goal === "territory" ? -7 * trait(c, "democracy") / 60 : goal === "regime" ? -5 : 0 },
      { key: "pact", value: e.w.treaties.some((v) => v.stage === "force" && v.clauses.includes("nonaggression") && v.parties.includes(a) && v.parties.includes(b)) ? -22 : 0 }
    ];
    return { value: clamp(parts2.reduce((n2, p) => n2 + p.value, 0), 2, 98), parts: parts2 };
  }
  function causes(t, e, a, b) {
    const x = index$5(t, e), r = e.w.relations[a + ">" + b], out = [];
    if (x.g.list.some((p, i) => x.own[i] === b && t.claims[p.key]?.includes(a))) out.push("claim");
    if (r?.events.some((v) => v.kind.startsWith("incident") && e.w.month - v.month <= 12) || (r?.tension ?? 0) > 70) out.push("incident");
    if (t.wars.some((w) => w.status === "active" && (w.a.includes(b) && w.b.some((k) => status$1(e.w, a, k) === "ally") || w.b.includes(b) && w.a.some((k) => status$1(e.w, a, k) === "ally")))) out.push("ally");
    const d = e.w.countries[b];
    if (trait(d, "democracy") < 30 && trait(d, "stability") < 40) out.push("rights");
    return [...out, "none"];
  }
  function declareError(t, e, a, b) {
    const x = index$5(t, e);
    if (a === b || !e.w.countries[a] || !e.w.countries[b]) return "country";
    if (x.foes.get(a)?.has(b)) return t.wars.some((w) => w.status === "truce" && [...w.a, ...w.b].includes(a) && [...w.a, ...w.b].includes(b)) ? "truce" : "war";
    if (!x.own.includes(a) || !x.own.includes(b)) return "map";
    if (x.friends.get(a)?.has(b)) return "self";
    const lord = lordOf(e.w, a);
    return lord && lord !== b && (e.w.dependencies.find((d) => d.subject === a)?.rights.military ?? 100) < 50 ? "rights" : "";
  }
  function declare(t, e, a, b, cause, goal, out = [], vote = 0) {
    const { w } = e, x = index$5(t, e), just = legitimacy(t, e, a, b, cause, goal).value;
    const war = {
      id: nextId(t, "w"),
      start: t.day,
      month: w.month,
      a: [a],
      b: [b],
      cause,
      goal,
      legitimacy: just,
      status: "active",
      until: 0,
      score: 0,
      history: [[t.day, 0]],
      offer: null,
      deal: null,
      result: "",
      end: 0,
      vote
    };
    t.wars.unshift(war);
    if (w.relations[a + ">" + b]?.manual !== "war") setManual(w, a, b, "war");
    enter(t, e, a, just, cause === "none" ? 4 : 9);
    enter(t, e, b, 90, 16);
    sides(t, x);
    for (const k of Object.keys(w.countries)) if (k !== a && k !== b && w.relations[k + ">" + a]) {
      const s = (55 - just) / 55;
      if (s > 0) shift(w, k, a, { trust: -12 * s, credit: -10 * s, threat: 14 * s, affinity: -8 * s * closeness(w.countries[k], w.countries[b]) / 50 });
    }
    tell(t, out, "declared", a, b, { ref: war.id, detail: cause });
    const view = x.view;
    const ask = (k, side, toward, foe, duty) => {
      if (war.a.includes(k) || war.b.includes(k) || !x.own.includes(k) || x.foes.get(k)?.has(toward)) return;
      if (k === t.home && !e.auto(k)) {
        t.calls.push({ war: war.id, by: toward, side, until: t.day + 30 });
        tell(t, out, "call", toward, k, { ref: war.id });
        return;
      }
      const r = relation(w, k, toward), c = w.countries[k];
      const p = logistic$2(1.1 + (r.trust - 50) / 20 + (trait(c, "democracy") - 50) / 60 - dependence(w, k, foe) / 35 - (side === "a" ? (60 - just) / 30 : 0));
      if (draw$1(t) < p) join(t, e, war, k, side, out);
      else {
        tell(t, out, "refused", k, toward, { ref: war.id });
        shift(w, toward, k, { trust: -18, affinity: -12, credit: -16 });
      }
    };
    for (const d of view.obligations(b, a)) ask(d.id, "b", b, a);
    for (const k of Object.keys(w.countries)) if (k !== a && k !== b && view.joins(k, a)) ask(k, "a", a, b);
    return war;
  }
  function enter(t, e, id2, just, rally) {
    const f2 = enlist(t, e, id2);
    if (!f2) return;
    f2.legitimacy = f2.rally || f2.exhaustion > 5 ? (f2.legitimacy + just) / 2 : just;
    f2.rally = Math.max(f2.rally, rally * (0.5 + just / 100));
    f2.support = clamp(0.35 * f2.support + 0.45 * just + 0.2 * trait(e.w.countries[id2], "approval") + f2.rally * 0.5);
  }
  function join(t, e, war, id2, side, out = []) {
    if (war.status === "ended" || war.a.includes(id2) || war.b.includes(id2)) return false;
    const x = index$5(t, e), foes = side === "a" ? war.b : war.a;
    war[side].push(id2);
    for (const k of foes) setManual(e.w, id2, k, "war");
    enter(t, e, id2, side === "b" ? 74 : Math.max(30, war.legitimacy), 7);
    sides(t, x);
    tell(t, out, "joined", id2, war[side][0], { ref: war.id });
    return true;
  }
  function answer(t, e, war, yes, out = []) {
    const c = t.calls.find((v) => v.war === war), w = t.wars.find((v) => v.id === war);
    t.calls = t.calls.filter((v) => v !== c);
    if (!c || !w) return false;
    if (yes) return join(t, e, w, t.home, c.side, out);
    shift(e.w, c.by, t.home, { trust: -18, affinity: -12, credit: -16 });
    for (const k of Object.keys(e.w.relations)) if (k.endsWith(">" + t.home)) shift(e.w, k.split(">")[0], t.home, { credit: -4 });
    tell(t, out, "refused", t.home, c.by, { ref: war });
    return true;
  }
  function supportTarget(t, e, x, f2) {
    const c = e.w.countries[f2.id], free = f2.id === t.home ? e.home.freedom : trait(c, "democracy");
    const people = citizens(c, t.people) / 1e5, seen2 = Math.max(0, f2.dead - f2.hidden) / people;
    const fresh2 = Math.max(0, f2.month * (1 - 0.6 * censorship(t, e, f2))) / people;
    const wars = t.wars.filter((w) => w.status !== "ended" && (w.a.includes(f2.id) || w.b.includes(f2.id)));
    const score2 = wars.reduce((n2, w) => n2 + (w.a.includes(f2.id) ? w.score : -w.score), 0) / Math.max(1, wars.length);
    const hardship = conditions(e.w, f2.id).hardship, own2 = x.own.reduce((n2, o, i) => n2 + Number(o === f2.id && x.ctl[i] !== f2.id), 0);
    const dove = 0.65 + 0.7 * free / 100;
    const weak = clamp(1.35 - f2.legitimacy / 140 - score2 / 250, 0.55, 1.7);
    const parts2 = [
      { key: "base", value: 50 },
      { key: "legitimacy", value: (f2.legitimacy - 50) * 0.42 },
      { key: "rally", value: f2.rally },
      { key: "progress", value: clamp(score2 * 0.18, -14, 14) },
      { key: "homeland", value: own2 ? 8 : 0 },
      { key: "cumulative", value: -10 * dove * weak * Math.log10(1 + seen2 / 1.5) },
      { key: "marginal", value: -7 * dove * weak * Math.log10(1 + fresh2) },
      { key: "hardship", value: -clamp(hardship * 0.45, 0, 22) },
      { key: "mobilisation", value: -3.2 * f2.level * dove },
      { key: "ration", value: -2.2 * f2.ration },
      { key: "exhaustion", value: -0.18 * f2.exhaustion }
    ];
    return { value: clamp(parts2.reduce((n2, p) => n2 + p.value, 0)), parts: parts2, score: score2, hardship };
  }
  const censorship = (t, e, f2) => clamp(f2.id === t.home ? e.home.censor / 100 : (70 - trait(e.w.countries[f2.id], "democracy")) / 90, 0, 0.9);
  function politicsMonth(t, e, x, f2, out) {
    const c = e.w.countries[f2.id], war = !!x.foes.get(f2.id)?.size, home = f2.id === t.home;
    const active2 = [...x.foes.get(f2.id) ?? []].some(([, w]) => w.status === "active");
    const mute = censorship(t, e, f2), veil = f2.month * 0.6 * mute;
    f2.hidden += veil;
    const leak = f2.hidden * clamp(0.05 + 0.15 * (home ? e.home.freedom : trait(c, "democracy")) / 100 + f2.hidden / Math.max(1, f2.dead) * 0.06, 0, 0.5);
    f2.hidden = Math.max(0, f2.hidden - leak);
    const s = supportTarget(t, e, x, f2);
    if (leak > Math.max(100, f2.dead * 0.04) && mute > 0.1) {
      f2.legitimacy = clamp(f2.legitimacy - 2.5);
      if (home) tell(t, out, "leak", f2.id, "", { n: Math.round(leak) });
    }
    if (war) {
      f2.support += (s.value - f2.support) * 0.3;
      const cas = f2.month / (citizens(c, t.people) / 1e5);
      f2.exhaustion = clamp(f2.exhaustion + (active2 ? 0.7 : -1.5) + 1.6 * Math.log10(1 + cas) + s.hardship * 0.05 + 0.35 * f2.level + f2.ration * 0.3 - Math.max(0, s.score) * 0.012 - f2.exhaustion * 0.015);
      f2.influence = clamp(f2.influence + (0.5 + 0.3 * f2.level) * (1 - f2.influence / 110));
    } else {
      f2.support += (50 - f2.support) * 0.1;
      f2.exhaustion = Math.max(0, f2.exhaustion * 0.94 - 0.5);
      f2.influence += (clamp(20 + (50 - trait(c, "democracy")) * 0.35 + (trait(c, "military") - 50) * 0.3) - f2.influence) * 0.02;
      f2.legitimacy += (50 - f2.legitimacy) * 0.05;
    }
    f2.rally *= 0.78;
    f2.cost = upkeep$1(t, e, f2, active2);
    const usual = customary(c);
    f2.budget = home ? e.home.budget : usual * (1 + 0.55 * f2.level * (active2 ? 1 : 0.3));
    const over = war || f2.level ? Math.max(0, f2.cost - Math.max(f2.budget, usual)) / 12 : 0;
    if (home) f2.due += over;
    else {
      f2.debt = Math.max(0, f2.debt + over + f2.due - (war ? 0 : 0.05));
      f2.due = 0;
    }
    const paid = clamp(f2.budget / Math.max(0.1, war ? Math.min(f2.cost, f2.budget + 12 * over) : usual), 0.2, 1.3);
    const goal = clamp(20 + 0.5 * trait(c, "military") * paid + 12 * paid, 10, 80);
    for (const u of t.units) if (u.owner === f2.id) {
      u.training += (goal - u.training) * (u.training > goal ? 0.015 : 0.06);
      if (paid < 0.85) u.gear = Math.max(0.15, u.gear - (0.85 - paid) * 0.03);
    }
    const mood2 = clamp(55 + (paid - 1) * 30 + s.score * 0.12 - Math.max(0, 40 - f2.support) * 0.4 - f2.exhaustion * 0.18 + (trait(c, "stability") - 50) * 0.25);
    f2.loyalty += ((home ? 0.5 * mood2 + 0.5 * e.home.loyalty : mood2) - f2.loyalty) * 0.15;
    for (const g2 of t.commanders) if (g2.owner === f2.id && !(home && g2.source)) g2.loyalty = clamp(g2.loyalty + (f2.loyalty - g2.loyalty) * 0.1 + (draw$1(t) - 0.5) * 3);
    for (const g2 of t.commanders) if (g2.owner === f2.id && active2) g2.skill = Math.min(95, g2.skill + 0.25);
    if (!home) {
      const p = c.profile;
      if (war) {
        p.approval = clamp(trait(c, "approval") + (f2.support - 50) * 0.02 - f2.exhaustion * 8e-3);
        p.stability = clamp(trait(c, "stability") - f2.exhaustion * 0.012 - Math.min(0.6, f2.debt * 0.02) + (f2.support > 55 ? 0.2 : 0));
        const hurt2 = f2.month / Math.max(1, citizens(c, t.people)) + 6e-4 * f2.level;
        setSize(e.w, f2.id, Math.max(0.01, c.profile.gdp * (1 - Math.min(0.02, hurt2))));
      }
      crisis(t, e, x, f2, s.score, out);
    }
    if (home && war) {
      if (f2.support < 32 && t.day % 90 < 30) tell(t, out, "antiwar", f2.id, "", { n: Math.round(f2.support) });
      if (f2.level > 1 && f2.support < 45) tell(t, out, "draft", f2.id, "", { n: f2.level });
      if (f2.exhaustion > 70) tell(t, out, "weary", f2.id, "", { n: Math.round(f2.exhaustion) });
    }
    f2.last = f2.month;
    f2.month = 0;
    if (f2.disarmed > 0) f2.disarmed--;
    f2.audited = Math.max(0, f2.audited - 30);
  }
  function crisisRisk(e, f2, score2) {
    const c = e.w.countries[f2.id];
    return logistic$2(-7.2 + (30 - f2.support) / 12 + (f2.exhaustion - 50) / 16 + (40 - trait(c, "stability")) / 18 - score2 / 45 + (45 - f2.loyalty) / 30);
  }
  function crisis(t, e, x, f2, score2, out) {
    const c = e.w.countries[f2.id];
    if (!x.foes.get(f2.id)?.size || draw$1(t) >= crisisRisk(e, f2, score2)) return;
    const p = c.profile, coup = f2.influence > 55 && f2.loyalty < 45;
    p.democracy = clamp(trait(c, "democracy") + (coup ? -18 : trait(c, "democracy") < 45 ? 14 : -4));
    p.approval = 48;
    p.stability = clamp(trait(c, "stability") - 6);
    f2.legitimacy = clamp(f2.legitimacy - 20);
    f2.exhaustion = Math.min(95, f2.exhaustion + 10);
    tell(t, out, "collapse", f2.id, [...x.foes.get(f2.id).keys()][0] ?? "", { detail: coup ? "coup" : "cabinet" });
  }
  function occupation(t, e, x, out) {
    for (const key2 of Object.keys(t.control)) {
      const i = x.g.at.get(key2);
      if (i == null) continue;
      const by = x.ctl[i], own2 = x.own[i], f2 = t.forces[by], p = x.g.list[i];
      if (!f2 || !own2) continue;
      const a = e.w.countries[by], b = e.w.countries[own2];
      const troops = (x.units.get(i) ?? []).filter((u) => allied(x, by, u.owner)).reduce((n2, u) => n2 + u.men, 0);
      const kin = closeness(a, b), hold = Math.min(1, troops / Math.max(1, p.people / total$1(x, own2) * citizens(b, t.people) * 0.01));
      const goal = clamp(58 - kin * 0.25 + (f2.rule === "exploit" ? 24 : f2.rule === "lenient" ? -14 : 0) - 26 * hold * (f2.rule === "lenient" ? 0.7 : 1) + (trait(b, "participation") - 50) * 0.15 + (100 - f2.legitimacy) * 0.1, 2, 96);
      const u0 = t.unrest[key2] ?? 25, u1 = u0 + (goal - u0) * 0.07;
      t.unrest[key2] = u1;
      if (u1 > 45 && draw$1(t) < (u1 - 40) / 220) {
        t.damage[key2] = Math.min(0.95, (t.damage[key2] ?? 0) + 0.05);
        const lost = Math.min(troops * 0.02, p.people / total$1(x, own2) * citizens(b, t.people) * 3e-5);
        f2.dead += lost * 0.4;
        f2.month += lost * 0.4;
        f2.wounded += lost * 0.6;
        for (const u of x.units.get(i) ?? []) if (allied(x, by, u.owner) && troops > 0) u.men -= lost * u.men / troops;
        if (by === t.home || own2 === t.home) tell(t, out, "partisans", own2, by, { at: key2, n: Math.round(lost) });
      }
      if (f2.rule === "exploit") {
        const cell = e.w.market.cells;
        for (const g2 of ["food", "arms"]) if (cell[own2]?.[g2] && cell[by]?.[g2]) {
          const q = cell[own2][g2].stock * 0.01 * p.people / total$1(x, own2);
          cell[own2][g2].stock -= q;
          cell[by][g2].stock += q;
        }
        f2.legitimacy = clamp(f2.legitimacy - 0.05);
      }
    }
    const fought = new Set(t.battles.map((b) => b.at));
    for (const k of Object.keys(t.damage)) if (!fought.has(k)) {
      const i = x.g.at.get(k), f2 = i == null ? void 0 : t.forces[x.ctl[i]];
      const quiet = i != null && !x.foes.get(x.ctl[i])?.size;
      const rate2 = (f2?.rebuild ?? 0.5) * (quiet ? 0.022 : 6e-3);
      const v = t.damage[k] - rate2 * (0.3 + t.damage[k]);
      if (f2 && f2.id === t.home) f2.due += Math.min(t.damage[k], rate2) * (x.g.list[i].people / total$1(x, x.own[i] || f2.id)) * 2.2;
      if (v <= 0.01) delete t.damage[k];
      else t.damage[k] = v;
    }
  }
  const sums = /* @__PURE__ */ new WeakMap();
  function total$1(x, id2) {
    let s = sums.get(x);
    if (!s || s.own !== x.own) {
      s = { own: x.own, map: /* @__PURE__ */ new Map() };
      x.own.forEach((o, i) => s.map.set(o, (s.map.get(o) ?? 0) + x.g.list[i].people));
      sums.set(x, s);
    }
    return s.map.get(id2) ?? 1;
  }
  function refugees(t, e, x, out) {
    const fought = new Set(t.battles.map((b) => b.at)), fled = /* @__PURE__ */ new Map();
    for (const k of /* @__PURE__ */ new Set([...fought, ...Object.keys(t.control), ...Object.keys(t.damage)])) {
      const i = x.g.at.get(k), own2 = i == null ? "" : x.own[i], f2 = t.forces[own2];
      if (i == null || !f2) continue;
      const here = x.g.list[i].people / total$1(x, own2) * citizens(e.w.countries[own2], t.people);
      const push = (fought.has(k) ? 0.012 : 0) + (t.damage[k] ?? 0) * 0.015 + Math.max(0, (t.unrest[k] ?? 0) - 40) * 15e-5;
      fled.set(own2, (fled.get(own2) ?? 0) + here * push * (1 - Math.min(0.9, f2.refugees / Math.max(1, citizens(e.w.countries[own2], t.people) * 0.25))));
    }
    for (const [id2, n2] of fled) {
      const f2 = t.forces[id2];
      f2.refugees += n2;
      const c = e.w.countries[id2];
      const open2 = c.neighbors.filter((k) => e.w.countries[k] && !x.foes.get(id2)?.has(k)).map((k) => ({
        k,
        v: Math.exp(relation(e.w, k, id2).affinity / 60 + (trait(e.w.countries[k], "stability") - 50) / 30)
      }));
      const all = open2.reduce((s, o) => s + o.v, 0);
      for (const o of open2) {
        const h2 = t.forces[o.k];
        if (h2) h2.hosted += n2 * 0.6 * o.v / all;
      }
      if (n2 > citizens(c, t.people) * 2e-3) tell(t, id2 === t.home || c.neighbors.includes(t.home) ? out : void 0, "refugees", id2, c.neighbors.includes(t.home) && !x.foes.get(id2)?.has(t.home) ? t.home : "", { n: Math.round(n2) });
    }
    const h = t.forces[t.home];
    for (const f2 of Object.values(t.forces)) {
      if (f2 === h && f2.hosted > 1) f2.due += 100 * f2.hosted / citizens(e.w.countries[f2.id], t.people) * 0.5 / 12;
      const calm = !x.foes.get(f2.id)?.size;
      if (calm) f2.refugees *= 0.94;
      f2.hosted *= 0.975;
    }
  }
  function ambitions(t, e, x, out) {
    if (t.wars.filter((w) => w.status === "active").length >= 6) return;
    for (const [k, r] of Object.entries(e.w.relations)) {
      if (r.tension < 68 || r.manual === "war" || r.affinity > -35) continue;
      const [a, b] = k.split(">");
      if (a === t.home || !e.auto(a) || x.foes.get(a)?.size || (t.forces[a]?.exhaustion ?? 0) > 15 || declareError(t, e, a, b)) continue;
      const c = e.w.countries[a], d = e.w.countries[b];
      if (!c.neighbors.includes(b) && !d.neighbors.includes(a)) continue;
      const back = x.view.obligations(b, a).reduce((n2, v) => n2 + might(e.w.countries[v.id]) * 0.6, 0);
      const edge2 = Math.log(might(c) / (might(d) + back));
      const pair = Math.min(trait(c, "democracy"), trait(d, "democracy"));
      const p = 0.05 * logistic$2(-3.4 + (r.tension - 75) / 8 + 1.3 * edge2 + (r.threat - 50) / 22 - Math.max(0, pair - 45) / 9 - dependence(e.w, a, b) / 25 + (50 - trait(c, "stability")) / 60);
      if (draw$1(t) >= p) continue;
      const list2 = causes(t, e, a, b), cause = list2[0];
      declare(t, e, a, b, cause, cause === "claim" ? "territory" : trait(c, "democracy") < 40 ? "territory" : "punish", out);
      return;
    }
  }
  function reconcile(t, e, x, out) {
    const { w } = e;
    for (const [k, r] of Object.entries(w.relations)) if (r.manual === "war") {
      const [a, b] = k.split(">");
      if (a < b && !x.foes.get(a)?.has(b) && !declareError(t, e, a, b)) declare(t, e, a, b, "incident", "punish", out);
    }
  }
  const noTerms = () => ({ cede: {}, payer: "", percent: 0, months: 0, regime: "", disarm: "", subject: "" });
  const sideOf = (w, id2) => w.a.includes(id2) ? "a" : w.b.includes(id2) ? "b" : "";
  function position(t, e, x, w) {
    const A = new Set(w.a), B = new Set(w.b);
    let ta = 0, tb = 0, la = 0, lb = 0;
    x.own.forEach((o, i) => {
      const p = x.g.list[i].people * (1 + 0.5 * x.g.list[i].city);
      if (A.has(o)) {
        ta += p;
        if (B.has(x.ctl[i])) la += p;
      }
      if (B.has(o)) {
        tb += p;
        if (A.has(x.ctl[i])) lb += p;
      }
    });
    const caps = (s, by) => [...s].filter((k) => {
      const c = capital(x, k);
      return c >= 0 && by.has(x.ctl[c]);
    }).length / s.size;
    const dead = (s) => s.reduce((n2, k) => n2 + (t.forces[k] ? t.forces[k].dead / Math.max(1, t.forces[k].people * trait(e.w.countries[k], "population")) : 0), 0) / s.length;
    const da = dead(w.a), db2 = dead(w.b);
    const parts2 = [
      { key: "land", value: 75 * (Math.sqrt(lb / (tb || 1)) - Math.sqrt(la / (ta || 1))) },
      { key: "capital", value: 18 * (caps(B, A) - caps(A, B)) },
      { key: "losses", value: 14 * Math.tanh(Math.log((db2 + 1e-5) / (da + 1e-5)) / 1.5) }
    ];
    return { value: clamp(parts2.reduce((n2, p) => n2 + p.value, 0), -100, 100), parts: parts2 };
  }
  function prospect(t, e, w, side) {
    const sum2 = (l) => l.reduce((n2, k) => n2 + landPower(t, e, k) + (t.forces[k] ? (t.forces[k].pool + t.forces[k].reserve * 0.3) / 2500 : 0), 1);
    const r = Math.log(sum2(w.a) / sum2(w.b)) * 1.1 + w.score / 38;
    return logistic$2(side === "a" ? r : -r);
  }
  function worth(t, e, x, w, terms2, side) {
    const us = new Set(w[side]), them = new Set(w[side === "a" ? "b" : "a"]);
    let gain2 = 0, loss2 = 0;
    for (const [k, to] of Object.entries(terms2.cede)) {
      const i = x.g.at.get(k);
      if (i == null) continue;
      const p = x.g.list[i], v = (own2) => 100 * p.people / total$1(x, own2) * (1 + 0.3 * p.city);
      if (us.has(x.own[i]) && !us.has(to)) loss2 += v(x.own[i]) * 1.5;
      if (us.has(to) && them.has(x.own[i])) gain2 += Math.min(60, 100 * p.people / total$1(x, to) * (1 + 0.3 * p.city)) * (t.claims[k]?.includes(to) ? 1.4 : 0.9);
    }
    const one = (key2, id2, cost) => ({ key: key2, value: !id2 ? 0 : us.has(id2) ? -cost : them.has(id2) ? cost * 0.55 : 0 });
    return [
      { key: "land", value: gain2 - loss2 },
      one("money", terms2.payer, terms2.percent * terms2.months / 12 * 1.6),
      one("regime", terms2.regime, 34),
      one("disarm", terms2.disarm, 12),
      one("subject", terms2.subject, 55)
    ];
  }
  function weigh(t, e, w, terms2, side) {
    const x = index$5(t, e), lead = w[side][0], f2 = t.forces[lead], p = prospect(t, e, w, side);
    const parts2 = worth(t, e, x, w, terms2, side);
    const score2 = side === "a" ? w.score : -w.score;
    const aims = side === "a" ? w.goal === "territory" ? 1.15 : w.goal === "regime" ? 1.25 : 0.8 : 0.9;
    let hope = (p - 0.5) * 62 * aims * (1 - 0.75 * clamp(score2, 0, 100) / 100) + Math.max(-20, Math.min(20, score2 * 0.25));
    if (score2 > 50) hope = Math.min(hope, 0.7 * Math.max(0, worth(t, e, x, w, draft(t, e, w, side), side).reduce((n2, v) => n2 + v.value, 0)));
    parts2.push({ key: "prospect", value: -hope });
    parts2.push({ key: "exhaustion", value: f2 ? f2.exhaustion * 0.3 : 10 });
    parts2.push({ key: "support", value: f2 ? Math.max(score2 > 50 ? 0 : -11, (50 - f2.support) * 0.22) : 0 });
    parts2.push({ key: "hardship", value: clamp(conditions(e.w, lead).hardship * 0.3, 0, 14) });
    if (!w[side].some((k) => held(x, k).some((i) => x.own[i] === k))) parts2.push({ key: "collapse", value: 400 });
    parts2.push({ key: "sunk", value: -clamp(9 - (t.day - w.start) / 25, 0, 9) });
    return { value: parts2.reduce((n2, v) => n2 + v.value, 0), parts: parts2, accept: parts2.reduce((n2, v) => n2 + v.value, 0) > 0 };
  }
  function engage(t, e) {
    const map = {};
    for (const w of t.wars) if (w.status !== "ended" && w.a.concat(w.b).every((k) => e.w.countries[k])) for (const s of ["a", "b"]) {
      const v = clamp(weigh(t, e, w, w.deal?.terms ?? noTerms(), s).value / 12, -3, 3);
      for (const p of w[s]) for (const q of w[s === "a" ? "b" : "a"]) map[p + ">" + q] = v;
    }
    if (Object.keys(map).length) e.w.engaged = map;
    else delete e.w.engaged;
  }
  function draft(t, e, w, side) {
    const x = index$5(t, e), us = new Set(w[side]), them = w[side === "a" ? "b" : "a"], lead = w[side][0];
    const score2 = side === "a" ? w.score : -w.score, terms2 = noTerms();
    if (score2 < 12) return terms2;
    const won = x.own.flatMap((o, i) => them.includes(o) && us.has(x.ctl[i]) ? [i] : []).sort((i, j) => Number(!!t.claims[x.g.list[j].key]?.includes(lead)) - Number(!!t.claims[x.g.list[i].key]?.includes(lead)) || x.g.list[j].city - x.g.list[i].city || i - j);
    const keep = w.goal === "territory" || won.some((i) => t.claims[x.g.list[i].key]?.includes(lead)) ? Math.ceil(won.length * clamp(score2 / 90, 0.2, 1)) : 0;
    let taken2 = 0;
    for (const i of won.slice(0, keep)) {
      taken2 += x.g.list[i].people / total$1(x, x.own[i]);
      if (taken2 > 0.35 && Object.keys(terms2.cede).length) break;
      terms2.cede[x.g.list[i].key] = lead;
    }
    if (score2 > 85 && w.goal !== "punish" && !linkOf(e.w, them[0]) && them[0] !== t.home) terms2.subject = them[0];
    if (score2 > 25) {
      terms2.payer = them[0];
      terms2.percent = Math.round(clamp(score2 / 35, 0.5, 3) * 10) / 10;
      terms2.months = 36;
    }
    if (score2 > 60 && w.goal === "regime") terms2.regime = them[0];
    if (score2 > 50) terms2.disarm = them[0];
    return terms2;
  }
  function bargain(t, e, w, side) {
    const other = side === "a" ? "b" : "a", terms2 = draft(t, e, w, side);
    for (let k = 0; k < 14; k++) {
      if (!weigh(t, e, w, terms2, side).accept) return null;
      if (weigh(t, e, w, terms2, other).accept) return terms2;
      if (terms2.subject) terms2.subject = "";
      else if (terms2.regime) terms2.regime = "";
      else if (terms2.percent > 0.5) terms2.percent = Math.round(terms2.percent * 5) / 10;
      else if (terms2.disarm) terms2.disarm = "";
      else if (terms2.percent) {
        terms2.percent = 0;
        terms2.months = 0;
        terms2.payer = "";
      } else {
        const keys = Object.keys(terms2.cede);
        if (!keys.length) return null;
        for (const c of keys.slice(Math.floor(keys.length / 2))) delete terms2.cede[c];
      }
    }
    return null;
  }
  function truce(t, e, w, days2, out) {
    const x = index$5(t, e);
    w.status = "truce";
    w.until = t.day + days2;
    for (const b of t.battles.filter((v) => v.war === w.id)) t.battles = t.battles.filter((v) => v !== b);
    sides(t, x);
    for (const u of t.units) if (u.orders === "attack") {
      u.path = [];
      u.progress = 0;
      u.orders = "hold";
    }
    tell(t, out, "truce", w.a[0], w.b[0], { ref: w.id, n: days2 });
  }
  function resume(t, e, w, out, by = w.a[0]) {
    w.status = "active";
    w.until = 0;
    w.deal = null;
    w.offer = null;
    sides(t, index$5(t, e));
    tell(t, out, "resumed", by, w.a.includes(by) ? w.b[0] : w.a[0], { ref: w.id });
  }
  function sealed(t, e, w, terms2, by, out) {
    const a = w[by][0], b = w[by === "a" ? "b" : "a"][0];
    const r = propose(e.w, a, [a, b], "peace", {});
    if (!r.ok) return false;
    agree(r.treaty, b);
    r.treaty.stage = "agreed";
    r.treaty.signed = {};
    sign(e.w, r.treaty, a);
    sign(e.w, r.treaty, b);
    w.deal = { treaty: r.treaty.id, terms: terms2, day: t.day };
    w.offer = null;
    engage(t, e);
    truce(t, e, w, 360, out);
    tell(t, out, "signed", a, b, { ref: w.id });
    return true;
  }
  function settle$1(t, e, w, terms2, out, change) {
    const x = index$5(t, e), all = /* @__PURE__ */ new Set([...w.a, ...w.b]), owners = {};
    const moved = /* @__PURE__ */ new Map();
    for (const [k, to] of Object.entries(terms2.cede)) {
      const i = x.g.at.get(k);
      if (i == null || !all.has(x.own[i]) || !e.w.countries[to] || x.own[i] === to) continue;
      owners[k] = to;
      const link2 = x.own[i] + ">" + to;
      moved.set(link2, (moved.get(link2) ?? 0) + x.g.list[i].people / total$1(x, x.own[i]));
      const claims = t.claims[k] ??= [];
      if (!claims.includes(x.own[i])) claims.push(x.own[i]);
    }
    for (const k of Object.keys(t.control)) {
      const i = x.g.at.get(k);
      if (i != null && all.has(x.own[i]) && all.has(x.ctl[i])) {
        delete t.control[k];
        delete t.unrest[k];
      }
    }
    for (const [k, share2] of moved) {
      const [from, to] = k.split(">"), a = e.w.countries[from], b = e.w.countries[to], s = Math.min(0.9, share2);
      const gdp = a.profile.gdp * s * 0.85, people = trait(a, "population") * s;
      a.profile.population = trait(a, "population") - people;
      b.profile.population = trait(b, "population") + people;
      if (from !== t.home) setSize(e.w, from, Math.max(0.01, a.profile.gdp * (1 - s)));
      else change.size *= 1 - s;
      if (to !== t.home) setSize(e.w, to, b.profile.gdp + gdp);
      else change.size *= 1 + gdp / b.profile.gdp;
    }
    if (Object.keys(owners).length) Object.assign(change.owners, owners);
    if (terms2.percent > 0 && terms2.payer) {
      const to = (w.a.includes(terms2.payer) ? w.b : w.a)[0];
      t.payments.push({ from: terms2.payer, to, percent: terms2.percent, until: e.w.month + terms2.months });
    }
    const lead = (id2) => (w.a.includes(id2) ? w.b : w.a)[0];
    if (terms2.regime && e.w.countries[terms2.regime]) {
      const c = e.w.countries[terms2.regime], v = e.w.countries[lead(terms2.regime)];
      if (terms2.regime !== t.home) {
        c.profile.democracy = clamp((trait(c, "democracy") + trait(v, "democracy") * 2) / 3);
        c.profile.approval = 40;
        c.profile.ideology = (trait(c, "ideology") + trait(v, "ideology")) / 2;
      }
    }
    if (terms2.disarm && t.forces[terms2.disarm]) t.forces[terms2.disarm].disarmed = 60;
    if (terms2.subject && e.w.countries[terms2.subject] && !linkOf(e.w, terms2.subject)) link(e.w, lead(terms2.subject), terms2.subject, "protectorate", { since: e.w.month });
    w.status = "ended";
    w.end = t.day;
    w.offer = null;
    w.deal = null;
    const va = worth(t, e, x, w, terms2, "a").reduce((n2, p) => n2 + p.value, 0);
    w.result = va > 2 ? "a" : va < -2 ? "b" : "white";
    t.battles = t.battles.filter((b) => b.war !== w.id);
    t.calls = t.calls.filter((c) => c.war !== w.id);
    t.barred = t.barred.filter((k) => k !== w.id);
    for (const a of w.a) for (const b of w.b) {
      if (e.w.relations[a + ">" + b]?.manual === "war") setManual(e.w, a, b, "neutral");
      for (const [p, q] of [[a, b], [b, a]]) {
        shift(e.w, p, q, { tension: -25, threat: -8 });
        const r = e.w.relations[p + ">" + q];
        if (r) r.severed = false;
      }
      note(e.w, a, b, "peace");
    }
    for (const id2 of all) {
      const f2 = t.forces[id2];
      if (f2) {
        f2.rally = (w.a.includes(id2) ? va : -va) > 2 ? 10 : 0;
        f2.target = 0;
        if (e.auto(id2)) {
          f2.economy = "civil";
          f2.ration = 0;
        }
      }
    }
    sides(t, x);
    if (Object.keys(owners).length) {
      for (const [k, id2] of Object.entries(owners)) {
        const i = x.g.at.get(k);
        x.own[i] = id2;
        x.ctl[i] = id2;
        delete t.control[k];
      }
    }
    x.own = [...x.own];
    x.g.list.forEach((p, i) => {
      if (!t.control[p.key]) x.ctl[i] = x.own[i];
    });
    x.capital.clear();
    sides(t, x);
    repatriate(t, e, x);
    tell(t, out, "peace", w.a[0], w.b[0], { ref: w.id, detail: w.result, n: Object.keys(owners).length });
  }
  function leave(t, e, w, id2, out = []) {
    const s = sideOf(w, id2);
    if (!s || w.status === "ended" || w[s][0] === id2) return false;
    const x = index$5(t, e), foes = w[s === "a" ? "b" : "a"];
    w[s] = w[s].filter((k) => k !== id2);
    for (const k of w[s]) shift(e.w, k, id2, { trust: -22, affinity: -15, credit: -18 });
    for (const k of foes) {
      setManual(e.w, id2, k, "neutral");
      shift(e.w, k, id2, { tension: -20 });
    }
    x.g.list.forEach((p, i) => {
      if (x.own[i] === id2 && foes.includes(x.ctl[i]) || x.ctl[i] === id2 && foes.includes(x.own[i])) {
        delete t.control[p.key];
        delete t.unrest[p.key];
        x.ctl[i] = x.own[i];
      }
    });
    t.battles = t.battles.filter((b) => b.war !== w.id || x.ctl[x.g.at.get(b.at)] !== id2);
    sides(t, x);
    repatriate(t, e, x);
    tell(t, out, "left", id2, w[s][0], { ref: w.id });
    return true;
  }
  function talks(t, e, x, out, change) {
    for (const w of [...t.wars]) {
      if (w.status === "ended") continue;
      const a = w.a[0], b = w.b[0];
      if (!e.w.countries[a] || !e.w.countries[b]) {
        settle$1(t, e, w, noTerms(), out, change);
        continue;
      }
      if (w.deal) {
        const d = e.w.treaties.find((v) => v.id === w.deal.treaty);
        if (d?.stage === "force") settle$1(t, e, w, w.deal.terms, out, change);
        else if (!d || ["rejected", "terminated", "expired", "breached"].includes(d.stage)) {
          tell(t, out, "failed", a, b, { ref: w.id });
          resume(t, e, w, out);
        }
        continue;
      }
      if (e.w.relations[a + ">" + b]?.manual !== "war") {
        settle$1(t, e, w, noTerms(), out, change);
        continue;
      }
      if (w.offer && t.day - w.offer.day > 60) w.offer = null;
      const home = [...w.a, ...w.b].includes(t.home), lead = a === t.home ? "a" : b === t.home ? "b" : "";
      if (t.day - w.start < 60) continue;
      if (lead && !e.auto(t.home)) {
        const s = lead === "a" ? "b" : "a";
        if (w.offer || draw$1(t) > 0.4) continue;
        const terms2 = bargain2(t, e, w, s);
        if (terms2) {
          w.offer = { by: s, terms: terms2, day: t.day };
          tell(t, out, "offer", w[s][0], t.home, { ref: w.id });
        }
        continue;
      }
      const first = draw$1(t) < 0.5 ? "a" : "b";
      for (const s of [first, first === "a" ? "b" : "a"]) {
        const terms2 = bargain(t, e, w, s);
        if (!terms2) continue;
        if (lead) sealed(t, e, w, terms2, s, out);
        else settle$1(t, e, w, terms2, out, change);
        break;
      }
      if (w.status === "active" && !home && draw$1(t) < 0.03 && Math.abs(w.score) < 15 && t.day - w.start > 180) truce(t, e, w, 120, out);
    }
  }
  function bargain2(t, e, w, side) {
    const terms2 = draft(t, e, w, side);
    const score2 = side === "a" ? w.score : -w.score;
    if (score2 < -25) {
      const x = index$5(t, e), us = w[side];
      terms2.payer = us[0];
      terms2.percent = Math.round(clamp(-score2 / 40, 0.5, 2.5) * 10) / 10;
      terms2.months = 36;
      for (const [i, o] of x.own.entries()) if (us.includes(o) && t.claims[x.g.list[i].key]?.includes(w[side === "a" ? "b" : "a"][0]) && !us.includes(x.ctl[i])) terms2.cede[x.g.list[i].key] = w[side === "a" ? "b" : "a"][0];
    }
    return weigh(t, e, w, terms2, side).accept ? terms2 : null;
  }
  function advance$2(t, e, days2 = 1) {
    const out = [], change = { owners: {}, size: 1 };
    rehome(t, e);
    for (let d = 0; d < days2; d++) {
      t.day++;
      const x = index$5(t, e), live = t.wars.some((w) => w.status !== "ended");
      x.pass.clear();
      if (t.units.some((u) => u.path.length)) march1(t, e, x, out);
      if (live) fight(t, e, x, out);
      recover(t, e);
      if (x.stale) refront(t, x);
      for (const w of t.wars) if (w.status === "truce" && !w.deal && t.day >= w.until) resume(t, e, w, out);
      if (t.day % 7 === 0) {
        if (live) skirmish(t, e, x, out);
        supplyWeek(t, e, x, out);
        if (Object.keys(t.control).length || Object.keys(t.damage).length) occupation(t, e, x, out);
        if (x.stale) refront(t, x);
        for (const id2 of Object.keys(t.forces)) if (e.w.countries[id2]) command(t, e, x, id2);
        collapse(t, x, out);
        for (const w of t.wars) if (w.status !== "ended") {
          w.score = position(t, e, x, w).value;
          const last = w.history[w.history.length - 1];
          if (t.day - last[0] >= 28) {
            w.history.push([t.day, Math.round(w.score)]);
            if (w.history.length > 120) w.history.splice(1, 1);
          }
        }
      }
      if (t.day % 30 === 0) month(t, e, out, change);
    }
    if (Object.keys(change.owners).length) e.owners = { ...e.owners, ...change.owners };
    return { events: out, owners: change.owners, size: change.size };
  }
  function collapse(t, x, out) {
    for (const f2 of Object.values(t.forces)) {
      const foes = x.foes.get(f2.id);
      if (!foes?.size || held(x, f2.id).length || !x.own.includes(f2.id)) continue;
      const left = t.units.filter((u) => u.owner === f2.id && u.men < u.full * 0.3);
      if (f2.pool > 1) tell(t, out, "overrun", f2.id, [...foes.keys()][0], { n: Math.round(f2.pool) });
      f2.captured += f2.pool * 0.3;
      f2.reserve += f2.pool * 0.7;
      f2.pool = 0;
      for (const u of left) {
        f2.captured += u.men;
        remove(t, x, u);
      }
    }
  }
  function month(t, e, out, change) {
    const x = index$5(t, e);
    tidy(t, e);
    reconcile(t, e, x, out);
    for (const id2 of Object.keys(t.forces)) {
      const f2 = t.forces[id2];
      if (e.auto(id2) || e.delegate && id2 === t.home) govern$1(t, e, x, id2);
      muster(t, e, x, id2);
      politicsMonth(t, e, x, f2, out);
      command$1(t, e, id2);
    }
    refugees(t, e, x, out);
    talks(t, e, x, out, change);
    if (!e.quiet) ambitions(t, e, x, out);
    engage(t, e);
    const late = t.calls.filter((c) => t.day >= c.until);
    if (late.length) t.calls = t.calls.filter((c) => t.day < c.until);
    for (const p of t.payments) {
      const a = t.forces[p.from], b = t.forces[p.to];
      if (p.from === t.home && a) a.due += p.percent / 12;
      if (p.to === t.home && b) b.due -= p.percent / 12 * Math.min(10, (e.w.countries[p.from]?.profile.gdp ?? 0) / Math.max(0.01, e.w.countries[t.home].profile.gdp));
    }
    t.payments = t.payments.filter((p) => e.w.month < p.until && e.w.countries[p.from] && e.w.countries[p.to]);
  }
  function tidy(t, e) {
    const x = index$5(t, e), ok = (id2) => !!e.w.countries[id2];
    let moved = false;
    for (const w of t.wars) if (w.status !== "ended") {
      const a = w.a.filter(ok), b = w.b.filter(ok);
      if (a.length !== w.a.length || b.length !== w.b.length) {
        moved = true;
        if (!a.length || !b.length) {
          w.status = "ended";
          w.end = t.day;
          w.result = a.length ? "a" : "b";
        } else {
          w.a = a;
          w.b = b;
        }
      }
    }
    if (t.units.some((u) => !ok(u.owner))) {
      t.units = t.units.filter((u) => ok(u.owner));
      moved = true;
    }
    for (const id2 of Object.keys(t.forces)) if (!ok(id2)) {
      delete t.forces[id2];
      moved = true;
    }
    t.commanders = t.commanders.filter((c) => ok(c.owner));
    for (const k of Object.keys(t.control)) if (!ok(t.control[k]) || !x.g.at.has(k)) {
      delete t.control[k];
      moved = true;
    }
    for (const f2 of Object.values(t.forces)) if (f2.id !== t.home && !x.foes.get(f2.id)?.size && f2.exhaustion < 1 && f2.dead > 0 && !t.wars.some((w) => w.end > t.day - 1080 && [...w.a, ...w.b].includes(f2.id))) {
      t.units = t.units.filter((u) => u.owner !== f2.id);
      t.commanders = t.commanders.filter((c) => c.owner !== f2.id);
      delete t.forces[f2.id];
      moved = true;
    }
    const ended = t.wars.filter((w) => w.status === "ended");
    if (ended.length > 40) t.wars = t.wars.filter((w) => w.status !== "ended" || ended.indexOf(w) < 40);
    if (moved) {
      x.units.clear();
      for (const u of t.units) {
        const i = x.g.at.get(u.at);
        if (i != null) {
          const l = x.units.get(i);
          if (l) l.push(u);
          else x.units.set(i, [u]);
        }
      }
      sides(t, x);
    }
  }
  function close(t, e) {
    const out = [], change = { owners: {}, size: 1 };
    for (const w of t.wars) if (w.status !== "ended") settle$1(t, e, w, noTerms(), out, change);
    delete e.w.strain;
    delete e.w.engaged;
    t.fronts = [];
    return { events: out, owners: {}, size: 1 };
  }
  function told(t, e, u) {
    const f2 = t.forces[u.owner], c = t.commanders.find((v) => v.id === u.commander);
    const bias = f2.audited > 0 ? 0.04 : clamp(Math.max(f2.graft, e.home.graft) * 0.5 + (60 - (c?.loyalty ?? f2.loyalty)) / 260, 0, 0.45);
    const up2 = (v, top2) => v + (top2 - v) * bias;
    return { men: up2(u.men, u.full), gear: up2(u.gear, 1), org: up2(u.org, 85), supply: up2(u.supply, 1), morale: up2(u.morale, 70), bias };
  }
  function seen(t, e, u, near) {
    const friend = t.wars.some((w) => w.status !== "ended" && (w.a.includes(t.home) && w.a.includes(u.owner) || w.b.includes(t.home) && w.b.includes(u.owner)));
    const width = friend ? 0.05 : near ? 0.18 : 0.42;
    const noise = (k) => 1 + (hash(u.id + k + Math.floor(t.day / 30)) - 0.5) * 2 * width;
    return { men: u.men * noise("m"), org: clamp(u.org * noise("o")), low: u.men * noise("m") * (1 - width), high: u.men * noise("m") * (1 + width), width };
  }
  const obj$1 = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
  const arr$1 = (v) => Array.isArray(v) ? v : [];
  const str = (v, max = 120) => typeof v === "string" ? v.slice(0, max) : "";
  const num$2 = (v, d, a = 0, b = 1e12) => typeof v === "number" && Number.isFinite(v) ? clamp(v, a, b) : d;
  const pick$1 = (v, list2, d) => list2.includes(v) ? v : d;
  const ids$1 = (v) => [...new Set(arr$1(v).filter((k) => typeof k === "string" && !!k))];
  const table$3 = (v, read2) => Object.fromEntries(Object.entries(obj$1(v)).flatMap(([k, x]) => {
    const y = read2(x);
    return y == null ? [] : [[k, y]];
  }));
  const share$3 = (v) => typeof v === "number" && Number.isFinite(v) ? clamp(v, 0, 1) : null;
  const cleanTerms = (v) => {
    const s = obj$1(v);
    return { ...noTerms(), cede: table$3(s.cede, (x) => str(x) || null), payer: str(s.payer), percent: num$2(s.percent, 0, 0, 10), months: num$2(s.months, 0, 0, 600), regime: str(s.regime), disarm: str(s.disarm), subject: str(s.subject) };
  };
  function unit$1(v) {
    const s = obj$1(v), id2 = str(s.id), full = num$2(s.full, 0);
    if (!/^u[0-9a-z]+$/.test(id2) || !str(s.owner) || !str(s.at) || !(full > 0)) return null;
    return {
      id: id2,
      owner: str(s.owner),
      type: str(s.type),
      name: str(s.name, 60),
      at: str(s.at),
      sea: s.sea === true,
      men: num$2(s.men, 0, 0, full),
      full,
      gear: num$2(s.gear, 0.5, 0, 1.2),
      training: num$2(s.training, 30, 0, 100),
      morale: num$2(s.morale, 50, 0, 100),
      org: num$2(s.org, 50, 0, 100),
      supply: num$2(s.supply, 1, 0, 1),
      dug: num$2(s.dug, 0, 0, 1),
      path: arr$1(s.path).filter((k) => typeof k === "string").slice(0, 400),
      progress: num$2(s.progress, 0, 0, 1e4),
      auto: s.auto !== false,
      front: str(s.front),
      commander: str(s.commander),
      orders: pick$1(s.orders, ["hold", "move", "attack", "retreat", "patrol"], "hold")
    };
  }
  function force(id2, v) {
    const s = obj$1(v), n2 = (k, d, a = 0, b = 1e12) => num$2(s[k], d, a, b);
    return {
      id: id2,
      people: n2("people", 1e6, 1),
      pool: n2("pool", 0),
      reserve: n2("reserve", 0),
      kit: n2("kit", 0),
      level: Math.round(n2("level", 0, 0, 3)),
      target: Math.round(n2("target", 0, 0, 3)),
      economy: pick$1(s.economy, ["civil", "partial", "total"], "civil"),
      ration: Math.round(n2("ration", 0, 0, 3)),
      posture: pick$1(s.posture, ["defend", "balance", "attack"], "balance"),
      rule: pick$1(s.rule, ["lenient", "military", "exploit"], "military"),
      rebuild: n2("rebuild", 0.5, 0, 1),
      convoy: n2("convoy", 60, 0, 100),
      support: n2("support", 50, 0, 100),
      exhaustion: n2("exhaustion", 0, 0, 100),
      legitimacy: n2("legitimacy", 50, 0, 100),
      rally: n2("rally", 0, 0, 60),
      loyalty: n2("loyalty", 50, 0, 100),
      influence: n2("influence", 20, 0, 100),
      graft: n2("graft", 0.1, 0, 1),
      dead: n2("dead", 0),
      wounded: n2("wounded", 0),
      captured: n2("captured", 0),
      month: n2("month", 0),
      last: n2("last", 0),
      hidden: n2("hidden", 0),
      cost: n2("cost", 2, 0, 100),
      budget: n2("budget", 2, 0, 100),
      debt: n2("debt", 0, 0, 1e3),
      due: n2("due", 0, -100, 1e3),
      refugees: n2("refugees", 0),
      hosted: n2("hosted", 0),
      food: n2("food", 1, 0, 1),
      fuel: n2("fuel", 1, 0, 1),
      arms: n2("arms", 1, 0, 1),
      orders: table$3(s.orders, (x) => typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null),
      audited: n2("audited", 0, 0, 1e4),
      disarmed: n2("disarmed", 0, 0, 1e4)
    };
  }
  function restore$1(value, seed = 1, home = "") {
    const s = obj$1(value), t = createTheatre(num$2(s.seed, seed, -2147483648, 2147483647), str(s.home) || home, num$2(s.people, 1e6, 1));
    if (s.version !== 1) return t;
    const whole = (k) => Math.floor(num$2(s[k], 0));
    t.draws = whole("draws");
    t.serial = whole("serial");
    t.day = whole("day");
    t.control = table$3(s.control, (x) => str(x) || null);
    t.damage = table$3(s.damage, share$3);
    t.unrest = table$3(s.unrest, (x) => typeof x === "number" && Number.isFinite(x) ? clamp(x, 0, 100) : null);
    t.claims = table$3(s.claims, (x) => {
      const l = ids$1(x);
      return l.length ? l : null;
    });
    t.depots = ids$1(s.depots);
    t.grants = ids$1(s.grants);
    const seen2 = /* @__PURE__ */ new Set();
    t.units = arr$1(s.units).map(unit$1).filter((u) => !!u && !seen2.has(u.id) && !!seen2.add(u.id));
    t.commanders = arr$1(s.commanders).map(obj$1).filter((c) => str(c.id) && str(c.owner)).map((c) => ({
      id: str(c.id),
      owner: str(c.owner),
      name: str(c.name, 60),
      skill: num$2(c.skill, 50, 0, 100),
      loyalty: num$2(c.loyalty, 50, 0, 100),
      ambition: num$2(c.ambition, 40, 0, 100),
      source: str(c.source)
    }));
    for (const [id2, f2] of Object.entries(obj$1(s.forces))) if (id2) t.forces[id2] = force(id2, f2);
    t.wars = arr$1(s.wars).map(obj$1).filter((w) => str(w.id) && ids$1(w.a).length && ids$1(w.b).length).map((w) => {
      const offer2 = obj$1(w.offer), deal = obj$1(w.deal), a = ids$1(w.a);
      return {
        id: str(w.id),
        start: num$2(w.start, 0),
        month: num$2(w.month, 0),
        a,
        b: ids$1(w.b).filter((k) => !a.includes(k)),
        cause: pick$1(w.cause, ["claim", "attack", "treaty", "incident", "rights", "ally", "none"], "none"),
        goal: pick$1(w.goal, ["territory", "punish", "regime", "defense"], "punish"),
        legitimacy: num$2(w.legitimacy, 40, 0, 100),
        status: pick$1(w.status, ["active", "truce", "ended"], "active"),
        until: num$2(w.until, 0),
        score: num$2(w.score, 0, -100, 100),
        history: arr$1(w.history).filter((h) => Array.isArray(h) && h.length === 2 && h.every(Number.isFinite)).slice(-120),
        offer: w.offer ? { by: pick$1(offer2.by, ["a", "b"], "b"), terms: cleanTerms(offer2.terms), day: num$2(offer2.day, 0) } : null,
        deal: w.deal ? { treaty: str(deal.treaty), terms: cleanTerms(deal.terms), day: num$2(deal.day, 0) } : null,
        result: pick$1(w.result, ["", "a", "b", "white"], ""),
        end: num$2(w.end, 0),
        vote: num$2(w.vote, 0)
      };
    }).filter((w) => w.b.length);
    for (const w of t.wars) if (!w.history.length) w.history.push([w.start, 0]);
    t.fronts = arr$1(s.fronts).map(obj$1).filter((f2) => str(f2.id) && arr$1(f2.cells).length === 2).map((f2) => ({
      id: str(f2.id),
      a: str(f2.a),
      b: str(f2.b),
      cells: [ids$1(arr$1(f2.cells)[0]), ids$1(arr$1(f2.cells)[1])],
      plan: table$3(f2.plan, (x) => ({ mode: pick$1(obj$1(x).mode, ["", "attack", "hold", "withdraw"], ""), weight: num$2(obj$1(x).weight, 1, 0, 5) }))
    }));
    t.battles = arr$1(s.battles).map(obj$1).filter((b) => str(b.id) && t.wars.some((w) => w.id === b.war)).map((b) => ({
      id: str(b.id),
      war: str(b.war),
      at: str(b.at),
      from: ids$1(b.from),
      side: pick$1(b.side, ["a", "b"], "a"),
      start: num$2(b.start, 0),
      progress: num$2(b.progress, 0, -100, 100),
      drift: num$2(b.drift, 0, -5, 5),
      losses: [num$2(arr$1(b.losses)[0], 0), num$2(arr$1(b.losses)[1], 0)],
      ratio: num$2(b.ratio, 0, -20, 20)
    }));
    t.calls = arr$1(s.calls).map(obj$1).filter((c) => str(c.war)).map((c) => ({ war: str(c.war), by: str(c.by), side: pick$1(c.side, ["a", "b"], "b"), until: num$2(c.until, 0) }));
    t.payments = arr$1(s.payments).map(obj$1).filter((p) => str(p.from) && str(p.to)).map((p) => ({ from: str(p.from), to: str(p.to), percent: num$2(p.percent, 0, 0, 20), until: num$2(p.until, 0) }));
    t.barred = ids$1(s.barred);
    t.log = arr$1(s.log).map(obj$1).filter((e) => str(e.kind)).slice(0, 420).map((e) => ({
      day: num$2(e.day, 0),
      kind: str(e.kind, 40),
      a: str(e.a),
      b: str(e.b),
      ...e.at ? { at: str(e.at) } : {},
      ...Number.isFinite(e.n) ? { n: e.n } : {},
      ...e.ref ? { ref: str(e.ref) } : {},
      ...e.detail ? { detail: str(e.detail) } : {}
    }));
    return t;
  }
  const saved = (t) => JSON.parse(JSON.stringify(t));
  const references$1 = [
    { id: "bueno", entry: "Bueno de Mesquita, B., Siverson, R. M., & Woller, G. (1992). War and the fate of regimes: A comparative analysis.", journal: "American Political Science Review, 86", pages: "(3), 638–646.", doi: "10.2307/1964127" },
    { id: "davenport", entry: "Davenport, C., Moore, W. H., & Poe, S. C. (2003). Sometimes you just have to leave: Domestic threats and forced migration, 1964–1989.", journal: "International Interactions, 29", pages: "(1), 27–55.", doi: "10.1080/03050620304597" },
    { id: "davis", entry: "Davis, D. R., & Weinstein, D. E. (2002). Bones, bombs, and break points: The geography of economic activity.", journal: "American Economic Review, 92", pages: "(5), 1269–1289.", doi: "10.1257/000282802762024502" },
    { id: "fearon", entry: "Fearon, J. D. (1995). Rationalist explanations for war.", journal: "International Organization, 49", pages: "(3), 379–414.", doi: "10.1017/S0020818300033324" },
    { id: "gartner", entry: "Gartner, S. S., & Segura, G. M. (1998). War, casualties, and public opinion.", journal: "Journal of Conflict Resolution, 42", pages: "(3), 278–300.", doi: "10.1177/0022002798042003004" },
    { id: "glick", entry: "Glick, R., & Taylor, A. M. (2010). Collateral damage: Trade disruption and the economic impact of war.", journal: "The Review of Economics and Statistics, 92", pages: "(1), 102–127.", doi: "10.1162/rest.2009.12023" },
    { id: "mueller", entry: "Mueller, J. E. (1970). Presidential popularity from Truman to Johnson.", journal: "American Political Science Review, 64", pages: "(1), 18–34.", doi: "10.2307/1955610" }
  ];
  const index$4 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    active,
    advance: advance$2,
    allied,
    answer,
    appetite,
    arming,
    armsGood,
    arrival,
    attackers,
    bargain,
    blockade,
    branchPower,
    buildGraph: buildGraph$1,
    capital,
    causes,
    citizens,
    civilian,
    cleanCatalog,
    cleanTerms,
    close,
    content,
    createTheatre,
    crisisRisk,
    customary,
    declare,
    declareError,
    defaultCatalog,
    draft,
    engage,
    enlist,
    fighting,
    foodGood,
    forget,
    frontPower,
    held,
    hubs,
    index: index$5,
    join,
    landPower,
    leader,
    leave,
    legitimacy,
    levels: levels$2,
    mayEnter,
    mayPass,
    noTerms,
    odds,
    order,
    points,
    position,
    prospect,
    provinceData,
    raise,
    reach: reach$2,
    references: references$1,
    refront,
    rehome,
    remap,
    restore: restore$1,
    resume,
    room,
    route: route$1,
    saved,
    seaShare,
    sealed,
    seen,
    seize,
    settle: settle$1,
    sideOf,
    sides,
    signature,
    size,
    sketchMap,
    standing: standing$1,
    stepDays,
    stop,
    strain: strain$1,
    strength,
    supportTarget,
    take,
    tidy,
    told,
    total: total$1,
    truce,
    upkeep: upkeep$1,
    warOf,
    weigh,
    worth
  }, Symbol.toStringTag, { value: "Module" }));
  const identity$1 = [1, 0, 0, 1, 0, 0];
  const multiply = (m, n2) => [
    m[0] * n2[0] + m[2] * n2[1],
    m[1] * n2[0] + m[3] * n2[1],
    m[0] * n2[2] + m[2] * n2[3],
    m[1] * n2[2] + m[3] * n2[3],
    m[0] * n2[4] + m[2] * n2[5] + m[4],
    m[1] * n2[4] + m[3] * n2[5] + m[5]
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
    const grow2 = Math.sqrt(Math.max(1, x * x / (rx * rx) + y * y / (ry * ry)));
    rx *= grow2;
    ry *= grow2;
    const low = rx * rx * y * y + ry * ry * x * x;
    const k = low ? Math.sqrt(Math.max(0, (rx * rx * ry * ry - low) / low)) * (large === sweep ? -1 : 1) : 0;
    const ux = k * rx * y / ry, uy = -k * ry * x / rx;
    const cx = c * ux - s * uy + (from[0] + to[0]) / 2, cy = s * ux + c * uy + (from[1] + to[1]) / 2;
    const start2 = Math.atan2((y - uy) / ry, (x - ux) / rx);
    let turn2 = Math.atan2((-y - uy) / ry, (-x - ux) / rx) - start2;
    if (sweep && turn2 < 0) turn2 += Math.PI * 2;
    if (!sweep && turn2 > 0) turn2 -= Math.PI * 2;
    const n2 = Math.max(2, Math.ceil(Math.abs(turn2) / 0.4));
    return Array.from({ length: n2 }, (_, i) => {
      const t = start2 + turn2 * (i + 1) / n2, px = rx * Math.cos(t), py = ry * Math.sin(t);
      return [cx + c * px - s * py, cy + s * px + c * py];
    });
  }
  const arity = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
  function path(d) {
    const rings2 = [];
    let ring = [], p = [0, 0], start2 = [0, 0], control = null, last = "";
    const curve = (points2) => {
      const all = [p, ...points2], n2 = 5;
      for (let i = 1; i <= n2; i++) {
        let row2 = all;
        while (row2.length > 1)
          row2 = row2.slice(1).map((b, j) => [row2[j][0] + (b[0] - row2[j][0]) * i / n2, row2[j][1] + (b[1] - row2[j][1]) * i / n2]);
        ring.push(row2[0]);
      }
      p = points2[points2.length - 1];
    };
    for (const [, op, rest] of d.matchAll(/([mlhvcsqtaz])([^mlhvcsqtaz]*)/gi)) {
      const kind = op.toLowerCase(), relative = op === kind, size2 = arity[kind];
      if (kind === "z") {
        p = start2;
        last = "z";
        continue;
      }
      const v = kind === "a" ? [...rest.matchAll(/([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([01])[\s,]*([01])[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gi)].flatMap((m) => m.slice(1).map(Number)) : numbers(rest);
      for (let i = 0; i + size2 <= v.length; i += size2) {
        const at2 = (k) => [v[i + k] + (relative ? p[0] : 0), v[i + k + 1] + (relative ? p[1] : 0)];
        let next = null;
        if (kind === "m" && i === 0) {
          ring = [];
          rings2.push(ring);
          p = start2 = at2(0);
          ring.push(p);
        } else {
          if (last === "z" || !rings2.length) {
            ring = [p];
            start2 = p;
            rings2.push(ring);
          }
          if (kind === "m" || kind === "l") ring.push(p = at2(0));
          else if (kind === "h") ring.push(p = [v[i] + (relative ? p[0] : 0), p[1]]);
          else if (kind === "v") ring.push(p = [p[0], v[i] + (relative ? p[1] : 0)]);
          else if (kind === "a") {
            const to = at2(5);
            ring.push(...arc(p, v[i], v[i + 1], v[i + 2], v[i + 3], v[i + 4], to));
            p = to;
          } else {
            const mirror = control ? [2 * p[0] - control[0], 2 * p[1] - control[1]] : p;
            const points2 = kind === "c" ? [at2(0), at2(2), at2(4)] : kind === "s" ? [mirror, at2(0), at2(2)] : kind === "q" ? [at2(0), at2(2)] : [mirror, at2(0)];
            next = points2[points2.length - 2];
            curve(points2);
          }
        }
        control = next;
        last = kind;
      }
    }
    return rings2;
  }
  function outline(shape2) {
    const a = shape2.attrs ?? {}, n2 = (k) => Number.parseFloat(String(a[k] ?? 0)) || 0;
    let rings2 = [];
    if (shape2.tag === "path") rings2 = path(String(a.d ?? ""));
    else if (shape2.tag === "polygon" || shape2.tag === "polyline") {
      const v = numbers(a.points);
      rings2 = [Array.from({ length: v.length >> 1 }, (_, i) => [v[i * 2], v[i * 2 + 1]])];
    } else if (shape2.tag === "rect") {
      const [x, y, w, h] = ["x", "y", "width", "height"].map(n2);
      rings2 = [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]];
    } else if (shape2.tag === "circle") rings2 = [ellipse(n2("cx"), n2("cy"), n2("r"), n2("r"))];
    else if (shape2.tag === "ellipse") rings2 = [ellipse(n2("cx"), n2("cy"), n2("rx"), n2("ry"))];
    const m = transform(a.transform);
    return rings2.map((r) => r.map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).filter((r) => r.length > 2);
  }
  function measure(key2, rings2) {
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
    if (!rings2.length) return { key: key2, area: 0, perimeter: 0, x: 0, y: 0, box: [0, 0, 0, 0] };
    const inside2 = Math.abs(area) > 1e-9;
    return {
      key: key2,
      area: Math.abs(area),
      perimeter,
      box: box2,
      x: inside2 ? x / area : (box2[0] + box2[2]) / 2,
      y: inside2 ? y / area : (box2[1] + box2[3]) / 2
    };
  }
  const reach$1 = (g2, limit2) => Math.min(limit2, 0.12 * Math.sqrt(g2.area || 1));
  function touching(a, b, limit2) {
    const near = reach$1(a.geo, limit2);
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
    const close2 = (x, y) => {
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
          if (x >= x1 - near && x <= x2 + near && y >= y1 - near && y <= y2 + near && close2(x, y)) hits++;
        }
        carry = (carry + l) % step2;
      }
    return hits * step2;
  }
  function coarse(rings2, size2) {
    const least = 0.02 * size2;
    return rings2.map((r) => {
      const out = [r[0]];
      for (const p of r) {
        const q = out[out.length - 1];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= least) out.push(p);
      }
      return out;
    }).filter((r) => r.length > 2).sort((a, b) => b.length - a.length).slice(0, 40);
  }
  function components(nodes2, next) {
    const left = new Set(nodes2), parts2 = [];
    for (const first of nodes2) {
      if (!left.delete(first)) continue;
      const part2 = [first];
      for (let i = 0; i < part2.length; i++)
        for (const j of next(part2[i])) if (left.delete(j)) part2.push(j);
      parts2.push(part2);
    }
    return parts2;
  }
  function links(parts2, geo) {
    const pairs2 = [], groups2 = parts2.map((p) => p.slice()).sort((a, b) => b.length - a.length);
    const main = groups2.shift();
    if (!main) return pairs2;
    while (groups2.length) {
      let best = [Infinity, 0, 0, 0];
      groups2.forEach((g2, k) => {
        for (const i of g2) for (const j of main) {
          const a = geo[i].box, b = geo[j].box;
          const d = Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3])) + 0.05 * Math.hypot(geo[i].x - geo[j].x, geo[i].y - geo[j].y);
          if (d < best[0]) best = [d, i, j, k];
        }
      });
      pairs2.push([best[1], best[2]]);
      main.push(...groups2.splice(best[3], 1)[0]);
    }
    return pairs2;
  }
  function prepare(key2, rings2) {
    const geo = measure(key2, rings2);
    return { geo, rings: coarse(rings2, Math.sqrt(geo.area)) };
  }
  function tolerance(geo) {
    const drawn = geo.filter((g2) => g2.area > 0), box2 = [Infinity, Infinity, -Infinity, -Infinity];
    for (const g2 of drawn) {
      box2[0] = Math.min(box2[0], g2.box[0]);
      box2[1] = Math.min(box2[1], g2.box[1]);
      box2[2] = Math.max(box2[2], g2.box[2]);
      box2[3] = Math.max(box2[3], g2.box[3]);
    }
    return drawn.length ? 6e-3 * Math.hypot(box2[2] - box2[0], box2[3] - box2[1]) : 0;
  }
  function sharedBorder(p, q, limit2) {
    const [a, b] = p.geo.area <= q.geo.area ? [p, q] : [q, p];
    if (!a.geo.area) return 0;
    const shared = touching(a, b, limit2);
    return shared - 2 * reach$1(a.geo, limit2) >= 0.01 * a.geo.perimeter ? shared : 0;
  }
  function buildGraph(shapes) {
    const items = shapes.map((s) => prepare(s.key, outline(s)));
    const geo = items.map((i) => i.geo), limit2 = tolerance(geo);
    const border = geo.map(() => /* @__PURE__ */ new Map()), bridge2 = geo.map(() => /* @__PURE__ */ new Map());
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const shared = sharedBorder(items[i], items[j], limit2);
        if (shared) {
          border[i].set(j, shared);
          border[j].set(i, shared);
        }
      }
    for (const [i, j] of links(components(geo.map((_, i2) => i2), (i2) => border[i2].keys()), geo)) {
      bridge2[i].set(j, 0);
      bridge2[j].set(i, 0);
    }
    return { geo, border, bridge: bridge2 };
  }
  const geometry = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    buildGraph,
    components,
    links,
    outline,
    prepare,
    sharedBorder,
    tolerance
  }, Symbol.toStringTag, { value: "Module" }));
  const finite$2 = (v, low = 0) => typeof v === "number" && Number.isFinite(v) && v > low ? v : low;
  const tally = (votes, add, w) => {
    for (const id2 in add) votes[id2] = (votes[id2] ?? 0) + finite$2(add[id2]) * w;
  };
  function members(plan) {
    const map = /* @__PURE__ */ new Map();
    for (const [unit2, id2] of Object.entries(plan.of)) {
      const list2 = map.get(id2);
      if (list2) list2.push(unit2);
      else map.set(id2, [unit2]);
    }
    return map;
  }
  function identity(seats2) {
    return { of: Object.fromEntries(Object.keys(seats2).map((k) => [k, k])), seats: { ...seats2 } };
  }
  function normalize(plan, units2) {
    const byId = new Map(units2.map((u) => [u.id, u])), of = {}, seats2 = {}, names2 = {};
    const groups2 = /* @__PURE__ */ new Map();
    for (const u of units2) {
      const id2 = plan.of[u.id] ?? u.id;
      groups2.set(id2, [...groups2.get(id2) ?? [], u]);
    }
    for (const [id2, list2] of groups2) {
      const head = list2.some((u) => u.id === id2) && byId.has(id2) ? id2 : list2.reduce((a, b) => b.pop > a.pop ? b : a).id;
      for (const u of list2) of[u.id] = head;
      seats2[head] = Math.max(0, Math.round(finite$2(plan.seats[id2])));
      if (plan.names?.[id2]) names2[head] = plan.names[id2];
    }
    return { of, seats: seats2, ...Object.keys(names2).length ? { names: names2 } : {} };
  }
  function rows(plan, units2, graph) {
    const at2 = new Map(units2.map((u, i) => [u.id, i])), total2 = units2.reduce((n2, u) => n2 + finite$2(u.pop), 0);
    const all = Object.values(plan.seats).reduce((n2, v) => n2 + v, 0), quota = all ? total2 / all : 0;
    return [...members(plan)].map(([id2, list2]) => {
      const idx = list2.map((k) => at2.get(k)).filter((i) => i != null);
      const votes = {}, inside2 = new Set(idx), regions = /* @__PURE__ */ new Set();
      let pop = 0, voters2 = 0, area = 0, perimeter = 0;
      for (const i of idx) {
        const u = units2[i];
        pop += finite$2(u.pop);
        voters2 += finite$2(u.voters);
        tally(votes, u.votes, finite$2(u.voters));
        if (u.region) regions.add(u.region);
        if (!graph) continue;
        area += graph.geo[i].area;
        perimeter += graph.geo[i].perimeter;
        for (const [j, shared] of graph.border[i]) if (inside2.has(j)) perimeter -= shared;
      }
      const parts2 = graph ? components(idx, (i) => graph.border[i].keys()).length : 1;
      const joined = graph && parts2 > 1 ? components(idx, function* (i) {
        yield* graph.border[i].keys();
        yield* graph.bridge[i].keys();
      }).length : 1;
      const seats2 = plan.seats[id2] ?? 0;
      return {
        id: id2,
        units: list2,
        pop,
        voters: voters2,
        seats: seats2,
        votes,
        area,
        perimeter,
        deviation: seats2 && quota ? pop / seats2 / quota - 1 : 0,
        compactness: perimeter > 0 ? Math.min(1, 4 * Math.PI * area / perimeter ** 2) : 0,
        parts: parts2,
        island: parts2 > 1 && joined === 1,
        regions: [...regions]
      };
    });
  }
  function audit(list2, rules2, seats2) {
    const out = [], sum2 = list2.reduce((n2, r) => n2 + r.seats, 0);
    if (seats2 != null && sum2 !== seats2) out.push({ kind: "seats", id: "", value: sum2 - seats2 });
    for (const r of list2) {
      if (!r.seats) continue;
      const single = r.units.length === 1;
      if (Math.abs(r.deviation) * 100 > rules2.tolerance + 1e-6)
        out.push({ kind: single && r.deviation > 0 ? "indivisible" : "deviation", id: r.id, value: r.deviation * 100 });
      if (r.seats < rules2.min || r.seats > rules2.max)
        out.push({ kind: single && r.seats > rules2.max ? "indivisible" : "magnitude", id: r.id, value: r.seats });
      if (rules2.contiguous && r.parts > 1) out.push({ kind: r.island && rules2.islands ? "island" : "gap", id: r.id, value: r.parts });
      if (rules2.regions && r.regions.length > 1) out.push({ kind: "region", id: r.id, value: r.regions.length });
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
        const v = finite$2(weights[i]) / (out[i] + 0.5);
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
      const field2 = Object.entries(r.votes).filter(([id2]) => !run2 || run2(id2)).map(([id2, w]) => ({ id: id2, w }));
      if (!r.seats || !field2.some((f2) => f2.w > 0)) continue;
      const won = wins[r.id] = {};
      for (const id2 of districtWinners(field2, r.seats, () => 0, () => 0)) {
        won[id2] = (won[id2] ?? 0) + 1;
        seats2[id2] = (seats2[id2] ?? 0) + 1;
      }
    }
    return { seats: seats2, wins };
  }
  function move$1(plan, units2, unit2, to) {
    return normalize({ ...plan, of: { ...plan.of, [unit2]: to } }, units2);
  }
  function merge(plan, units2, a, b) {
    if (a === b) return plan;
    const of = Object.fromEntries(Object.entries(plan.of).map(([k, id2]) => [k, id2 === b ? a : id2]));
    const seats2 = { ...plan.seats, [a]: (plan.seats[a] ?? 0) + (plan.seats[b] ?? 0) };
    delete seats2[b];
    return normalize({ ...plan, of, seats: seats2 }, units2);
  }
  function split(plan, units2, graph, id2, random2) {
    const idx = units2.map((_, i) => i).filter((i) => plan.of[units2[i].id] === id2), seats2 = plan.seats[id2] ?? 0;
    if (idx.length < 2 || seats2 < 2) return plan;
    const cut2 = bisect(idx, seats2, { units: units2, graph, rules: { min: 1, max: 1, tolerance: 0, regions: false, contiguous: true, islands: true }, random: random2 }, 40);
    if (!cut2) return plan;
    const of = { ...plan.of }, next = { ...plan.seats };
    delete next[id2];
    cut2.forEach(([part2, n2]) => {
      const head = part2.some((i) => units2[i].id === id2) ? id2 : units2[part2[0]].id;
      part2.forEach((i) => {
        of[units2[i].id] = head;
      });
      next[head] = n2;
    });
    return normalize({ ...plan, of, seats: next }, units2);
  }
  function reapportion(plan, units2, rules2, seats2) {
    const list2 = rows(plan, units2);
    const given = spread(list2.map((r) => r.pop), list2.map((r) => r.units.length), rules2, seats2);
    return given ? { ...plan, seats: Object.fromEntries(list2.map((r, i) => [r.id, given[i]])) } : plan;
  }
  function spread(pops, sizes, rules2, seats2) {
    const total2 = pops.reduce((a, b) => a + b, 0), quota = total2 / seats2;
    for (let extra = 0; extra < 40; extra++)
      for (const low of [rules2.min, 1]) {
        const caps = pops.map((p, i) => (sizes[i] === 1 ? Math.max(rules2.max, Math.ceil(p / quota)) : rules2.max) + extra);
        const given = apportion(pops, seats2, low, caps);
        if (given) return given;
      }
    return apportion(pops, seats2, 1) ?? apportion(pops, seats2, 0);
  }
  function bisect(nodes2, seats2, job, tries) {
    const { units: units2, graph, rules: rules2, random: random2 } = job, inside2 = new Set(nodes2);
    const total2 = nodes2.reduce((n22, i) => n22 + finite$2(units2[i].pop), 0) || 1, quota = total2 / seats2;
    const edges = [];
    for (const i of nodes2) for (const j of graph.border[i].keys()) if (i < j && inside2.has(j)) edges.push([i, j]);
    const extra = links(components(nodes2, function* (i) {
      for (const j of graph.border[i].keys()) if (inside2.has(j)) yield j;
    }), graph.geo);
    let best = null;
    for (let t = 0; t < tries; t++) {
      const root = new Map(nodes2.map((i) => [i, i])), tree = new Map(nodes2.map((i) => [i, []]));
      const find2 = (i) => {
        let r = i;
        while (root.get(r) !== r) r = root.get(r);
        while (root.get(i) !== r) {
          const n22 = root.get(i);
          root.set(i, r);
          i = n22;
        }
        return r;
      };
      const ranked = edges.map((e) => [random2(), e]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
      for (const [i, j] of [...ranked, ...extra]) {
        const a = find2(i), b = find2(j);
        if (a === b) continue;
        root.set(a, b);
        tree.get(i).push(j);
        tree.get(j).push(i);
      }
      const order2 = [nodes2[Math.floor(random2() * nodes2.length)]], parent = /* @__PURE__ */ new Map([[order2[0], -1]]);
      for (let k = 0; k < order2.length; k++)
        for (const j of tree.get(order2[k])) if (!parent.has(j)) {
          parent.set(j, order2[k]);
          order2.push(j);
        }
      const pop = /* @__PURE__ */ new Map(), count2 = /* @__PURE__ */ new Map();
      for (let k = order2.length - 1; k > 0; k--) {
        const i = order2[k], p = parent.get(i);
        const w = (pop.get(i) ?? 0) + finite$2(units2[i].pop), c = (count2.get(i) ?? 0) + 1;
        pop.set(p, (pop.get(p) ?? 0) + w);
        count2.set(p, (count2.get(p) ?? 0) + c);
        const low = seats2 >= 2 * rules2.min ? Math.max(1, rules2.min) : 1, high = seats2 - low;
        const n22 = Math.max(low, Math.min(high, Math.round(w / quota)));
        const error = Math.max(Math.abs(w / n22 / quota - 1), Math.abs((total2 - w) / (seats2 - n22) / quota - 1)) + 0.04 * Math.abs(n22 / seats2 - 0.5);
        if (best && error >= best.error) continue;
        const part22 = /* @__PURE__ */ new Set([i]);
        for (let q = k; q < order2.length; q++) if (part22.has(parent.get(order2[q]))) part22.add(order2[q]);
        best = { error, part: part22, seats: n22 };
      }
    }
    if (!best) return null;
    const { part: part2, seats: n2 } = best;
    return [[[...part2], n2], [nodes2.filter((i) => !part2.has(i)), seats2 - n2]];
  }
  function carve(nodes2, seats2, job) {
    const { min, max } = job.rules;
    if (nodes2.length < 2 || seats2 < 2 || seats2 <= max && seats2 < 2 * Math.max(min, Math.ceil(max / 2) + 1)) return [[nodes2, seats2]];
    const cut2 = bisect(nodes2, seats2, job, nodes2.length > 60 ? 6 : 14);
    return cut2 ? cut2.flatMap(([part2, n2]) => carve(part2, n2, job)) : [[nodes2, seats2]];
  }
  function draw(job) {
    const { units: units2, rules: rules2, seats: seats2 } = job, all = units2.map((_, i) => i).filter((i) => units2[i].pop > 0);
    if (!all.length || seats2 < 1) return null;
    const groups2 = /* @__PURE__ */ new Map();
    for (const i of all) {
      const k = rules2.regions ? units2[i].region ?? "" : "";
      groups2.set(k, [...groups2.get(k) ?? [], i]);
    }
    let lots = [...groups2.values()];
    let given = apportion(lots.map((l) => l.reduce((n2, i) => n2 + units2[i].pop, 0)), seats2);
    if (!given) {
      lots = [all];
      given = [seats2];
    }
    const pieces = lots.flatMap((l, k) => carve(l, given[k], job));
    const plan = { of: {}, seats: {} };
    for (const [part2, n2] of pieces) {
      const head = part2.reduce((a, b) => units2[b].pop > units2[a].pop ? b : a);
      for (const i of part2) plan.of[units2[i].id] = units2[head].id;
      plan.seats[units2[head].id] = n2;
    }
    for (const u of units2) plan.of[u.id] ??= u.id;
    for (const id2 of new Set(Object.values(plan.of))) plan.seats[id2] ??= 0;
    return plan;
  }
  function rebalance(job) {
    const { units: units2, graph, rules: rules2, seats: seats2 } = job;
    if (Object.keys(job.plan.seats).length * rules2.min > seats2) return draw(job) ?? job.plan;
    let plan = reapportion(normalize(job.plan, units2), units2, rules2, seats2);
    for (let n2 = 0; n2 < 12; n2++) {
      const list2 = rows(plan, units2, graph), small = list2.filter((r) => r.seats && r.deviation * 100 < -rules2.tolerance * 1.5).sort((a, b) => a.deviation - b.deviation);
      let done = false;
      for (const r of small) {
        const near = neighbours(plan, units2, graph, r.id).map((id2) => list2.find((x) => x.id === id2)).filter((x) => x?.seats && (!rules2.regions || [.../* @__PURE__ */ new Set([...x.regions, ...r.regions])].length < 2));
        const share2 = list2.reduce((a, x) => a + x.pop, 0) / seats2;
        const fit2 = near.map((x) => {
          const n22 = Math.max(1, Math.round((x.pop + r.pop) / share2));
          return { x, n: n22, error: Math.abs((x.pop + r.pop) / n22 / share2 - 1) };
        }).filter((f2) => f2.n <= rules2.max && f2.error * 100 <= rules2.tolerance).sort((a, b) => a.error - b.error)[0];
        if (!fit2 || fit2.n >= fit2.x.seats + r.seats) continue;
        const next = reapportion(merge(plan, units2, fit2.x.id, r.id), units2, rules2, seats2);
        if (strain(next, units2, rules2) >= strain(plan, units2, rules2)) continue;
        plan = next;
        done = true;
        break;
      }
      if (!done) break;
    }
    return refine({ ...job, plan, steps: Math.min(4e3, units2.length * 12), keep: job.plan });
  }
  const strain = (plan, units2, rules2) => rows(plan, units2).reduce((n2, r) => n2 + Math.max(0, Math.abs(r.deviation) * 100 - rules2.tolerance) ** 2, 0);
  function neighbours(plan, units2, graph, id2) {
    const out = /* @__PURE__ */ new Set();
    units2.forEach((u, i) => {
      if (plan.of[u.id] !== id2) return;
      for (const map of [graph.border[i], graph.bridge[i]])
        for (const j of map.keys()) if (plan.of[units2[j].id] !== id2) out.add(plan.of[units2[j].id]);
    });
    return [...out];
  }
  function refine(job) {
    const { units: units2, graph, rules: rules2, random: random2, keep } = job, n2 = units2.length;
    const total2 = units2.reduce((a, u) => a + finite$2(u.pop), 0);
    const ids2 = [...new Set(Object.values(job.plan.of))], at2 = new Map(ids2.map((id2, k) => [id2, k]));
    const home = units2.map((u) => at2.get(job.plan.of[u.id])), seats2 = ids2.map((id2) => job.plan.seats[id2] ?? 0);
    const origin = keep ? units2.map((u) => keep.of[u.id]) : null;
    const anchor2 = units2.map((u) => u.id);
    const quota = total2 / (seats2.reduce((a, b) => a + b, 0) || 1), bloc = new Set(job.bloc ?? []);
    const names2 = [...new Set(units2.flatMap((u) => Object.keys(u.votes)))];
    const votes = units2.map((u) => names2.map((p) => finite$2(u.votes[p]) * finite$2(u.voters)));
    const pop = ids2.map(() => 0), size2 = ids2.map(() => 0), held2 = ids2.map(() => names2.map(() => 0));
    units2.forEach((u, i) => {
      const d = home[i];
      pop[d] += finite$2(u.pop);
      size2[d]++;
      votes[i].forEach((v, p) => {
        held2[d][p] += v;
      });
    });
    const side = names2.map((p) => bloc.has(p));
    const fitness = (d, p, v) => {
      if (!seats2[d]) return 0;
      const off = Math.max(0, Math.abs(p / seats2[d] / quota - 1) * 100 - rules2.tolerance);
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
        const got = project([{ id: "d", seats: seats2[d], votes: Object.fromEntries(names2.map((name, k) => [name, v[k]])) }]).seats;
        value += names2.reduce((a, name, k) => a + (side[k] ? got[name] ?? 0 : 0), 0) + 0.3 * sum2 / all;
      }
      return value;
    };
    const score2 = ids2.map((_, d) => fitness(d, pop[d], held2[d]));
    const edges = function* (i) {
      yield* graph.border[i].keys();
      yield* graph.bridge[i].keys();
    };
    const whole = (start2, d) => {
      const seen2 = /* @__PURE__ */ new Set([start2]), queue2 = [start2];
      for (let q = 0; q < queue2.length; q++) for (const j of edges(queue2[q])) if (home[j] === d && !seen2.has(j)) {
        seen2.add(j);
        queue2.push(j);
      }
      return seen2.size === size2[d];
    };
    const touches = (i, d) => {
      for (const j of graph.border[i].keys()) if (home[j] === d) return true;
      return false;
    };
    const cut2 = (i, d) => {
      let c = 0;
      for (const j of graph.border[i].keys()) if (home[j] !== d) c++;
      return c;
    };
    const strayed = (i, d) => origin && origin[i] !== ids2[d] ? 0.05 : 0;
    const transfer2 = (i, from, to) => {
      const u = finite$2(units2[i].pop);
      pop[from] -= u;
      pop[to] += u;
      size2[from]--;
      size2[to]++;
      votes[i].forEach((v, p) => {
        held2[from][p] -= v;
        held2[to][p] += v;
      });
      home[i] = to;
    };
    for (let step2 = 0; step2 < job.steps; step2++) {
      const heat2 = 0.15 * (1 - step2 / job.steps) ** 2 + 1e-4;
      const i = Math.floor(random2() * n2), from = home[i], pick2 = random2(), luck = random2();
      const options2 = [...graph.border[i].keys()].filter((j2) => home[j2] !== from && seats2[home[j2]]);
      if (!options2.length || !seats2[from]) continue;
      const beside = options2[Math.floor(pick2 * options2.length)], to = home[beside];
      const swap = size2[from] < 2 || random2() < 0.5;
      let j = beside;
      if (swap) {
        if (size2[from] < 2 && size2[to] < 2) continue;
        const back = [];
        for (let k = 0; k < n2; k++) if (home[k] === to && touches(k, from)) back.push(k);
        j = back[Math.floor(random2() * back.length)];
        if (rules2.regions && units2[j].region !== units2[i].region) continue;
      }
      if (rules2.regions && units2[i].region !== units2[beside].region) continue;
      const before = score2[from] + score2[to] - 0.03 * (cut2(i, from) + (swap ? cut2(j, to) : 0)) - strayed(i, from) - (swap ? strayed(j, to) : 0);
      transfer2(i, from, to);
      if (swap) transfer2(j, to, from);
      const a = fitness(from, pop[from], held2[from]), b = fitness(to, pop[to], held2[to]);
      const after2 = a + b - 0.03 * (cut2(i, to) + (swap ? cut2(j, from) : 0)) - strayed(i, to) - (swap ? strayed(j, from) : 0);
      const rest = swap ? j : home.indexOf(from);
      const linked = (k) => size2[home[k]] === 1 || touches(k, home[k]);
      if ((after2 >= before || luck < Math.exp((after2 - before) / heat2)) && linked(i) && (!swap || linked(j)) && whole(i, to) && whole(rest, from)) {
        score2[from] = a;
        score2[to] = b;
      } else {
        if (swap) transfer2(j, from, to);
        transfer2(i, to, from);
      }
    }
    return normalize({
      of: Object.fromEntries(anchor2.map((id2, i) => [id2, ids2[home[i]]])),
      seats: Object.fromEntries(ids2.map((id2, d) => [id2, seats2[d]])),
      names: job.plan.names
    }, units2);
  }
  function ensemble(job) {
    const shares2 = [];
    for (let k = 0; k < job.runs; k++) {
      const plan = draw(job);
      if (!plan) break;
      const { seats: seats2 } = project(rows(plan, job.units)), all = Object.values(seats2).reduce((a, b) => a + b, 0) || 1;
      shares2.push(Object.fromEntries(Object.entries(seats2).map(([id2, v]) => [id2, v / all])));
    }
    return shares2;
  }
  function changed(a, b, units2) {
    const pop = new Map(units2.map((u) => [u.id, finite$2(u.pop)])), before = members(a), total2 = [...pop.values()].reduce((x, y) => x + y, 0) || 1;
    let kept = 0;
    for (const list2 of members(b).values()) {
      const overlap2 = /* @__PURE__ */ new Map();
      for (const k of list2) {
        const id2 = a.of[k] ?? k;
        overlap2.set(id2, (overlap2.get(id2) ?? 0) + (pop.get(k) ?? 0));
      }
      let best = 0;
      for (const [id2, n2] of overlap2) {
        const whole = (before.get(id2) ?? [id2]).reduce((x, k) => x + (pop.get(k) ?? 0), 0);
        if (n2 * 2 > whole) best = Math.max(best, n2);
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
    move: move$1,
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
  const share$2 = (v) => {
    const all = sum(Object.values(v).map((x) => Math.max(0, x))) || 1;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Math.max(0, x) / all]));
  };
  const effectiveParties = (v) => 1 / (sum(Object.values(share$2(v)).map((p) => p * p)) || 1);
  function gallagher(votes, seats2) {
    const v = share$2(votes), s = share$2(seats2);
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
    const n2 = sample2.length;
    if (n2 < 5) return null;
    const mean = sum(sample2) / n2, sd = Math.sqrt(sum(sample2.map((x) => (x - mean) ** 2)) / (n2 - 1));
    return { gap: value - mean, z: (value - mean) / Math.max(sd, 0.01), low: Math.min(...sample2), high: Math.max(...sample2), mean };
  }
  function fairness(x) {
    const rows2 = x.rows.filter((r) => r.seats > 0), system = systemOf(rows2, x.listSeats ?? 0);
    const local = totals(rows2), votes = x.votes ?? local, { seats: won, wins } = project(rows2), seats2 = x.seats ?? won;
    const ranked = Object.entries(share$2(local)).sort((a2, b2) => b2[1] - a2[1]), top2 = ranked.slice(0, 2);
    const field2 = effectiveParties(local), two = sum(top2.map((t) => t[1]));
    const single = rows2.length > 0 && rows2.every((r) => r.seats === 1);
    const gate2 = system === "list" ? ["no", "noDistricts"] : !single ? ["no", "notSingle"] : two < 0.85 || field2 > 2.6 ? ["no", "notTwoParty"] : rows2.length < 7 ? ["careful", "fewDistricts"] : ["ok", "twoParty"];
    const metrics2 = [], put = (id2, value, fit2, why) => metrics2.push({ id: id2, value: fit2 === "no" || value == null || !Number.isFinite(value) ? null : value, fit: value == null ? "no" : fit2, why });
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
    const known2 = sum(Object.values(votes)) > 0 && sum(Object.values(seats2)) > 0;
    put("gallagher", known2 ? gallagher(votes, seats2) : null, system === "single" ? "careful" : "ok", system === "single" ? "majoritarian" : "anySystem");
    put("parties", known2 ? effectiveParties(votes) : null, "ok", "anySystem");
    const [a, b] = [top2[0]?.[0], top2[1]?.[0]];
    const duel = a != null && b != null ? rows2.map((r) => ({ a: r.votes[a] ?? 0, b: r.votes[b] ?? 0 })).filter((d) => d.a + d.b > 0) : [];
    if (gate2[0] === "no" || duel.length < 2) {
      for (const id2 of ["efficiency", "median", "bias"]) put(id2, null, "no", gate2[0] === "no" ? gate2[1] : "fewDistricts");
    } else {
      const shares2 = duel.map((d) => d.a / (d.a + d.b)), mean = sum(shares2) / shares2.length;
      const safe2 = Math.abs(mean - 0.5) > 0.08;
      const fit2 = gate2[0] === "ok" && safe2 ? ["careful", "notCompetitive"] : gate2;
      let wa = 0, wb = 0, n2 = 0;
      for (const d of duel) {
        const half = (d.a + d.b) / 2;
        n2 += d.a + d.b;
        wa += d.a > d.b ? d.a - half : d.a;
        wb += d.b >= d.a ? d.b - half : d.b;
      }
      put("efficiency", 100 * (wb - wa) / n2, ...fit2);
      const order2 = shares2.slice().sort((p, q) => p - q), m = order2.length >> 1;
      put("median", 100 * ((order2.length % 2 ? order2[m] : (order2[m - 1] + order2[m]) / 2) - mean), ...fit2);
      const won2 = sum(shares2.map((s) => {
        const v = s - mean + 0.5;
        return Math.abs(v - 0.5) < 1e-9 ? 0.5 : v > 0.5 ? 1 : 0;
      }));
      put("bias", 100 * (won2 / shares2.length - 0.5), ...fit2);
    }
    const shaped = rows2.filter((r) => r.area > 0);
    put("compactness", shaped.length ? sum(shaped.map((r) => r.compactness)) / shaped.length : null, system === "list" ? "no" : "careful", system === "list" ? "noDistricts" : "coast");
    const bloc = new Set(x.bloc ?? []), part2 = (v) => sum(Object.entries(v).filter(([k]) => bloc.has(k)).map(([, n2]) => n2));
    const odd = bloc.size && x.neutral && all ? outlier(part2(share$2(won)), x.neutral.map(part2)) : null;
    put("outlier", odd ? 100 * odd.gap : null, system === "list" ? "no" : "ok", system === "list" ? "noDistricts" : odd ? "neutralPlans" : "noSample");
    return { system, metrics: metrics2, seats: won, wins, favoured: a ?? null, outlier: odd, effective: field2, two };
  }
  function unfairness(f2, flaws, change = 1) {
    const value = (id2) => f2.metrics.find((m) => m.id === id2)?.value ?? 0;
    const soft = (v, scale2, cap) => cap * Math.tanh(Math.max(0, v) / scale2);
    const parts2 = {
      population: soft(value("malapportionment") - 2, 8, 30) + soft(flaws.over / Math.max(1, flaws.districts), 0.5, 10),
      // 중립안들의 흩어짐을 벗어난 만큼만. 지리 때문에 생기는 쏠림은 중립안에도 나타난다 (Chen & Rodden, 2013, https://doi.org/10.1561/100.00012033)
      partisan: f2.outlier ? soft(f2.outlier.z - 1, 2.5, 1) * soft(100 * f2.outlier.gap, 8, 50) * (0.3 + 0.7 * Math.min(1, change * 4)) : 0,
      shape: soft(flaws.gaps, 2, 10)
    };
    return { score: Math.min(100, parts2.population + parts2.partisan + parts2.shape), parts: parts2 };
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
  const logistic$1 = (x) => 1 / (1 + Math.exp(-clamp(x, -40, 40)));
  const defaultAuthority = (c) => c.closed || c.commission < 35 ? "government" : c.commission >= 65 && c.courts >= 45 ? "commission" : "legislature";
  function partisanship(a, c) {
    const capture = 1 - clamp(c.commission) / 100, free = clamp(c.freedom) / 100, law = clamp(c.courts) / 100;
    const base2 = a === "commission" ? capture ** 2 : a === "legislature" ? 0.35 + 0.4 * capture : 0.5 + 0.5 * capture;
    return clamp(base2 * (1 - 0.45 * law * free - 0.15 * law), 0, 1);
  }
  const spans$1 = { hearing: 30, window: 30, suit: 60 };
  function open$1(authority, unfair, merit) {
    return { stage: "hearing", days: spans$1.hearing, authority, unfair: clamp(unfair), merit: clamp(merit), objections: 0 };
  }
  function legalMerit(x) {
    const beyond2 = Math.max(0, x.worst - x.tolerance) / Math.max(5, x.tolerance);
    return clamp(45 * Math.tanh(beyond2 / 1.5) + 15 * Math.tanh(2 * x.over / Math.max(1, x.districts)) + 20 * Math.tanh(x.gaps / 2) + 8 * Math.tanh(x.regions / 3) + 0.5 * x.partisan + (x.skipped ? 10 : 0));
  }
  const strikeChance = (merit, courts) => {
    const k = clamp(courts) / 100;
    return clamp(k * logistic$1((merit - 50) / 9) + (1 - k) * 0.03, 0, 1);
  };
  function advance$1(p, days2, c, opts, random2) {
    const out = [];
    let left = Math.max(0, Math.floor(days2));
    while (left > 0 && (p.stage === "hearing" || p.stage === "window" || p.stage === "suit")) {
      const use2 = Math.min(left, p.days);
      left -= use2;
      p.days -= use2;
      if (p.days > 0) break;
      if (p.stage === "hearing") {
        p.objections = Math.round(clamp(p.unfair * (0.3 + 0.7 * clamp(c.freedom) / 100) + 10 * (random2() - 0.5)));
        out.push("heard");
        if (p.authority === "legislature" || p.authority === "commission" && opts.ratify) {
          p.stage = "vote";
          out.push("vote");
          break;
        }
        adopt(p);
        out.push("adopted");
      } else if (p.stage === "window") {
        const sue = logistic$1((Math.max(p.objections, p.merit) - 35) / 8) * (c.closed ? 0.3 : 1);
        if (random2() < sue) {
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
    const n2 = (v) => typeof v === "number" && Number.isFinite(v) ? clamp(v) : 0;
    return { grievance: n2(x?.grievance), reform: n2(x?.reform) };
  };
  function climateMonth(x, u, c, months) {
    let { grievance: g2, reform: r } = restoreClimate(x);
    const free = clamp(c.freedom) / 100;
    for (let m = 0; m < Math.min(1200, months); m++) {
      const input = 6 * Math.tanh(Math.max(0, u - 15) / 30);
      const g1 = g2 + input * (1 - g2 / 100) - (0.05 + 0.04 * free) * g2;
      const r12 = r + 5 * free * logistic$1((g2 - 40) / 6) * (1 - r / 100) - 0.05 * r;
      g2 = clamp(g1);
      r = clamp(r12);
    }
    return { grievance: g2, reform: r };
  }
  function shock(unfair, c) {
    const u = Math.max(0, clamp(unfair) - 12) / 88, seen2 = 0.25 + 0.75 * clamp(c.freedom) / 100;
    return { approval: -6 * u * seen2, trust: -14 * u, independence: -5 * u, tension: 14 * u * seen2, courts: 0, abroad: -4 * u, reported: seen2 * logistic$1((unfair - 30) / 8) };
  }
  function due(x) {
    if (x.interval > 0 && x.years >= x.interval && x.worst > x.tolerance) return "census";
    if (x.years >= 1 && x.worst > Math.max(2 * x.tolerance, x.before * 1.25) && x.worst - x.before > 5) return "drift";
    return null;
  }
  const process = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    adopt,
    advance: advance$1,
    authorities,
    climateMonth,
    defaultAuthority,
    due,
    file,
    legalMerit,
    logistic: logistic$1,
    open: open$1,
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
    const d = baseLaw(), x = raw ?? {}, flag = (v, f2) => typeof v === "boolean" ? v : f2;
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
  function newCase(id2, kind, x, random2) {
    const [a, b] = weight[kind], stage = x.stage ?? "suspicion";
    return {
      id: id2,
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
      severity: Math.round(within(x.severity, a + (b - a) * random2(), 1, 10))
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
    const gap2 = 1 - clamp(independence) / 100;
    return c.government ? 30 * gap2 + 12 * clamp(capture) / 100 : -24 * gap2;
  }
  const verdictChance = (c, j, previous) => logistic$1((c.proof - 60 - lean(c, j.courts, 0)) / 6 + (previous == null ? 0 : previous ? 1.2 : -1.2));
  function sentence(c, random2) {
    const s = c.severity * (0.85 + 0.3 * random2());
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
  function progress(c, days2, law, j, random2) {
    const out = [], go = (stage, outcome = "") => {
      c.stage = stage;
      c.days = spans[stage];
      c.outcome = outcome;
      out.push(stage);
    };
    let left = Math.max(0, Math.floor(days2));
    const skill = clamp(j.police) / 100, clean = 1 - 0.6 * clamp(j.capture) / 100 * (c.government ? 1 : 0), safe2 = 0.4 + 0.6 * law.custody / 100;
    while (left > 0 && !settled(c) && c.stage !== "hidden") {
      const use2 = Math.min(left, Math.max(1, c.days));
      left -= use2;
      c.days -= use2;
      c.age += use2;
      if (["suspicion", "investigation"].includes(c.stage) && c.age > law.limit) {
        go("closed", "expired");
        break;
      }
      if (c.days > 0) break;
      if (c.stage === "suspicion") {
        if (random2() < logistic$1((c.proof - 24 - 0.5 * lean(c, j.prosecution, j.capture)) / 6)) go("investigation");
        else go("closed", "unfounded");
      } else if (c.stage === "investigation") {
        const forged = !c.truth && !c.government ? 45 * (1 - clamp(j.prosecution) / 100) ** 2 : 0;
        c.proof = clamp(c.truth ? c.proof + (100 - c.proof) * 0.8 * skill * clean * safe2 : c.proof * (1 - 0.75 * skill) + forged);
        if (random2() < logistic$1((c.proof - 52 - lean(c, j.prosecution, j.capture)) / 5)) go("charge");
        else go("closed", "dropped");
      } else if (c.stage === "charge") {
        c.court = 1;
        go("trial");
      } else {
        const previous = c.verdicts[c.verdicts.length - 1]?.guilty;
        if (c.court > 1) c.proof = clamp(c.proof + ((c.truth ? 100 : 0) - c.proof) * 0.2 * clamp(j.courts) / 100);
        const guilty = random2() < verdictChance(c, j, previous);
        c.verdicts.push({ court: c.court, ...guilty ? sentence(c, random2) : { guilty: false, fine: 0, jail: 0 } });
        if (c.court < law.courts && random2() < 0.85) {
          c.court++;
          go("appeal");
        } else go("final", guilty ? "convicted" : "acquitted");
      }
    }
    return out;
  }
  function intake(seats2, x, random2) {
    const open2 = 0.35 + 0.65 * clamp(x.freedom) / 100;
    const rate2 = seats2.length * (6e-3 + 0.03 * (clamp(x.corruption) / 100) ** 1.5) * open2 * (x.whistle ? 1.15 : 1);
    let n2 = 0, p = Math.exp(-Math.min(rate2, 30));
    const roll = random2();
    for (let acc = p; roll > acc && n2 < 12; acc += p) {
      n2++;
      p *= rate2 / n2;
    }
    const pool2 = seats2.slice(), picked = [];
    const common2 = kinds.filter((k) => k !== "tamper");
    while (n2-- > 0 && pool2.length) {
      const w = pool2.map((s2) => 1 / (4 + Math.max(0, Number.isFinite(s2.margin) ? s2.margin : 50))), all = w.reduce((a, b) => a + b, 0);
      let at2 = random2() * all, i = 0;
      while (i < pool2.length - 1 && (at2 -= w[i]) > 0) i++;
      const [s] = pool2.splice(i, 1), kind = common2[Math.floor(random2() * common2.length)];
      const truth = random2() < 0.62;
      picked.push({ id: s.id, government: s.government, kind, truth, proof: truth ? 22 + 30 * random2() : 8 + 26 * random2() });
    }
    return picked;
  }
  const exposure = (x) => clamp(5e-3 + 0.05 * (clamp(x.freedom) / 100) * (clamp(x.courts) / 100) * (x.whistle ? 1.5 : 0.7) * (1 - 0.6 * clamp(x.collusion) / 100), 0, 0.2);
  const fits = (b, who) => b.person && who.person != null && who.person !== "" ? b.person === String(who.person) : !!b.name && b.name === who.name;
  const barred = (bans, who, now2) => bans.find((b) => fits(b, who) && (b.status === "active" || b.status === "pardoned") && (b.until == null || now2 == null || now2 < b.until)) ?? null;
  const unfitForOffice = (bans, who, now2) => bans.find((b) => fits(b, who) && b.status === "active" && (b.office == null || now2 == null || now2 < b.office)) ?? null;
  function expire(bans, now2) {
    if (now2 == null) return [];
    const done = bans.filter((b) => (b.status === "active" || b.status === "pardoned") && b.until != null && now2 >= b.until);
    done.forEach((b) => {
      b.status = "expired";
    });
    return done;
  }
  function mercyCost(severity, own2, freedom) {
    const heat2 = severity / 10 * (own2 ? 1.6 : 0.7) * (0.4 + 0.6 * clamp(freedom) / 100);
    return { approval: -3.5 * heat2, courts: -2 * (severity / 10), trust: -3 * heat2 };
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
  const capacity$1 = (b) => clamp(0.3 * b.funds + 0.4 * b.staff + 0.3 * b.expertise);
  function publicTrust(b, f2, freedom) {
    const free = clamp(freedom) / 100;
    const base2 = 0.55 * b.trust + 0.25 * b.independence + 0.2 * capacity$1(b);
    const doubts = f2.doubt * 0.35 * (1 - clamp(b.trust) * clamp(b.independence) / 1e4);
    const error = f2.error === "material" ? 10 : f2.error === "minor" ? 3 : 0, fraud = f2.fraud === "confirmed" ? 28 : f2.fraud === "pending" ? 10 : 0;
    return { value: clamp(base2 - doubts - (error + fraud) * (0.5 + 0.5 * free)), base: clamp(base2), doubts: -doubts, error: -error * (0.5 + 0.5 * free), fraud: -fraud * (0.5 + 0.5 * free) };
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
    capacity: capacity$1,
    classify,
    evidenceQuality,
    publicTrust
  }, Symbol.toStringTag, { value: "Module" }));
  const LIMIT$3 = 1.05;
  const safe$1 = (v, a, b) => typeof v === "number" && Number.isFinite(v) ? clamp(v, a, b) : 0;
  const scale = (g2, id2) => Math.exp(safe$1(g2?.[id2]?.[0], -LIMIT$3, LIMIT$3));
  function restoreGrowth(raw) {
    const out = {};
    if (raw && typeof raw === "object") {
      for (const [id2, v] of Object.entries(raw)) if (Array.isArray(v)) out[id2] = [safe$1(v[0], -LIMIT$3, LIMIT$3), safe$1(v[1], -0.05, 0.05)];
    }
    return out;
  }
  function migrate(g2, units2, months, mobility, random2) {
    const total2 = units2.reduce((n2, u) => n2 + Math.max(0, u.pop), 0) || 1;
    const mean = units2.reduce((n2, u) => n2 + Math.max(0, u.pop) * (Number.isFinite(u.pull) ? u.pull : 0), 0) / total2;
    const out = {}, k = clamp(mobility, 0, 2);
    const noise = units2.map(() => random2() + random2() + random2() - 1.5);
    units2.forEach((u, i) => {
      let level2 = safe$1(g2[u.id]?.[0], -LIMIT$3, LIMIT$3), drift2 = safe$1(g2[u.id]?.[1], -0.05, 0.05);
      const pull = Math.tanh((Number.isFinite(u.pull) ? u.pull : 0) - mean);
      for (let m = 0; m < Math.min(1200, months); m++) {
        drift2 = 0.97 * drift2 + 0.03 * 16e-4 * k * pull + (m ? 0 : 22e-5 * k * noise[i] * Math.sqrt(months));
        level2 = clamp(level2 + clamp(drift2, -4e-3, 4e-3) * (1 - (level2 / LIMIT$3) ** 2), -LIMIT$3, LIMIT$3);
      }
      out[u.id] = [level2, drift2];
    });
    return out;
  }
  const population = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    migrate,
    restoreGrowth,
    scale
  }, Symbol.toStringTag, { value: "Module" }));
  const LIMIT$2 = 400;
  function record$1(list2, moves, home, nameOf, at2) {
    if (!home) return list2;
    const out = new Map(list2.map((x) => [x.region, x]));
    for (const m of moves) {
      if (m.from === m.to) continue;
      const old2 = out.get(m.region);
      if (m.from === home || m.to === home) {
        const kind = m.from === home ? "lost" : "gained", other = m.from === home ? m.to : m.from;
        if (old2 && old2.kind !== kind) out.delete(m.region);
        else out.set(m.region, { region: m.region, name: m.name, kind, other, otherName: nameOf(other), at: at2, add: [] });
      } else if (old2?.kind === "lost") out.set(m.region, { ...old2, other: m.to, otherName: nameOf(m.to) });
    }
    return [...out.values()].slice(-LIMIT$2);
  }
  function prune(list2, home, ownerOf) {
    return list2.filter((x) => ownerOf(x.region) === home === (x.kind === "gained"));
  }
  const plain = (s) => String(s ?? "").toLowerCase().replace(/[\s·._-]+/g, "");
  function match$1(region, places, byKey = true) {
    if (region.link === "-") return [];
    const pick2 = (f2) => places.filter(f2).map((p) => p.key);
    for (const found2 of [region.link ? pick2((p) => p.key === region.link) : [], byKey ? pick2((p) => p.key === region.key) : [], plain(region.name) ? pick2((p) => plain(p.name) === plain(region.name)) : []])
      if (found2.length) return found2;
    return [];
  }
  function restoreLand(v) {
    const text2 = (x) => typeof x === "string" ? x.slice(0, 200) : "";
    const out = /* @__PURE__ */ new Map();
    for (const raw of Array.isArray(v) ? v : []) {
      const x = raw && typeof raw === "object" ? raw : {}, region = text2(x.region);
      if (!region || x.kind !== "lost" && x.kind !== "gained") continue;
      out.set(region, {
        region,
        name: text2(x.name) || region,
        kind: x.kind,
        other: text2(x.other),
        otherName: text2(x.otherName),
        at: typeof x.at === "number" && Number.isFinite(x.at) ? x.at : null,
        add: [...new Set((Array.isArray(x.add) ? x.add : []).filter((k) => typeof k === "string" && !!k))].slice(0, LIMIT$2)
      });
    }
    return [...out.values()].slice(-LIMIT$2);
  }
  const land = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    match: match$1,
    prune,
    record: record$1,
    restoreLand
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
  const index$3 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    commission,
    districting,
    fairness: fairness$1,
    geometry,
    land,
    population,
    process,
    references,
    violations
  }, Symbol.toStringTag, { value: "Module" }));
  const LAYER_KINDS = ["electoral", "economic", "military", "culture", "language", "religion", "climate", "basin", "trade", "timezone", "custom"];
  const LINK_KINDS = ["bridge", "tunnel", "strait", "ferry", "sea", "canal", "road", "rail", "barrier"];
  const ENTRY_KINDS = ["border", "cession", "return", "control", "occupation", "liberation", "claim", "admin", "zone", "district", "split", "merge", "unify", "secede"];
  const LIMIT$1 = 3e3;
  function pack(changes) {
    const rows2 = /* @__PURE__ */ new Map();
    for (const { facet, key: key2, from, to } of changes) {
      if (from === to) continue;
      const id2 = JSON.stringify([facet, from, to]), old2 = rows2.get(id2);
      if (old2) old2.keys.push(key2);
      else rows2.set(id2, { facet, from, to, keys: [key2] });
    }
    return [...rows2.values()];
  }
  function net(changes) {
    const last = /* @__PURE__ */ new Map();
    for (const c of changes) {
      const id2 = c.facet + "\n" + c.key, old2 = last.get(id2);
      if (old2) old2.to = c.to;
      else last.set(id2, { ...c });
    }
    return [...last.values()].filter((c) => c.from !== c.to);
  }
  function kindOf(list2, electoral) {
    const has = (f2) => list2.filter((c) => c.facet === f2), owner = has("owner"), held2 = has("occupier");
    if (owner.length) return owner.some((c) => c.from && c.to) ? "cession" : "border";
    if (held2.length) return held2.some((c) => c.to) ? "occupation" : "liberation";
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
    const at2 = days(list2);
    let lo = 0, hi = at2.length;
    while (lo < hi) {
      const m = lo + hi >> 1;
      if (at2[m] <= day2) lo = m + 1;
      else hi = m;
    }
    return lo;
  }
  function rewind(list2, count2) {
    const facets = /* @__PURE__ */ new Map(), shapes = /* @__PURE__ */ new Map(), records = /* @__PURE__ */ new Map();
    const gone = /* @__PURE__ */ new Set(), later = /* @__PURE__ */ new Set(), touched = /* @__PURE__ */ new Set(), id2 = (f2, k) => f2 + "\n" + k;
    for (let i = list2.length - 1; i >= count2; i--) {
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
        for (const [k, row2] of Object.entries(e.structure.facets)) for (const [f2, v] of Object.entries(row2)) facets.set(id2(f2, k), v);
      }
      for (const d of e.changes) for (const k of d.keys) {
        facets.set(id2(d.facet, k), d.from);
        if (d.facet !== "parent") touched.add(k);
      }
    }
    return { facet: (f2, k) => facets.get(id2(f2, k)), shape: (k) => shapes.get(k), record: (k) => records.get(k), gone, later, touched };
  }
  function compact(list2, limit2 = LIMIT$1) {
    if (list2.length <= limit2) return list2;
    const old2 = list2.slice(0, list2.length - Math.floor(limit2 * 0.8)), out = [];
    let run2 = [];
    const flush = () => {
      if (!run2.length) return;
      const last = run2[run2.length - 1], changes = net(run2.flatMap((e) => e.changes.flatMap((d) => d.keys.map((key2) => ({ facet: d.facet, key: key2, from: d.from, to: d.to })))));
      if (changes.length) out.push({ id: last.id, day: last.day, kind: run2.length === 1 ? last.kind : "border", source: run2.length === 1 ? last.source : "archive", ...run2.length === 1 && last.note ? { note: last.note } : {}, changes: pack(changes) });
      run2 = [];
    };
    for (const e of old2) {
      if (e.structure) {
        flush();
        out.push(e);
      } else run2.push(e);
    }
    flush();
    return [...out, ...list2.slice(old2.length)];
  }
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
  const finite$1 = (v) => typeof v === "number" && Number.isFinite(v);
  const idText = (v) => typeof v === "string" && v.length > 0 && v.length <= 200 && v !== "__proto__";
  const slug = (v) => typeof v === "string" && /^[\w.-]{1,64}$/.test(v) && v !== "__proto__";
  const hex = (v) => typeof v === "string" && /^#[\da-f]{6}$/i.test(v);
  const table$2 = (rows2 = []) => {
    const out = /* @__PURE__ */ Object.create(null);
    for (const [k, v] of rows2) out[k] = v;
    return out;
  };
  const names$1 = (v) => {
    const rows2 = Object.entries(obj(v)).filter(([k, x]) => /^[\w-]{2,12}$/.test(k) && text(x)).map(([k, x]) => [k, text(x)]);
    return rows2.length ? Object.fromEntries(rows2) : void 0;
  };
  function readField(field2, v) {
    const s = FIELDS[field2];
    if (!s || v == null || v === "") return void 0;
    if (field2 === "names") return names$1(v);
    if (field2 === "rgb" || field2 === "terrainColor") return hex(v) ? v.toLowerCase() : void 0;
    if (field2 === "coast") return typeof v === "boolean" ? v : void 0;
    if (field2 === "rivers" || field2 === "partial") {
      const list2 = [...new Set(arr(v).map((x) => text(x)).filter((x) => x && (field2 === "rivers" || Object.hasOwn(FIELDS, x))))];
      return list2.length ? list2.slice(0, 40) : void 0;
    }
    if (field2 === "industry") {
      const { agri, manuf, service } = obj(v), list2 = [agri, manuf, service];
      if (!list2.every((x) => finite$1(x) && x >= 0)) return void 0;
      const all = list2.reduce((a, b) => a + b, 0);
      return all > 0 ? { agri: agri / all, manuf: manuf / all, service: service / all } : void 0;
    }
    if (field2 === "resources") {
      const rows2 = Object.entries(obj(v)).filter(([k, x]) => slug(k) && finite$1(x) && x >= 0);
      return rows2.length ? Object.fromEntries(rows2) : void 0;
    }
    if (field2 === "transport") {
      const rows2 = MODES.flatMap((k) => {
        const x = obj(v)[k];
        return finite$1(x) ? [[k, clamp(Math.round(x), 0, 5)]] : [];
      });
      return rows2.length ? Object.fromEntries(rows2) : void 0;
    }
    if (field2 === "source") {
      const x = obj(v), kind = SOURCES.find((k) => k === x.kind);
      return kind ? { kind, ...text(x.ref, 300) ? { ref: text(x.ref, 300) } : {}, ...finite$1(x.year) ? { year: Math.round(x.year) } : {} } : void 0;
    }
    if (s.options) return typeof v === "string" && (s.options.includes(v) || s.free && slug(v)) ? v : void 0;
    if (!finite$1(v) || v < s.min || v > s.max) return void 0;
    return s.whole ? Math.round(v) : v;
  }
  function cleanRecord(v) {
    const out = {};
    for (const f2 of FIELD_IDS) {
      const x = readField(f2, obj(v)[f2]);
      if (x !== void 0) out[f2] = x;
    }
    return out;
  }
  function prorate(total2, weights, whole = false) {
    const all = weights.reduce((a, b) => a + b, 0), w = all > 0 ? weights.map((x) => x / all) : weights.map(() => 1 / weights.length);
    if (!whole) {
      const out2 = w.map((x) => total2 * x);
      out2[0] += total2 - out2.reduce((a, b) => a + b, 0);
      return out2;
    }
    const out = w.map((x) => Math.floor(total2 * x)), rest = w.map((x, i) => [total2 * x - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let left = Math.round(total2 - out.reduce((a, b) => a + b, 0)), i = 0; left > 0; left--, i++) out[rest[i % rest.length][1]]++;
    return out;
  }
  function splitRecord(r, weights, areas) {
    const out = weights.map(() => structuredClone(r));
    out.slice(1).forEach((x) => {
      delete x.rgb;
      delete x.names;
    });
    for (const f2 of FIELD_IDS) {
      const s = FIELDS[f2], v = r[f2];
      if (s.rule !== "sum" || v === void 0) continue;
      const w = f2 === "surface" ? areas : weights;
      if (f2 === "resources") {
        out.forEach((x) => {
          x.resources = {};
        });
        for (const [k, n2] of Object.entries(r.resources)) prorate(n2, w).forEach((x, i) => {
          out[i].resources[k] = x;
        });
      } else prorate(v, w, s.whole).forEach((x, i) => {
        out[i][f2] = x;
      });
    }
    return out;
  }
  function mergeRecords(parts2) {
    const out = {}, partial = new Set(parts2.flatMap((p) => p.record.partial ?? []));
    const widest = [...parts2].sort((a, b) => b.area - a.area);
    const weight2 = (p, by) => by === "area" ? p.area : p.record[by];
    for (const f2 of FIELD_IDS) {
      const s = FIELDS[f2], known2 = parts2.filter((p) => p.record[f2] !== void 0);
      if (!known2.length || f2 === "partial") continue;
      const gap2 = known2.length < parts2.length;
      if (s.rule === "keep") {
        if (f2 !== "source") {
          if (parts2[0].record[f2] !== void 0) out[f2] = parts2[0].record[f2];
        } else if (!gap2 && new Set(known2.map((p) => JSON.stringify(p.record.source))).size === 1) out[f2] = known2[0].record[f2];
      } else if (s.rule === "area") out[f2] = widest.find((p) => p.record[f2] !== void 0).record[f2];
      else if (f2 === "rivers") out[f2] = [...new Set(known2.flatMap((p) => p.record.rivers))];
      else if (f2 === "coast") {
        if (known2.some((p) => p.record.coast)) out[f2] = true;
        else if (!gap2) out[f2] = false;
      } else if (f2 === "transport") {
        const t = {};
        for (const k of MODES) {
          const v = known2.flatMap((p) => p.record.transport[k] ?? []);
          if (v.length) t[k] = Math.max(...v);
        }
        out[f2] = t;
      } else if (f2 === "resources") {
        const r = {};
        for (const p of known2) for (const [k, n2] of Object.entries(p.record.resources)) r[k] = (r[k] ?? 0) + n2;
        out[f2] = r;
        if (gap2) partial.add(f2);
      } else if (s.rule === "sum") {
        out[f2] = known2.reduce((n2, p) => n2 + p.record[f2], 0);
        if (gap2) partial.add(f2);
      } else {
        const by = known2.every((p) => finite$1(weight2(p, s.by))) && known2.some((p) => weight2(p, s.by) > 0) ? s.by : "area";
        const all = known2.reduce((n2, p) => n2 + weight2(p, by), 0), w = (p) => all > 0 ? weight2(p, by) / all : 1 / known2.length;
        if (f2 === "industry") {
          const v = { agri: 0, manuf: 0, service: 0 };
          for (const p of known2) for (const k of ["agri", "manuf", "service"]) v[k] += p.record.industry[k] * w(p);
          out[f2] = v;
        } else out[f2] = known2.reduce((n2, p) => n2 + p.record[f2] * w(p), 0);
        if (gap2) partial.add(f2);
      }
    }
    if (partial.size) out.partial = [...partial];
    return out;
  }
  const VERSION = 1;
  const defaultLevels = () => [{ id: "region" }, { id: "state" }];
  const emptyDoc = () => ({
    version: 1,
    serial: 0,
    scale: null,
    levels: defaultLevels(),
    units: table$2(),
    admin: table$2(),
    capitals: table$2(),
    records: table$2(),
    control: table$2(),
    occupier: table$2(),
    claims: table$2(),
    shared: table$2(),
    layers: table$2(),
    links: [],
    retired: table$2(),
    history: []
  });
  const day = (v) => finite$1(v) ? Math.round(v) : null;
  const cleanLevels = (v) => {
    const seen2 = /* @__PURE__ */ new Set(), out = [];
    for (const x of arr(v).map(obj)) if (slug(x.id) && !seen2.has(x.id)) {
      seen2.add(x.id);
      const n2 = names$1(x.names);
      out.push({ id: x.id, ...n2 ? { names: n2 } : {} });
    }
    return out.slice(0, 8);
  };
  const cleanUnit = (id2, v) => {
    const x = obj(v), n2 = names$1(x.names);
    if (!slug(id2) || !slug(x.level)) return null;
    return { id: id2, level: x.level, name: text(x.name), ...n2 ? { names: n2 } : {}, ...slug(x.parent) ? { parent: x.parent } : {}, ...idText(x.capital) ? { capital: x.capital } : {}, ...hex(x.color) ? { color: x.color.toLowerCase() } : {}, ...idText(x.country) ? { country: x.country } : {} };
  };
  const cleanZone = (id2, v) => {
    const x = obj(v), n2 = names$1(x.names);
    return slug(id2) ? { id: id2, name: text(x.name), ...n2 ? { names: n2 } : {}, ...hex(x.color) ? { color: x.color.toLowerCase() } : {}, ...finite$1(x.value) ? { value: x.value } : {} } : null;
  };
  function cleanShares(v, known2) {
    const rows2 = /* @__PURE__ */ new Map();
    for (const p of arr(v)) {
      if (!Array.isArray(p) || typeof p[0] !== "string" || !known2(p[0]) || !finite$1(p[1]) || p[1] < 0) return null;
      if (p[1] > 0) rows2.set(p[0], (rows2.get(p[0]) ?? 0) + p[1]);
    }
    const all = [...rows2.values()].reduce((a, b) => a + b, 0);
    if (all > 1 + 1e-9) return null;
    return [...rows2].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  }
  const cleanLink = (v) => {
    const x = obj(v), kind = LINK_KINDS.find((k) => k === x.kind);
    if (!kind || !slug(x.id) || !idText(x.a) || !idText(x.b) || x.a === x.b) return null;
    return { id: x.id, kind, a: x.a, b: x.b, open: x.open !== false, ...text(x.name) ? { name: text(x.name) } : {}, ...finite$1(x.length) && x.length >= 0 ? { length: x.length } : {} };
  };
  const FACETS = ["owner", "control", "occupier", "claims", "shared", "admin", "parent"];
  const isFacet = (v) => typeof v === "string" && (FACETS.includes(v) || v.startsWith("zone/") && slug(v.slice(5)));
  const shape = (v) => {
    const x = obj(v);
    if (!idText(x.key) || !["path", "polygon", "polyline", "rect", "circle", "ellipse"].includes(String(x.tag))) return null;
    const attrs = Object.fromEntries(Object.entries(obj(x.attrs)).filter(([k, a]) => /^(d|points|c[xy]|r[xy]?|[xy]|width|height|transform|fill-rule)$/.test(k) && ["string", "number"].includes(typeof a)).map(([k, a]) => [k, String(a)]));
    return { ...structuredClone(x), key: x.key, tag: String(x.tag), attrs };
  };
  const keyed = (v, read2) => table$2(Object.entries(obj(v)).flatMap(([k, x]) => {
    const y = idText(k) ? read2(x, k) : null;
    return y == null ? [] : [[k, y]];
  }));
  const id$1 = (v) => idText(v) ? v : null;
  function structure(v) {
    const x = obj(v), keys = (k) => arr(x[k]).filter(idText);
    return { removed: keys("removed"), added: keys("added"), shapes: keyed(x.shapes, shape), records: keyed(x.records, cleanRecord), facets: keyed(x.facets, (row2) => Object.fromEntries(Object.entries(obj(row2)).filter(([f2, s]) => isFacet(f2) && typeof s === "string"))) };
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
    const at2 = finite$1(v.version) ? Math.floor(v.version) : 0;
    if (!Object.keys(v).length) return { doc: emptyDoc(), newer: false, dropped: 0 };
    if (at2 > VERSION) return { doc: emptyDoc(), newer: true, dropped: 0 };
    for (let i = Math.max(0, at2); i < VERSION; i++) v = MIGRATIONS[i](v);
    const doc = emptyDoc(), levels2 = cleanLevels(v.levels);
    let dropped = 0;
    const here = (part2, read2) => keyed(part2, (x, k) => {
      const y = keys.has(k) ? read2(x, k) : null;
      if (y == null) dropped++;
      return y;
    });
    doc.serial = finite$1(v.serial) ? Math.max(0, Math.floor(v.serial)) : 0;
    doc.scale = finite$1(v.scale) && v.scale > 0 ? v.scale : null;
    if (levels2.length) doc.levels = levels2;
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
    doc.control = here(v.control, id$1);
    doc.occupier = here(v.occupier, id$1);
    doc.claims = here(v.claims, (x) => {
      const l = [...new Set(arr(x).filter(idText))].sort();
      return l.length ? l : null;
    });
    doc.shared = here(v.shared, (x) => {
      const l = cleanShares(x, idText);
      return l?.length ? l : null;
    });
    doc.layers = keyed(v.layers, (x, k) => {
      const l = obj(x), kind = LAYER_KINDS.find((y) => y === l.kind), n2 = names$1(l.names);
      if (!slug(k) || !kind) return null;
      const zones = keyed(l.zones, (z2, zk) => cleanZone(zk, z2));
      return {
        id: k,
        kind,
        name: text(l.name),
        ...n2 ? { names: n2 } : {},
        ...l.mixed === true ? { mixed: true } : {},
        ...l.external === true ? { external: true } : {},
        basis: l.basis === "area" ? "area" : "population",
        zones,
        of: here(l.of, (m) => {
          if (typeof m === "string") return zones[m] ? m : null;
          const s = cleanShares(m, (z2) => !!zones[z2]);
          return s?.length ? s : null;
        })
      };
    });
    const seen2 = /* @__PURE__ */ new Set();
    doc.links = arr(v.links).map(cleanLink).filter((l) => !!l && keys.has(l.a) && keys.has(l.b) && !seen2.has(l.id) && !!seen2.add(l.id));
    doc.retired = keyed(v.retired, id$1);
    doc.history = compact(arr(v.history).map(entry).filter((e) => !!e));
    return { doc, newer: false, dropped };
  }
  function packDoc(doc, external = /* @__PURE__ */ new Set()) {
    const out = { version: doc.version, serial: doc.serial };
    if (doc.scale != null) out.scale = doc.scale;
    if (JSON.stringify(doc.levels) !== JSON.stringify(defaultLevels())) out.levels = doc.levels;
    const records = Object.entries(doc.records).flatMap(([k, r]) => {
      const row2 = Object.fromEntries(FIELD_IDS.flatMap((f2) => r[f2] === void 0 || external.has(f2) ? [] : [[f2, r[f2]]]));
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
  const cross = (r) => r.reduce((n2, a, i) => {
    const b = r[(i + 1) % r.length];
    return n2 + (a[0] - r[0][0]) * (b[1] - r[0][1]) - (b[0] - r[0][0]) * (a[1] - r[0][1]);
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
      let depth2 = 0;
      if (list2.length > 1) for (let j = 0; j < list2.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (i === j || b[0] > a[0] || b[1] > a[1] || b[2] < a[2] || b[3] < a[3]) continue;
        if (inside([list2[j]], (r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2)) depth2++;
      }
      return cross(r) > 0 === (depth2 % 2 === 0) ? r : [...r].reverse();
    });
  }
  const rings = (s) => orient(outline(s).map((r) => {
    const a = r[0], b = r[r.length - 1];
    return r.length > 3 && a[0] === b[0] && a[1] === b[1] ? r.slice(0, -1) : r;
  }));
  const areaOf = (list2) => Math.abs(list2.reduce((n2, r) => n2 + cross(r), 0));
  function anchor(list2) {
    let best = null, top2 = -1;
    for (const r of list2) {
      const a = cross(r);
      if (a > top2) {
        top2 = a;
        best = r;
      }
    }
    if (!best) return [0, 0];
    let x = 0, y = 0, n2 = 0;
    const [ox, oy] = best[0];
    best.forEach((a, i) => {
      const b = best[(i + 1) % best.length], c = (a[0] - ox) * (b[1] - oy) - (b[0] - ox) * (a[1] - oy);
      n2 += c;
      x += (a[0] + b[0] - 2 * ox) * c;
      y += (a[1] + b[1] - 2 * oy) * c;
    });
    return Math.abs(n2) > 1e-12 ? [ox + x / (3 * n2), oy + y / (3 * n2)] : [ox, oy];
  }
  const show = (v) => String(Math.round(v * 1e4) / 1e4);
  function toShape(base2, key2, list2) {
    const { attrs: _a, key: _k, tag: _t, ...extra } = base2;
    const d = list2.map((r) => "M" + r.map((p) => show(p[0]) + " " + show(p[1])).join("L") + "Z").join("");
    return { ...structuredClone(extra), key: key2, tag: "path", attrs: { d, "fill-rule": "evenodd" } };
  }
  function cut(list2, [a, b]) {
    const dx = b[0] - a[0], dy = b[1] - a[1], size2 = Math.hypot(dx, dy);
    if (!(size2 > 0)) return null;
    const side = (p) => ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / size2;
    const half = (sign2) => list2.map((r) => {
      const out = [];
      r.forEach((p, i) => {
        const q = r[(i + 1) % r.length], s = side(p) * sign2, t = side(q) * sign2;
        if (s >= 0) out.push(p);
        if (s > 0 !== t > 0 && s !== 0 && t !== 0) {
          const k = s / (s - t);
          out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
        }
      });
      return out;
    }).filter((r) => r.length > 2 && Math.abs(cross(r)) > 1e-9);
    const left = half(1), right2 = half(-1), all = areaOf(list2);
    return areaOf(left) > all * 1e-4 && areaOf(right2) > all * 1e-4 ? [left, right2] : null;
  }
  function dissolve(groups2) {
    const at2 = (p) => show(p[0]) + " " + show(p[1]), points2 = /* @__PURE__ */ new Map(), edges = /* @__PURE__ */ new Map();
    for (const r of groups2.flat()) r.forEach((p, i) => {
      const a = at2(p), b = at2(r[(i + 1) % r.length]);
      if (a === b) return;
      points2.set(a, p);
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
        ring.push(points2.get(k));
        const to = next.pop();
        if (!next.length) edges.delete(k);
        k = to === first ? void 0 : to;
      }
      if (ring.length > 2) out.push(ring);
    }
    return orient(out);
  }
  class Cells {
    constructor(view, size2) {
      this.view = view;
      this.size = size2;
      this.cols = Math.ceil((view[2] - view[0]) / size2) + 4;
    }
    view;
    size;
    cells = /* @__PURE__ */ new Map();
    placed = /* @__PURE__ */ new Map();
    cols;
    *span(b) {
      const c = (v, o, n2) => Math.max(-1, Math.min(n2, Math.floor((v - o) / this.size)));
      const nx = this.cols - 2, ny = Math.ceil((this.view[3] - this.view[1]) / this.size) + 2;
      for (let y = c(b[1], this.view[1], ny), y2 = c(b[3], this.view[1], ny); y <= y2; y++)
        for (let x = c(b[0], this.view[0], nx), x2 = c(b[2], this.view[0], nx); x <= x2; x++) yield (y + 1) * this.cols + x + 1;
    }
    add(key2, b) {
      const at2 = [...this.span(b)];
      this.placed.set(key2, at2);
      for (const c of at2) {
        const s = this.cells.get(c);
        if (s) s.add(key2);
        else this.cells.set(c, /* @__PURE__ */ new Set([key2]));
      }
    }
    remove(key2) {
      for (const c of this.placed.get(key2) ?? []) this.cells.get(c)?.delete(key2);
      this.placed.delete(key2);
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
    const sites = /* @__PURE__ */ new Map(), links2 = /* @__PURE__ */ new Map(), none = /* @__PURE__ */ new Map();
    const view = [viewBox[0], viewBox[1], viewBox[0] + viewBox[2], viewBox[1] + viewBox[3]];
    const measure2 = (s) => {
      const r = rings(s), base2 = prepare(s.key, r), [x, y] = anchor(r);
      let outer = 0;
      for (const l of base2.rings) l.forEach((p, i) => {
        const q = l[(i + 1) % l.length];
        outer += Math.hypot(p[0] - q[0], p[1] - q[1]);
      });
      return { ...base2, key: s.key, x, y, outer };
    };
    for (const s of shapes.values()) sites.set(s.key, measure2(s));
    const limit2 = tolerance([...sites.values()].map((s) => s.geo));
    const width = [...sites.values()].map((s) => Math.max(s.geo.box[2] - s.geo.box[0], s.geo.box[3] - s.geo.box[1]));
    const size2 = Math.max(median(width) || 0, Math.max(viewBox[2], viewBox[3]) / 400, 1e-6);
    const cells = new Cells(view, size2);
    for (const s of sites.values()) if (s.geo.area > 0) cells.add(s.key, s.geo.box);
    let order2 = new Map([...shapes.keys()].map((k, i) => [k, i])), step2 = 0;
    const join2 = (s, all) => {
      if (!(s.geo.area > 0)) return;
      for (const k of cells.near(grow(s.geo.box, limit2))) {
        if (k === s.key || !all && order2.get(k) < order2.get(s.key)) continue;
        const length = sharedBorder(s, sites.get(k), limit2);
        if (!length) continue;
        links2.get(s.key).set(k, length);
        links2.get(k).set(s.key, length);
      }
    };
    for (const k of sites.keys()) links2.set(k, /* @__PURE__ */ new Map());
    for (const s of sites.values()) join2(s, false);
    const pace2 = () => {
      const d = [];
      for (const [k, l] of links2) for (const j of l.keys()) if (k < j) d.push(Math.hypot(sites.get(k).x - sites.get(j).x, sites.get(k).y - sites.get(j).y));
      return median(d) || size2;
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
      borders: (k) => links2.get(k) ?? none,
      get step() {
        return step2 ||= pace2();
      },
      at(x, y) {
        const hits = [...cells.near([x, y, x, y])].filter((k) => {
          const b = sites.get(k).geo.box;
          return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inside(outlineOf(k), x, y);
        });
        return hits.length ? hits.reduce((a, b) => order2.get(b) > order2.get(a) ? b : a) : null;
      },
      within: (b) => [...cells.near(b)].filter((k) => {
        const g2 = sites.get(k).geo.box;
        return g2[0] <= b[2] && g2[2] >= b[0] && g2[1] <= b[3] && g2[3] >= b[1];
      }).sort((a, c) => order2.get(a) - order2.get(c)),
      nearest(x, y, count2, accept = () => true) {
        const far3 = (k) => Math.hypot(sites.get(k).x - x, sites.get(k).y - y), whole = 2 * (Math.hypot(viewBox[2], viewBox[3]) + Math.hypot(x - view[0], y - view[1]));
        for (let r = size2 * 2; ; r *= 2) {
          const hits = [...cells.near([x - r, y - r, x + r, y + r])].filter(accept).map((k) => [far3(k), k]).filter(([d]) => d <= r || r > whole);
          if (hits.length >= count2 || r > whole) return hits.sort((a, b) => a[0] - b[0] || order2.get(a[1]) - order2.get(b[1])).slice(0, count2).map((h) => h[1]);
        }
      },
      update(changed2) {
        const list2 = [...new Set(changed2)];
        for (const k of list2) {
          for (const j of links2.get(k)?.keys() ?? []) links2.get(j)?.delete(k);
          links2.delete(k);
          sites.delete(k);
          cells.remove(k);
          recent.delete(k);
        }
        order2 = new Map([...shapes.keys()].map((k, i) => [k, i]));
        const fresh2 = list2.filter((k) => shapes.has(k)).map((k) => measure2(shapes.get(k)));
        for (const s of fresh2) {
          sites.set(s.key, s);
          links2.set(s.key, /* @__PURE__ */ new Map());
          if (s.geo.area > 0) cells.add(s.key, s.geo.box);
        }
        for (const s of fresh2) join2(s, true);
        step2 = 0;
      }
    };
  }
  class Fail extends Error {
    constructor(code2, at2 = "") {
      super(code2 + " " + at2);
      this.code = code2;
      this.at = at2;
    }
    code;
    at;
  }
  const fail = (code2, at2 = "") => {
    throw new Fail(code2, at2);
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
  const color = (n2) => "#" + (n2 & 16777215).toString(16).padStart(6, "0");
  function createAtlas(input) {
    const shapes = new Map(input.shapes.map((s) => [s.key, s])), opened = openDoc(input.saved, new Set(shapes.keys()));
    const doc = opened.doc, elsewhere = new Set(input.elsewhere ?? []);
    const owners = table$2(Object.entries(input.owners ?? {}).filter(([k, v]) => shapes.has(k) && idText(v)));
    const added2 = /* @__PURE__ */ new Map();
    let revision = 0, topology = null, silent = 0;
    const versions = /* @__PURE__ */ new Map(), listeners = /* @__PURE__ */ new Set();
    const stamp = (k) => versions.set(k, (versions.get(k) ?? 0) + 1);
    const topo = () => topology ??= createTopology(shapes, input.viewBox);
    const layerOf = (f2) => doc.layers[f2.slice(5)];
    function read2(f2, key2) {
      if (f2 === "owner") return owners[key2] ?? "";
      if (f2 === "control" || f2 === "occupier" || f2 === "admin") return doc[f2][key2] ?? "";
      if (f2 === "claims" || f2 === "shared") return doc[f2][key2] ? JSON.stringify(doc[f2][key2]) : "";
      if (f2 === "parent") return doc.units[key2]?.parent ?? "";
      const v = layerOf(f2)?.of[key2];
      return v === void 0 ? "" : typeof v === "string" ? v : JSON.stringify(v);
    }
    function write2(f2, key2, v) {
      const set = (t, x) => {
        if (v) t[key2] = x;
        else delete t[key2];
      };
      if (f2 === "owner") set(owners, v);
      else if (f2 === "control" || f2 === "occupier" || f2 === "admin") set(doc[f2], v);
      else if (f2 === "claims") set(doc.claims, v ? JSON.parse(v) : []);
      else if (f2 === "shared") set(doc.shared, v ? JSON.parse(v) : []);
      else if (f2 === "parent") {
        const u = doc.units[key2];
        if (u) {
          if (v) u.parent = v;
          else delete u.parent;
        }
      } else {
        const l = layerOf(f2);
        if (l) set(l.of, v[0] === "[" ? JSON.parse(v) : v);
      }
    }
    const index2 = /* @__PURE__ */ new Map();
    const groups2 = (f2, v) => f2 === "claims" ? v ? JSON.parse(v) : [""] : f2 === "shared" || f2.startsWith("zone/") ? v ? parts(v).map((p) => p[0]) : [""] : [v];
    function membership(f2) {
      let m = index2.get(f2);
      if (!m) {
        index2.set(f2, m = /* @__PURE__ */ new Map());
        for (const k of f2 === "parent" ? Object.keys(doc.units) : shapes.keys()) for (const g2 of groups2(f2, read2(f2, k))) {
          const s = m.get(g2);
          if (s) s.add(k);
          else m.set(g2, /* @__PURE__ */ new Set([k]));
        }
      }
      return m;
    }
    function shift2(f2, key2, from, to) {
      const m = index2.get(f2);
      if (!m) return;
      if (from != null) for (const g2 of groups2(f2, from)) {
        const s = m.get(g2);
        s?.delete(key2);
        if (s && !s.size) m.delete(g2);
      }
      if (to != null) for (const g2 of groups2(f2, to)) {
        const s = m.get(g2);
        if (s) s.add(key2);
        else m.set(g2, /* @__PURE__ */ new Set([key2]));
      }
    }
    function put(f2, key2, v) {
      const from = read2(f2, key2);
      if (from === v) return from;
      shift2(f2, key2, from, v);
      write2(f2, key2, v);
      return from;
    }
    const has = (k) => shapes.has(k);
    const record2 = (k) => doc.records[k] ?? {};
    function value(k, f2) {
      const out = input.external?.[f2]?.(k);
      if (out != null) return { value: out, origin: "external" };
      const own2 = record2(k)[f2];
      return own2 != null ? { value: own2, origin: "record" } : null;
    }
    const kind = (k) => {
      const r = record2(k);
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
      const s = t.site(k), shared = [...b.values()].reduce((n2, v) => n2 + v, 0);
      return { value: s.outer > 0 && shared < s.outer * 0.88, origin: "derived" };
    }
    const owner = (k) => owners[k] ?? "";
    const controller = (k) => doc.occupier[k] || doc.control[k] || owner(k);
    const nameOf = (k, lang = "") => lang && record2(k).names?.[lang] || added2.get(k) || input.names?.(k) || Object.values(record2(k).names ?? {})[0] || k;
    const labelOf = (x, lang = "") => x ? lang && x.names?.[lang] || x.name || Object.values(x.names ?? {})[0] || x.id : "";
    const rank = (level2) => doc.levels.findIndex((l) => l.id === level2);
    function lineage2(id2) {
      const out = [];
      for (let u = id2 ? doc.units[id2] : void 0; u && !out.includes(u); u = u.parent ? doc.units[u.parent] : void 0) out.unshift(u);
      return out;
    }
    const place2 = (k) => ({ country: owner(k), units: lineage2(doc.admin[k]), key: k });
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
    const members2 = (f2, v) => [...membership(f2).get(v) ?? []];
    const sharesOf = (k, layer2) => parts(read2(zoneFacet(layer2), k));
    function resolve2(k) {
      for (let n2 = 0; n2 < 1e3 && !shapes.has(k); n2++) {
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
    const capital2 = (id2) => doc.capitals[id2] ?? members2("owner", id2).find((k) => obj(shapes.get(k).province).city === 3) ?? null;
    let ids2 = null;
    function palette() {
      if (ids2) return ids2;
      const used = /* @__PURE__ */ new Map(), rest = [];
      for (const k of shapes.keys()) {
        const own2 = doc.records[k]?.rgb ?? (/^rgb_[\da-f]{6}$/i.test(k) ? "#" + k.slice(4).toLowerCase() : "");
        if (own2 && !used.has(own2)) used.set(own2, k);
        else rest.push(k);
      }
      for (const k of rest.sort()) {
        let n2 = code(k), c = color(n2);
        for (; used.has(c) || c === "#000000" || c === "#ffffff"; c = color(++n2)) {
        }
        used.set(c, k);
        if (c !== color(code(k)) || doc.records[k]?.rgb) (doc.records[k] ??= {}).rgb = c;
      }
      return ids2 = used;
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
    const next = (d, p, taken2) => {
      const was = doc.serial;
      let id2 = "";
      do
        id2 = p + (++doc.serial).toString(36);
      while (taken2(id2));
      d.undo.push(() => {
        doc.serial = was;
      });
      return id2;
    };
    function change(d, f2, key2, to) {
      const from = put(f2, key2, to);
      if (from === to) return;
      d.changes.push({ facet: f2, key: key2, from, to });
      d.undo.push(() => {
        put(f2, key2, from);
      });
    }
    function swap(d, t, k, v) {
      const had = Object.hasOwn(t, k), old2 = t[k];
      if (v === void 0) delete t[k];
      else t[k] = v;
      d.undo.push(() => {
        if (had) t[k] = old2;
        else delete t[k];
      });
    }
    const provinces = (keys) => {
      const list2 = [...new Set(arr(keys))];
      if (!list2.length) fail("empty");
      for (const k of list2) if (!has(k)) fail("unknown-province", String(k));
      return list2;
    };
    const country2 = (id2, none = true) => {
      if (id2 === "" && none) return "";
      if (!idText(id2) || input.country && !input.country(id2)) fail("unknown-country", String(id2));
      return id2;
    };
    const free = (f2, keys) => {
      if (input.managed) {
        for (const k of keys) if (input.managed(f2, k)) fail("managed", k);
      }
    };
    const unit2 = (id2) => doc.units[String(id2)] ?? fail("unknown-unit", String(id2));
    const layer = (id2) => doc.layers[String(id2)] ?? fail("unknown-layer", String(id2));
    const zone = (l, id2) => l.zones[String(id2)] ?? fail("unknown-zone", String(id2));
    const editable = (id2) => {
      const l = layer(id2);
      if (l.external && (!input.managed || input.managed(zoneFacet(l.id), ""))) fail("managed", l.id);
      return l;
    };
    const parent = (level2, id2) => {
      const u = unit2(id2);
      return rank(u.level) < rank(level2) ? u.id : fail("bad-parent", u.id);
    };
    function shares2(v, known2) {
      const s = cleanShares(v, known2);
      return s ?? fail("shares");
    }
    function apply2(d, c) {
      switch (c.do) {
        case "transfer": {
          const to = country2(c.to), keys = provinces(c.keys);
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
          const to = country2(c.to), keys = provinces(c.keys), f2 = c.do === "control" ? "control" : "occupier";
          free(f2, keys);
          for (const k of keys) change(d, f2, k, to === owner(k) ? "" : to);
          break;
        }
        case "claim": {
          const by = country2(c.by, false), keys = provinces(c.keys);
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
          const keys = provinces(c.keys), s = shares2(c.parts, (id2) => idText(id2) && (!input.country || input.country(id2)));
          for (const k of keys) change(d, "shared", k, s.length > 1 ? JSON.stringify(s) : "");
          break;
        }
        case "country.merge": {
          const from = country2(c.from, false), to = country2(c.to, false);
          if (from === to) fail("same", from);
          const keys = members2("owner", from);
          free("owner", keys);
          for (const k of keys) change(d, "owner", k, to);
          for (const f2 of ["control", "occupier"]) for (const k of shapes.keys()) {
            const v = doc[f2][k] === from ? to : doc[f2][k];
            if (v && v === owner(k)) {
              free(f2, [k]);
              change(d, f2, k, "");
            } else if (v && v !== doc[f2][k]) {
              free(f2, [k]);
              change(d, f2, k, v);
            }
          }
          for (const k of members2("claims", from)) {
            const l = [...new Set(doc.claims[k].map((x) => x === from ? to : x))].sort();
            change(d, "claims", k, JSON.stringify(l));
          }
          for (const k of members2("shared", from)) {
            const l = shares2(doc.shared[k].map(([x, w]) => [x === from ? to : x, w]), idText);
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
          const id2 = country2(c.country, false);
          if (c.key != null && !has(c.key)) fail("unknown-province", String(c.key));
          swap(d, doc.capitals, id2, c.key ?? void 0);
          d.definitions.add("capitals");
          break;
        }
        case "assign": {
          const keys = provinces(c.keys), to = c.unit === "" ? "" : unit2(c.unit).id;
          for (const k of keys) change(d, "admin", k, to);
          break;
        }
        case "unit.add": {
          const v = obj(c.unit), id2 = v.id == null ? next(d, "u", (x) => !!doc.units[x]) : slug(v.id) ? v.id : fail("bad-id", String(v.id));
          if (doc.units[id2]) fail("duplicate", id2);
          const u = cleanUnit(id2, v);
          if (!u || rank(u.level) < 0 || !u.name) return void fail("bad-value", id2);
          if (v.parent) u.parent = parent(u.level, v.parent);
          if (u.capital && !has(u.capital)) fail("unknown-province", u.capital);
          if (u.country) country2(u.country);
          const to = u.parent;
          delete u.parent;
          swap(d, doc.units, id2, u);
          shift2("parent", id2, null, "");
          d.undo.push(() => shift2("parent", id2, read2("parent", id2), null));
          if (to) change(d, "parent", id2, to);
          d.definitions.add("units");
          d.created.push(id2);
          if (c.keys?.length) for (const k of provinces(c.keys)) change(d, "admin", k, id2);
          break;
        }
        case "unit.update": {
          const u = unit2(c.id), p = obj(c.patch), v = cleanUnit(u.id, { ...u, ...p, level: u.level });
          if (!v.name) fail("bad-value", u.id);
          if (p.color != null && !hex(p.color)) fail("bad-value", "color");
          if (v.capital && !has(v.capital)) fail("unknown-province", v.capital);
          if (v.country && p.country) country2(v.country);
          if (u.parent) v.parent = u.parent;
          else delete v.parent;
          swap(d, doc.units, u.id, v);
          if ("parent" in p) change(d, "parent", u.id, p.parent ? parent(u.level, p.parent) : "");
          d.definitions.add("units");
          break;
        }
        case "unit.remove": {
          const u = unit2(c.id), up2 = u.parent ?? "";
          for (const x of children(u.id)) change(d, "parent", x.id, up2);
          for (const k of members2("admin", u.id)) change(d, "admin", k, up2);
          retire2(d, u.id);
          break;
        }
        case "unit.merge": {
          const to = unit2(c.to), from = [...new Set(arr(c.from))].map(unit2).filter((u) => u !== to);
          if (!from.length) fail("same", to.id);
          for (const u of from) {
            if (lineage2(to.id).includes(u) || rank(u.level) !== rank(to.level)) fail("bad-parent", u.id);
            for (const x of children(u.id)) change(d, "parent", x.id, to.id);
            for (const k of members2("admin", u.id)) change(d, "admin", k, to.id);
            retire2(d, u.id);
          }
          break;
        }
        case "levels": {
          const l = cleanLevels(c.levels), was = doc.levels;
          if (!l.length || l.length !== arr(c.levels).length) fail("bad-value", "levels");
          for (const u of Object.values(doc.units)) {
            const at22 = l.findIndex((x) => x.id === u.level), up2 = u.parent ? l.findIndex((x) => x.id === doc.units[u.parent].level) : -1;
            if (at22 < 0) fail("in-use", u.level);
            if (up2 >= at22) fail("bad-parent", u.id);
          }
          doc.levels = l;
          d.undo.push(() => {
            doc.levels = was;
          });
          d.definitions.add("levels");
          break;
        }
        case "layer.add": {
          const v = obj(c.layer), id2 = slug(v.id) && !v.id.startsWith("ext.") ? v.id : fail("bad-id", String(v.id)), k = LAYER_KINDS.find((x) => x === v.kind);
          if (doc.layers[id2]) fail("duplicate", id2);
          if (!k || !text(v.name)) return void fail("bad-value", id2);
          const zones = table$2(Object.entries(obj(v.zones)).map(([z2, x]) => [z2, cleanZone(z2, x) ?? fail("bad-value", z2)]));
          swap(d, doc.layers, id2, { id: id2, kind: k, name: text(v.name), ...v.mixed === true ? { mixed: true } : {}, ...obj(v.names) && v.names ? { names: v.names } : {}, basis: v.basis === "area" ? "area" : "population", zones, of: table$2() });
          index2.delete(zoneFacet(id2));
          d.undo.push(() => {
            index2.delete(zoneFacet(id2));
          });
          for (const [key2, m] of Object.entries(obj(v.of))) {
            provinces([key2]);
            change(d, zoneFacet(id2), key2, encode(shares2(typeof m === "string" ? [[m, 1]] : m, (z2) => !!zones[z2])));
          }
          d.definitions.add("layers");
          d.created.push(id2);
          break;
        }
        case "layer.update": {
          const l = editable(c.id), p = obj(c.patch), mixed = "mixed" in p ? p.mixed === true : !!l.mixed;
          if (!mixed && Object.values(l.of).some((v) => typeof v !== "string")) fail("in-use", l.id);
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
          const l = editable(c.layer), v = obj(c.zone), id2 = v.id == null ? next(d, "z", (x) => !!l.zones[x]) : slug(v.id) ? v.id : fail("bad-id", String(v.id));
          if (l.zones[id2]) fail("duplicate", id2);
          const z2 = cleanZone(id2, v);
          if (!z2?.name) return void fail("bad-value", id2);
          swap(d, l.zones, id2, z2);
          d.definitions.add("layers");
          d.created.push(id2);
          if (c.keys?.length) for (const k of provinces(c.keys)) change(d, zoneFacet(l.id), k, id2);
          break;
        }
        case "zone.update": {
          const l = editable(c.layer), z2 = zone(l, c.id), v = cleanZone(z2.id, { ...z2, ...obj(c.patch) });
          if (!v.name) fail("bad-value", z2.id);
          swap(d, l.zones, z2.id, v);
          d.definitions.add("layers");
          break;
        }
        case "zone.remove":
        case "zone.merge": {
          const l = editable(c.layer), to = c.do === "zone.merge" ? zone(l, c.to).id : "", from = (c.do === "zone.merge" ? [...new Set(arr(c.from))] : [c.id]).map((id2) => zone(l, id2)).filter((z2) => z2.id !== to);
          if (!from.length) fail("same", to);
          for (const z2 of from) {
            for (const k of members2(zoneFacet(l.id), z2.id)) {
              const rest = sharesOf(k, l.id).flatMap(([id2, w]) => id2 !== z2.id ? [[id2, w]] : to ? [[to, w]] : []);
              change(d, zoneFacet(l.id), k, encode(cleanShares(rest, () => true)));
            }
            swap(d, l.zones, z2.id, void 0);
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
          const l = editable(c.layer), [k] = provinces([c.key]), s = shares2(c.parts, (z2) => !!l.zones[z2]);
          if (!l.mixed && (s.length > 1 || s[0] && s[0][1] < 1 - 1e-9)) fail("shares", l.id);
          change(d, zoneFacet(l.id), k, encode(s));
          break;
        }
        case "record": {
          const keys = provinces(c.keys), rows2 = Object.entries(obj(c.patch)).map(([f2, v]) => {
            if (!Object.hasOwn(FIELDS, f2)) fail("bad-value", f2);
            const x = v === null ? void 0 : readField(f2, v);
            if (v !== null && x === void 0) fail("bad-value", f2);
            return [f2, x];
          });
          for (const [f2] of rows2) for (const k of keys) if (input.fixed?.(f2, k)) fail("managed", k);
          for (const k of keys) {
            const r = { ...record2(k) };
            for (const [f2, x] of rows2) {
              if (f2 === "rgb" && x) {
                const at22 = palette().get(x);
                if (at22 && at22 !== k) fail("duplicate", x);
              }
              if (x === void 0) delete r[f2];
              else r[f2] = structuredClone(x);
              if (Array.isArray(r.partial)) {
                const left = r.partial.filter((p) => p !== f2);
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
          if (from === to) fail("same", from);
          if (!a || !b || !(finite$1(c.people) && c.people > 0 && Math.round(c.people) <= a.value)) return void fail("bad-value", "people");
          for (const k of [from, to]) if (input.fixed?.("population", k)) fail("managed", k);
          const n2 = Math.round(c.people);
          swap(d, doc.records, from, { ...record2(from), population: a.value - n2 });
          swap(d, doc.records, to, { ...record2(to), population: b.value + n2 });
          d.records.add(from);
          d.records.add(to);
          break;
        }
        case "scale": {
          const was = doc.scale;
          if (c.km !== null && !(finite$1(c.km) && c.km > 0)) fail("bad-value", "scale");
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
          const was = doc.links, at22 = c.do === "link.add" ? -1 : was.findIndex((l2) => l2.id === c.id);
          if (c.do !== "link.add" && at22 < 0) fail("unknown-link", c.id);
          d.undo.push(() => {
            doc.links = was;
          });
          d.definitions.add("links");
          if (c.do === "link.remove") {
            doc.links = was.filter((_, i) => i !== at22);
            break;
          }
          const raw = c.do === "link.add" ? { ...c.link, id: c.link.id ?? next(d, "l", (x) => was.some((l2) => l2.id === x)) } : { ...was[at22], ...obj(c.patch), id: c.id };
          for (const k of [raw.a, raw.b]) if (!has(k)) fail("unknown-province", String(k));
          if (raw.a === raw.b) fail("same", raw.a);
          const l = cleanLink(raw);
          if (!l) return void fail("bad-value", String(raw.id));
          if (c.do === "link.add" && was.some((x) => x.id === l.id)) fail("duplicate", l.id);
          doc.links = at22 < 0 ? [...was, l] : was.map((x, i) => i === at22 ? l : x);
          if (at22 < 0) d.created.push(l.id);
          break;
        }
        case "split":
          split2(d, c);
          break;
        case "merge":
          merge2(d, c);
          break;
        default:
          fail("bad-value", String(c?.do));
      }
    }
    function retire2(d, id2) {
      const was = read2("parent", id2);
      shift2("parent", id2, was, null);
      d.undo.push(() => shift2("parent", id2, null, was));
      swap(d, doc.units, id2, void 0);
      d.definitions.add("units");
    }
    const perProvince = () => ["owner", "control", "occupier", "claims", "shared", "admin", ...Object.keys(doc.layers).map(zoneFacet)];
    const inner2 = () => perProvince().filter((f2) => !layerOf(f2)?.external);
    const settled2 = (keys) => {
      for (const k of keys) for (const f2 of ["population", "output"]) if (input.fixed?.(f2, k)) fail("managed", k);
    };
    function reshape(d) {
      if (d.structure) fail("bad-value", "structure");
      return d.structure = { removed: [], added: [], shapes: table$2(), records: table$2(), facets: table$2(), reshaped: /* @__PURE__ */ new Set(), parent: table$2(), successor: table$2(), share: table$2() };
    }
    function place22(d, key2, s, after2) {
      const was = [...shapes];
      d.undo.push(() => {
        shapes.clear();
        for (const [k, v] of was) shapes.set(k, v);
      });
      if (!s) shapes.delete(key2);
      else if (shapes.has(key2)) shapes.set(key2, s);
      else {
        shapes.clear();
        for (const [k, v] of was) {
          shapes.set(k, v);
          if (k === after2) shapes.set(key2, s);
        }
      }
    }
    function split2(d, c) {
      const [key2] = provinces([c.key]), base2 = shapes.get(key2), line2 = c.line;
      if (!Array.isArray(line2) || line2.length !== 2 || !line2.every((p) => Array.isArray(p) && p.length === 2 && p.every(finite$1))) fail("bad-value", "line");
      for (const f2 of inner2()) if (read2(f2, key2)) free(f2, [key2]);
      settled2([key2]);
      const halves = cut(rings(base2), line2) ?? fail("no-cut", key2);
      if (c.weights && (c.weights.length !== 2 || !c.weights.every((w) => finite$1(w) && w >= 0) || !(c.weights[0] + c.weights[1] > 0))) fail("bad-value", "weights");
      const areas = halves.map(areaOf), order2 = areas[0] >= areas[1] ? [0, 1] : [1, 0];
      const s = reshape(d), taken2 = (k) => shapes.has(k) || !!doc.retired[k] || doc.history.some((e) => e.structure && [...e.structure.added, ...e.structure.removed].includes(k));
      const stem = key2.replace(/\.p[\da-z]+$/, ""), fresh2 = next(d, stem + ".p", taken2);
      const made = splitRecord(record2(key2), order2.map((i) => (c.weights ?? areas)[i]), order2.map((i) => areas[i]));
      s.shapes[key2] = base2;
      s.records[key2] = structuredClone(record2(key2));
      s.added = [fresh2];
      s.reshaped.add(key2);
      s.reshaped.add(fresh2);
      s.parent[fresh2] = key2;
      const ratio = c.weights ?? areas, whole = ratio[0] + ratio[1];
      s.share[key2] = ratio[order2[0]] / whole;
      s.share[fresh2] = ratio[order2[1]] / whole;
      const used = palette();
      let hue = code(fresh2);
      while (used.has(color(hue)) || ["#000000", "#ffffff"].includes(color(hue))) hue++;
      if (color(hue) !== color(code(fresh2))) made[1].rgb = color(hue);
      place22(d, key2, toShape(base2, key2, halves[order2[0]]));
      place22(d, fresh2, toShape(base2, fresh2, halves[order2[1]]), key2);
      [key2, fresh2].forEach((k, i) => {
        const label2 = text(c.names?.[order2[i]]);
        if (label2 || i) {
          const was = added2.get(k);
          added2.set(k, label2 || nameOf(key2) + " 2");
          d.undo.push(() => {
            if (was == null) added2.delete(k);
            else added2.set(k, was);
          });
        }
        swap(d, doc.records, k, Object.keys(made[i]).length ? made[i] : void 0);
        d.records.add(k);
      });
      for (const f2 of perProvince()) {
        const v = read2(f2, key2);
        write2(f2, fresh2, v);
        shift2(f2, fresh2, null, v);
        d.undo.push(() => {
          shift2(f2, fresh2, v, null);
          write2(f2, fresh2, "");
        });
      }
      relink(d, key2, [key2, fresh2]);
      d.created.push(fresh2);
    }
    function relink(d, key2, to) {
      const was = doc.links, at22 = (k) => {
        const r = rings(shapes.get(k))[0] ?? [];
        return r.reduce((n2, p) => [n2[0] + p[0] / r.length, n2[1] + p[1] / r.length], [0, 0]);
      };
      if (!was.some((l) => l.a === key2 || l.b === key2)) return;
      d.undo.push(() => {
        doc.links = was;
      });
      const best = (other) => {
        const o = at22(other);
        return [...to].sort((p, q) => Math.hypot(at22(p)[0] - o[0], at22(p)[1] - o[1]) - Math.hypot(at22(q)[0] - o[0], at22(q)[1] - o[1]))[0];
      };
      doc.links = was.map((l) => l.a === key2 ? { ...l, a: best(l.b) } : l.b === key2 ? { ...l, b: best(l.a) } : l);
      d.definitions.add("links");
    }
    function merge2(d, c) {
      const into = provinces([c.into])[0], keys = [into, ...provinces(c.keys).filter((k) => k !== into)], gone = keys.slice(1);
      if (!gone.length) fail("same", into);
      for (const f2 of ["owner", "control", "occupier", "shared"]) for (const k of gone) if (read2(f2, k) !== read2(f2, into)) fail("mixed-owner", k);
      for (const f2 of inner2()) for (const k of keys) if (read2(f2, k)) free(f2, [k]);
      settled2(keys);
      const t = topo(), seen2 = /* @__PURE__ */ new Set([into]), stack = [into];
      while (stack.length) for (const j of t.borders(stack.pop()).keys()) if (keys.includes(j) && !seen2.has(j)) {
        seen2.add(j);
        stack.push(j);
      }
      for (const k of gone) if (!seen2.has(k) && [...t.borders(k).keys()].some((j) => kind(j) !== "sea")) fail("apart", k);
      const list2 = keys.map((k) => ({ record: full(k), area: t.site(k).geo.area })), all = list2.reduce((n2, p) => n2 + p.area, 0);
      for (const l of Object.values(doc.layers)) {
        const f2 = zoneFacet(l.id), now2 = new Set(keys.map((k) => read2(f2, k)));
        if (now2.size < 2) continue;
        if (!l.mixed && !c.mix) fail("mixed-zone", l.id);
        const people = l.basis === "population" && list2.every((p) => p.record.population != null) && list2.some((p) => p.record.population > 0);
        const weight2 = list2.map((p) => people ? p.record.population : p.area), sum2 = weight2.reduce((a, b) => a + b, 0) || all || 1, rows2 = /* @__PURE__ */ new Map();
        keys.forEach((k, i) => sharesOf(k, l.id).forEach(([z2, w]) => rows2.set(z2, (rows2.get(z2) ?? 0) + w * weight2[i] / sum2)));
        const mixed = [...rows2].map(([z2, w]) => [z2, Math.min(1, w)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
        change(d, f2, into, l.mixed ? encode(mixed) : mixed[0]?.[0] ?? "");
      }
      const claims = [...new Set(keys.flatMap((k) => doc.claims[k] ?? []))].sort();
      change(d, "claims", into, claims.length ? JSON.stringify(claims) : "");
      const s = reshape(d), merged = mergeRecords(list2);
      s.removed = gone;
      s.reshaped.add(into);
      for (const k of keys) {
        s.shapes[k] = shapes.get(k);
        s.records[k] = structuredClone(record2(k));
      }
      palette();
      const outline2 = dissolve(keys.map((k) => rings(shapes.get(k))));
      for (const k of gone) {
        s.facets[k] = Object.fromEntries(perProvince().map((f2) => [f2, read2(f2, k)]).filter(([, v]) => v));
        for (const f2 of perProvince()) {
          const v = read2(f2, k);
          shift2(f2, k, v, null);
          write2(f2, k, "");
          d.undo.push(() => {
            write2(f2, k, v);
            shift2(f2, k, null, v);
          });
        }
        swap(d, doc.records, k, void 0);
        swap(d, doc.retired, k, into);
        s.successor[k] = into;
        place22(d, k, null);
      }
      place22(d, into, toShape(shapes.get(into), into, outline2));
      swap(d, doc.records, into, Object.keys(merged).length ? merged : void 0);
      d.records.add(into);
      const was = doc.links, move2 = (k) => gone.includes(k) ? into : k;
      if (was.some((l) => gone.includes(l.a) || gone.includes(l.b))) {
        d.undo.push(() => {
          doc.links = was;
        });
        doc.links = was.map((l) => ({ ...l, a: move2(l.a), b: move2(l.b) })).filter((l) => l.a !== l.b);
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
      const r = { ...record2(k) };
      for (const f2 of Object.keys(input.external ?? {})) {
        const v = value(k, f2);
        if (v) r[f2] = v.value;
      }
      return r;
    }
    const draft2 = () => ({ changes: [], records: /* @__PURE__ */ new Set(), definitions: /* @__PURE__ */ new Set(), undo: [], created: [], structure: null });
    function commit(d, meta) {
      const changes = net(d.changes), s = d.structure, source = text(meta.source, 40) || "edit", day2 = finite$1(meta.day) ? Math.round(meta.day) : null;
      if (s) {
        topology?.update([...s.removed, ...s.reshaped]);
        ids2 = null;
      } else if ([...d.records].length) ids2 = null;
      revision++;
      for (const f2 of new Set(changes.map((c) => c.facet))) stamp(f2);
      if (d.records.size) stamp("records");
      for (const x of d.definitions) stamp(x);
      if (s) stamp("shapes");
      const dated = changes.filter((c) => c.facet !== "parent" || doc.units[c.key]);
      if (meta.record !== false && (dated.length || s)) {
        const kind2 = meta.kind ?? (s ? s.added.length ? "split" : "merge" : kindOf(dated, (f2) => layerOf(f2)?.kind === "electoral")), last = days(doc.history).at(-1) ?? -Infinity;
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
      if (!silent) for (const f2 of [...listeners]) {
        try {
          f2(event);
        } catch (x) {
          console.error("[geography]", x);
        }
      }
      return event;
    }
    function edit(commands, meta = {}) {
      const d = draft2();
      try {
        if (opened.newer) fail("managed", "version");
        const list2 = Array.isArray(commands) ? commands : [commands];
        if (!list2.length) fail("empty");
        for (const c of list2) apply2(d, c);
        if (!meta.kind && list2.some((c) => c.do === "country.merge")) meta = { ...meta, kind: "unify" };
      } catch (x) {
        for (const u of d.undo.reverse()) u();
        if (x instanceof Fail) return { ok: false, code: x.code, at: x.at };
        throw x;
      }
      return { ok: true, event: commit(d, meta), created: d.created };
    }
    function sync(rows2, meta = {}) {
      const d = draft2();
      for (const { facet, values: values2 } of rows2) for (const k of shapes.keys()) change(d, facet, k, values2[k] ?? "");
      return d.changes.length ? commit(d, { source: "sync", record: false, ...meta }) : null;
    }
    function syncRecords(rows2, fields2) {
      let n2 = 0;
      for (const [k, v] of rows2) {
        if (!has(k)) continue;
        const now2 = { ...record2(k) }, clean = cleanRecord(v);
        for (const f2 of fields2) if (clean[f2] === void 0) delete now2[f2];
        else now2[f2] = clean[f2];
        if (JSON.stringify(now2) === JSON.stringify(record2(k))) continue;
        n2++;
        if (Object.keys(now2).length) doc.records[k] = now2;
        else delete doc.records[k];
      }
      if (n2) {
        revision++;
        stamp("records");
      }
      return n2;
    }
    function syncLayer(l, meta = {}) {
      const old2 = doc.layers[l.id], zones = table$2(l.zones.flatMap((z2) => {
        const c = cleanZone(z2.id, z2);
        return c ? [[c.id, c]] : [];
      }));
      if (!old2) doc.layers[l.id] = { id: l.id, kind: l.kind, name: l.name, basis: "population", external: true, zones, of: table$2() };
      else if (JSON.stringify(old2.zones) !== JSON.stringify(zones) || old2.name !== l.name) {
        old2.zones = zones;
        old2.name = l.name;
        old2.external = true;
        revision++;
        stamp("layers");
      } else old2.external = true;
      return sync([{ facet: zoneFacet(l.id), values: table$2(Object.entries(l.of).filter(([, z2]) => zones[z2])) }], meta);
    }
    function dropLayer(id2) {
      if (doc.layers[id2]?.external) {
        delete doc.layers[id2];
        index2.delete(zoneFacet(id2));
        revision++;
        stamp("layers");
      }
    }
    const label = (k, level2) => lineage2(doc.admin[k]).find((u) => u.level === level2)?.name ?? "";
    const projection = (k) => ({ region: label(k, "region"), state: label(k, "state") });
    function adopt2(rows2, meta = {}) {
      const d = draft2(), byName = /* @__PURE__ */ new Map(), tag = (level2, name, up2 = "") => level2 + "\n" + name + "\n" + up2;
      for (const u of Object.values(doc.units)) if (!byName.has(tag(u.level, u.name, u.parent))) byName.set(tag(u.level, u.name, u.parent), u);
      const ensure2 = (level2, name, up2) => {
        const old2 = byName.get(tag(level2, name, up2));
        if (old2) return old2.id;
        const stem = level2[0] + "_" + code(tag(level2, name, up2)).toString(36);
        let id2 = stem;
        for (let n2 = 2; doc.units[id2]; n2++) id2 = stem + "_" + n2;
        const u = { id: id2, level: level2, name };
        swap(d, doc.units, id2, u);
        shift2("parent", id2, null, "");
        if (up2) change(d, "parent", id2, up2);
        byName.set(tag(level2, name, up2), u);
        d.definitions.add("units");
        return id2;
      };
      const levels2 = new Set(doc.levels.map((l) => l.id));
      for (const [k, row2] of rows2) {
        if (!has(k)) continue;
        const now2 = projection(k), region = levels2.has("region") ? row2.region : "", state = levels2.has("state") ? row2.state : "";
        if (now2.region === region && now2.state === state) continue;
        const top2 = region ? ensure2("region", region, "") : "";
        change(d, "admin", k, state ? ensure2("state", state, top2) : top2);
      }
      return d.changes.length || d.definitions.size ? commit(d, { source: "map", record: false, ...meta }) : null;
    }
    function renameCountries(map) {
      const to = (id2) => map.get(id2) ?? id2, all = (f2, v) => !v ? v : f2 === "claims" ? JSON.stringify([...new Set(JSON.parse(v).map(to))].sort()) : f2 === "shared" ? JSON.stringify(JSON.parse(v).map(([a, w]) => [to(a), w])) : to(v);
      const mine = ["owner", "control", "occupier", "claims", "shared"];
      for (const f2 of mine) for (const k of shapes.keys()) put(f2, k, all(f2, read2(f2, k)));
      for (const u of Object.values(doc.units)) if (u.country) u.country = to(u.country);
      doc.capitals = table$2(Object.entries(doc.capitals).map(([a, k]) => [to(a), k]));
      for (const e of doc.history) {
        for (const c of e.changes) if (mine.includes(c.facet)) {
          c.from = all(c.facet, c.from);
          c.to = all(c.facet, c.to);
        }
        for (const row2 of Object.values(e.structure?.facets ?? {})) for (const f2 of mine) if (row2[f2]) row2[f2] = all(f2, row2[f2]);
      }
      revision++;
      for (const f2 of mine) stamp(f2);
    }
    function at2(day2) {
      const p = rewind(doc.history, until(doc.history, day2)), exists = (k) => shapes.has(k) ? !p.later.has(k) : p.gone.has(k);
      const facet = (f2, k) => p.facet(f2, k) ?? (shapes.has(k) || f2 === "parent" ? read2(f2, k) : "");
      return {
        day: day2,
        has: exists,
        keys: () => [...[...shapes.keys()].filter(exists), ...p.gone],
        facet,
        controller: (k) => facet("occupier", k) || facet("control", k) || facet("owner", k),
        shape: (k) => exists(k) ? p.shape(k) ?? shapes.get(k) : void 0,
        record: (k) => p.record(k) ?? record2(k),
        changed: [...p.touched, ...p.gone].filter((k, i, l) => exists(k) && l.indexOf(k) === i)
      };
    }
    function recall(e) {
      try {
        if (!finite$1(e.day)) fail("bad-value", "day");
        if (!e.facet || e.facet === "parent" || e.facet.startsWith("zone/") && !layerOf(e.facet)) fail("bad-value", "facet");
        if (typeof e.from !== "string" || typeof e.to !== "string" || e.from === e.to) fail("same");
        if (["owner", "control", "occupier"].includes(e.facet)) {
          country2(e.from);
          country2(e.to);
        } else if (e.facet === "admin") {
          if (e.from) unit2(e.from);
          if (e.to) unit2(e.to);
        } else if (e.facet.startsWith("zone/")) {
          const l = layerOf(e.facet);
          if (e.from) zone(l, e.from);
          if (e.to) zone(l, e.to);
        } else fail("bad-value", "facet");
        if (!e.keys?.length) fail("empty");
        const then = at2(e.day);
        for (const k of e.keys) {
          if (!then.has(k)) fail("unknown-province", k);
          if (then.facet(e.facet, k) !== e.to) fail("chain", k);
        }
      } catch (x) {
        if (x instanceof Fail) return { ok: false, code: x.code, at: x.at };
        throw x;
      }
      const list2 = e.keys.map((key2) => ({ facet: e.facet, key: key2, from: e.from, to: e.to }));
      const entry2 = { id: "h" + (++doc.serial).toString(36), day: Math.round(e.day), kind: e.kind ?? kindOf(list2, (f2) => layerOf(f2)?.kind === "electoral"), source: e.source ?? "chronicle", ...text(e.note, 400) ? { note: text(e.note, 400) } : {}, changes: pack(list2) };
      doc.history.splice(until(doc.history, e.day), 0, entry2);
      revision++;
      stamp("history");
      return { ok: true, event: { revision, source: entry2.source, day: entry2.day, changes: [], records: [], structure: null, definitions: [] }, created: [entry2.id] };
    }
    function forget2(id2) {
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
      version: (...k) => k.reduce((n2, x) => n2 + (versions.get(x) ?? 0), 0),
      keys: () => [...shapes.keys()],
      get size() {
        return shapes.size;
      },
      has,
      resolve: resolve2,
      shape: (k) => shapes.get(k),
      shapes: () => [...shapes.values()],
      name: nameOf,
      label: labelOf,
      record: record2,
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
      capital: capital2,
      place: place2,
      unit: (id2) => doc.units[id2],
      units: (level2) => Object.values(doc.units).filter((u) => !level2 || u.level === level2),
      children,
      unitKeys,
      lineage: lineage2,
      layer: (id2) => doc.layers[id2],
      layers: () => Object.values(doc.layers),
      zones: sharesOf,
      facet: read2,
      members: members2,
      groups: (f2) => [...membership(f2).keys()].filter(Boolean),
      links: () => doc.links,
      get topology() {
        return topo();
      },
      borders: (k) => topo().borders(k),
      pick: (x, y) => topo().at(x, y),
      within: (b) => topo().within(b),
      nearest: (x, y, n2 = 1, accept) => topo().nearest(x, y, n2, accept),
      search(q, limit2 = 50) {
        const t = q.trim().toLowerCase(), out = [];
        if (t) for (const k of shapes.keys()) {
          if (k.toLowerCase().includes(t) || nameOf(k).toLowerCase().includes(t) || Object.values(record2(k).names ?? {}).some((n2) => n2.toLowerCase().includes(t))) out.push(k);
          if (out.length >= limit2) break;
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
      adopt: adopt2,
      projection,
      renameCountries,
      /** 알림 없이 여러 번 고칠 때 */
      quietly(f2) {
        silent++;
        try {
          return f2();
        } finally {
          silent--;
        }
      },
      subscribe(f2) {
        listeners.add(f2);
        return () => {
          listeners.delete(f2);
        };
      },
      at: at2,
      recall,
      forget: forget2,
      history: () => doc.history,
      save: () => opened.newer ? JSON.parse(JSON.stringify(input.saved)) : (palette(), packDoc(doc, elsewhere))
    };
  }
  const SAIL = 0.3 * pace$1, BOARD = 0.5 * pace$1, LAND = { port: 0.25 * pace$1, beach: pace$1 };
  const OVERLAND = { bridge: 1, tunnel: 1, strait: 1.5, road: 0.8, rail: 0.5 };
  const WATER = ["sea", "canal", "ferry"];
  const move = new Map(defaultCatalog.terrains.map((t) => [t.id, t.move]));
  for (const [a, b] of [["wetland", "marsh"], ["farmland", "plains"], ["ice", "hills"], ["plateau", "hills"]]) move.set(a, move.get(b));
  function createNetwork(a) {
    let built = -1, keys = [], at2 = /* @__PURE__ */ new Map(), land2 = [], wet = [], water = [];
    const site = (k) => a.topology.site(k);
    const distance2 = (p, q) => {
      const s = a.topology.site(p), t = a.topology.site(q);
      return s && t ? Math.hypot(s.x - t.x, s.y - t.y) : Infinity;
    };
    function build() {
      const v = a.version("shapes", "links", "records");
      if (v === built) return;
      built = v;
      keys = a.keys();
      at2 = new Map(keys.map((k, i) => [k, i]));
      const n2 = keys.length, step2 = a.topology.step, far3 = (i, j) => Math.min(4, Math.max(0.35, distance2(keys[i], keys[j]) / step2));
      water = keys.map((k) => a.kind(k) !== "land");
      const rough = keys.map((k) => {
        const infra = a.value(k, "infra")?.value;
        return (move.get(a.value(k, "terrain")?.value ?? "plains") ?? 1) * (1.5 - (infra ?? 50) / 125);
      });
      const ports = keys.map((k) => (a.value(k, "transport")?.value.port ?? 0) > 0);
      const pairs2 = (i, j) => i < j ? i * n2 + j : j * n2 + i, links2 = /* @__PURE__ */ new Map();
      for (const l of a.links()) {
        const i = at2.get(l.a), j = at2.get(l.b);
        if (i == null || j == null || !l.open) continue;
        const p = links2.get(pairs2(i, j));
        if (p) p.kinds.push(l.kind);
        else links2.set(pairs2(i, j), { kinds: [l.kind], length: l.length });
      }
      land2 = keys.map(() => []);
      wet = keys.map(() => []);
      const both = (list2, i, j, cost, via) => {
        list2[i].push({ to: j, cost, via });
        list2[j].push({ to: i, cost, via });
      };
      const dry = (i, j, times, via) => both(land2, i, j, pace$1 * far3(i, j) * (rough[i] + rough[j]) / 2 * times, via);
      const afloat = /* @__PURE__ */ new Set();
      keys.forEach((k, i) => {
        for (const q of a.borders(k).keys()) {
          const j = at2.get(q);
          if (j < i) continue;
          const l = links2.get(pairs2(i, j))?.kinds ?? [];
          if (l.includes("barrier")) continue;
          if (!water[i] && !water[j]) {
            const best = l.flatMap((x) => OVERLAND[x] != null ? [[OVERLAND[x], x]] : []).sort((p, r) => p[0] - r[0])[0];
            dry(i, j, Math.min(1, best?.[0] ?? 1), best?.[1]);
          } else if (water[i] && water[j]) both(wet, i, j, SAIL * far3(i, j));
          else {
            const [s, t] = water[i] ? [j, i] : [i, j];
            land2[s].push({ to: n2 + t, cost: BOARD + SAIL * far3(s, t) / 2 });
            wet[t].push({ to: -1 - s, cost: ports[s] ? LAND.port : LAND.beach });
          }
        }
      });
      const lane = (i, j, via) => {
        afloat.add(i);
        afloat.add(j);
        both(wet, i, j, SAIL * far3(i, j), via);
      };
      for (const [p, { kinds: kinds2 }] of links2) {
        const i = Math.floor(p / n2), j = p % n2, touch2 = a.borders(keys[i]).has(keys[j]);
        for (const via of kinds2) {
          if (WATER.includes(via)) lane(i, j, via);
          else if (OVERLAND[via] != null && !touch2 && !water[i] && !water[j]) dry(i, j, OVERLAND[via], via);
        }
      }
      if (!water.some(Boolean)) {
        const shore = new Set(keys.filter((k) => a.coast(k)?.value));
        for (const k of shore) {
          const s = site(k), i = at2.get(k);
          for (const q of a.topology.nearest(s.x, s.y, 9, (x) => shore.has(x) && x !== k && !a.borders(k).has(x)).slice(0, 3)) {
            const j = at2.get(q);
            if (distance2(k, q) <= 5 * step2 && !wet[i].some((e) => e.to === j)) lane(i, j);
          }
          for (const q of a.borders(k).keys()) if (shore.has(q) && q > k) lane(i, at2.get(q));
        }
        const root = keys.map((_, i) => i), find2 = (i) => {
          while (root[i] !== i) i = root[i] = root[root[i]];
          return i;
        };
        for (const l of [land2, wet]) l.forEach((e, i) => {
          for (const { to } of e) root[find2(i)] = find2(to);
        });
        const groups2 = /* @__PURE__ */ new Map();
        for (const k of shore) {
          const i = at2.get(k), r = find2(i);
          groups2.set(r, [...groups2.get(r) ?? [], i]);
        }
        for (const own2 of [...groups2.values()].sort((p, q) => p.length - q.length || p[0] - q[0]).slice(0, -1)) {
          let best = null;
          for (const i of own2) {
            const s = site(keys[i]), q = a.topology.nearest(s.x, s.y, 1, (x) => shore.has(x) && find2(at2.get(x)) !== find2(i))[0], d = q == null ? Infinity : distance2(keys[i], q);
            if (q != null && (!best || d < best[0])) best = [d, i, at2.get(q)];
          }
          if (best) {
            lane(best[1], best[2]);
            root[find2(best[1])] = find2(best[2]);
          }
        }
      }
      for (const i of afloat) if (!water[i]) {
        land2[i].push({ to: n2 + i, cost: BOARD });
        wet[i].push({ to: -1 - i, cost: ports[i] ? LAND.port : LAND.beach });
      }
    }
    function run2(from, o, stop2) {
      const n2 = keys.length, mode = o.mode ?? "any", ok = (i) => !o.pass || i === stop2 || o.pass(keys[i]);
      return spread$1(2 * n2, from.map((i) => [water[i] ? n2 + i : i, 0]), (v, go) => {
        if (v < n2) {
          for (const e of land2[v]) if (e.to < n2 ? mode !== "sea" && ok(e.to) : mode !== "land" && ok(e.to - n2)) go(e.to, e.cost);
        } else for (const e of wet[v - n2]) {
          const j = e.to < 0 ? -1 - e.to : e.to;
          if (e.to >= 0 ? !water[j] || ok(j) : ok(j)) go(e.to < 0 ? j : n2 + j, e.cost);
        }
      }, stop2 >= 0 && water[stop2] ? n2 + stop2 : stop2);
    }
    function route2(from, to, o = {}) {
      build();
      const i = at2.get(from), j = at2.get(to), n2 = keys.length;
      if (i == null || j == null) return null;
      const { d, prev } = run2([i], o, j), end = water[j] ? n2 + j : j;
      if (!Number.isFinite(d[end])) return null;
      const steps2 = [];
      const via = (v) => {
        const p = prev[v], e = p < 0 ? void 0 : (p < n2 ? land2[p] : wet[p - n2]).find((x) => p < n2 ? x.to === v : x.to === (v < n2 ? -1 - v : v - n2));
        return e?.via ? { via: e.via } : {};
      };
      for (let v = end; v >= 0; v = prev[v]) {
        const p = prev[v], port = p >= 0 && p % n2 === v % n2;
        if (port && p < n2) continue;
        steps2.unshift({ key: keys[v % n2], sea: v >= n2 || port, days: d[v], ...via(port ? p : v) });
        if (port) v = p;
      }
      const length = steps2.reduce((m, s, k) => m + (k ? distance2(steps2[k - 1].key, s.key) : 0), 0);
      return { steps: steps2, days: d[end], length, km: a.doc.scale == null ? null : length * a.doc.scale };
    }
    function reach2(from, o = {}) {
      build();
      const n2 = keys.length, { d } = run2([...from].flatMap((k) => at2.get(k) ?? []), o, -1), out = /* @__PURE__ */ new Map();
      keys.forEach((k, i) => {
        const v = water[i] ? d[n2 + i] : d[i];
        if (v <= (o.days ?? Infinity) && v < Infinity) out.set(k, v);
      });
      return out;
    }
    function components2(list2, o = {}) {
      build();
      const left = new Set([...list2].filter((k) => at2.has(k))), out = [];
      for (const k of left) {
        const part2 = [k];
        left.delete(k);
        for (let i = 0; i < part2.length; i++) {
          const w = water[at2.get(part2[i])];
          const near2 = o.links === false ? a.borders(part2[i]).keys() : (w ? wet : land2)[at2.get(part2[i])].flatMap((e) => e.to >= 0 && e.to < keys.length ? [keys[e.to]] : []);
          for (const q of near2) if (left.has(q) && water[at2.get(q)] === w) {
            left.delete(q);
            part2.push(q);
          }
        }
        out.push([part2.reduce((m, q) => m + site(q).geo.area, 0), part2]);
      }
      return out.sort((p, q) => q[0] - p[0]).map((p) => p[1]);
    }
    function territory2(id2, by = "owner") {
      const who = by === "owner" ? a.owner : a.controller, list2 = (by === "owner" ? a.members("owner", id2) : a.keys().filter((k) => who(k) === id2)).filter((k) => a.kind(k) === "land");
      const parts2 = components2(list2), capital2 = a.capital(id2), first = Math.max(0, parts2.findIndex((p) => capital2 != null && p.includes(capital2)));
      if (!parts2.length) return [];
      const own2 = new Set(list2), home = reach2([parts2[first][0]], { pass: (k) => own2.has(k) || a.kind(k) !== "land" });
      return [parts2[first], ...parts2.filter((_, i) => i !== first)].map((p, i) => {
        const around = /* @__PURE__ */ new Set();
        let open2 = false;
        for (const k of p) {
          if (a.coast(k)?.value) open2 = true;
          for (const q of a.borders(k).keys()) if (a.kind(q) === "land" && !own2.has(q)) around.add(who(q));
        }
        return { keys: p, area: p.reduce((n2, k) => n2 + site(k).geo.area, 0), kind: !i ? "main" : around.size ? "exclave" : "island", within: !open2 && around.size === 1 ? [...around][0] || null : null, linked: home.has(p[0]) };
      });
    }
    function neighbours2(id2, by = "owner") {
      const who = by === "owner" ? a.owner : a.controller, out = /* @__PURE__ */ new Map();
      for (const k of by === "owner" ? a.members("owner", id2) : a.keys().filter((x) => who(x) === id2)) for (const [q, n2] of a.borders(k)) {
        const w = who(q);
        if (w && w !== id2) out.set(w, (out.get(w) ?? 0) + n2);
      }
      return out;
    }
    let accessed = -1, near = /* @__PURE__ */ new Map();
    function access(k) {
      const known2 = a.value(k, "access");
      if (known2) return known2;
      const v = a.version("shapes", "links", "records", "owner", "units", "capitals", "admin", "parent");
      if (v !== accessed) {
        accessed = v;
        near = /* @__PURE__ */ new Map();
      }
      const id2 = a.owner(k), seat2 = id2 ? a.capital(id2) : null;
      if (!seat2 || a.kind(k) !== "land") return null;
      let from = near.get(id2);
      if (!from) near.set(id2, from = reach2([seat2]));
      const days2 = from.get(k), local = a.place(k).units.map((u) => u.capital).filter((c) => !!c && c !== seat2);
      const hops = local.length ? Math.min(...local.map((c) => {
        let m = near.get("@" + c);
        if (!m) near.set("@" + c, m = reach2([c]));
        return m.get(k) ?? Infinity;
      })) : Infinity;
      const felt = Math.min(days2 ?? Infinity, (days2 ?? 120) / 2 + hops);
      return { value: 100 / (1 + felt / 40), origin: "derived" };
    }
    return {
      distance: distance2,
      route: route2,
      reach: reach2,
      components: components2,
      territory: territory2,
      neighbours: neighbours2,
      access,
      /** 땅으로 · 바다로 바로 이어진 곳 */
      links(k) {
        build();
        const i = at2.get(k), n2 = keys.length;
        if (i == null) return { land: [], sea: [] };
        const sea = /* @__PURE__ */ new Set();
        for (const e of land2[i]) if (e.to >= n2 && e.to - n2 !== i) sea.add(keys[e.to - n2]);
        for (const e of wet[i]) if (e.to >= 0) sea.add(keys[e.to]);
        return { land: [...new Set(land2[i].flatMap((e) => e.to < n2 ? [keys[e.to]] : []))], sea: [...sea] };
      }
    };
  }
  function stats(a, list2, access) {
    const rows2 = [...list2].map((x) => typeof x === "string" ? [x, 1] : x).filter(([k, w]) => a.has(k) && w > 0);
    const size2 = (k) => a.topology.site(k).geo.area;
    const sum2 = (f2) => {
      let value = 0, known2 = 0, partial = false;
      for (const [k, w] of rows2) {
        const v = f2 === "surface" ? a.area(k) : a.value(k, f2);
        if (!v) continue;
        value += v.value * w;
        known2++;
        if (v.origin === "record" && a.record(k).partial?.includes(f2)) partial = true;
      }
      return known2 ? { value, known: known2, missing: rows2.length - known2, partial } : null;
    };
    const mean = (read2, by) => {
      const got = rows2.flatMap(([k, w]) => {
        const v = read2(k);
        return v == null ? [] : [[k, w, v]];
      });
      if (!got.length) return null;
      const people = by === "population" && got.every(([k]) => a.value(k, "population")) && got.some(([k]) => a.value(k, "population").value > 0);
      const weight2 = (k) => people ? a.value(k, "population")?.value ?? 0 : size2(k);
      const all = got.reduce((n2, [k, w]) => n2 + weight2(k) * w, 0), whole = rows2.reduce((n2, [k, w]) => n2 + weight2(k) * w, 0);
      return { value: all > 0 ? got.reduce((n2, [k, w, v]) => n2 + v * weight2(k) * w, 0) / all : got.reduce((n2, g2) => n2 + g2[2], 0) / got.length, coverage: whole > 0 ? all / whole : 1 };
    };
    const population2 = sum2("population"), area = sum2("surface"), resources = {}, terrain = {};
    let coast = 0, made = 0;
    const mix2 = { agri: 0, manuf: 0, service: 0 };
    for (const [k, w] of rows2) {
      for (const [r, n2] of Object.entries(a.value(k, "resources")?.value ?? {})) resources[r] = (resources[r] ?? 0) + n2 * w;
      const t = a.value(k, "terrain")?.value;
      if (t) terrain[t] = (terrain[t] ?? 0) + size2(k) * w;
      if (a.coast(k)?.value && a.kind(k) === "land") coast++;
      const v = a.value(k, "industry")?.value;
      if (v) {
        const m = (a.value(k, "output")?.value ?? a.value(k, "population")?.value ?? size2(k)) * w;
        made += m;
        for (const i of ["agri", "manuf", "service"]) mix2[i] += v[i] * m;
      }
    }
    return {
      count: rows2.length,
      size: rows2.reduce((n2, [k, w]) => n2 + size2(k) * w, 0),
      area,
      population: population2,
      output: sum2("output"),
      density: population2 && area && !population2.missing && !area.missing && area.value > 0 ? population2.value / area.value : null,
      urban: mean((k) => a.value(k, "urban")?.value, "population"),
      infra: mean((k) => a.value(k, "infra")?.value, "area"),
      access: mean((k) => access ? access(k)?.value : a.value(k, "access")?.value, "population"),
      elevation: mean((k) => a.value(k, "elevation")?.value, "area"),
      industry: made > 0 ? { agri: mix2.agri / made, manuf: mix2.manuf / made, service: mix2.service / made } : null,
      resources,
      coast,
      terrain
    };
  }
  const zoneShares = (a, layer, zone) => a.members(`zone/${layer}`, zone).map((k) => [k, a.zones(k, layer).find((s) => s[0] === zone)?.[1] ?? 0]);
  function statsBy(a, facet) {
    const rows2 = /* @__PURE__ */ new Map(), add = (g2, k, w) => {
      if (w <= 1e-12) return;
      const r = rows2.get(g2);
      if (r) r.push([k, w]);
      else rows2.set(g2, [[k, w]]);
    };
    for (const k of a.keys()) {
      if (!facet.startsWith("zone/")) {
        add(a.facet(facet, k), k, 1);
        continue;
      }
      const s = a.zones(k, facet.slice(5));
      for (const [z2, w] of s) add(z2, k, w);
      add("", k, 1 - s.reduce((n2, x) => n2 + x[1], 0));
    }
    return new Map([...rows2].map(([g2, r]) => [g2, stats(a, r)]));
  }
  const weightOf = (a, k, by) => by === "area" ? a.topology.site(k)?.geo.area ?? 0 : a.value(k, "population")?.value;
  function crosswalk(a, from, to, by = "population") {
    const parts2 = (f2, k) => f2.startsWith("zone/") ? a.zones(k, f2.slice(5)) : a.facet(f2, k) ? [[a.facet(f2, k), 1]] : [];
    const raw = /* @__PURE__ */ new Map(), total2 = /* @__PURE__ */ new Map(), missing2 = [];
    for (const k of a.keys()) {
      const p = parts2(from, k);
      if (!p.length) continue;
      const n2 = weightOf(a, k, by);
      if (n2 == null) {
        missing2.push(k);
        continue;
      }
      for (const [x, w] of p) {
        total2.set(x, (total2.get(x) ?? 0) + n2 * w);
        const row2 = raw.get(x) ?? /* @__PURE__ */ new Map();
        raw.set(x, row2);
        for (const [y, v] of parts2(to, k)) row2.set(y, (row2.get(y) ?? 0) + n2 * w * v);
      }
    }
    for (const [x, row2] of raw) for (const [y, n2] of row2) row2.set(y, total2.get(x) > 0 ? n2 / total2.get(x) : 0);
    return { rows: raw, missing: missing2 };
  }
  function transferValues(walk, values2) {
    const to = {};
    let rest = 0;
    for (const [x, n2] of Object.entries(values2)) {
      let used = 0;
      for (const [y, w] of walk.get(x) ?? []) {
        to[y] = (to[y] ?? 0) + n2 * w;
        used += n2 * w;
      }
      rest += n2 - used;
    }
    return { to, rest };
  }
  const lab = (hex2) => {
    const [r, g2, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex2.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    const f2 = (t) => t > 8856e-6 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    const x = f2((0.4124 * r + 0.3576 * g2 + 0.1805 * b) / 0.9505), y = f2(0.2126 * r + 0.7152 * g2 + 0.0722 * b), z2 = f2((0.0193 * r + 0.1192 * g2 + 0.9505 * b) / 1.089);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z2)];
  };
  function colorGap(a, b) {
    const p = lab(a), q = lab(b);
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  }
  const hsl = (h, s, l) => "#" + [0, 8, 4].map((n2) => {
    const k = (n2 + h / 30) % 12, c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  }).join("");
  const pool = [0.5, 0.36, 0.66].flatMap((l) => [0.62, 0.34].flatMap((s) => Array.from({ length: 24 }, (_, i) => hsl(i * 15, s, l))));
  function pickColor(used) {
    const list2 = [...new Set(used)].filter((c) => /^#[\da-f]{6}$/i.test(c)).map(lab);
    let best = pool[0], top2 = -1;
    for (const c of pool) {
      const p = lab(c), d = list2.reduce((m, q) => Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])), Infinity);
      if (d > top2 + 1e-9) {
        top2 = d;
        best = c;
      }
    }
    return best;
  }
  const minerals = ["coal", "oil", "gas", "iron", "metals", "rare"];
  const limit = (n2) => Math.min(1, Math.max(0, n2));
  function terrainImpact(r, c) {
    const t = r.terrain, river = !!r.rivers?.length, coast = !!r.coast;
    const rugged = t === "mountain" || (r.elevation ?? 0) > 2e3, dry = t === "desert";
    const barrier2 = rugged ? 0.75 : dry || t === "ice" ? 0.6 : t === "forest" || t === "wetland" || t === "hills" ? 0.35 : 0;
    const works = limit(
      (r.infra ?? 40) / 100 * 0.4 + c.capacity * 0.25 + c.tech("railways") * 0.2 + (c.policy === "transport" ? 0.25 : 0)
    );
    const logistics = 1 + barrier2 * (1 - works) - 0.09 * Number(river) - 0.08 * Number(coast);
    const risk2 = limit(
      (0.01 + (river ? 0.11 : 0) + (coast ? 0.05 : 0) + (dry || t === "wetland" ? 0.08 : 0)) * (1 - 0.5 * works) * (c.policy === "resilience" ? 0.45 : 1)
    );
    const admin = limit((r.access ?? 65) / 200 + c.capacity * 0.45 + works * 0.22 - 0.2 * (logistics - 1));
    const tension = limit(
      (1 - admin) * 0.45 + 0.12 * Math.min(3, c.history) + 0.2 * c.graft - (c.policy === "share" ? 0.15 : 0)
    );
    const production2 = (1 + (t === "farmland" || t === "plains" ? 0.07 : 0) + (river ? 0.06 : 0) - (dry ? 0.2 : 0)) / logistics;
    return { logistics, risk: risk2, admin, tension, production: production2 };
  }
  function priceIndex(g2, c) {
    const steam = c.tech("steam-engine"), electric = c.tech("electricity");
    if (g2 === "coal") return (0.35 + 0.65 * Math.max(steam, Number(c.year >= 1800))) * (1 - 0.45 * electric);
    if (g2 === "rare") return 0.1 + 0.9 * electric;
    if (g2 === "oil" || g2 === "gas") return (c.year < 1860 ? 0.12 : 1) * (1 - 0.3 * c.tech("nuclear-fission"));
    return 0.65 + 0.35 * Math.max(steam, electric);
  }
  function deposit(key2, good2, actual, known2 = 0, report = known2) {
    if (!minerals.includes(good2) || ![actual, known2, report].every((n2) => Number.isFinite(n2) && n2 >= 0 && n2 <= 1e12) || known2 > actual)
      throw Error("quantity");
    return { key: key2, good: good2, actual, known: known2, report, stage: "idle", progress: 0, license: "", raw: 0, refined: 0, processed: 0 };
  }
  function importDeposits(text2, has) {
    const [header, ...lines2] = text2.trim().split(/\r?\n/);
    if (header !== "province,good,actual,known,reported" || !lines2.length || lines2.length > 5e4) throw Error("csv");
    const seen2 = /* @__PURE__ */ new Set();
    return lines2.map((line2, i) => {
      const fields2 = line2.split(",").map((s) => s.trim()), [k, g2, a, b, r] = fields2;
      const id2 = k + "\0" + g2;
      if (fields2.length !== 5 || fields2.some((s) => !s) || !has(k) || seen2.has(id2)) throw Error(String(i + 2));
      seen2.add(id2);
      return deposit(k, g2, Number(a), Number(b), Number(r));
    });
  }
  function extract(d, c, land2, disaster) {
    d.raw = d.refined = d.processed = 0;
    if (!d.actual || disaster || d.stage === "idle") return;
    if (d.stage === "survey") {
      d.known = Math.min(d.actual, d.known + d.actual * (0.08 + 0.18 * land2.admin));
      d.report = d.known * (1 + 0.35 * c.graft);
      if (d.known === d.actual) d.stage = "idle";
      return;
    }
    if (d.stage === "build") {
      d.progress = limit(d.progress + 0.12 + 0.12 * land2.admin);
      if (d.progress === 1) d.stage = "mine";
      return;
    }
    if (d.stage !== "mine") return;
    d.raw = Math.min(d.known, d.actual, (0.6 + c.capacity) * land2.production * priceIndex(d.good, c));
    d.actual -= d.raw;
    d.known -= d.raw;
    d.report = d.known * (1 + 0.35 * c.graft);
    d.refined = d.raw * (0.55 + 0.25 * c.tech("electricity"));
    d.processed = d.refined * (0.4 + 0.4 * c.capacity);
    if (!d.known) d.stage = "idle";
  }
  const index$2 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    CLIMATES,
    COVERS,
    ENTRY_KINDS,
    FIELDS,
    FIELD_IDS,
    LAYER_KINDS,
    LINK_KINDS,
    MODES,
    SOILS,
    SOURCES,
    STATUSES,
    TERRAINS,
    VERSION,
    WATERS,
    colorGap,
    createAtlas,
    createNetwork,
    crosswalk,
    deposit,
    extract,
    importDeposits,
    minerals,
    pickColor,
    priceIndex,
    prorate,
    readField,
    rings,
    stats,
    statsBy,
    terrainImpact,
    transferValues,
    zoneShares
  }, Symbol.toStringTag, { value: "Module" }));
  const metrics = {
    admin: 8,
    central: 10,
    transport: 10,
    comms: 6,
    literacy: 20,
    schooling: 15,
    urban: 20,
    mobility: 15,
    industry: 12,
    commerce: 8,
    capital: 10,
    media: 5,
    automation: 8,
    surveillance: 5,
    information: 6,
    labor: 5,
    inequality: 15,
    legitimacy: 2,
    unrest: 0.5
  };
  const metricIds = Object.keys(metrics);
  const policyIds = ["research", "education", "transport", "administration", "industry", "welfare", "control"];
  const steps = ["day", "week", "month", "season", "year"];
  const concepts = ["party", "member", "assembly", "election", "media", "leader"];
  const selections = ["hereditary", "acclamation", "appointment", "lot", "property", "estates", "universal", "shares", "algorithm"];
  const systems = ["presidential", "semi", "parliamentary", "monarchy", "collective"];
  const slots$1 = ["status", "property", "labor", "tax", "money", "education", "medicine", "welfare", "faith", "bureau", "army", "press", "law", "finance", "franchise", "other"];
  const origins = ["agri", "resources", "manuf", "tech", "services"];
  const techFields = ["agriculture", "industry", "energy", "transport", "construction", "medicine", "education", "administration", "finance", "communication", "military", "seaair", "space", "computing", "environment", "future"];
  const techSectors = ["agri", "manuf", "services", "state"];
  const terrainKeys = ["road", "rail", "tunnel", "cold", "air", "information", "water", "energy"];
  const societyKeys = ["life", "births", "jobs", "voice", "pollution"];
  const sections = ["eras", "calendars", "governments", "bodies", "actors", "institutions", "classes", "groups", "economies", "goods", "methods", "powers", "techs", "paths", "features", "units", "starts"];
  const FORMAT = "hemicycle-era@1";
  const talentPolicies = ["none", "keep", "invite"];
  const labIds = ["univ", "inst", "firm"];
  const num$1 = (k, min, max, def) => ({ k, t: "num", min, max, def });
  const pick = (k, of, must = false) => ({ k, t: "pick", of, must });
  const ref = (k, to, must = false) => ({ k, t: "ref", to, must });
  const refs = (k, to) => ({ k, t: "refs", to });
  const f = (k, t, must = false) => ({ k, t, must });
  const start = [ref("era", "eras"), ref("government", "governments"), refs("institutions", "institutions"), refs("techs", "techs"), f("metrics", "metrics"), { k: "power", t: "map", to: "powers", max: 1e3 }];
  const common = [f("name", "names"), f("text", "names"), f("requires", "cond"), f("content", "content"), f("replace", "bool")];
  const countryFields = start;
  const fields = {
    calendars: [f("config", "config"), f("before", "names"), f("after", "names"), f("reigns", "reigns")],
    eras: [ref("calendar", "calendars"), pick("step", steps), f("fit", "terms"), f("terms", "terminology"), f("labels", "labels"), refs("deny", "features")],
    actors: [f("base", "terms"), num$1("cohesion", 0, 100, 50)],
    bodies: [ref("actor", "actors"), f("member", "names"), pick("selection", selections, true), num$1("term", 0, 100, 4), num$1("seats", 0, 5e3, 0), pick("lawmaking", ["binding", "consent", "advisory"])],
    governments: [pick("system", systems), ref("body", "bodies"), pick("head", selections), refs("institutions", "institutions"), f("effects", "effects"), f("fit", "terms")],
    institutions: [pick("slot", slots$1, true), f("effects", "effects"), f("fit", "terms"), num$1("cost", -5, 15, 0), num$1("months", 1, 240, 24)],
    economies: [f("fit", "terms"), num$1("growth", -5, 8, 0), f("sectors", "metrics")],
    goods: [pick("source", origins), num$1("final", 0, 1e3, 1), num$1("elasticity", 0, 4, 0.5), num$1("bulk", 0, 4, 1), num$1("tradable", 0, 1, 0.9), num$1("loss", 0, 1, 2e-3), num$1("specific", 0, 1, 0.5), f("storable", "bool"), f("strategic", "bool"), f("essential", "bool")],
    methods: [ref("good", "goods", true), { k: "inputs", t: "map", to: "goods", max: 0.95 }, num$1("labor", 0, 50, 1), num$1("output", 1e-3, 50, 1), ref("power", "powers")],
    powers: [f("fit", "terms"), f("fictional", "bool")],
    classes: [f("share", "terms"), refs("likes", "institutions"), refs("dislikes", "institutions")],
    groups: [f("influence", "terms"), f("stance", "terms"), refs("likes", "institutions"), refs("dislikes", "institutions")],
    techs: [
      ref("era", "eras"),
      pick("field", techFields),
      pick("kind", ["historical", "projected", "fictional"]),
      pick("nature", ["basic", "applied"]),
      num$1("cost", 0.1, 500, 10),
      num$1("risk", 0, 1, 0.3),
      f("speed", "terms"),
      f("effects", "effects"),
      f("impacts", "impacts"),
      f("society", "effects"),
      f("terrain", "effects"),
      ref("power", "powers"),
      pick("sector", techSectors),
      num$1("diffusion", 0.1, 5, 1),
      f("adopt", "terms"),
      refs("carriers", "techs"),
      refs("replaces", "techs"),
      f("standards", "standards"),
      f("rivalries", "rivalries"),
      refs("assumed", "techs"),
      f("sources", "sources")
    ],
    paths: [pick("kind", ["historical", "fictional"], true), f("score", "terms", true), f("effects", "effects"), f("rivalries", "rivalries"), f("terms", "terminology")],
    features: [],
    units: [pick("branch", ["land", "sea", "air"], true), num$1("men", 0, 10, 1), num$1("gear", 0, 50, 1), num$1("attack", 0, 100, 1), num$1("defense", 0, 100, 1), num$1("speed", 0, 50, 1), num$1("supply", 0, 50, 1), { k: "fuel", t: "map", to: "goods", max: 100 }, ref("arms", "goods"), num$1("range", 0, 50, 0), f("fictional", "bool")],
    starts: [f("date", "date"), f("auto", "bool"), f("alternate", "bool"), ...start, ref("actor", "actors"), f("countries", "countries")]
  };
  const sourceSections = { power: "powers", tech: "techs", institution: "institutions", government: "governments", path: "paths", group: "groups" };
  const conditionSections = { tech: "techs", institution: "institutions", government: "governments", era: "eras", economy: "economies", path: "paths", power: "powers", group: "groups" };
  const conceptIds = concepts;
  const sectorIds = ["agri", "manuf", "services", "information"];
  const mapKeys = (k) => k === "sectors" ? sectorIds : k === "terrain" ? terrainKeys : k === "society" ? societyKeys : metricIds;
  const unmeasured = (row2) => row2.kind === "fictional" || row2.kind === "projected" || row2.fictional === true;
  const ID = /^[a-z0-9][a-z0-9_.-]{0,63}$/i;
  const validId = (id2) => typeof id2 === "string" && ID.test(id2) && !(id2 in Object.prototype);
  const isRow$1 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const finite = (v) => typeof v === "number" && Number.isFinite(v);
  const own = (o, k) => Object.hasOwn(o, k);
  const LIMIT = { entries: 500, terms: 40, depth: 8, names: 400 };
  function names(v, path2, no) {
    const ok = (s) => typeof s === "string" && s.length <= LIMIT.names;
    if (ok(v) || isRow$1(v) && Object.keys(v).length <= 30 && Object.values(v).every(ok)) return;
    no(path2, "text");
  }
  function condition(v, path2, has, no, depth2 = 0) {
    if (!isRow$1(v) || depth2 > LIMIT.depth) return no(path2, "condition");
    const key2 = ["all", "any", "not", "metric", ...Object.keys(conditionSections)].find((k) => own(v, k));
    if (!key2) return no(path2, "condition");
    const extra = Object.keys(v).find((k) => k !== key2 && !(["metric", "power", "group"].includes(key2) && (k === "gte" || k === "lte")));
    if (extra) no(`${path2}.${extra}`, "unknownField", { field: extra });
    if (key2 === "all" || key2 === "any") {
      const list2 = v[key2];
      if (!Array.isArray(list2) || !list2.length) return no(path2, "condition");
      return list2.forEach((c, i) => condition(c, `${path2}.${key2}.${i}`, has, no, depth2 + 1));
    }
    if (key2 === "not") return condition(v.not, `${path2}.not`, has, no, depth2 + 1);
    if (key2 === "metric") {
      if (!metricIds.includes(v.metric)) no(path2, "metric", { id: String(v.metric) });
    } else if (!has(conditionSections[key2], v[key2])) no(path2, "missing", { section: conditionSections[key2], id: String(v[key2]) });
    if (["metric", "power", "group"].includes(key2)) {
      if (!finite(v.gte) && !finite(v.lte)) no(path2, "compare");
      for (const k of ["gte", "lte"]) if (v[k] !== void 0 && !finite(v[k])) no(`${path2}.${k}`, "number", { min: 0, max: 100 });
    }
  }
  function terms$2(v, path2, has, no, refs2, fictional) {
    if (!Array.isArray(v) || v.length > LIMIT.terms) return no(path2, "terms");
    v.forEach((t, i) => {
      const at2 = `${path2}.${i}`;
      if (!isRow$1(t) || !Array.isArray(t.on) || t.on.length > 4 || !finite(t.w) || Math.abs(t.w) > 20) return no(at2, "term");
      for (const s of t.on) {
        const [kind, ...rest] = String(s).replace(/[+-]$/, "").split(".");
        const id2 = rest.join(".");
        if (kind === "metric" ? !metricIds.includes(id2) : kind === "policy" ? !policyIds.includes(id2) : !own(sourceSections, kind)) no(at2, "source", { id: String(s) });
        else if (own(sourceSections, kind) && !has(sourceSections[kind], id2)) no(at2, "missing", { section: sourceSections[kind], id: id2 });
      }
      if (t.basis !== void 0 && t.basis !== "evidence" && t.basis !== "design") no(at2, "basis");
      if (t.basis === "evidence" && fictional) no(at2, "fictionalEvidence");
      else if (t.basis === "evidence" && !refs2.has(String(t.ref))) no(at2, "reference", { id: String(t.ref ?? "") });
    });
  }
  function range(v, path2, min, max, no) {
    if (!finite(v) || v < min || v > max) no(path2, "number", { min, max });
  }
  function field(row2, f2, path2, has, no, refs2) {
    const v = row2[f2.k], at2 = `${path2}.${f2.k}`;
    if (v === void 0 || v === null) return f2.must ? no(at2, "required", { field: f2.k }) : void 0;
    const ref2 = (section, id2, where = at2) => {
      if (!validId(id2) || !has(section, id2)) no(where, "missing", { section, id: String(id2) });
    };
    switch (f2.t) {
      case "names":
        return names(v, at2, no);
      case "bool":
        return typeof v === "boolean" ? void 0 : no(at2, "bool");
      case "num":
        return range(v, at2, f2.min, f2.max, no);
      case "pick":
        return f2.of.includes(v) ? void 0 : no(at2, "choice", { value: String(v), of: f2.of.join(", ") });
      case "content":
        return validId(v) ? void 0 : no(at2, "id", { id: String(v) });
      case "ref":
        return ref2(f2.to, v);
      case "refs":
        if (!Array.isArray(v) || v.length > LIMIT.entries) return no(at2, "list");
        return v.forEach((id2, i) => ref2(f2.to, id2, `${at2}.${i}`));
      case "map":
        if (!isRow$1(v)) return no(at2, "map");
        return Object.entries(v).forEach(([id2, n2]) => {
          ref2(f2.to, id2, `${at2}.${id2}`);
          range(n2, `${at2}.${id2}`, 0, f2.max ?? 1, no);
        });
      case "cond":
        return condition(v, at2, has, no);
      case "terms":
        return terms$2(v, at2, has, no, refs2, unmeasured(row2));
      case "effects":
      case "metrics":
        if (!isRow$1(v)) return no(at2, "map");
        return Object.entries(v).forEach(([k, n2]) => {
          if (!mapKeys(f2.k).includes(k)) no(`${at2}.${k}`, "metric", { id: k });
          else range(n2, `${at2}.${k}`, f2.t === "effects" ? -3 : 0, f2.t === "effects" ? 3 : 100, no);
        });
      case "terminology":
        if (!isRow$1(v)) return no(at2, "map");
        return Object.entries(v).forEach(([k, n2]) => conceptIds.includes(k) ? names(n2, `${at2}.${k}`, no) : no(`${at2}.${k}`, "unknownField", { field: k }));
      case "labels":
        if (!isRow$1(v) || Object.keys(v).length > 1e3) return no(at2, "map");
        return Object.entries(v).forEach(([k, n2]) => names(n2, `${at2}.${k}`, no));
      case "config": {
        const months = isRow$1(v) ? v.months : null;
        if (!Array.isArray(months) || !months.length || months.length > 99 || months.some((m) => !isRow$1(m) || !finite(m.days) || m.days < 1 || m.days > 99)) return no(at2, "calendar");
        return;
      }
      case "reigns":
        if (!Array.isArray(v) || v.length > 200) return no(at2, "list");
        return v.forEach((r, i) => {
          if (!isRow$1(r) || !Number.isInteger(r.from)) no(`${at2}.${i}`, "reign");
          else names(r.name, `${at2}.${i}.name`, no);
        });
      case "rivalries":
        if (!Array.isArray(v) || v.length > 20) return no(at2, "list");
        return v.forEach((r, i) => {
          if (!isRow$1(r) || !validId(r.id) || r.a === r.b) return no(`${at2}.${i}`, "rivalry");
          ref2("groups", r.a, `${at2}.${i}.a`);
          ref2("groups", r.b, `${at2}.${i}.b`);
          if (r.driver !== void 0) terms$2(r.driver, `${at2}.${i}.driver`, has, no, refs2, unmeasured(row2));
        });
      case "impacts":
        if (!Array.isArray(v) || v.length > 20) return no(at2, "list");
        return v.forEach((r, i) => {
          if (!isRow$1(r) || !metricIds.includes(r.metric)) return no(`${at2}.${i}`, "metric", { id: String(isRow$1(r) ? r.metric : "") });
          terms$2(r.terms, `${at2}.${i}.terms`, has, no, refs2, unmeasured(row2));
        });
      case "standards":
        if (!Array.isArray(v) || v.length > 8 || new Set(v.map((r) => isRow$1(r) ? r.id : "")).size < v.length) return no(at2, "list");
        return v.forEach((r, i) => {
          if (!isRow$1(r) || !validId(r.id)) no(`${at2}.${i}`, "id", { id: String(isRow$1(r) ? r.id : "") });
          else if (r.name !== void 0) names(r.name, `${at2}.${i}.name`, no);
        });
      case "sources":
        if (!Array.isArray(v) || v.length > 20) return no(at2, "list");
        if (v.length && unmeasured(row2)) return no(at2, "fictionalEvidence");
        return v.forEach((id2, i) => {
          if (!refs2.has(String(id2))) no(`${at2}.${i}`, "reference", { id: String(id2) });
        });
      case "date":
        return isRow$1(v) && Number.isInteger(v.year) && Math.abs(v.year) <= 99999 ? void 0 : no(at2, "date");
      case "countries":
        if (!isRow$1(v) || Object.keys(v).length > LIMIT.entries) return no(at2, "map");
        return Object.entries(v).forEach(([k, c]) => isRow$1(c) ? countryFields.forEach((x) => field(c, x, `${at2}.${k}`, has, no, refs2)) : no(`${at2}.${k}`, "map"));
    }
  }
  const needed = (c, out = []) => {
    if ("all" in c) c.all.forEach((x) => needed(x, out));
    else if ("any" in c) c.any.forEach((x) => needed(x, out));
    else if ("tech" in c) out.push("techs:" + c.tech);
    else if ("institution" in c) out.push("institutions:" + c.institution);
    return out;
  };
  function unreachable(content2) {
    const nodes2 = /* @__PURE__ */ new Map();
    for (const s of ["techs", "institutions"]) for (const e of content2[s].values()) nodes2.set(`${s}:${e.id}`, e.requires);
    const open2 = /* @__PURE__ */ new Set();
    const met = (c) => {
      if (!c) return true;
      if ("all" in c) return c.all.every(met);
      if ("any" in c) return c.any.some(met);
      if ("tech" in c) return open2.has("techs:" + c.tech);
      if ("institution" in c) return open2.has("institutions:" + c.institution);
      return true;
    };
    for (let size2 = -1; size2 !== open2.size; ) {
      size2 = open2.size;
      for (const [id2, c] of nodes2) if (!open2.has(id2) && met(c)) open2.add(id2);
    }
    const stuck = [...nodes2.keys()].filter((n2) => !open2.has(n2));
    return stuck.map((node) => {
      const path2 = [];
      for (let n2 = node; n2 && !path2.includes(n2); n2 = needed(nodes2.get(n2)).find((x) => !open2.has(x) && nodes2.has(x))) path2.push(n2);
      const next = needed(nodes2.get(path2.at(-1))).find((x) => path2.includes(x));
      const loop = next ? path2.slice(path2.indexOf(next)) : [];
      return { node, loop, member: loop.includes(node) };
    });
  }
  const emptyContent = () => ({ ...Object.fromEntries(sections.map((s) => [s, /* @__PURE__ */ new Map()])), references: /* @__PURE__ */ new Map(), origin: /* @__PURE__ */ new Map() });
  function mergePacks(sources2, available = () => false) {
    const content2 = emptyContent(), issues = [], locked = [];
    const where = /* @__PURE__ */ new Map();
    const add = (path2, code2, values2, level2 = "error") => {
      issues.push({ path: path2, code: code2, level: level2, ...values2 ? { values: values2 } : {} });
    };
    for (const { id: origin, pack: pack2 } of sources2) {
      if (!isRow$1(pack2)) {
        add(origin, "pack");
        continue;
      }
      if (pack2.format !== void 0 && pack2.format !== FORMAT) {
        add(origin, "format", { format: String(pack2.format) });
        continue;
      }
      for (const k of Object.keys(pack2)) if (!["format", "id", "base", "references", ...sections].includes(k)) add(`${origin}.${k}`, "unknownField", { field: k }, "warning");
      for (const r of Array.isArray(pack2.references) ? pack2.references : []) if (isRow$1(r) && validId(r.id) && typeof r.entry === "string" && (typeof r.doi === "string" || typeof r.url === "string")) content2.references.set(r.id, r);
      else add(`${origin}.references`, "referenceShape");
      for (const s of sections) {
        const list2 = pack2[s];
        if (list2 === void 0) continue;
        if (!Array.isArray(list2) || list2.length > LIMIT.entries) {
          add(`${origin}.${s}`, "list");
          continue;
        }
        list2.forEach((e, i) => {
          const at2 = `${origin}.${s}.${i}`;
          if (!isRow$1(e) || !validId(e.id)) return add(at2, "id", { id: String(isRow$1(e) ? e.id : "") });
          const key2 = `${s}:${e.id}`;
          if (content2[s].has(e.id) && e.replace !== true) return add(at2, "duplicate", { id: e.id, origin: content2.origin.get(key2) ?? "" });
          if (typeof e.content === "string" && !available(e.content)) return void locked.push({ section: s, id: e.id, content: e.content, name: e.name });
          content2[s].set(e.id, e);
          content2.origin.set(key2, origin);
          where.set(key2, at2);
        });
      }
    }
    const refs2 = new Set(content2.references.keys()), reported2 = /* @__PURE__ */ new Set();
    const gone = new Set(locked.map((l) => `${l.section}:${l.id}`));
    const has = (s, id2) => content2[s].has(id2);
    for (let again = true; again; ) {
      again = false;
      for (const s of sections) for (const e of [...content2[s].values()]) {
        const key2 = `${s}:${e.id}`, path2 = where.get(key2);
        const found2 = [];
        const no = (p, code2, values2, level2 = "error") => {
          found2.push({ path: p, code: code2, level: level2, ...values2 ? { values: values2 } : {} });
        };
        for (const f2 of [...common, ...fields[s]]) field(e, f2, path2, has, no, refs2);
        const known2 = /* @__PURE__ */ new Set(["id", ...[...common, ...fields[s]].map((f2) => f2.k)]);
        for (const k of Object.keys(e)) if (!known2.has(k)) no(`${path2}.${k}`, "unknownField", { field: k }, "warning");
        const held2 = found2.some((x) => x.code === "missing" && gone.has(`${x.values.section}:${x.values.id}`));
        for (const x of found2) {
          const sig = x.path + x.code;
          if (reported2.has(sig) || held2 && x.code === "missing") continue;
          reported2.add(sig);
          issues.push(x);
        }
        if (!found2.some((x) => x.level === "error")) continue;
        content2[s].delete(e.id);
        if (held2) {
          gone.add(key2);
          locked.push({ section: s, id: e.id, content: "", name: e.name });
        }
        again = true;
      }
      if (again) continue;
      for (const { node, loop, member } of unreachable(content2)) {
        const [s, id2] = [node.slice(0, node.indexOf(":")), node.slice(node.indexOf(":") + 1)];
        add(where.get(node), member ? "cycle" : "unreachable", { id: id2, loop: loop.map((n2) => n2.slice(n2.indexOf(":") + 1)).join(" → ") });
        content2[s].delete(id2);
        again = true;
      }
    }
    return { content: content2, issues, locked };
  }
  function checkPack(pack2, base2 = [], available) {
    const own2 = isRow$1(pack2) && pack2.base === false ? [] : base2;
    const r = mergePacks([...own2, { id: "", pack: pack2 }], available);
    const issues = r.issues.filter((i) => i.path === "" || i.path.startsWith(".")).map((i) => ({ ...i, path: i.path.slice(1) }));
    const before = new Set(own2.flatMap(({ pack: p }) => sections.flatMap((s) => (isRow$1(p) && Array.isArray(p[s]) ? p[s] : []).map((e) => `${s}:${e?.id}`))));
    for (const s of sections) for (const [i, e] of (isRow$1(pack2) && Array.isArray(pack2[s]) ? pack2[s] : []).entries())
      if (isRow$1(e) && !e.name && !before.has(`${s}:${e.id}`)) issues.push({ path: `${s}.${i}.name`, code: "noName", level: "warning" });
    return { issues, content: r.content, locked: r.locked };
  }
  const evidenceTerms = (content2) => sections.flatMap((s) => [...content2[s].values()].flatMap((e) => fields[s].flatMap((f2) => f2.t === "terms" ? e[f2.k] ?? [] : f2.t === "impacts" ? (e[f2.k] ?? []).flatMap((x) => x.terms) : []).filter((t) => t.basis === "evidence").map((t) => ({ section: s, id: e.id, term: t }))));
  const share$1 = (r, id2) => !r.techs.has(id2) ? 0 : id2 in r.c.adoption ? r.c.adoption[id2] : id2 in r.c.pilot ? 0 : 1;
  const after = /* @__PURE__ */ new WeakMap();
  function successors(content2) {
    let m = after.get(content2.techs);
    if (!m) {
      m = /* @__PURE__ */ new Map();
      for (const t of content2.techs.values()) for (const old2 of t.replaces ?? []) m.set(old2, [...m.get(old2) ?? [], t.id]);
      after.set(content2.techs, m);
    }
    return m;
  }
  function wear(content2, r, id2) {
    let v = 0;
    for (const s of successors(content2).get(id2) ?? []) v = Math.max(v, share$1(r, s));
    return v;
  }
  const use = (content2, r, id2) => share$1(r, id2) * (1 - 0.5 * wear(content2, r, id2));
  function reach(r, c) {
    if (!c) return 1;
    if ("all" in c) return Math.min(1, ...c.all.map((x) => reach(r, x)));
    if ("any" in c) return Math.max(0, ...c.any.map((x) => reach(r, x)));
    return "tech" in c ? share$1(r, c.tech) : 1;
  }
  function total(content2, r, part2, key2) {
    let n2 = 0;
    for (const id2 of r.techs) {
      const v = content2.techs.get(id2)?.[part2]?.[key2];
      if (v) n2 += v * use(content2, r, id2);
    }
    return n2;
  }
  const logistic = (x) => 1 / (1 + Math.exp(-x));
  const logit = (p) => Math.log(p / (1 - p));
  const safe = (v, d = 0) => typeof v === "number" && Number.isFinite(v) ? v : d;
  const coupling = {
    admin: { literacy: 0.35, comms: 0.3, commerce: 0.15, legitimacy: 0.2, unrest: -0.3 },
    central: { admin: 0.4, transport: 0.3, comms: 0.3, unrest: -0.2 },
    transport: { commerce: 0.3, industry: 0.4, admin: 0.2 },
    comms: { literacy: 0.2, transport: 0.3, commerce: 0.2 },
    literacy: { schooling: 0.5, urban: 0.25, media: 0.15, inequality: -0.2 },
    schooling: { literacy: 0.3, admin: 0.2, commerce: 0.2, urban: 0.2 },
    urban: { industry: 0.45, commerce: 0.35, transport: 0.25 },
    mobility: { schooling: 0.35, commerce: 0.2, urban: 0.2, inequality: -0.4 },
    industry: { commerce: 0.35, transport: 0.3, schooling: 0.2, unrest: -0.2 },
    commerce: { transport: 0.35, central: 0.1, literacy: 0.15, urban: 0.2, unrest: -0.25 },
    capital: { industry: 0.3, commerce: 0.3, automation: 0.3, labor: -0.2 },
    media: { literacy: 0.35, comms: 0.35, urban: 0.25 },
    automation: { industry: 0.3, schooling: 0.2, capital: 0.2 },
    surveillance: { admin: 0.3, comms: 0.25, central: 0.2, mobility: -0.1 },
    information: { capital: 0.3, surveillance: 0.25, media: 0.2, mobility: -0.15 },
    labor: { industry: 0.4, urban: 0.3, literacy: 0.2, inequality: 0.1, surveillance: -0.2 },
    inequality: { capital: 0.35, automation: 0.2, labor: -0.3, schooling: -0.15, mobility: -0.2 },
    legitimacy: { unrest: -0.5, inequality: -0.25, admin: 0.25, information: -0.1 },
    unrest: { legitimacy: -0.5, inequality: 0.3, surveillance: -0.15, media: 0.1 }
  };
  const policyEffects = {
    research: { schooling: 0.2 },
    education: { schooling: 1.2, literacy: 0.6 },
    transport: { transport: 1.2, comms: 0.3 },
    administration: { admin: 1, central: 0.4 },
    industry: { industry: 0.9, automation: 0.3 },
    welfare: { inequality: -0.7, unrest: -0.4, legitimacy: 0.3 },
    control: { surveillance: 1, central: 0.3, unrest: -0.5, legitimacy: -0.25, mobility: -0.2 }
  };
  const interest = { admin: 0.5, central: 0.3, commerce: 0.2, literacy: 0.15, legitimacy: 0.5, unrest: -0.5 };
  const policyCost = { research: 1, education: 1.5, transport: 1.5, administration: 0.8, industry: 1.5, welfare: 2.5, control: 1 };
  const z = (x) => (x - 50) / 50;
  function delivered(c) {
    const capacity2 = 0.2 + 0.8 * logistic(1.6 * z(c.metrics.admin) + 0.8 * z(c.metrics.central) + 0.7 * z(c.metrics.legitimacy));
    const total2 = sum$1(policyIds.map((k) => clamp(safe(c.policies[k])) / 100));
    const spread2 = 1 / (1 + Math.max(0, total2 - 1 - 2 * capacity2) ** 1.5);
    return Object.fromEntries(policyIds.map((k) => [k, clamp(safe(c.policies[k])) / 100 * capacity2 * spread2]));
  }
  const read = (c) => ({ c, techs: new Set(c.techs), institutions: new Set(c.institutions), policy: delivered(c) });
  function factor(r, source) {
    const sign2 = source.at(-1);
    const key2 = sign2 === "+" || sign2 === "-" ? source.slice(0, -1) : source;
    const dot2 = key2.indexOf("."), id2 = key2.slice(dot2 + 1);
    let v = 0;
    switch (key2.slice(0, dot2)) {
      case "metric":
        v = z(safe(r.c.metrics[id2], 50));
        break;
      case "power":
        v = safe(r.c.power[id2]);
        break;
      case "tech":
        v = share$1(r, id2);
        break;
      case "institution":
        v = r.institutions.has(id2) ? 1 : 0;
        break;
      case "government":
        v = r.c.government === id2 ? 1 : 0;
        break;
      case "path":
        v = safe(r.c.paths[id2]?.z);
        break;
      case "group":
        v = safe(r.c.groups[id2]?.stance);
        break;
      case "policy":
        v = safe(r.policy[id2]);
        break;
    }
    return sign2 === "+" ? Math.max(0, v) : sign2 === "-" ? Math.max(0, -v) : v;
  }
  const contribution = (r, t) => t.on.reduce((n2, s) => n2 * factor(r, s), t.w);
  const score = (r, terms2 = []) => sum$1(terms2.map((t) => contribution(r, t)));
  function softmax(scores) {
    if (!scores.length) return {};
    const top2 = Math.max(...scores.map(([, v]) => v));
    const weights = scores.map(([id2, v]) => [id2, Math.exp(clamp(v - top2, -30, 0))]);
    const all = sum$1(weights.map(([, v]) => v));
    return Object.fromEntries(weights.map(([id2, v]) => [id2, v / all]));
  }
  const attitude = (r, e) => (e.likes ?? []).filter((i) => r.institutions.has(i)).length - (e.dislikes ?? []).filter((i) => r.institutions.has(i)).length;
  function techPush(content2, r, id2, metric) {
    const t = content2.techs.get(id2);
    let v = t?.effects?.[metric] ?? 0;
    for (const x of t?.impacts ?? []) if (x.metric === metric) v += score(r, x.terms);
    return v && v * use(content2, r, id2);
  }
  function techPushes(content2, r) {
    if (r.tech?.content === content2) return r.tech.push;
    const push = {};
    for (const id2 of r.techs) {
      const t = content2.techs.get(id2);
      if (!t || !t.effects && !t.impacts) continue;
      const u = use(content2, r, id2);
      if (!u) continue;
      for (const k in t.effects) push[k] = (push[k] ?? 0) + u * t.effects[k];
      for (const x of t.impacts ?? []) push[x.metric] = (push[x.metric] ?? 0) + u * score(r, x.terms);
    }
    r.tech = { content: content2, push };
    return push;
  }
  function pushes(content2, r, metric, external = {}, parts2 = true) {
    const { c } = r, out = [];
    const add = (from, value, id2) => {
      if (value) out.push({ from, value, ...id2 ? { id: id2 } : {} });
    };
    for (const [k, w] of Object.entries(coupling[metric])) add("metric", w * z(c.metrics[k]), k);
    for (const id2 of parts2 ? c.techs : []) {
      const v = techPush(content2, r, id2, metric);
      if (v) add("tech", v, id2);
    }
    if (!parts2) add("tech", techPushes(content2, r)[metric]);
    for (const id2 of c.institutions) add("institution", content2.institutions.get(id2)?.effects?.[metric], id2);
    add("government", content2.governments.get(c.government)?.effects?.[metric], c.government);
    for (const [id2, p] of Object.entries(c.paths)) add("path", (content2.paths.get(id2)?.effects?.[metric] ?? 0) * p.z, id2);
    for (const k of policyIds) add("policy", (policyEffects[k][metric] ?? 0) * r.policy[k], k);
    if (metric === "unrest") {
      add("displaced", 2.5 * c.displaced);
      add("machines", 0.3 * Math.max(0, z(c.metrics.automation)) * Math.max(0, z(c.metrics.inequality)));
      add("rivalry", 0.8 * heat(content2, r));
      add("pollution", 0.12 * Math.max(0, total(content2, r, "society", "pollution")) * Math.max(0, z(c.metrics.literacy)));
    }
    if (c.research.talentPolicy === "keep") add("talent", metric === "mobility" ? -0.2 : metric === "legitimacy" ? -0.05 : 0);
    if (metric === "legitimacy" || metric === "unrest") add("classes", (metric === "unrest" ? -0.35 : 0.35) * mood(content2, r));
    if (external[metric] != null) add("outside", 1.2 * z(external[metric]));
    return out;
  }
  function mood(content2, r) {
    const shares2 = classShares(content2, r);
    return Math.tanh(sum$1(Object.entries(shares2).map(([id2, w]) => w * attitude(r, content2.classes.get(id2)))));
  }
  const classShares = (content2, r) => softmax([...content2.classes.values()].filter((k) => holds(r, k.requires)).map((k) => [k.id, score(r, k.share)]));
  const rivalries = (content2, r) => {
    const contest2 = (path2, v, strength2) => {
      const a = r.c.groups[v.a]?.influence ?? 0, b = r.c.groups[v.b]?.influence ?? 0;
      const even = a + b > 0 ? 4 * a * b / (a + b) ** 2 : 0;
      return { path: path2, rivalry: v, heat: strength2 * even * logistic(score(r, v.driver)) };
    };
    return [
      ...Object.entries(r.c.paths).flatMap(([path2, p]) => (content2.paths.get(path2)?.rivalries ?? []).map((v) => contest2(path2, v, p.z))),
      // A new technology divides people most while some use it and others do not.
      ...Object.entries(r.c.adoption).flatMap(([id2, a]) => (content2.techs.get(id2)?.rivalries ?? []).map((v) => contest2(id2, v, 0.7 * 4 * a * (1 - a))))
    ];
  };
  const heat = (content2, r) => Math.min(1, sum$1(rivalries(content2, r).map((x) => x.heat)));
  const drive = (content2, r, metric, external) => sum$1(pushes(content2, r, metric, external, false).map((p) => p.value));
  const capacity = (content2, r, metric, external) => 100 * logistic(clamp(r.c.offset[metric] + drive(content2, r, metric, external), -20, 20));
  function settle(content2, c, external) {
    const r = read(c);
    c.offset = Object.fromEntries(metricIds.map((k) => [k, logit(clamp(c.metrics[k], 1, 99) / 100) - drive(content2, r, k, external)]));
  }
  function holds(r, c) {
    if (!c) return true;
    if ("all" in c) return c.all.every((x) => holds(r, x));
    if ("any" in c) return c.any.some((x) => holds(r, x));
    if ("not" in c) return !holds(r, c.not);
    if ("tech" in c) return r.techs.has(c.tech);
    if ("institution" in c) return r.institutions.has(c.institution);
    if ("government" in c) return r.c.government === c.government;
    if ("era" in c) return r.c.era === c.era;
    if ("economy" in c) return r.c.economy === c.economy;
    if ("path" in c) return (r.c.paths[c.path]?.stage ?? 0) > 0;
    const v = "metric" in c ? safe(r.c.metrics[c.metric]) : "power" in c ? safe(r.c.power[c.power]) : "group" in c ? safe(r.c.groups[c.group]?.influence) : NaN;
    return (c.gte === void 0 || v >= c.gte) && (c.lte === void 0 || v <= c.lte) && Number.isFinite(v);
  }
  function unmet(r, c) {
    if (!c || holds(r, c)) return [];
    if ("all" in c) return c.all.flatMap((x) => unmet(r, x));
    return [c];
  }
  function production(content2, r) {
    const best = /* @__PURE__ */ new Map();
    for (const m of content2.methods.values()) {
      const good2 = content2.goods.get(m.good);
      if (!good2 || !holds(r, good2.requires) || !holds(r, m.requires)) continue;
      const engines = m.power ? 0.25 + 0.75 * Math.min(1, 2 * safe(r.c.power[m.power])) : 1;
      const spread2 = 0.25 + 0.75 * Math.min(1, 1.5 * reach(r, m.requires));
      const value = (m.output ?? 1) * engines * spread2;
      if (value > (best.get(m.good)?.value ?? 0)) best.set(m.good, { id: m.id, value, labor: m.labor ?? 1, inputs: m.inputs ?? {} });
    }
    let weight2 = 0, output = 0, labor2 = 0;
    for (const [id2, b] of best) {
      const g2 = content2.goods.get(id2), w = (g2.final ?? 1) * reach(r, g2.requires);
      weight2 += w;
      output += w * Math.log(Math.max(1e-3, b.value));
      labor2 += w * Math.log(Math.max(1e-3, b.labor));
    }
    return { best, output: weight2 ? output / weight2 : 0, labor: weight2 ? labor2 / weight2 : 0 };
  }
  const goodsOf = (content2, r) => [...content2.goods.values()].filter((g2) => holds(r, g2.requires));
  const good = { unrest: -1, inequality: -1, capital: -1, information: -1 };
  const accuracy = (c, audited = false) => audited ? 0.97 : clamp(0.15 + 0.8 * logistic(1.5 * z(c.metrics.admin) + 0.9 * z(c.metrics.comms) - 0.8 * z(c.metrics.information) - 0.8 * Math.max(0, z(c.metrics.surveillance))), 0, 1);
  function reported(c, metric, seed, month2, audited = false, value = c.metrics[metric]) {
    const gap2 = 1 - accuracy(c, audited);
    const noise = Math.sin(seed * 1e-4 + metricIds.indexOf(metric) * 12.9898 + Math.floor(month2 / 3) * 78.233) * 43758.5453;
    return clamp(value + gap2 * (18 * (good[metric] ?? 1) + 14 * (2 * (noise - Math.floor(noise)) - 1)));
  }
  const words = (t = "") => t.split(/\s+/).filter(Boolean);
  const terms$1 = (t) => t.split(",").map((x) => words(x)).filter((p) => p.length).map((p) => ({ on: p.slice(0, -1), w: Number(p.at(-1)) }));
  const table$1 = (t) => Object.fromEntries(t.split(",").map((x) => words(x)).map(([k, v]) => [k, Number(v)]));
  const sectorOf = {
    agriculture: "agri",
    industry: "manuf",
    energy: "manuf",
    transport: "services",
    construction: "services",
    medicine: "services",
    education: "services",
    administration: "state",
    finance: "services",
    communication: "services",
    military: "state",
    seaair: "services",
    space: "state",
    computing: "services",
    environment: "state",
    future: "manuf"
  };
  function more(field2, text2 = "") {
    const out = { field: field2, sector: sectorOf[field2] };
    for (const part2 of text2.split(";").filter(Boolean)) {
      const at2 = part2.indexOf(":"), k = at2 < 0 ? part2 : part2.slice(0, at2), v = part2.slice(at2 + 1);
      if (k === "basic") out.nature = "basic";
      else if (k === "st") out.sector = v;
      else if (k === "te") out.terrain = table$1(v);
      else if (k === "so") out.society = table$1(v);
      else if (k === "ca") out.carriers = words(v);
      else if (k === "rp") out.replaces = words(v);
      else if (k === "as") out.assumed = words(v);
      else if (k === "sd") out.standards = v.split(",").map((id2) => ({ id: id2 }));
      else if (k === "ad") out.adopt = terms$1(v);
      else if (k === "risk") out.risk = Number(v);
      else if (k === "pw") out.power = v;
      else if (k === "src") out.sources = words(v);
      else if (k === "ri") {
        const [id2, a, b, ...rest] = words(v);
        (out.rivalries ??= []).push({ id: id2, a, b, driver: terms$1(rest.join(" ")) });
      } else if (k === "im") out.impacts = v.split(",").map((x) => {
        const p = words(x), ref2 = p.find((w) => w[0] === "@")?.slice(1), rest = p.filter((w) => w[0] !== "@");
        return { metric: rest[0], terms: [{ on: rest.slice(1, -1), w: Number(rest.at(-1)), ...ref2 ? { basis: "evidence", ref: ref2 } : {} }] };
      });
      else throw Error(`technology catalog: ${part2}`);
    }
    return out;
  }
  const effects = (t = "") => {
    const p = words(t);
    return p.length ? { effects: Object.fromEntries(p.flatMap((k, i) => i % 2 ? [] : [[k, Number(p[i + 1])]])) } : {};
  };
  const requires = (t = "") => {
    const all = words(t).map((g2) => g2.includes("|") ? { any: g2.split("|").map((tech2) => ({ tech: tech2 })) } : { tech: g2 });
    return !all.length ? {} : { requires: all.length === 1 ? all[0] : { all } };
  };
  const lines = (t) => t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => l.split("|"));
  const added = [
    ["ancient historical", `
    crop-selection|agriculture|6||urban .1|so:life .1;te:cold .1
    animal-husbandry|agriculture|5||transport .1|te:road .1
    pottery|industry|5||industry .1
    weaving|industry|5||commerce .1
    charcoal|energy|5||industry .1|so:pollution .1
    herbal-medicine|medicine|6|||so:life .1
    geometry|education|7|writing|schooling .1|basic
    astronomy|education|7|writing|schooling .1|basic
    libraries|education|8|alphabet|schooling .2
    record-offices|administration|7|writing|admin .2|st:state
    standard-weights|finance|6|writing|commerce .2|st:state
    aqueducts|construction|8|masonry irrigation|urban .2|so:life .1;te:water .3;st:state
    concrete|construction|8|masonry||te:tunnel .1
    harbours|seaair|7|sailing masonry|commerce .1|te:air .1
    mounted-warfare|military|6|animal-husbandry||st:state
  `],
    ["medieval historical", `
    crop-rotation|agriculture|9|heavy-plough|urban .1|so:life .1
    horse-collar|transport|8|animal-husbandry ironworking|transport .1|te:road .2
    spinning-wheel|industry|8|weaving|industry .1
    glassmaking|industry|8|charcoal pottery
    water-hammer|industry|9|watermill ironworking|industry .1 automation .1
    distillation|industry|8|glassmaking||basic
    arch-bridges|construction|9|geometry masonry|transport .1|te:road .1,tunnel .1
    canals|transport|10|irrigation geometry|transport .2 commerce .1|te:road .2;st:state
    algebra|education|9|geometry|schooling .1 commerce .1|basic
    hospitals|medicine|9|herbal-medicine||so:life .1
    bills-of-exchange|finance|9|minting writing|commerce .2
    chanceries|administration|9|record-offices paper|admin .1 central .1|st:state
    lateen-rig|seaair|8|sailing|transport .1|te:air .1
    plate-armour|military|8|ironworking||st:state
    relay-stations|communication|7|roads|comms .1 admin .1|te:information .2;st:state
    block-printing|communication|9|paper|literacy .1 media .1|te:information .1;so:voice .1
  `],
    ["early historical", `
    crop-exchange|agriculture|10|ocean-ships|urban .1|so:life .2
    selective-breeding|agriculture|10|crop-rotation
    workshop-division|industry|9|guildcraft double-entry|industry .1 capital .1
    coal-mining|energy|9|charcoal|industry .1|so:pollution .2;te:energy .1
    deep-mining|industry|10|coal-mining water-hammer|industry .1|te:tunnel .2
    optics|education|10|glassmaking algebra||basic
    mechanics|education|12|scientific-method algebra|schooling .1|basic
    anatomy|medicine|10|universities printing||basic;so:life .1
    star-forts|military|10|gunpowder masonry|central .1|st:state
    sea-navigation|seaair|11|ocean-ships clockwork astronomy|transport .1|te:air .2
    newspapers|communication|9|printing postal-service|media .3 comms .1|te:information .2;so:voice .2;ad:institution.free-press .6, institution.licensed-print -.5;im:legitimacy metric.information+ -.2
    stock-exchange|finance|10|joint-stock|commerce .1 capital .1
    insurance|finance|10|double-entry ocean-ships algebra|commerce .1
    public-accounts|administration|10|double-entry census|admin .2|st:state
    turnpikes|transport|9|roads arch-bridges|transport .2|te:road .4;st:state
    managed-forestry|environment|10|census||so:pollution -.1;st:state
    land-reclamation|construction|9|windmill||te:water .1
  `],
    ["modern historical", `
    thermodynamics|education|12|mechanics steam-engine|schooling .1|basic
    farm-machinery|agriculture|11|coke-iron selective-breeding|industry .1|so:jobs -.3;ri:threshing aristocrats unions -.4, metric.inequality 1.2;src:caprettini2020
    refrigeration|agriculture|12|thermodynamics steelmaking|commerce .1|te:cold 1;so:life .2;as:television;ca:railways
    blasting-tunnels|construction|11|chemistry deep-mining|transport .1|te:tunnel .9;st:state
    steel-structures|construction|11|steelmaking mechanics|urban .2|te:road .1,tunnel .2
    gas-lighting|energy|10|coal-mining chemistry|urban .1|so:pollution .1
    steamships|seaair|11|steam-engine coke-iron sea-navigation|commerce .3 transport .1|te:air .4;ca:steam-engine
    germ-theory|medicine|12|optics chemistry||basic;so:life .4
    anaesthesia|medicine|11|chemistry anatomy||so:life .1
    official-statistics|administration|11|census public-accounts|admin .2 surveillance .1|st:state
    public-debt|finance|11|stock-exchange public-accounts|central .1 capital .1|st:state
    railway-staff|military|11|railways telegraph|central .1|st:state
    photography|communication|10|chemistry optics|media .1|so:voice .1
    machine-tools|industry|12|steam-engine mechanics|industry .3
    urban-transit|transport|11|railways steel-structures|urban .2|te:rail .2;st:state
    nature-protection|environment|11|managed-forestry mass-schooling||so:pollution -.2;st:state
  `],
    ["contemporary historical", `
    quantum-physics|education|14|thermodynamics electricity|schooling .1|basic;as:nuclear-fission microchip
    genetics|education|13|germ-theory selective-breeding||basic;as:internet
    molecular-biology|education|13|genetics quantum-physics||basic;as:internet
    mass-university|education|12|mass-schooling|schooling .3 mobility .2|st:state;as:internet
    online-learning|education|11|internet mass-university|schooling .1|ca:internet
    high-yield-crops|agriculture|12|genetics synthetic-fertilizer|urban .1|so:life .2,pollution .1;as:internet
    engineered-crops|agriculture|13|molecular-biology high-yield-crops||ad:institution.rights-charter -.3
    precision-farming|agriculture|12|satellite-navigation robotics|automation .1|so:jobs -.1,pollution -.1
    plastics|industry|11|oil-refining|industry .1|so:pollution .3;as:television
    flexible-production|industry|11|assembly-line computer|industry .1 automation .1|as:robotics
    additive-manufacturing|industry|12|microchip plastics
    motorways|transport|12|combustion-engine assembly-line|transport .2 urban -.1|te:road .9,energy -.2;so:pollution .3;st:state;ca:combustion-engine;as:television
    high-speed-rail|transport|12|electricity railways steel-structures|transport .1|te:rail .6;st:state;as:internet
    electric-vehicles|transport|12|large-batteries power-grid||te:energy .3;so:pollution -.3;rp:combustion-engine;ca:power-grid
    high-rise-concrete|construction|11|steel-structures|urban .2|te:tunnel .3;as:television
    power-grid|energy|12|electricity|industry .1|te:energy .1;st:state;as:television
    large-dams|energy|12|electricity high-rise-concrete||te:water .4,energy .3;st:state;as:television
    gas-power|energy|11|power-grid oil-refining||te:energy -.1;as:internet
    large-batteries|energy|13|plastics microchip||te:energy .2
    mass-immunisation|medicine|11|antibiotics vaccination||so:life .3;st:state;as:television
    contraception|medicine|11|antibiotics|mobility .2|so:births -.6;ad:institution.church-authority -.8;as:internet
    medical-imaging|medicine|12|electricity quantum-physics||so:life .2;as:internet
    telemedicine|medicine|11|smartphones medical-imaging||so:life .1;te:information .1
    planning-science|administration|11|computer|admin .2|st:state;as:internet
    electronic-government|administration|12|internet planning-science|admin .2 surveillance .1|st:state;ca:internet
    electronic-payments|finance|11|computer public-debt|commerce .2 surveillance .1|as:internet;sd:card,network
    financial-engineering|finance|11|computer stock-exchange|capital .2 inequality .1|as:internet;im:unrest metric.commerce- .3
    mobile-phones|communication|12|microchip radio|comms .3|te:information .6;so:voice .3;as:internet;sd:gsm,cdma;rp:telephone;im:unrest metric.commerce- .5 @manacorda2020;src:manacorda2020
    smartphones|communication|12|mobile-phones internet|media .2 information .2|te:information .3;so:voice .3;as:machine-learning;im:unrest metric.inequality+ .2
    radar|military|11|radio|surveillance .1|st:state;as:internet
    ballistic-missiles|military|12|rocketry|central .1|st:state;as:internet
    guided-weapons|military|12|microchip radar||st:state;as:internet
    drone-warfare|military|12|guided-weapons machine-learning||st:state
    air-transport|seaair|11|jet-engine radar|transport .1 commerce .1|te:air .9,energy -.1;so:pollution .1;as:internet
    bulk-carriers|seaair|10|steelmaking combustion-engine|commerce .1|te:energy .1;as:television;rp:steamships
    rocketry|space|13|aviation chemistry||st:state;as:satellites;risk:.6
    human-spaceflight|space|14|rocketry computer||st:state;risk:.7;as:internet
    space-stations|space|15|human-spaceflight satellites||st:state;risk:.5;as:internet
    satellite-navigation|space|12|satellites|transport .1|te:road .1,information .2;as:internet;ca:satellites
    operating-systems|computing|11|computer|automation .1|as:internet;sd:open,closed
    databases|computing|11|operating-systems|admin .1 surveillance .1|as:internet
    cloud-computing|computing|12|internet databases|capital .2|ca:internet;as:machine-learning
    encryption|computing|12|internet|information -.1|as:machine-learning
    language-models|computing|15|machine-learning cloud-computing|automation .3 information .1|ca:internet;so:jobs -.3;ri:ai-work conglomerates unions -.6, metric.inequality 1, metric.automation .6
    pollution-control|environment|11|oil-refining official-statistics||so:pollution -.5,life .1;st:state;as:internet
    climate-science|environment|12|satellites||basic;as:internet
    desalination|environment|13|power-grid plastics||te:water 1.3,energy -.1;st:state;ca:power-grid;as:internet
  `],
    ["contemporary fictional", `
    diesel-electric-works|industry|14|heavy-diesel computer|automation .3 capital .2|pw:combustion
  `],
    ["future projected", `
    quantum-computing|computing|20|quantum-physics machine-learning|automation .1|risk:.6;pw:compute
    closed-farms|agriculture|18|solar-grid precision-farming|urban .1|te:cold .3,water .3
    cultured-food|agriculture|18|molecular-biology machine-learning||te:cold .2;so:pollution -.2;ad:institution.church-authority -.3
    vacuum-trains|transport|20|high-speed-rail superconductors|transport .1|te:rail .5;st:state;risk:.5
    self-healing-structures|construction|18|additive-manufacturing machine-learning||te:tunnel .5
    longevity|medicine|24|gene-medicine|inequality .3|so:life .8,births -.1;ri:long-life clerics engineers -.4, metric.inequality 1;risk:.5
    machine-tutors|education|16|language-models online-learning|schooling .2 literacy .1
    machine-administration|administration|18|language-models electronic-government|admin .3 information .2|st:state;ad:institution.rights-charter -.3
    programmable-money|finance|16|digital-ledger electronic-payments|surveillance .2 commerce .1|sd:public,private
    quantum-network|communication|20|quantum-computing satellites|comms .2|te:information .3
    energy-weapons|military|20|superconductors guided-weapons||st:state
    suborbital-travel|seaair|20|human-spaceflight machine-learning|transport .1|te:air .5;risk:.6
    lunar-base|space|24|space-stations orbital-industry||st:state;risk:.6
    asteroid-mining|space|26|lunar-base|capital .3|te:energy .1;risk:.6
    superconductors|energy|22|quantum-computing||te:energy .3;risk:.6;pw:electricity
    space-solar|energy|24|orbital-industry solar-grid||te:energy .7;risk:.5;pw:electricity
    carbon-capture|environment|18|pollution-control climate-science||so:pollution -.5
    climate-engineering|environment|22|climate-science orbital-industry|unrest .1|so:pollution -.3;ri:climate-control officials net-activists -.3, metric.surveillance .8;risk:.6
    closed-ecology|future|24|closed-farms lunar-base||te:water .4
    molecular-assembly|future|26|quantum-computing gene-medicine|industry .3 automation .2|so:jobs -.3;risk:.7
    world-simulation|future|24|quantum-computing machine-administration|admin .2|basic;st:state
  `]
  ];
  const known$1 = `
  writing|communication||te:information .2
  irrigation|agriculture||te:water .3;so:life .1
  bronze|industry
  ironworking|industry
  roads|transport||te:road .3;st:state
  sailing|seaair||te:air .2
  masonry|construction
  minting|finance
  alphabet|education
  philosophy|education||basic
  siegecraft|military||st:state
  heavy-plough|agriculture
  watermill|energy
  windmill|energy
  stirrup|military||st:state
  paper|communication||te:information .2
  universities|education
  compass|seaair||te:air .1
  clockwork|industry
  guildcraft|industry
  printing|communication||te:information .4;so:voice .3;ad:institution.free-press .5, institution.licensed-print -.3, institution.church-authority -.5;ri:press-faith publishers clerics -.4, metric.information 1, institution.church-authority .6;src:dittmar2011 rubin2014
  gunpowder|military||st:state
  ocean-ships|seaair||te:air .3;rp:lateen-rig
  double-entry|finance
  banking|finance
  joint-stock|finance
  scientific-method|education||basic
  postal-service|communication||te:information .3;st:state;rp:relay-stations
  census|administration||st:state
  steam-engine|energy|deep-mining,mechanics|so:pollution .2,jobs .1;rp:watermill windmill
  textile-machines|industry||so:jobs -.3;ri:machine-breaking industrialists unions -.3, metric.inequality 1.2;rp:spinning-wheel;src:caprettini2020
  coke-iron|industry|coal-mining|so:pollution .2
  railways|transport||te:rail 1.4,tunnel .1;st:state;ri:rail-rights industrialists aristocrats -.4, metric.inequality .8;ca:coke-iron;im:central metric.admin+ .3,commerce @donaldson2018 .1;src:donaldson2018;rp:turnpikes canals;sd:broad,standard,narrow
  telegraph|communication||te:information .7;st:state;rp:postal-service
  steelmaking|industry
  vaccination|medicine|anatomy,herbal-medicine|so:life .4;st:state
  sanitation|construction||te:water .3;so:life .7;st:state;src:cutler2005
  mass-schooling|education||so:voice .2;st:state
  rotary-press|communication||so:voice .1
  chemistry|education||basic
  rifling|military||st:state
  electricity|energy||sd:direct,alternating
  combustion-engine|transport||te:road .2,energy -.4;so:pollution .2;rp:steam-engine
  oil-refining|energy||te:energy -.5;so:pollution .2;im:capital metric.capital+ .2
  telephone|communication||te:information .4;rp:telegraph;ca:electricity
  radio|communication||te:information .3;so:voice .1;ca:electricity
  assembly-line|industry|machine-tools|so:jobs .1;ca:electricity
  aviation|seaair||te:air 1
  antibiotics|medicine|germ-theory|so:life .7
  synthetic-fertilizer|agriculture||so:life .2,pollution .2
  armour|military||st:state
  survey-sampling|administration
  television|communication||te:information .2;ca:electricity;sd:analogue-a,analogue-b
  nuclear-fission|energy|quantum-physics|te:energy .6;st:state;risk:.5;ri:nuclear-siting officials net-activists -.5, metric.surveillance .6
  computer|computing|quantum-physics
  container-shipping|seaair||sd:short-box,long-box;rp:steamships
  jet-engine|seaair||te:air .3;rp:aviation
  microchip|computing
  satellites|space|rocketry|te:information .2;st:state;risk:.5
  internet|communication|operating-systems|te:information .9;so:voice .4;ca:telephone;ad:metric.information+ -.6;ri:net-shutdown officials net-activists -.5, metric.surveillance 1;im:legitimacy metric.information- -.4 @guriev2021,legitimacy metric.information- institution.state-broadcast -.3 @guriev2021;src:guriev2021;sd:open-net,walled-net
  robotics|industry||so:jobs -.5;ri:robot-strike conglomerates unions -.4, metric.inequality 1;src:acemoglu2020
  machine-learning|computing|databases|so:jobs -.1;ad:institution.rights-charter -.2
  solar-grid|energy|power-grid|te:energy .6;so:pollution -.3;rp:gas-power
  general-automation|future||so:jobs -.9;risk:.6
  fusion|energy||te:energy 1.4;so:pollution -.3;risk:.7;ca:power-grid
  gene-medicine|medicine|molecular-biology|so:life .5;ri:gene-ethics clerics engineers -.4, metric.inequality .8
  orbital-industry|space|space-stations|risk:.6
  digital-ledger|finance
  autonomous-weapons|military|drone-warfare|st:state
  precision-steam|energy||so:pollution .1
  pneumatic-network|communication||te:information .5
  mechanical-computing|computing
  steam-carriage|transport||te:road .5
  airship-fleet|seaair||te:air .9
  heavy-diesel|energy||te:road .3,energy -.3;so:pollution .2
  synthetic-fuel|energy||te:energy .5;so:pollution .3
  mass-loudspeakers|communication||te:information .2;so:voice -.2
  land-battleship|military||st:state
  private-networks|communication||so:voice -.1
  predictive-policing|administration||so:voice -.3;st:state
  neural-link|future||risk:.6;ri:mind-access conglomerates net-activists -.4, metric.information 1
  synthetic-staff|industry||so:jobs -.9;ri:staff-replacement conglomerates unions -.4, metric.inequality 1
`;
  const notes = new Map(lines(known$1).map(([id2, field2, need2, rest]) => [id2, { need: need2, more: more(field2, rest) }]));
  const future = (t) => t.era === "future" ? "projected" : t.kind;
  function annotate(t) {
    const note2 = notes.get(t.id);
    if (!note2) return t;
    const out = { ...t, ...note2.more, kind: future(t) };
    if (note2.need) {
      const extra = note2.need.includes(",") ? { any: note2.need.split(",").map((tech2) => ({ tech: tech2 })) } : { tech: note2.need };
      out.requires = !t.requires ? extra : "all" in t.requires ? { all: [...t.requires.all, extra] } : { all: [t.requires, extra] };
    }
    return out;
  }
  const LISTED = 1;
  const network = (techs2) => [
    ...techs2.map(annotate),
    ...added.flatMap(([head, rows2]) => {
      const [era2, kind] = head.split(" ");
      return lines(rows2).map(([id2, field2, cost, need2, fx2, rest]) => {
        const m = more(field2, rest);
        return { id: id2, era: era2, kind, cost: Number(cost), ...requires(need2), ...effects(fx2), ...kind === "historical" ? { assumed: [] } : {}, ...m };
      });
    })
  ];
  const technologySources = [
    { id: "cutler2005", entry: "Cutler, D., & Miller, G. (2005). The role of public health improvements in health advances: The twentieth-century United States.", journal: "Demography, 42", pages: "(1), 1–22.", doi: "10.1353/dem.2005.0002" },
    { id: "dittmar2011", entry: "Dittmar, J. E. (2011). Information technology and economic change: The impact of the printing press.", journal: "The Quarterly Journal of Economics, 126", pages: "(3), 1133–1172.", doi: "10.1093/qje/qjr035" },
    { id: "docquier2012", entry: "Docquier, F., & Rapoport, H. (2012). Globalization, brain drain, and development.", journal: "Journal of Economic Literature, 50", pages: "(3), 681–730.", doi: "10.1257/jel.50.3.681" },
    { id: "donaldson2018", entry: "Donaldson, D. (2018). Railroads of the Raj: Estimating the impact of transportation infrastructure.", journal: "American Economic Review, 108", pages: "(4–5), 899–934.", doi: "10.1257/aer.20101199" },
    { id: "griliches1957", entry: "Griliches, Z. (1957). Hybrid corn: An exploration in the economics of technological change.", journal: "Econometrica, 25", pages: "(4), 501–522.", doi: "10.2307/1905380" },
    { id: "guriev2021", entry: "Guriev, S., Melnikov, N., & Zhuravskaya, E. (2021). 3G internet and confidence in government.", journal: "The Quarterly Journal of Economics, 136", pages: "(4), 2533–2613.", doi: "10.1093/qje/qjaa040" },
    { id: "manacorda2020", entry: "Manacorda, M., & Tesei, A. (2020). Liberation technology: Mobile phones and political mobilization in Africa.", journal: "Econometrica, 88", pages: "(2), 533–567.", doi: "10.3982/ECTA14392" },
    { id: "rubin2014", entry: "Rubin, J. (2014). Printing and Protestants: An empirical test of the role of printing in the Reformation.", journal: "The Review of Economics and Statistics, 96", pages: "(2), 270–286.", doi: "10.1162/REST_a_00368" }
  ];
  const DT$1 = 1 / 12;
  const WORK = 8;
  const LARGEST = 0.5;
  const freshResearch = () => ({
    queue: [],
    basic: 50,
    open: 50,
    fund: { univ: 0, inst: 0, firm: 0 },
    talentPolicy: "none",
    labs: null,
    science: 50,
    talent: 50,
    lessons: {},
    licences: {},
    support: [],
    restrain: [],
    hubs: [],
    standard: {},
    aging: 0,
    jobs: null
  });
  function labTargets(r) {
    const m = r.c.metrics, f2 = r.c.research.fund;
    return {
      univ: logistic(-0.6 + 1.6 * z(m.schooling) + 0.6 * z(m.literacy)) * (1 + f2.univ / 100),
      inst: logistic(-0.8 + 1.2 * z(m.admin) + 0.8 * z(m.central) + 2 * r.policy.research) * (1 + f2.inst / 100),
      firm: logistic(-0.6 + 1.2 * z(m.capital) + 1.2 * z(m.commerce)) * (1 + f2.firm / 100)
    };
  }
  const labsOf = (r) => r.c.research.labs ?? labTargets(r);
  function labShares(r) {
    const l = labsOf(r), all = 0.25 + l.univ + l.inst + l.firm;
    return { univ: l.univ / all, inst: l.inst / all, firm: l.firm / all, craft: 0.25 / all };
  }
  const research$1 = (r) => {
    const m = r.c.metrics, l = labsOf(r);
    return 0.12 + 2 * logistic(-1.2 + 1.4 * z(m.schooling) + 0.25 * z(m.literacy) + 0.4 * z(m.comms) + 0.5 * z(m.commerce) + 0.3 * z(m.urban) - 0.3 * Math.max(0, z(m.information))) * (1 + 1.2 * r.policy.research) * (1 + 0.35 * z(r.c.research.talent)) * (0.8 + 0.15 * (l.univ + l.inst + l.firm));
  };
  const slots = (r) => Math.round(clamp(1 + 2.2 * research$1(r), 1, 6));
  const directed = (r) => clamp(0.25 + 0.5 * labShares(r).inst + 0.4 * r.policy.research, 0.25, 0.8);
  const open = (content2, r, alternate2) => [...content2.techs.values()].filter((t) => !r.techs.has(t.id) && (alternate2 || t.kind !== "fictional") && holds(r, t.requires));
  function agenda(content2, r, alternate2) {
    const list2 = open(content2, r, alternate2);
    const ready = new Set(list2.map((t) => t.id)), active2 = r.c.research.queue.filter((id2) => ready.has(id2)).slice(0, slots(r));
    const rows2 = list2.map((t) => ({ t, rank: active2.indexOf(t.id), fit: clamp(score(r, t.speed), -1.6, 1.6) + (t.power ? 1.5 * (r.c.power[t.power] ?? 0) : 0) + (r.c.focus === t.id ? 1.4 : 0) }));
    const own2 = softmax(rows2.map((x) => [x.t.id, x.fit + 1.5 * (r.c.progress[x.t.id] ?? 0)]));
    const led = active2.length ? directed(r) : 0, weights = active2.map((_, i) => 1 / (i + 1) ** 0.7), all = sum$1(weights) || 1;
    const shares2 = rows2.map((x) => (1 - led) * own2[x.t.id] + (x.rank < 0 ? 0 : led * weights[x.rank] / all));
    const over = sum$1(shares2.map((v) => Math.max(0, v - LARGEST))), room2 = sum$1(shares2.map((v) => v < LARGEST ? v : 0)) || 1;
    return rows2.map((x, i) => ({ ...x, share: Math.min(LARGEST, shares2[i] < LARGEST ? shares2[i] * (1 + over / room2) : LARGEST) }));
  }
  const contact = (known2, r) => 1 + 5 * known2 * (0.5 + r.c.research.open / 100) * logistic(1.2 * z(r.c.metrics.comms) + 1.2 * z(r.c.metrics.commerce));
  const absorption = (r) => logistic(1.5 * z(r.c.metrics.schooling) + z(r.c.metrics.industry));
  function nature(r, t) {
    const d = r.c.research, s = labShares(r);
    return t.nature === "basic" ? (0.5 + d.basic / 100) * (0.85 + 0.6 * s.univ) : (1.5 - d.basic / 100) * (0.75 + d.science / 200) * (0.9 + 0.3 * s.firm);
  }
  function pace(r, x, known2 = 0) {
    const d = r.c.research, id2 = x.t.id;
    return DT$1 * WORK * research$1(r) * x.share * Math.exp(0.5 * x.fit) * contact(known2, r) * nature(r, x.t) * (1 + 0.08 * (d.lessons[id2] ?? 0)) * (id2 in d.licences ? 1.5 + 2 * absorption(r) : 1) / Math.max(0.1, x.t.cost ?? 10);
  }
  const setback = { count: 2.4, loss: 0.2, most: 5 };
  const hazard = (r, t, work) => setback.count * work * (t.risk ?? 0.3) * (1.5 - logistic(2 * z(r.c.metrics.schooling))) * 0.8 ** (r.c.research.lessons[t.id] ?? 0);
  function researchMonth(content2, c, r, alternate2, known2, random2, say) {
    const progress2 = { ...c.progress }, found2 = [], d = c.research, lessons = { ...d.lessons };
    for (const x of agenda(content2, r, alternate2)) {
      const id2 = x.t.id;
      const luck = 0.5 + random2() + (random2() < 0.01 ? 4 : 0);
      const work = pace(r, x, known2(id2)) * luck;
      let p = (progress2[id2] ?? 0) + work;
      if (p < 1 && p > 0.1 && random2() < hazard(r, x.t, work)) {
        const lost = setback.loss * (0.5 + random2());
        p *= 1 - lost;
        lessons[id2] = Math.min(setback.most, (lessons[id2] ?? 0) + 1);
        say("tech-setback", id2, lost);
      }
      if (p >= 1) {
        found2.push(id2);
        delete progress2[id2];
        delete lessons[id2];
      } else progress2[id2] = p;
    }
    const goal = labTargets(r), now2 = labsOf(r), rate2 = 1 - Math.exp(-DT$1 / 6);
    d.labs = Object.fromEntries(labIds.map((k) => [k, now2[k] + (goal[k] - now2[k]) * rate2]));
    const science = 100 * logistic(1.2 * z(c.metrics.schooling) + (d.basic - 50) / 40 + 0.8 * (labShares(r).univ - 0.3));
    d.science += (science - d.science) * (1 - Math.exp(-DT$1 / 12));
    d.lessons = lessons;
    return { progress: progress2, found: found2 };
  }
  const attraction = (r) => {
    const m = r.c.metrics;
    return Math.tanh(0.8 * (research$1(r) - 0.8) + 0.5 * z(m.mobility) + 0.4 * z(m.legitimacy) - 0.5 * z(m.unrest) - 0.3 * Math.max(0, z(m.surveillance)) + (r.c.research.talentPolicy === "invite" ? 0.35 : 0));
  };
  function migration(r, average) {
    const flow = 8 * (attraction(r) - average) * (0.2 + 0.8 * logistic(1.5 * z(r.c.metrics.comms))) * (0.5 + r.c.research.open / 100);
    return flow < 0 && r.c.research.talentPolicy === "keep" ? 0.4 * flow : flow;
  }
  function talentMonth(c, r, average) {
    const d = c.research, home = 20 + 0.6 * c.metrics.schooling;
    d.talent = clamp(d.talent + DT$1 * ((home - d.talent) / 12 + migration(r, average)), 2, 98);
  }
  function researchCost(content2, c) {
    const d = c.research;
    return {
      labs: 0.4 * sum$1(labIds.map((k) => d.fund[k] / 100)),
      talent: d.talentPolicy === "invite" ? 0.15 : 0,
      licences: 0.12 * Object.keys(d.licences).length,
      support: 0.12 * d.support.filter((id2) => content2.techs.has(id2) && (id2 in c.adoption || id2 in c.pilot)).length,
      hubs: 0.05 * d.hubs.length
    };
  }
  function setQueue(content2, c, ids2, r) {
    c.research.queue = [...new Set(ids2)].filter((id2) => content2.techs.has(id2) && !r.techs.has(id2)).slice(0, 200);
    c.focus = c.research.queue.find((id2) => holds(r, content2.techs.get(id2).requires)) ?? "";
  }
  const DT = 1 / 12;
  const GENERAL = 0.97;
  const START = 0.02;
  function ceiling(r, t) {
    const m = r.c.metrics, hard = ((t.cost ?? 10) - 10) / 10, d = r.c.research;
    const parts2 = {
      cost: logistic(2 + 1.4 * z(m.commerce) + 0.8 * z(m.industry) - 0.6 * hard),
      skill: logistic(2 + 1.2 * z(m.schooling) + 0.8 * z(m.literacy) - 0.6 * hard),
      infra: logistic(2 + 1.2 * z(m.transport) + 0.8 * z(m.comms) - 0.3 * hard),
      carrier: Math.min(1, ...(t.carriers ?? []).map((id2) => 0.05 + share$1(r, id2))),
      rules: logistic(2.4 + 2 * score(r, t.adopt))
    };
    const limit2 = Object.keys(parts2).sort((a, b) => parts2[a] - parts2[b])[0];
    let value = Math.min(1, parts2[limit2] * 1.15);
    if (d.support.includes(t.id)) value = 1 - (1 - value) * 0.6;
    if (d.restrain.includes(t.id)) value *= 0.5;
    return { value, limit: limit2, parts: parts2 };
  }
  function match(r, t, standards) {
    const mine = r.c.research.standard[t.id], all = standards.get(t.id);
    if (!mine || !all) return 1;
    const own2 = share$1(r, t.id), rest = sum$1(Object.values(all)) - own2;
    return rest < 0.02 ? 1 : clamp(((all[mine] ?? 0) - own2) / rest, 0, 1);
  }
  function speed(r, t, standards) {
    const m = r.c.metrics, d = r.c.research;
    const old2 = (t.replaces ?? []).map((id2) => share$1(r, id2));
    return (0.05 + 0.45 * logistic(1.2 * z(m.comms) + 0.6 * z(m.commerce) + 0.6 * z(m.literacy) + 0.5 * z(m.transport))) * (t.diffusion ?? 1) * (1 - 0.3 * (old2.length ? sum$1(old2) / old2.length : 0)) * (0.6 + 0.4 * match(r, t, standards)) * (d.support.includes(t.id) ? 1.6 : 1) * (d.restrain.includes(t.id) ? 0.35 : 1);
  }
  const pilotYears = (r, t) => {
    const m = r.c.metrics, s = labShares(r);
    const drive2 = t.sector === "state" ? logistic(1.2 * z(m.admin) + 0.8 * z(m.central)) : logistic(0.8 * z(m.commerce) + 0.5 * z(m.capital) + 1.5 * (s.firm - 0.3));
    return (0.6 + 0.1 * (t.cost ?? 10)) / (0.4 + 1.2 * drive2) / (r.c.research.support.includes(t.id) ? 1.5 : 1);
  };
  function spreadMonth(content2, c, r, standards, home, random2, say) {
    const pilot = {}, adoption2 = {}, d = c.research;
    for (const id2 of Object.keys(c.pilot)) {
      const t = content2.techs.get(id2);
      if (!t) {
        pilot[id2] = c.pilot[id2];
        continue;
      }
      const p = c.pilot[id2] + DT / pilotYears(r, t) * (0.5 + random2());
      if (p < 1) {
        pilot[id2] = p;
        continue;
      }
      if (random2() < 0.5 * (t.risk ?? 0.3)) {
        pilot[id2] = 0.5;
        say("tech-flop", id2);
        continue;
      }
      adoption2[id2] = START;
      say("tech-market", id2);
    }
    for (const id2 of d.restrain) if (r.techs.has(id2) && !(id2 in c.adoption) && !(id2 in c.pilot)) adoption2[id2] = GENERAL;
    for (const id2 of Object.keys(c.adoption)) {
      const t = content2.techs.get(id2), a = c.adoption[id2];
      if (!t) {
        adoption2[id2] = a;
        continue;
      }
      const top2 = ceiling(r, t).value;
      const q = speed(r, t, standards);
      const next = a <= top2 ? a + DT * q * (a + 0.1) * (1 - a / top2) : a + (top2 - a) * (DT / 8);
      if (!d.restrain.includes(id2) && (next >= GENERAL || !home && next >= 0.93 * top2)) {
        say("tech-general", id2);
        continue;
      }
      if (home) {
        for (const mark of [0.16, 0.5]) if (a < mark && next >= mark) say(mark < 0.3 ? "tech-spread" : "tech-half", id2);
      }
      adoption2[id2] = clamp(next, 5e-3, 1);
    }
    return { pilot, adoption: adoption2 };
  }
  function standardsOf(s) {
    const out = /* @__PURE__ */ new Map();
    for (const c of Object.values(s.countries)) for (const [id2, v] of Object.entries(c.research.standard)) {
      if (!c.techs.includes(id2)) continue;
      const row2 = out.get(id2) ?? {};
      row2[v] = (row2[v] ?? 0) + (id2 in c.adoption ? c.adoption[id2] : id2 in c.pilot ? 0 : 1);
      out.set(id2, row2);
    }
    return out;
  }
  function chooseStandards(content2, c, r, standards, auto, random2, say) {
    for (const id2 of r.techs) {
      const options2 = content2.techs.get(id2)?.standards;
      if (!options2?.length || id2 in c.pilot) continue;
      const mine = c.research.standard[id2], all = standards.get(id2) ?? {}, users = sum$1(Object.values(all)) || 1;
      if (!mine || !options2.some((o) => o.id === mine)) {
        c.research.standard[id2] = options2.map((o) => ({ id: o.id, v: 2 * ((all[o.id] ?? 0) / users) + 0.8 * random2() })).sort((a, b) => b.v - a.v)[0].id;
      } else if (auto && random2() < 4e-3) {
        const best = options2.map((o) => ({ id: o.id, v: (all[o.id] ?? 0) / users })).sort((a, b) => b.v - a.v)[0];
        if (best.id !== mine && best.v - (all[mine] ?? 0) / users > 0.3 + 0.4 * share$1(r, id2)) {
          switchStandard(c, id2, best.id);
          say("tech-standard", id2);
        }
      }
    }
  }
  function switchStandard(c, id2, to) {
    if (c.research.standard[id2] === to) return false;
    if (c.research.standard[id2] && c.techs.includes(id2) && !(id2 in c.pilot)) c.adoption[id2] = (c.adoption[id2] ?? 1) * 0.7;
    c.research.standard[id2] = to;
    return true;
  }
  function society(content2, r) {
    const m = r.c.metrics, sum1 = (k) => total(content2, r, "society", k);
    const pollution = Math.tanh(Math.max(0, sum1("pollution")) / 2), births = sum1("births");
    const life = clamp(27 + 62 * (1 - Math.exp(-0.42 * Math.max(0, sum1("life")))) + 4 * z(m.commerce) + 3 * z(m.schooling) - 3 * Math.max(0, z(m.inequality)) - 4 * pollution, 20, 110);
    return { life, births, pollution, elders: clamp(4 + 0.42 * (life - 40) - 8 * births + 3 * z(m.urban), 2, 50), voice: Math.tanh(sum1("voice") / 1.5), jobs: sum1("jobs") };
  }
  function expected(content2, r, id2) {
    const t = content2.techs.get(id2);
    if (!t) return [];
    const keys = /* @__PURE__ */ new Set([...Object.keys(t.effects ?? {}), ...(t.impacts ?? []).map((x) => x.metric)]);
    const { [id2]: _a, ...adoption2 } = r.c.adoption, { [id2]: _p, ...pilot } = r.c.pilot;
    const all = { ...r, tech: void 0, techs: /* @__PURE__ */ new Set([...r.techs, id2]), c: { ...r.c, techs: r.techs.has(id2) ? r.c.techs : [...r.c.techs, id2], adoption: adoption2, pilot } };
    const level2 = (x, k) => 100 * logistic(clamp(r.c.offset[k] + sum$1(pushes(content2, x, k, {}, false).map((p) => p.value)), -20, 20));
    return [...keys].map((metric) => ({ metric, change: level2(all, metric) - level2(r, metric) })).filter((x) => Math.abs(x.change) >= 0.05).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  }
  function needs(c, optional = false) {
    if (!c || "not" in c) return [];
    if ("all" in c) return c.all.flatMap((x) => needs(x, optional));
    if ("any" in c) return c.any.flatMap((x) => needs(x, optional || c.any.length > 1));
    return "tech" in c ? [{ id: c.tech, optional }] : [];
  }
  const following = /* @__PURE__ */ new WeakMap();
  function followers(content2) {
    let m = following.get(content2.techs);
    if (!m) {
      m = /* @__PURE__ */ new Map();
      for (const t of content2.techs.values()) for (const n2 of new Set(needs(t.requires).map((x) => x.id))) m.set(n2, [...m.get(n2) ?? [], t.id]);
      following.set(content2.techs, m);
    }
    return m;
  }
  function route(content2, r, goal, alternate2) {
    const none = { set: /* @__PURE__ */ new Map(), obstacles: [], cost: 0 }, memo = /* @__PURE__ */ new Map();
    const join2 = (a, b) => {
      const set = new Map(a.set);
      for (const [k, v] of b.set) set.set(k, v);
      return { set, obstacles: [...a.obstacles, ...b.obstacles.filter((x) => !a.obstacles.includes(x))], cost: sum$1([...set.values()]) };
    };
    const condition2 = (c, path2) => {
      if (!c || holds(r, c)) return none;
      if ("all" in c) {
        let p = none;
        for (const x of c.all) {
          const q = condition2(x, path2);
          if (!q) return null;
          p = join2(p, q);
        }
        return p;
      }
      if ("any" in c) return c.any.map((x) => condition2(x, path2)).filter((x) => !!x).sort((a, b) => a.obstacles.length - b.obstacles.length || a.cost - b.cost)[0] ?? null;
      return "tech" in c ? tech2(c.tech, path2) : { ...none, obstacles: [c] };
    };
    const tech2 = (id2, path2) => {
      if (r.techs.has(id2)) return none;
      if (memo.has(id2)) return memo.get(id2);
      const t = content2.techs.get(id2);
      if (!t || path2.has(id2) || !alternate2 && t.kind === "fictional") return null;
      const before = condition2(t.requires, new Set(path2).add(id2));
      const plan2 = before && join2(before, { set: /* @__PURE__ */ new Map([[id2, (t.cost ?? 10) * (1 - (r.c.progress[id2] ?? 0))]]), obstacles: [] });
      if (plan2 || !path2.size) memo.set(id2, plan2);
      return plan2;
    };
    const plan = tech2(goal, /* @__PURE__ */ new Set());
    if (!plan) return null;
    const steps2 = [], left = new Set(plan.set.keys());
    const visit = (id2) => {
      if (!left.delete(id2)) return;
      for (const n2 of needs(content2.techs.get(id2).requires)) if (left.has(n2.id)) visit(n2.id);
      steps2.push(id2);
    };
    for (const id2 of [...left]) visit(id2);
    return { steps: steps2, cost: plan.cost, obstacles: plan.obstacles };
  }
  function forecast(content2, c, queue2, alternate2, known2, limit2 = 1800) {
    const out = /* @__PURE__ */ new Map(), wanted = new Set(queue2);
    let now2 = 0;
    let r = { c: { ...c, techs: [...c.techs], progress: { ...c.progress }, research: { ...c.research, queue: [...queue2] } }, techs: new Set(c.techs), institutions: new Set(c.institutions), policy: delivered(c) };
    for (let n2 = 0; n2 < 400 && wanted.size && now2 < limit2; n2++) {
      r.c.focus = queue2.find((id2) => !r.techs.has(id2) && holds(r, content2.techs.get(id2)?.requires)) ?? "";
      const rows2 = agenda(content2, r, alternate2).map((x) => ({ id: x.t.id, rate: pace(r, x, known2(x.t.id)) * 1.04 * (1 - 0.6 * setback.loss * hazard(r, x.t, 1)) })).filter((x) => x.rate > 0);
      if (!rows2.length) break;
      const dt = Math.max(0.01, Math.min(...rows2.map((x) => (1 - (r.c.progress[x.id] ?? 0)) / x.rate)));
      now2 += dt;
      for (const x of rows2) {
        const p = (r.c.progress[x.id] ?? 0) + x.rate * dt;
        if (p < 1 - 1e-9) {
          r.c.progress[x.id] = p;
          continue;
        }
        delete r.c.progress[x.id];
        r.techs.add(x.id);
        if (wanted.delete(x.id)) out.set(x.id, Math.max(1, Math.ceil(now2)));
      }
      r = { ...r, tech: void 0 };
    }
    for (const [id2, m] of out) if (m > limit2) out.delete(id2);
    return out;
  }
  function levels$1(content2, r) {
    const have = {}, of = {};
    for (const t of content2.techs.values()) {
      if (!t.field || t.kind !== "historical" && !r.techs.has(t.id)) continue;
      const w = t.cost ?? 10;
      of[t.field] = (of[t.field] ?? 0) + w;
      have[t.field] = (have[t.field] ?? 0) + w * share$1(r, t.id);
    }
    return { all: 100 * sum$1(Object.values(have)) / (sum$1(Object.values(of)) || 1), fields: Object.fromEntries(techFields.map((f2) => [f2, of[f2] ? 100 * (have[f2] ?? 0) / of[f2] : 0])) };
  }
  const townForms = ["hamlets", "markets", "mills", "metropolis", "suburbs", "towers"];
  function profile(content2, r) {
    const m = r.c.metrics, c = r.c;
    const towns = {
      hamlets: -1.6 * z(m.urban),
      markets: 0.9 * z(m.commerce) - 0.5 * z(m.industry) - 0.2 * z(m.urban) + 0.1,
      mills: 0.9 * z(m.industry) + 0.4 * z(m.labor) - 0.8 * z(m.comms) + 0.2,
      metropolis: 0.9 * z(m.urban) + 0.5 * z(m.transport) + 0.2 * z(m.industry),
      suburbs: 0.8 * z(m.transport) + 0.5 * z(m.mobility) - 0.2 * z(m.urban),
      towers: 0.8 * z(m.capital) + 0.6 * z(m.inequality) + 0.6 * z(m.urban) + 0.4 * z(m.automation)
    };
    return {
      era: c.era,
      level: levels$1(content2, r).all,
      power: Object.entries(c.power).map(([id2, v]) => ({ id: id2, share: v })).sort((a, b) => b.share - a.share),
      town: [...townForms].sort((a, b) => towns[b] - towns[a])[0],
      government: c.government,
      economy: c.economy,
      paths: Object.entries(c.paths).filter(([, p]) => p.stage > 0).map(([id2, p]) => ({ id: id2, z: p.z, stage: p.stage })).sort((a, b) => b.z - a.z)
    };
  }
  const log = (v) => Math.log(clamp(Number.isFinite(v) ? v : 1, 0.1, 10));
  function readiness(region, t, hubs2 = []) {
    const own2 = t.sector === "agri" || t.sector === "manuf" || t.sector === "services" ? log(region[t.sector]) : 0;
    return 1.3 * log(region.income) + 0.7 * log(region.urban) + 0.6 * log(region.roads) + 0.7 * own2 + (hubs2.includes(region.id) ? 0.9 : 0);
  }
  function regional(regions, t, national, hubs2 = []) {
    if (national <= 0 || national >= 1 || !regions.length) return Object.fromEntries(regions.map((x) => [x.id, clamp(national, 0, 1)]));
    const all = sum$1(regions.map((x) => Math.max(0, x.pop))) || 1, rows2 = regions.map((x) => ({ id: x.id, w: Math.max(0, x.pop) / all, e: readiness(x, t, hubs2) })), base2 = logit(national);
    let low = -25, high = 25;
    for (let i = 0; i < 48; i++) {
      const mid = (low + high) / 2;
      if (sum$1(rows2.map((x) => x.w * logistic(base2 + x.e + mid))) > national) high = mid;
      else low = mid;
    }
    return Object.fromEntries(rows2.map((x) => [x.id, logistic(base2 + x.e + (low + high) / 2)]));
  }
  function inRegion(content2, r, regions, id2) {
    const adoption2 = Object.fromEntries(Object.entries(r.c.adoption).map(([k, v]) => [k, content2.techs.has(k) ? regional(regions, content2.techs.get(k), v, r.c.research.hubs)[id2] ?? v : v]));
    return { ...r, tech: void 0, c: { ...r.c, adoption: adoption2 } };
  }
  const regionPaths = (content2, local, alternate2) => [...content2.paths.values()].filter((p) => (alternate2 || p.kind !== "fictional") && holds(local, p.requires)).map((p) => ({ id: p.id, z: logistic(score(local, p.score)) })).filter((p) => p.z >= 0.35).sort((a, b) => b.z - a.z);
  function stageOf(content2, r, t) {
    if (!r.techs.has(t.id)) return r.c.research.queue.includes(t.id) ? "queued" : holds(r, t.requires) ? "open" : "shut";
    const a = share$1(r, t.id);
    if (t.id in r.c.pilot) return "pilot";
    if (a > 0 && use(content2, r, t.id) < 0.65 * a) return "fading";
    return a < 0.16 ? "market" : t.id in r.c.adoption ? "spreading" : "general";
  }
  const blocking = (r, t) => unmet(r, t.requires);
  function standing(s, id2) {
    const all = Object.entries(s.countries).filter(([k]) => k !== id2), n2 = /* @__PURE__ */ new Map();
    for (const [, c] of all) for (const t of c.techs) n2.set(t, (n2.get(t) ?? 0) + 1 / Math.max(1, all.length));
    return n2;
  }
  function govern(content2, s, self, c, r, o) {
    const d = c.research;
    const worth2 = (id2) => Object.entries(content2.techs.get(id2)?.effects ?? {}).reduce((n2, [k, v]) => n2 + (interest[k] ?? 0.1) * v, 0);
    const going = d.queue.filter((id2) => content2.techs.has(id2) && !r.techs.has(id2)), room2 = slots(r) - going.length;
    if (room2 > 0) {
      const next = agenda(content2, r, s.alternate).filter((x) => !going.includes(x.t.id)).map(({ t, fit: fit2 }) => ({ id: t.id, v: 1.5 * o.known(t.id, self) + fit2 + worth2(t.id) + 0.1 * (followers(content2).get(t.id)?.length ?? 0) - 0.08 * (t.cost ?? 10) + (c.progress[t.id] ?? 0) + 1.2 * o.random() })).sort((a, b) => b.v - a.v).slice(0, room2);
      setQueue(content2, c, [...going, ...next.map((x) => x.id)], r);
    }
    const means = clamp(Math.round(1 + 2 * z(c.metrics.admin)), 0, 3);
    d.support = Object.keys(c.adoption).filter((id2) => content2.techs.has(id2) && !d.restrain.includes(id2) && c.adoption[id2] < 0.6 && ["cost", "infra"].includes(ceiling(r, content2.techs.get(id2)).limit)).sort((a, b) => worth2(b) - worth2(a)).slice(0, means);
    if (absorption(r) > 0.3) {
      const wanted = Object.keys(c.progress).filter((id2) => !(id2 in d.licences) && o.known(id2, self) > 0.3).sort((a, b) => o.known(b, self) - o.known(a, self))[0];
      if (wanted && Object.keys(d.licences).length < 2) {
        const from = Object.entries(s.countries).find(([id2, x]) => id2 !== self && x.techs.includes(wanted) && (self !== s.home || !o.channel || o.channel(id2) > 0))?.[0];
        if (from) d.licences[wanted] = from;
      }
    }
    const flow = migration(r, o.attraction);
    d.talentPolicy = flow < -1.5 ? "keep" : "none";
  }
  const KEEP = { history: 240, incidents: 3 };
  const LIMITS = { countries: 250 };
  function random(s) {
    s.seed = s.seed + 1831565813 >>> 0;
    let t = s.seed;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  const neutral = () => Object.fromEntries(metricIds.map((k) => [k, 50]));
  const noPolicies = () => Object.fromEntries(policyIds.map((k) => [k, 0]));
  function techsOf(content2, listed = []) {
    const known2 = /* @__PURE__ */ new Set();
    const need2 = (c) => {
      if (!c || typeof c !== "object") return;
      const k = c;
      if (k.tech) learn(k.tech);
      k.all?.forEach(need2);
      if (k.any && !k.any.some((x) => known2.has(x.tech ?? ""))) need2(k.any.find((x) => x.tech) ?? null);
    };
    const learn = (id2) => {
      if (known2.has(id2) || !content2.techs.has(id2)) return;
      known2.add(id2);
      need2(content2.techs.get(id2).requires);
    };
    listed.forEach(learn);
    return [...known2];
  }
  function assumed(content2, c) {
    const order2 = [...content2.eras.keys()], at2 = order2.indexOf(c.era), known2 = new Set(c.techs);
    const sure = [...content2.techs.values()].filter((t) => t.assumed && !known2.has(t.id) && t.kind !== "fictional" && (t.era && order2.includes(t.era) && order2.indexOf(t.era) < at2 || t.assumed.some((id2) => known2.has(id2))));
    return sure.length ? techsOf(content2, [...c.techs, ...sure.map((t) => t.id)]) : techsOf(content2, c.techs);
  }
  function update(content2, s) {
    if ((s.listed ?? 0) >= LISTED) return false;
    const output = production(content2, read(s.countries[s.home])).output;
    for (const c of Object.values(s.countries)) {
      const before = read(c), was = metricIds.map((k) => drive(content2, before, k));
      c.techs = [.../* @__PURE__ */ new Set([...c.techs, ...assumed(content2, c)])];
      for (const id2 of c.techs) delete c.progress[id2];
      const after2 = read(c);
      metricIds.forEach((k, i) => {
        c.offset[k] += was[i] - drive(content2, after2, k);
      });
      c.labor = production(content2, after2).labor;
      c.research.talent = 20 + 0.6 * c.metrics.schooling;
      c.research.science = clamp(c.metrics.schooling, 5, 95);
      c.research.labs = labTargets(after2);
      c.research.aging = society(content2, after2).elders;
      if (c.focus) setQueue(content2, c, [c.focus, ...c.research.queue], after2);
    }
    const h = s.countries[s.home];
    s.passed += production(content2, read(h)).output - output;
    s.elders = h.research.aging;
    s.listed = LISTED;
    return true;
  }
  function createCountry(content2, start2, external) {
    const gov2 = content2.governments.get(start2.government ?? "") ?? [...content2.governments.values()][0];
    const c = {
      era: content2.eras.has(start2.era ?? "") ? start2.era : [...content2.eras.keys()][0] ?? "",
      economy: "",
      government: gov2?.id ?? "",
      institutions: [],
      techs: techsOf(content2, start2.techs),
      progress: {},
      pilot: {},
      adoption: {},
      research: freshResearch(),
      metrics: { ...neutral(), ...start2.metrics },
      offset: neutral(),
      power: {},
      paths: {},
      groups: {},
      policies: noPolicies(),
      focus: "",
      reform: null,
      displaced: 0,
      labor: 0
    };
    for (const k of metricIds) c.metrics[k] = clamp(c.metrics[k], 1, 99);
    c.techs = assumed(content2, c);
    for (const id2 of [...gov2?.institutions ?? [], ...start2.institutions ?? []]) place(content2, c, id2);
    const usable = [...content2.powers.values()].filter((p) => holds(read(c), p.requires) && !(p.fictional && !start2.power?.[p.id]));
    const given = usable.filter((p) => (start2.power?.[p.id] ?? 0) > 0);
    const total2 = sum$1(given.map((p) => start2.power[p.id]));
    c.power = total2 > 0 ? Object.fromEntries(given.map((p) => [p.id, start2.power[p.id] / total2])) : softmax(usable.map((p) => [p.id, 2 * score(read(c), p.fit)]));
    c.groups = Object.fromEntries(Object.entries(groupShares(content2, read(c))).map(([id2, influence]) => [id2, { influence, stance: 0, favor: 0 }]));
    for (const id2 of Object.keys(c.groups)) c.groups[id2].stance = stanceOf(content2, read(c), id2);
    c.economy = bestEconomy(content2, read(c)) ?? "";
    c.labor = production(content2, read(c)).labor;
    c.research.talent = 20 + 0.6 * c.metrics.schooling;
    c.research.science = clamp(c.metrics.schooling, 5, 95);
    c.research.labs = labTargets(read(c));
    c.research.aging = society(content2, read(c)).elders;
    for (const p of content2.paths.values()) if (p.kind === "historical" && holds(read(c), p.requires)) {
      const s = logistic(score(read(c), p.score));
      c.paths[p.id] = { z: s, stage: s >= 0.65 ? 2 : s >= 0.35 ? 1 : 0 };
    }
    settle(content2, c, external);
    return c;
  }
  function createState(content2, start2, options2) {
    const s = {
      v: 1,
      seed: options2.seed >>> 0,
      month: 0,
      home: options2.home,
      alternate: !!start2.alternate,
      lock: false,
      start: start2.id,
      countries: { [options2.home]: createCountry(content2, start2, options2.external) },
      passed: 0,
      baseCost: 0,
      audit: 0,
      incidents: [],
      log: [],
      history: []
    };
    if (s.alternate) addPaths(content2, s, s.countries[s.home], options2.external);
    for (const other of options2.others ?? []) addCountry(content2, s, other, start2);
    const r = read(s.countries[s.home]);
    s.passed = production(content2, r).output;
    s.baseCost = upkeep(content2, s.countries[s.home]);
    s.elders = s.countries[s.home].research.aging;
    s.listed = LISTED;
    record(s);
    return s;
  }
  function addPaths(content2, s, c, external) {
    for (const p of content2.paths.values()) if (p.kind === "fictional" && holds(read(c), p.requires)) {
      const v = logistic(score(read(c), p.score));
      c.paths[p.id] = { z: v, stage: v >= 0.65 ? 2 : v >= 0.35 ? 1 : 0 };
    }
    settle(content2, c, external);
  }
  function addCountry(content2, s, other, start2 = content2.starts.get(s.start)) {
    if (s.countries[other.id] || Object.keys(s.countries).length >= LIMITS.countries) return false;
    const own2 = start2?.countries?.[other.id] ?? (other.name ? start2?.countries?.[other.name] : void 0) ?? start2?.countries?.["*"];
    const base2 = own2 ?? { era: start2?.era, government: start2?.government, institutions: start2?.institutions, techs: start2?.techs, metrics: start2?.metrics, power: start2?.power };
    const m = {};
    for (const k of metricIds) m[k] = clamp((other.start?.metrics?.[k] ?? base2.metrics?.[k] ?? 50) + (own2 ? 0 : 10 * (random(s) - 0.5)), 1, 99);
    const c = createCountry(content2, { ...base2, metrics: m });
    const behind = own2 ? 0 : Math.max((45 - m.schooling) / 150, ((base2.metrics?.schooling ?? 50) - m.schooling) / 90);
    if (behind > 0) {
      const drop = Math.floor(c.techs.length * behind);
      for (let i = 0; i < drop; i++) {
        const leaf = [...c.techs].reverse().find((id2) => !c.techs.some((t) => t !== id2 && mentions(content2.techs.get(t)?.requires, id2)) && !c.institutions.some((t) => mentions(content2.institutions.get(t)?.requires, id2)));
        if (!leaf) break;
        c.techs = c.techs.filter((t) => t !== leaf);
      }
      settle(content2, c);
    }
    s.countries[other.id] = c;
    return true;
  }
  const mentions = (c, id2) => !!c && typeof c === "object" && (c.tech === id2 || Object.values(c).some((v) => Array.isArray(v) ? v.some((x) => mentions(x, id2)) : mentions(v, id2)));
  function place(content2, c, id2) {
    const e = content2.institutions.get(id2);
    if (!e) return false;
    if (e.slot !== "other") c.institutions = c.institutions.filter((x) => content2.institutions.get(x)?.slot !== e.slot);
    if (!c.institutions.includes(id2)) c.institutions.push(id2);
    return true;
  }
  const upkeep = (content2, c) => sum$1(c.institutions.map((i) => content2.institutions.get(i)?.cost ?? 0));
  const groupShares = (content2, r) => softmax([...content2.groups.values()].filter((g2) => holds(r, g2.requires)).map((g2) => [g2.id, score(r, g2.influence)]));
  const stanceOf = (content2, r, id2) => {
    const g2 = content2.groups.get(id2);
    return Math.tanh(score(r, g2.stance) + 0.5 * attitude(r, g2) + (r.c.groups[id2]?.favor ?? 0));
  };
  function bestEconomy(content2, r) {
    const list2 = [...content2.economies.values()].filter((e) => holds(r, e.requires)).map((e) => ({ id: e.id, v: score(r, e.fit) + (e.id === r.c.economy ? 0.25 : 0) }));
    return list2.sort((a, b) => b.v - a.v)[0]?.id;
  }
  function powers$1(content2, r, alternate2) {
    const usable = [...content2.powers.values()].filter((p) => holds(r, p.requires) && (alternate2 || !p.fictional));
    const target2 = softmax(usable.map((p) => [p.id, 2.5 * (score(r, p.fit) + 0.8 * (r.c.power[p.id] ?? 0))]));
    const rate2 = 1 - Math.exp(-0.08333333333333333 / 15), next = {};
    for (const id2 of /* @__PURE__ */ new Set([...Object.keys(r.c.power), ...Object.keys(target2)])) {
      const v = (r.c.power[id2] ?? 0) + ((target2[id2] ?? 0) - (r.c.power[id2] ?? 0)) * rate2;
      if (v > 1e-4) next[id2] = v;
    }
    const all = sum$1(Object.values(next)) || 1;
    return Object.fromEntries(Object.entries(next).map(([id2, v]) => [id2, v / all]));
  }
  const voice = { universal: 1, lot: 0.8, algorithm: 0.7, property: 0.45, acclamation: 0.35, estates: 0.3, shares: 0.2, appointment: 0.1, hereditary: 0 };
  const participation = (content2, c) => {
    const g2 = content2.governments.get(c.government), b = content2.bodies.get(g2?.body ?? "");
    return (voice[g2?.head ?? "appointment"] + voice[b?.selection ?? "appointment"]) / 2;
  };
  function support(content2, c, id2, government2 = false) {
    const now2 = read(c), then = { ...c, institutions: [...c.institutions] };
    if (government2) {
      then.government = id2;
      for (const i of content2.governments.get(id2)?.institutions ?? []) place(content2, then, i);
    } else place(content2, then, id2);
    const after2 = read(then);
    let n2 = 0;
    for (const [g2, v] of Object.entries(c.groups)) {
      const e = content2.groups.get(g2);
      if (e) n2 += 0.6 * v.influence * (attitude(after2, e) - attitude(now2, e)) + 0.15 * v.influence * v.stance;
    }
    for (const [k, w] of Object.entries(classShares(content2, now2))) {
      const e = content2.classes.get(k);
      n2 += 0.4 * w * (attitude(after2, e) - attitude(now2, e));
    }
    const m = c.metrics, demand = (z(m.literacy) + z(m.urban) + z(m.mobility)) / 3 + 0.3 * Math.tanh(total(content2, now2, "society", "voice") / 1.5);
    n2 += 1.2 * demand * (participation(content2, then) - participation(content2, c));
    return Math.tanh(1.5 * n2 + 0.2 * z(c.metrics.legitimacy));
  }
  function option(content2, c, id2, government2, r = read(c)) {
    const e = government2 ? content2.governments.get(id2) : content2.institutions.get(id2);
    if (!e) return null;
    const months = Math.round((e.months ?? (government2 ? 36 : 24)) * (1.6 - 0.8 * logistic(2 * z(c.metrics.admin))));
    return { id: id2, slot: e.slot ?? "government", months, support: support(content2, c, id2, government2), missing: unmet(r, e.requires) };
  }
  function options(content2, c) {
    const r = read(c);
    return [
      ...[...content2.governments.keys()].filter((id2) => id2 !== c.government).map((id2) => option(content2, c, id2, true, r)),
      ...[...content2.institutions.keys()].filter((id2) => !c.institutions.includes(id2)).map((id2) => option(content2, c, id2, false, r))
    ];
  }
  function beginReform(content2, c, id2, government2, by) {
    const e = government2 ? content2.governments.get(id2) : content2.institutions.get(id2);
    if (!e || c.reform || !holds(read(c), e.requires)) return false;
    c.reform = { id: id2, slot: government2 ? "government" : content2.institutions.get(id2).slot, done: 0, by };
    return true;
  }
  function finish(content2, c, id2, government2) {
    if (!government2) return place(content2, c, id2);
    c.government = id2;
    for (const i of content2.governments.get(id2)?.institutions ?? []) if (holds(read(c), content2.institutions.get(i)?.requires)) place(content2, c, i);
    return true;
  }
  function chooseReform(content2, c) {
    const settled2 = logistic(3 * z(c.metrics.legitimacy) - 3 * z(c.metrics.unrest));
    const bar = (o) => o.slot === "government" ? 0.3 + 0.6 * settled2 : 0.3;
    const ranked = options(content2, c).filter((o) => !o.missing.length && o.slot !== "other").map((o) => ({ o, v: o.support + gain$1(content2, c, o) - bar(o) })).sort((a, b) => b.v - a.v);
    return ranked[0]?.v > 0 ? ranked[0].o : null;
  }
  function gain$1(content2, c, o) {
    const r = read(c);
    const worth2 = (id2) => {
      const e = o.slot === "government" ? content2.governments.get(id2) : content2.institutions.get(id2);
      return e ? sum$1(Object.entries(interest).map(([k, w]) => w * (e.effects?.[k] ?? 0))) - 0.05 * ("cost" in e ? e.cost ?? 0 : 0) + 0.5 * score(r, e.fit) : 0;
    };
    const before = o.slot === "government" ? c.government : c.institutions.find((i) => content2.institutions.get(i)?.slot === o.slot);
    return clamp(worth2(o.id) - (before ? worth2(before) : 0), -0.5, 0.5);
  }
  function resolve(s, c, incident, side) {
    const g2 = (id2) => c.groups[id2];
    const change = (id2, v) => {
      if (g2(id2)) g2(id2).favor = clamp(g2(id2).favor + v, -1.5, 1.5);
    };
    const h = incident.heat;
    if (side === "both") {
      change(incident.a, 0.15);
      change(incident.b, 0.15);
    } else {
      change(side === "a" ? incident.a : incident.b, 0.5);
      change(side === "a" ? incident.b : incident.a, -0.6);
    }
    const unrest2 = side === "both" ? -3 * h : 6 * h * (g2(side === "a" ? incident.b : incident.a)?.influence ?? 0.2) * 3;
    const legitimacy2 = side === "both" ? -2 * h : 2 * h;
    c.metrics.unrest = clamp(c.metrics.unrest + unrest2, 1, 99);
    c.metrics.legitimacy = clamp(c.metrics.legitimacy + legitimacy2, 1, 99);
    s.incidents = s.incidents.filter((x) => x.id !== incident.id);
    return {
      unrest: unrest2,
      legitimacy: legitimacy2,
      /** One-off cost, percent of yearly output. */
      cost: side === "both" ? 0.3 * h : 0
    };
  }
  const stronger = (c, i) => {
    const lead = (c.groups[i.a]?.influence ?? 0) - (c.groups[i.b]?.influence ?? 0);
    return Math.abs(lead) < 0.03 ? "both" : lead > 0 ? "a" : "b";
  };
  const known = (s) => {
    const n2 = /* @__PURE__ */ new Map(), all = Object.values(s.countries);
    for (const c of all) for (const t of c.techs) n2.set(t, (n2.get(t) ?? 0) + 1);
    for (const [k, v] of n2) n2.set(k, v / Math.max(1, all.length));
    return n2;
  };
  const adoption = known;
  function advance(content2, s, options2) {
    update(content2, s);
    const out = [], shares2 = known(s), all = Object.entries(s.countries);
    const near = /* @__PURE__ */ new Map(), weight2 = options2.channel ? sum$1(all.map(([id2]) => id2 === s.home ? 1 : options2.channel(id2))) : 0;
    if (options2.channel) for (const [id2, c] of all) for (const t of c.techs) near.set(t, (near.get(t) ?? 0) + (id2 === s.home ? 1 : options2.channel(id2)) / Math.max(1, all.length, weight2));
    const month2 = {
      ...options2,
      standards: standardsOf(s),
      attraction: sum$1(all.map(([, c]) => attraction(read(c)))) / Math.max(1, all.length),
      known: (t, id2) => (options2.channel && id2 === s.home ? near : shares2).get(t) ?? 0
    };
    s.month++;
    if (s.audit > 0) s.audit--;
    for (const [id2, c] of Object.entries(s.countries)) step(content2, s, id2, c, month2, out);
    s.log = [...s.log, ...out.filter((e) => e.country === s.home || e.kind === "era")].slice(-300);
    if (s.month % 3 === 0) record(s);
    return out;
  }
  function record(s) {
    const c = s.countries[s.home];
    s.history.push({ m: s.month, x: metricIds.map((k) => Math.round(c.metrics[k] * 10) / 10), p: Object.fromEntries(Object.entries(c.paths).map(([k, v]) => [k, Math.round(v.z * 100) / 100])) });
    if (s.history.length > KEEP.history) s.history = s.history.filter((_, i) => i % 2 === 1 || i > KEEP.history / 2);
  }
  function step(content2, s, id2, c, o, out) {
    const home = id2 === s.home, auto = o.auto(id2), r = read(c);
    const say = (kind, ref2, value) => out.push({ month: s.month, country: id2, kind, ref: ref2, ...value === void 0 ? {} : { value } });
    const external = home ? o.external : void 0;
    const metrics$1 = {};
    for (const k of metricIds) metrics$1[k] = clamp(c.metrics[k] + (capacity(content2, r, k, external) - c.metrics[k]) * (1 - Math.exp(-0.08333333333333333 / metrics[k])), 1, 99);
    const power2 = powers$1(content2, r, s.alternate);
    const roll = () => random(s);
    const { progress: progress2, found: found2 } = researchMonth(content2, c, r, s.alternate, (t) => o.known(t, id2), roll, say);
    const spread2 = spreadMonth(content2, c, r, o.standards, home, roll, say);
    chooseStandards(content2, c, r, o.standards, auto, roll, say);
    talentMonth(c, r, o.attraction);
    const influence = groupShares(content2, r);
    const groups2 = {};
    for (const [g2, target2] of Object.entries(influence)) {
      const old2 = c.groups[g2] ?? { influence: 0, stance: 0, favor: 0 };
      groups2[g2] = { influence: old2.influence + (target2 - old2.influence) * (1 - Math.exp(-0.08333333333333333 / 3)), stance: old2.stance + (stanceOf(content2, r, g2) - old2.stance) * (1 - Math.exp(-0.08333333333333333)), favor: old2.favor * Math.exp(-0.08333333333333333 / 2) };
    }
    const whole = sum$1(Object.values(groups2).map((g2) => g2.influence)) || 1;
    for (const g2 of Object.values(groups2)) g2.influence /= whole;
    const paths2 = {};
    for (const p of content2.paths.values()) {
      const old2 = c.paths[p.id] ?? { z: 0, stage: 0 };
      const can = (s.alternate || p.kind !== "fictional") && holds(r, p.requires);
      const target2 = can ? logistic(score(r, p.score)) : 0;
      const v = old2.z + (target2 - old2.z) * (1 - Math.exp(-0.08333333333333333 / 4));
      const stage = v >= (old2.stage === 2 ? 0.5 : 0.65) ? 2 : v >= (old2.stage >= 1 ? 0.22 : 0.35) ? 1 : 0;
      if (stage !== old2.stage) say(stage > old2.stage ? "path-up" : "path-down", p.id, stage);
      if (v > 2e-3 || stage) paths2[p.id] = { z: v, stage };
    }
    for (const x of rivalries(content2, r)) {
      if (random(s) >= 0.05 * x.heat) continue;
      const incident = { id: `${s.month}:${x.path}:${x.rivalry.id}`, month: s.month, path: x.path, rivalry: x.rivalry.id, a: x.rivalry.a, b: x.rivalry.b, heat: x.heat };
      if (home && !auto) {
        if (s.incidents.length < KEEP.incidents && !s.incidents.some((i) => i.rivalry === x.rivalry.id && i.path === x.path)) {
          s.incidents.push(incident);
          say("incident", x.rivalry.id, x.heat);
        }
      } else {
        incident.id += ":" + id2;
        const before = { ...c.metrics };
        resolve(s, c, incident, stronger(c, incident));
        for (const k of ["unrest", "legitimacy"]) metrics$1[k] = clamp(metrics$1[k] + c.metrics[k] - before[k], 1, 99);
        for (const g2 of [x.rivalry.a, x.rivalry.b]) if (groups2[g2]) groups2[g2].favor = c.groups[g2]?.favor ?? 0;
        if (home) say("incident-auto", x.rivalry.id, x.heat);
      }
    }
    Object.assign(c, { metrics: metrics$1, power: power2, progress: progress2, groups: groups2, paths: paths2, ...spread2 });
    if (home) for (const i of s.incidents.filter((x) => s.month - x.month >= 12)) {
      resolve(s, c, i, stronger(c, i));
      say("incident-auto", i.rivalry, i.heat);
    }
    for (const t of found2) {
      c.techs.push(t);
      c.pilot[t] = 0;
      delete c.research.licences[t];
      say("tech", t);
    }
    if (found2.length || c.research.queue.length && !c.focus) setQueue(content2, c, c.research.queue.length ? c.research.queue : c.focus ? [c.focus] : [], read(c));
    for (const [t, from] of Object.entries(c.research.licences)) if (!s.countries[from]?.techs.includes(t) || home && o.channel && o.channel(from) <= 0) {
      delete c.research.licences[t];
      say("tech-cut", t);
    }
    if (c.reform) reform(content2, s, c, say);
    else if (auto && random(s) < 0.02) {
      const pick2 = chooseReform(content2, c);
      if (pick2) {
        beginReform(content2, c, pick2.id, pick2.slot === "government", "auto");
        say("reform-start", pick2.id);
      }
    }
    const now2 = read(c), labor2 = production(content2, now2).labor;
    const people = society(content2, now2), fewer = c.research.jobs === null ? 0 : Math.max(0, c.research.jobs - people.jobs);
    c.displaced = clamp(c.displaced * Math.exp(-0.08333333333333333 / 5) + Math.max(0, c.labor - labor2) * 0.5 + fewer * 0.15, 0, 1);
    c.labor = labor2;
    c.research.jobs = people.jobs;
    c.research.aging += (people.elders - c.research.aging) * (1 - Math.exp(-0.08333333333333333 / 25));
    if (auto && s.month % 12 === c.techs.length % 12) govern(content2, s, id2, c, now2, { ...o, random: () => random(s) });
    const economy = bestEconomy(content2, now2);
    if (economy && economy !== c.economy) {
      c.economy = economy;
      say("economy", economy);
    }
    if (!s.lock) {
      const ranked = [...content2.eras.values()].filter((e) => holds(now2, e.requires)).map((e) => ({ id: e.id, v: score(now2, e.fit) + (e.id === c.era ? 0.35 : 0) })).sort((a, b) => b.v - a.v);
      if (ranked[0] && ranked[0].id !== c.era) {
        c.era = ranked[0].id;
        say("era", c.era);
      }
    }
  }
  function reform(content2, s, c, say) {
    const f2 = c.reform, government2 = f2.slot === "government";
    const e = government2 ? content2.governments.get(f2.id) : content2.institutions.get(f2.id);
    if (!e || !holds(read(c), e.requires)) {
      c.reform = null;
      return say("reform-lost", f2.id);
    }
    const need2 = option(content2, c, f2.id, government2);
    f2.done++;
    const risk2 = 0.06 * logistic(-5 * need2.support - 1.5 * z(c.metrics.admin));
    if (random(s) < risk2) {
      c.reform = null;
      c.metrics.legitimacy = clamp(c.metrics.legitimacy - 4, 1, 99);
      return say("reform-failed", f2.id);
    }
    if (f2.done < need2.months) return;
    c.reform = null;
    finish(content2, c, f2.id, government2);
    c.metrics.unrest = clamp(c.metrics.unrest + 12 * Math.max(0, -need2.support), 1, 99);
    say("reform-done", f2.id);
  }
  const budgetCost = (content2, s) => {
    const c = s.countries[s.home];
    return sum$1(policyIds.map((k) => c.policies[k] / 100 * policyCost[k])) + upkeep(content2, c) - s.baseCost + sum$1(Object.values(researchCost(content2, c))) + agingCost(s);
  };
  const agingCost = (s) => clamp(0.06 * (s.countries[s.home].research.aging - (s.elders ?? s.countries[s.home].research.aging)), -1, 3);
  const STANDARD_GROWTH = 1.6;
  function economyInput(content2, s, dt) {
    const c = s.countries[s.home], r = read(c);
    const gap2 = 25 * (production(content2, r).output - s.passed);
    const passing = clamp(gap2, -3 * dt, 3 * dt);
    const level2 = passing + ((content2.economies.get(c.economy)?.growth ?? STANDARD_GROWTH) - STANDARD_GROWTH) * dt;
    return { passing, level: level2, potential: STANDARD_GROWTH, inflation: 0, confidence: clamp(-12 * Math.max(0, z(c.metrics.unrest)), -12, 0), unemployment: clamp(20 * c.displaced, 0, 8) };
  }
  function afterEconomy(content2, s, dt) {
    s.passed += economyInput(content2, s, dt).passing / 25;
  }
  const reasons = (r, terms2 = []) => terms2.map((t) => ({ on: t.on, value: contribution(r, t), basis: t.basis ?? "design" })).filter((x) => Math.abs(x.value) > 0.02).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  function need$1(text2) {
    const one = (t) => {
      if (t[0] === "!") return { not: one(t.slice(1)) };
      const m = /^([mp]):([\w-]+)([<>])([\d.]+)$/.exec(t);
      if (m) return { [m[1] === "m" ? "metric" : "power"]: m[2], [m[3] === ">" ? "gte" : "lte"]: Number(m[4]) };
      return t.startsWith("i:") ? { institution: t.slice(2) } : t.startsWith("g:") ? { government: t.slice(2) } : { tech: t };
    };
    const all = text2.split(" ").filter(Boolean).map((g2) => g2.includes("|") ? { any: g2.split("|").map(one) } : one(g2));
    return !all.length ? void 0 : all.length === 1 ? all[0] : { all };
  }
  const when = (text2) => {
    const requires2 = need$1(text2 ?? "");
    return requires2 ? { requires: requires2 } : {};
  };
  const terms = (text2) => text2.split(",").map((t) => t.trim().split(/\s+/)).map((p) => ({ on: p.slice(0, -1), w: Number(p.at(-1)) }));
  const fit = (text2) => text2 ? { fit: terms(text2) } : {};
  const fx = (text2 = "") => {
    const p = text2.split(" ").filter(Boolean), effects2 = {};
    for (let i = 0; i < p.length; i += 2) effects2[p[i]] = Number(p[i + 1]);
    return p.length ? { effects: effects2 } : {};
  };
  const ids = (t = "") => t.split(" ").filter(Boolean);
  const levels = (...v) => Object.fromEntries(metricIds.map((k, i) => [k, v[i]]));
  const tech$1 = (era2, kind, rows2) => rows2.map(([id2, cost, requires2, effects2, more2]) => ({ id: id2, era: era2, kind, cost, ...when(requires2), ...fx(effects2), ...more2 }));
  const quick = (t) => ({ speed: terms(t) });
  const techs$1 = [
    ...tech$1("ancient", "historical", [
      ["writing", 8, "", "admin .5 literacy .5 comms .3"],
      ["irrigation", 6, "", "commerce .2 urban .3 central .2"],
      ["bronze", 6, "", "industry .2"],
      ["ironworking", 8, "bronze", "industry .3"],
      ["roads", 8, "", "transport .5 central .3"],
      ["sailing", 7, "", "transport .3 commerce .3"],
      ["masonry", 6, "", "urban .3"],
      ["minting", 6, "bronze", "commerce .4"],
      ["alphabet", 8, "writing", "literacy .4"],
      ["philosophy", 9, "writing", "schooling .4"],
      ["siegecraft", 8, "masonry ironworking", "central .1"]
    ]),
    ...tech$1("medieval", "historical", [
      ["heavy-plough", 10, "ironworking", "commerce .2 urban .1"],
      ["watermill", 9, "masonry", "industry .3 automation .1", { power: "water" }],
      ["windmill", 9, "watermill", "industry .2", { power: "water" }],
      ["stirrup", 7, "ironworking", "central -.1"],
      ["paper", 10, "writing", "admin .2 literacy .2 comms .2"],
      ["universities", 12, "philosophy paper|alphabet", "schooling .5", quick("metric.urban .6")],
      ["compass", 9, "sailing", "transport .1 commerce .2"],
      ["clockwork", 11, "ironworking watermill", "automation .2", quick("metric.urban .5")],
      ["guildcraft", 8, "ironworking", "commerce .2 labor .1"]
    ]),
    ...tech$1("early", "historical", [
      ["printing", 12, "paper alphabet|writing", "literacy .6 comms .4 media .6", quick("metric.urban .8, metric.commerce .4")],
      ["gunpowder", 11, "ironworking", "central .4"],
      ["ocean-ships", 12, "compass", "transport .3 commerce .5", quick("metric.commerce .8")],
      ["double-entry", 9, "paper minting", "commerce .3 admin .2", quick("metric.commerce .8")],
      ["banking", 10, "double-entry", "commerce .3 capital .3"],
      ["joint-stock", 10, "banking ocean-ships", "capital .5 commerce .3"],
      ["scientific-method", 14, "universities printing", "schooling .5", quick("metric.schooling 1")],
      ["postal-service", 9, "roads paper", "comms .5 admin .2"],
      ["census", 10, "paper printing", "admin .5 surveillance .1", quick("metric.admin .8")]
    ]),
    ...tech$1("modern", "historical", [
      ["steam-engine", 14, "scientific-method clockwork", "industry .6 transport .1", { power: "steam", speed: [{ on: ["metric.schooling"], w: 1, basis: "evidence", ref: "squicciarini2015" }, { on: ["metric.industry"], w: 0.5 }] }],
      ["textile-machines", 11, "clockwork guildcraft", "industry .5 automation .3 inequality .1", quick("metric.industry .5, metric.commerce .6")],
      ["coke-iron", 10, "ironworking scientific-method", "industry .3", { power: "steam" }],
      ["railways", 13, "steam-engine coke-iron", "transport 1 urban .4 central .3 commerce .3", { power: "steam" }],
      ["telegraph", 11, "scientific-method", "comms .9 admin .2 media .3"],
      ["steelmaking", 12, "coke-iron", "industry .4 capital .2", { power: "steam" }],
      ["vaccination", 11, "scientific-method", "urban .2"],
      ["sanitation", 11, "masonry census", "urban .4"],
      ["mass-schooling", 12, "printing census", "literacy .8 schooling .4", quick("metric.admin .6, metric.literacy .6")],
      ["rotary-press", 10, "printing steam-engine", "media .7 literacy .2", { power: "steam" }],
      ["chemistry", 13, "scientific-method", "industry .2", quick("metric.schooling .8")],
      ["rifling", 10, "gunpowder coke-iron", "central .1"]
    ]),
    ...tech$1("contemporary", "historical", [
      ["electricity", 14, "scientific-method telegraph|chemistry", "industry .4 comms .3 urban .3", { power: "electricity" }],
      ["combustion-engine", 13, "steelmaking chemistry", "transport .6 industry .3", { power: "combustion" }],
      ["oil-refining", 11, "chemistry steelmaking", "industry .2 capital .3", { power: "combustion" }],
      ["telephone", 10, "telegraph electricity", "comms .5", { power: "electricity" }],
      ["radio", 11, "telegraph electricity", "media .8 comms .3", { power: "electricity" }],
      ["assembly-line", 12, "steelmaking electricity|combustion-engine", "industry .6 automation .4 labor .4 capital .3"],
      ["aviation", 13, "combustion-engine", "transport .4", { power: "combustion" }],
      ["antibiotics", 13, "chemistry vaccination", "urban .1"],
      ["synthetic-fertilizer", 12, "chemistry electricity", "urban .3 industry .1"],
      ["armour", 11, "combustion-engine rifling", "", { power: "combustion" }],
      ["survey-sampling", 11, "census mass-schooling", "admin .1 information .1"],
      ["television", 12, "radio", "media .6", { power: "electricity" }],
      ["nuclear-fission", 18, "electricity chemistry", "industry .1", { power: "electricity" }],
      ["computer", 15, "electricity radio", "admin .4 automation .4", { power: "compute" }],
      ["container-shipping", 10, "combustion-engine computer|steelmaking", "commerce .5 transport .2"],
      ["jet-engine", 13, "aviation", "transport .3", { power: "combustion" }],
      ["microchip", 15, "computer", "automation .5 comms .2", { power: "compute" }],
      ["satellites", 15, "jet-engine computer", "comms .3 surveillance .2", { power: "compute" }],
      ["internet", 14, "microchip telephone", "comms .8 media .5 commerce .3 information .2", { power: "compute" }],
      ["robotics", 14, "microchip assembly-line", "automation .6 industry .2", { power: "compute" }],
      ["machine-learning", 16, "internet", "automation .5 surveillance .3 information .4", { power: "compute" }],
      ["solar-grid", 14, "electricity microchip", "industry .1", { power: "electricity" }]
    ]),
    ...tech$1("future", "fictional", [
      ["general-automation", 22, "machine-learning robotics", "automation 1 labor -.5 inequality .2", { power: "compute" }],
      ["fusion", 26, "nuclear-fission machine-learning", "industry .4", { power: "electricity" }],
      ["gene-medicine", 20, "antibiotics machine-learning", "inequality .1"],
      ["orbital-industry", 24, "satellites robotics", "industry .3 capital .2"],
      ["digital-ledger", 16, "internet", "commerce .2 surveillance .2", { power: "compute" }],
      ["autonomous-weapons", 18, "machine-learning armour", "surveillance .2", { power: "compute" }]
    ]),
    // Steam carried further than it was. The path-specific steps only open once steam is widespread.
    ...tech$1("modern", "fictional", [
      ["precision-steam", 12, "steam-engine steelmaking p:steam>0.3", "industry .5 transport .2", { power: "steam" }],
      ["pneumatic-network", 13, "precision-steam", "comms .5 urban .3", { power: "steam" }],
      ["mechanical-computing", 16, "precision-steam clockwork census", "admin .5 automation .5", { power: "steam" }],
      ["steam-carriage", 12, "precision-steam", "transport .6", { power: "steam" }],
      ["airship-fleet", 14, "precision-steam chemistry", "transport .5 central .2", { power: "steam" }]
    ]),
    ...tech$1("contemporary", "fictional", [
      ["heavy-diesel", 13, "combustion-engine assembly-line p:combustion>0.3", "industry .6 transport .3 capital .2", { power: "combustion" }],
      ["synthetic-fuel", 13, "heavy-diesel oil-refining", "industry .2 central .2", { power: "combustion" }],
      ["mass-loudspeakers", 11, "radio heavy-diesel", "media .6 central .3 information .4", { power: "combustion" }],
      ["land-battleship", 15, "heavy-diesel armour", "central .1", { power: "combustion" }],
      ["private-networks", 14, "internet m:capital>65", "information .7 capital .4", { power: "compute" }],
      ["predictive-policing", 14, "machine-learning private-networks", "surveillance .8 unrest -.2", { power: "compute" }],
      ["neural-link", 20, "machine-learning private-networks", "comms .3 information .4 inequality .3", { power: "compute" }],
      ["synthetic-staff", 18, "robotics private-networks", "automation .8 labor -.5 inequality .3", { power: "compute" }]
    ])
  ];
  const powers = [
    { id: "muscle", ...fit(".5, metric.industry -1.4") },
    { id: "water", ...when("watermill|windmill"), ...fit(".5, metric.industry -.6") },
    { id: "steam", ...when("steam-engine"), ...fit(".7, metric.industry .4, tech.railways .3, tech.electricity -.4, tech.combustion-engine -.4, tech.precision-steam .6, tech.steam-carriage .5, tech.mechanical-computing .4, tech.airship-fleet .3") },
    { id: "combustion", ...when("combustion-engine"), ...fit(".9, metric.transport .4, tech.oil-refining .3, tech.heavy-diesel .6, tech.synthetic-fuel .4") },
    { id: "electricity", ...when("electricity"), ...fit("1, metric.industry .4, metric.urban .4, tech.microchip .2, tech.solar-grid .2, tech.fusion .5") },
    { id: "compute", ...when("computer"), ...fit(".6, metric.automation .5, metric.comms .4, tech.internet .4, tech.machine-learning .3, tech.general-automation .5") }
  ];
  const inst = (slot, rows2) => rows2.map(([id2, requires2, effects2, cost, months]) => ({ id: id2, slot, ...when(requires2), ...fx(effects2), ...cost ? { cost } : {}, months: months ?? 24 }));
  const institutions = [
    ...inst("status", [["kinship", "", "mobility -.1"], ["citizen-slave", "", "inequality .4 mobility -.2"], ["estates", "", "inequality .4 mobility -.5"], ["legal-equality", "printing", "mobility .5 inequality -.2 legitimacy .1", 0, 60], ["credit-rank", "private-networks", "surveillance .5 mobility -.4 inequality .4"]]),
    ...inst("property", [["communal-land", "", "inequality -.3"], ["fiefs", "", "central -.5 inequality .3"], ["freehold", "writing", "commerce .2"], ["private-capital", "joint-stock", "capital .4 commerce .3 inequality .2"], ["state-ownership", "mass-schooling steelmaking", "capital -.6 central .5 commerce -.4 inequality -.3", 0, 60], ["data-property", "private-networks", "information .5 capital .4"]]),
    ...inst("labor", [["household-labor"], ["slavery", "", "inequality .5 mobility -.4 unrest .2"], ["serfdom", "", "inequality .3 mobility -.5"], ["guild-labor", "guildcraft", "labor .2 commerce .1"], ["wage-labor", "double-entry", "mobility .3 commerce .2 labor .2"], ["labor-code", "mass-schooling i:legal-equality", "labor .6 inequality -.3 unrest -.2", 0.3], ["platform-work", "internet", "labor -.5 automation .2 inequality .3"], ["managed-automation", "general-automation", "automation .5 labor -.3"]]),
    ...inst("tax", [["tribute-tax", "", "central -.1"], ["land-tax", "writing", "admin .2 central .1"], ["feudal-dues", "", "central -.3"], ["tax-farming", "minting", "admin -.2 inequality .2"], ["excise", "census", "admin .2"], ["income-tax", "mass-schooling census", "admin .3 inequality -.3", 0, 36], ["data-levy", "digital-ledger", "admin .2 information -.2"]]),
    ...inst("money", [["barter", "", "commerce -.2"], ["coinage", "minting", "commerce .2"], ["bank-notes", "banking printing", "commerce .3 capital .1"], ["metal-standard", "banking census", "commerce .2"], ["fiat-money", "census telegraph i:central-bank", "commerce .2 central .1"], ["digital-money", "digital-ledger", "surveillance .3 commerce .2"], ["company-scrip", "private-networks", "capital .4 central -.4"]]),
    ...inst("education", [["oral-teaching"], ["temple-schools", "writing", "schooling .2"], ["private-tutors", "philosophy", "schooling .2 inequality .1"], ["chartered-universities", "universities", "schooling .3"], ["compulsory-school", "mass-schooling", "literacy .8 schooling .5 mobility .3", 1.5, 48], ["corporate-academies", "private-networks", "schooling .3 inequality .4 capital .2"]]),
    ...inst("medicine", [["folk-medicine"], ["charity-hospitals", "writing", "legitimacy .1"], ["public-health", "vaccination|sanitation", "urban .2 legitimacy .1", 0.5], ["universal-care", "antibiotics", "inequality -.3 legitimacy .2", 3, 48], ["contract-clinics", "private-networks", "inequality .3 capital .2"]]),
    ...inst("welfare", [["kin-care"], ["alms", "", "unrest -.1"], ["poor-relief", "census|printing", "unrest -.2 mobility -.1", 0.5], ["social-insurance", "mass-schooling census", "inequality -.4 unrest -.3 legitimacy .2", 4, 48], ["basic-income", "machine-learning", "inequality -.5 unrest -.3", 7, 48]]),
    ...inst("faith", [["ancestral-rites"], ["civic-cult", "", "legitimacy .2"], ["church-authority", "writing", "legitimacy .3 information .3 mobility -.1"], ["toleration", "printing", "mobility .1 commerce .1"], ["secular-state", "mass-schooling", "mobility .2"]]),
    ...inst("bureau", [["household-officials"], ["annual-magistrates", "writing", "admin .2 mobility .1"], ["vassal-rule", "", "central -.4"], ["examination-service", "paper", "admin .4 central .3 mobility .2"], ["sold-offices", "double-entry", "admin .1 inequality .2"], ["merit-service", "mass-schooling|scientific-method", "admin .5 mobility .2", 0.5, 36], ["algorithmic-offices", "machine-learning", "admin .4 surveillance .4 information .3"]]),
    ...inst("army", [["tribal-levy"], ["citizen-militia", "", "labor .1"], ["knight-service", "stirrup", "central -.3"], ["mercenaries", "minting", "unrest .1", 0.3], ["standing-army", "gunpowder", "central .3", 0.8], ["conscription", "census gunpowder", "central .3 unrest .1"], ["professional-force", "mass-schooling", "admin .1", 0.8], ["private-security", "private-networks", "capital .2 central -.4"]]),
    ...inst("press", [["rumour"], ["heralds", "writing", "comms .1 information .2"], ["licensed-print", "printing", "media .2 information .3"], ["free-press", "printing", "media .3 information -.4 legitimacy .1"], ["state-broadcast", "radio", "media .3 information .6 central .2"], ["open-network", "internet", "media .3 information -.2"], ["platform-feeds", "private-networks", "information .7 surveillance .2"]]),
    ...inst("law", [["custom"], ["written-law", "writing", "admin .2 legitimacy .1"], ["religious-law", "writing", "legitimacy .2 mobility -.1"], ["royal-edicts", "writing", "central .2"], ["constitution", "printing", "legitimacy .3 mobility .2", 0, 48], ["rights-charter", "mass-schooling i:legal-equality", "legitimacy .2 surveillance -.4", 0, 36], ["contract-law", "private-networks", "central -.4 capital .4"]]),
    ...inst("finance", [["moneylenders"], ["merchant-banks", "banking", "capital .2 commerce .2"], ["central-bank", "banking census", "commerce .2 central .1"], ["house-banks", "private-networks", "capital .4 central -.2"]]),
    ...inst("franchise", [["no-franchise"], ["citizen-franchise", "", "legitimacy .2 inequality -.1"], ["property-franchise", "printing", "legitimacy .1"], ["universal-franchise", "mass-schooling i:legal-equality", "legitimacy .3 inequality -.2 labor .2", 0, 48], ["stake-franchise", "private-networks", "inequality .3 capital .3"]]),
    ...inst("other", [["trade-unions", "i:wage-labor|i:labor-code|i:platform-work m:labor>30", "labor .5 inequality -.2", 0, 12], ["factory-acts", "textile-machines census", "labor .2 unrest -.2", 0.1, 18], ["patent-office", "scientific-method printing", "schooling .2 capital .1", 0, 12], ["surveillance-act", "telephone", "surveillance .5 legitimacy -.1", 0.3, 12], ["antitrust", "steelmaking i:constitution|i:rights-charter", "capital -.6 information -.2", 0.1, 24]])
  ];
  for (const [id2, fit2] of Object.entries({
    "church-authority": "metric.literacy -1, metric.mobility -.8",
    "religious-law": "metric.literacy -1, metric.mobility -.8",
    "temple-schools": "metric.schooling -.7",
    "private-tutors": "metric.schooling -.5",
    "compulsory-school": "metric.industry .4, metric.urban .3",
    "charity-hospitals": "metric.urban -.6, metric.admin -.3",
    "folk-medicine": "metric.schooling -.6",
    "public-health": "metric.urban .3",
    alms: "metric.urban -.5, metric.admin -.3",
    "kin-care": "metric.urban -.6",
    "poor-relief": "metric.industry -.3",
    "social-insurance": "metric.industry .4",
    "land-tax": "metric.industry -.7",
    "tribute-tax": "metric.admin -.6",
    "feudal-dues": "metric.central -.5",
    "tax-farming": "metric.admin -.6",
    "income-tax": "metric.admin .4, metric.industry .2",
    barter: "metric.commerce -.7",
    coinage: "metric.commerce -.5",
    "bank-notes": "metric.comms -.6",
    "metal-standard": "metric.comms -.3",
    "guild-labor": "metric.industry -.8",
    serfdom: "metric.commerce -.5, metric.industry -.5",
    slavery: "metric.industry -.5, metric.mobility -.5",
    "household-officials": "metric.admin -.7",
    "annual-magistrates": "metric.admin -.4",
    "examination-service": "metric.industry -.4",
    rumour: "metric.comms -.7",
    heralds: "metric.media -.6, metric.literacy -.4",
    custom: "metric.admin -.6",
    "royal-edicts": "metric.mobility -.5",
    moneylenders: "metric.commerce -.6",
    "tribal-levy": "metric.central -.6",
    "knight-service": "metric.central -.6",
    "standing-army": "metric.industry -.3",
    "communal-land": "metric.commerce -.6",
    fiefs: "metric.central -.6",
    estates: "metric.mobility -1, metric.literacy -1",
    "legal-equality": "metric.mobility .6, metric.literacy .6",
    "citizen-slave": "metric.mobility -.6",
    "no-franchise": "metric.literacy -1, metric.urban -.6",
    "property-franchise": "metric.commerce .3",
    "citizen-franchise": "metric.urban .3",
    "universal-franchise": "metric.literacy .7, metric.urban .5",
    "rights-charter": "metric.literacy .3",
    "free-press": "metric.literacy .3"
  })) institutions.find((i) => i.id === id2).fit = terms(fit2);
  const actors = [["clan", 75], ["house", 65], ["faction", 40], ["order", 80], ["estate", 55], ["clique", 50], ["party", 70], ["company", 85], ["community", 30]].map(([id2, cohesion]) => ({ id: String(id2), cohesion: Number(cohesion) }));
  const body = (id2, actor, selection2, term, lawmaking) => ({ id: id2, actor, selection: selection2, term, lawmaking });
  const bodies = [
    body("tribal-meeting", "clan", "acclamation", 0, "consent"),
    body("popular-assembly", "faction", "lot", 1, "binding"),
    body("senate", "faction", "appointment", 0, "consent"),
    body("noble-council", "house", "hereditary", 0, "consent"),
    body("estates-general", "estate", "estates", 0, "consent"),
    body("synod", "order", "appointment", 0, "binding"),
    body("court-council", "clique", "appointment", 0, "advisory"),
    body("propertied-parliament", "party", "property", 7, "binding"),
    body("elected-parliament", "party", "universal", 4, "binding"),
    body("party-congress", "party", "appointment", 5, "consent"),
    body("shareholder-board", "company", "shares", 1, "binding"),
    body("network-assembly", "community", "algorithm", 1, "binding")
  ];
  const gov = (id2, system, bodyId, head, requires2, set, effects2 = "") => ({ id: id2, system, body: bodyId, head, ...when(requires2), institutions: ids(set), ...fx(effects2) });
  const governments = [
    gov("tribal-council", "collective", "tribal-meeting", "acclamation", "", "no-franchise", "central -.3 legitimacy .1"),
    gov("citizen-assembly", "collective", "popular-assembly", "lot", "writing", "citizen-franchise", "legitimacy .2"),
    gov("senatorial-republic", "presidential", "senate", "acclamation", "writing", "citizen-franchise annual-magistrates", "admin .1"),
    gov("noble-rule", "collective", "noble-council", "hereditary", "", "no-franchise", "inequality .2 central -.2"),
    gov("feudal-monarchy", "monarchy", "noble-council", "hereditary", "ironworking", "no-franchise vassal-rule", "central -.3"),
    gov("estates-monarchy", "monarchy", "estates-general", "hereditary", "writing guildcraft", "no-franchise", "legitimacy .1"),
    gov("clerical-rule", "collective", "synod", "appointment", "writing", "no-franchise church-authority", "legitimacy .2 information .2"),
    gov("bureaucratic-empire", "monarchy", "court-council", "hereditary", "paper", "no-franchise examination-service", "admin .2 central .4"),
    gov("royal-absolutism", "monarchy", "court-council", "hereditary", "gunpowder", "no-franchise royal-edicts", "central .4"),
    gov("constitutional-monarchy", "monarchy", "propertied-parliament", "hereditary", "printing", "property-franchise constitution", "legitimacy .2"),
    gov("party-republic", "parliamentary", "propertied-parliament", "property", "printing", "property-franchise constitution", "mobility .1"),
    gov("parliamentary-democracy", "parliamentary", "elected-parliament", "universal", "mass-schooling i:legal-equality", "universal-franchise constitution", "legitimacy .2"),
    gov("presidential-democracy", "presidential", "elected-parliament", "universal", "mass-schooling i:legal-equality", "universal-franchise constitution", "legitimacy .2"),
    gov("one-party-state", "presidential", "party-congress", "acclamation", "mass-schooling rotary-press|radio", "no-franchise", "central .5 information .4"),
    gov("company-state", "collective", "shareholder-board", "shares", "private-networks m:capital>70", "stake-franchise contract-law", "capital .4 central -.2 inequality .2"),
    gov("network-democracy", "collective", "network-assembly", "algorithm", "digital-ledger", "universal-franchise", "information -.2 admin .1")
  ];
  const share = (id2, requires2, share2, likes = "", dislikes = "") => ({ id: id2, ...when(requires2), share: terms(share2), likes: ids(likes), dislikes: ids(dislikes) });
  const classes = [
    share("kinsfolk", "m:urban<25", ".6, metric.central -1.5", "communal-land kinship", "slavery land-tax"),
    share("citizens", "i:citizen-slave|i:citizen-franchise m:industry<40", ".4, metric.urban .8", "citizen-franchise written-law", "no-franchise"),
    share("slaves", "i:slavery", ".2, metric.inequality 1", "", "slavery citizen-slave"),
    share("peasants", "m:industry<70", "1.2, metric.industry -2, metric.urban -1.5", "freehold legal-equality", "feudal-dues serfdom tax-farming"),
    share("serfs", "i:serfdom", "1.1, metric.urban -1", "", "serfdom feudal-dues fiefs"),
    share("nobles", "i:estates|i:fiefs|i:citizen-slave", "-1.6, metric.inequality .5", "estates fiefs serfdom", "legal-equality income-tax universal-franchise"),
    share("clergy", "i:church-authority|i:civic-cult|i:religious-law", "-1.8", "church-authority temple-schools", "secular-state"),
    share("artisans", "m:automation<50", "-.3, metric.commerce .6, metric.automation -1", "guild-labor", "platform-work"),
    share("burghers", "minting m:industry<60", "-.8, metric.commerce 1.2", "freehold bank-notes property-franchise legal-equality", "estates fiefs"),
    share("owners", "joint-stock", "-1.6, metric.capital .8", "private-capital property-franchise", "state-ownership income-tax trade-unions"),
    share("workers", "textile-machines|steam-engine", ".3, metric.industry 1.6, metric.automation -.8", "labor-code trade-unions universal-franchise social-insurance legal-equality", "platform-work property-franchise estates citizen-slave no-franchise"),
    share("salaried", "mass-schooling", ".2, metric.schooling 1.2, metric.urban .8", "merit-service compulsory-school rights-charter legal-equality", "estates stake-franchise citizen-slave slavery church-authority"),
    share("contractors", "internet", "-.6, metric.automation 1.4, metric.labor -.8", "basic-income labor-code", "platform-work credit-rank"),
    share("executives", "private-networks", "-1.8, metric.capital .8", "contract-law data-property stake-franchise", "antitrust data-levy")
  ];
  const group = (id2, requires2, influence, stance, likes = "", dislikes = "") => ({ id: id2, ...when(requires2), influence: terms(influence), stance: terms(stance), likes: ids(likes), dislikes: ids(dislikes) });
  const groups = [
    group("elders", "m:urban<30", ".4, metric.central -1.2, metric.literacy -.6", "metric.legitimacy .5", "communal-land custom", "written-law"),
    group("aristocrats", "", ".3, metric.industry -1.3, metric.inequality .8, institution.estates .6, institution.fiefs .5", "metric.inequality .5, metric.mobility -.6", "estates fiefs serfdom no-franchise", "legal-equality universal-franchise income-tax"),
    group("clerics", "", "-.1, metric.literacy -.5, institution.church-authority 1", "metric.legitimacy .4", "church-authority religious-law temple-schools", "secular-state toleration"),
    group("merchants", "sailing|minting", "-.3, metric.commerce 1.2, metric.industry -.4", "metric.commerce .6, metric.unrest -.6", "coinage bank-notes property-franchise legal-equality", "barter state-ownership estates"),
    group("officials", "writing", "-.1, metric.admin 1, metric.central .5", "metric.central .6, metric.unrest -.4", "merit-service examination-service", "sold-offices contract-law"),
    group("commanders", "", ".1, metric.unrest .8, metric.central .2", "metric.legitimacy .4", "standing-army conscription", "private-security"),
    group("industrialists", "steam-engine|textile-machines", "-.2, metric.industry 1, metric.capital .8", "metric.commerce .5, metric.labor -.7", "private-capital property-franchise legal-equality", "labor-code state-ownership antitrust estates fiefs"),
    group("unions", "i:wage-labor|i:labor-code|i:platform-work m:industry>25", "-.5, metric.labor 1.4", "metric.inequality -.9, metric.automation -.3", "labor-code trade-unions universal-franchise social-insurance", "platform-work property-franchise"),
    group("engineers", "scientific-method", "-.7, metric.schooling .8, metric.industry .6, tech.mechanical-computing .6", "metric.schooling .6, metric.mobility .5", "patent-office merit-service compulsory-school legal-equality", "estates sold-offices church-authority"),
    group("publishers", "printing", "-.8, metric.media 1.1", "metric.information -.6", "free-press open-network toleration", "licensed-print state-broadcast church-authority"),
    group("conglomerates", "steelmaking", "-1, metric.capital 1.8, metric.information .8", "metric.capital .6, metric.central -.4", "contract-law data-property private-security platform-feeds", "antitrust state-ownership data-levy"),
    group("net-activists", "internet", "-1, metric.comms .7, metric.information .5", "metric.surveillance -.9, metric.information -.6", "open-network rights-charter", "surveillance-act platform-feeds credit-rank")
  ];
  const econ = (id2, requires2, f2, growth, agri, manuf, services) => ({ id: id2, ...when(requires2), fit: terms(f2), growth, sectors: { agri, manuf, services } });
  const economies = [
    econ("subsistence", "", "0, metric.commerce -1.2, metric.urban -.8, metric.central -.8", 0, 80, 5, 15),
    econ("agrarian", "irrigation|heavy-plough", "1.2, metric.industry -1.2, metric.commerce -.4, metric.central .3", 0.1, 70, 8, 22),
    econ("feudal-economy", "", ".3, metric.industry -1, institution.fiefs 1, institution.serfdom .8, institution.feudal-dues .5", 0.1, 75, 7, 18),
    econ("commercial", "minting", ".8, metric.commerce 2, metric.industry -1", 0.3, 50, 15, 35),
    econ("industrial", "steam-engine|textile-machines", "1.5, metric.industry 1.6, power.steam .8, tech.assembly-line -.5", 1, 25, 40, 35),
    econ("mass-production", "assembly-line", "1.9, metric.industry 1.6, metric.labor .5, power.combustion .6, metric.automation -.4", 1.8, 10, 42, 48),
    econ("service-economy", "computer|television", "2, metric.urban .8, metric.schooling .6, metric.automation .2", 1.6, 3, 25, 72),
    econ("automated-economy", "robotics machine-learning", "1.5, metric.automation 2.2, power.compute .8", 1.8, 2, 22, 76),
    econ("abundance", "general-automation fusion", "2.4, metric.automation 1.6, metric.inequality -1", 2.5, 1, 15, 84)
  ];
  const gate = {
    coal: "coke-iron|steam-engine",
    oil: "oil-refining",
    gas: "oil-refining",
    iron: "ironworking",
    steel: "steelmaking",
    metals: "bronze",
    rare: "microchip",
    power: "electricity",
    chemicals: "chemistry",
    fertilizer: "synthetic-fertilizer",
    machinery: "steam-engine|textile-machines",
    vehicles: "combustion-engine|steam-carriage",
    chips: "microchip",
    electronics: "radio|telephone",
    medicine: "vaccination",
    consumer: "guildcraft",
    arms: "bronze"
  };
  const old = { elasticity: 0.5, loss: 0.01 };
  const goods = [
    ...defaultGoods.map(({ name: _, ...g2 }) => ({ ...g2, ...when(gate[g2.id]) })),
    { id: "timber", final: 2, source: "agri", bulk: 1.3, tradable: 0.5, strategic: true, ...old, ...when("!steelmaking") },
    { id: "horses", final: 1, source: "agri", bulk: 0.8, tradable: 0.6, strategic: true, ...old, ...when("!combustion-engine") },
    { id: "salt", final: 1, source: "resources", bulk: 1.1, tradable: 0.7, essential: true, ...old, ...when("!chemistry") },
    { id: "cloth", final: 5, source: "manuf", bulk: 0.6, tradable: 0.8, ...old, ...when("!assembly-line") },
    { id: "luxuries", final: 2, source: "agri", bulk: 0.3, tradable: 1, elasticity: 1.4, loss: 0.01, ...when("sailing !assembly-line") },
    { id: "data", final: 4, source: "tech", bulk: 0.1, tradable: 0.9, strategic: true, specific: 0.8, elasticity: 0.5, loss: 0, ...when("private-networks") }
  ];
  const now = defaultInputs;
  const way = (id2, good2, output, labor2, requires2 = "", inputs = {}, power2) => ({ id: id2, good: good2, output, labor: labor2, ...when(requires2), inputs, ...power2 ? { power: power2 } : {} });
  const methods = [
    way("hand-farming", "crops", 0.1, 14),
    way("ox-farming", "crops", 0.16, 9, "heavy-plough|irrigation", { horses: 0.03 }),
    way("steam-farming", "crops", 0.35, 4.5, "precision-steam", { machinery: 0.06, coal: 0.05 }, "steam"),
    way("engine-farming", "crops", 0.6, 2.2, "combustion-engine", { machinery: 0.05, oil: 0.05 }, "combustion"),
    way("chemical-farming", "crops", 1, 1, "synthetic-fertilizer combustion-engine", now.crops),
    way("home-cooking", "food", 0.15, 8, "", { crops: 0.5 }),
    way("mill-bread", "food", 0.25, 5, "watermill|windmill", { crops: 0.45 }),
    way("canning", "food", 0.6, 2.2, "chemistry steam-engine", { crops: 0.4, metals: 0.03 }),
    way("food-industry", "food", 1, 1, "electricity assembly-line", now.food),
    way("hand-weaving", "cloth", 0.3, 5),
    way("powered-looms", "cloth", 1, 1, "textile-machines", { machinery: 0.04 }),
    way("felling", "timber", 1, 1),
    way("breeding", "horses", 1, 1, "", { crops: 0.2 }),
    way("salt-pans", "salt", 1, 1),
    way("plantations", "luxuries", 1, 1, "sailing"),
    way("pit-mining", "coal", 0.5, 2.5, "coke-iron|steam-engine", { timber: 0.03 }),
    way("machine-mining", "coal", 1, 1, "electricity", now.coal),
    way("bloomery", "iron", 0.25, 5, "ironworking", { timber: 0.3 }),
    way("blast-furnace", "iron", 1, 1, "coke-iron", now.iron),
    way("bessemer", "steel", 1, 1, "steelmaking", now.steel),
    way("smelting", "metals", 0.3, 4, "bronze", { timber: 0.2 }),
    way("electrolysis", "metals", 1, 1, "electricity", now.metals),
    way("drilling", "oil", 1, 1, "oil-refining", now.oil),
    way("coal-liquids", "oil", 0.7, 1.6, "synthetic-fuel", { coal: 0.5, machinery: 0.05 }),
    way("gas-wells", "gas", 1, 1, "oil-refining", now.gas),
    way("rare-mining", "rare", 1, 1, "microchip", now.rare),
    way("steam-dynamos", "power", 0.6, 1.8, "electricity", { coal: 0.35, machinery: 0.03 }, "steam"),
    way("mixed-grid", "power", 1, 1, "electricity oil-refining", now.power),
    way("fusion-grid", "power", 2.2, 0.3, "fusion", { machinery: 0.06 }),
    way("batch-chemistry", "chemicals", 0.4, 2.5, "chemistry", { coal: 0.25 }),
    way("petrochemistry", "chemicals", 1, 1, "oil-refining", now.chemicals),
    way("ammonia", "fertilizer", 1, 1, "synthetic-fertilizer", now.fertilizer),
    way("workshop-machines", "machinery", 0.35, 3.5, "steam-engine|textile-machines", { iron: 0.25, timber: 0.05 }),
    way("precision-machines", "machinery", 0.7, 1.8, "precision-steam", { steel: 0.2, coal: 0.05 }, "steam"),
    way("machine-tools", "machinery", 1, 1, "electricity steelmaking", now.machinery),
    way("carriage-works", "vehicles", 0.45, 2.6, "steam-carriage", { steel: 0.2, machinery: 0.1, coal: 0.05 }, "steam"),
    way("car-assembly", "vehicles", 1, 1, "combustion-engine assembly-line", now.vehicles),
    way("craft-cars", "vehicles", 0.4, 3, "combustion-engine", { steel: 0.16, machinery: 0.08 }),
    way("chip-fabs", "chips", 1, 1, "microchip", now.chips),
    way("valve-works", "electronics", 0.4, 2.5, "radio|telephone", { metals: 0.1, machinery: 0.05 }),
    way("circuit-works", "electronics", 1, 1, "microchip", now.electronics),
    way("apothecaries", "medicine", 0.3, 3, "vaccination"),
    way("pharma", "medicine", 1, 1, "antibiotics", now.medicine),
    way("gene-clinics", "medicine", 1.6, 0.7, "gene-medicine", { chemicals: 0.15, data: 0.05 }),
    way("craft-goods", "consumer", 0.15, 7, "guildcraft", { metals: 0.06, timber: 0.06 }),
    way("factory-goods", "consumer", 0.4, 2.8, "steam-engine", { iron: 0.08, coal: 0.06 }, "steam"),
    way("mass-goods", "consumer", 0.8, 1.3, "assembly-line", now.consumer),
    way("globalised-goods", "consumer", 1, 1, "assembly-line container-shipping", now.consumer),
    way("robot-goods", "consumer", 1.5, 0.3, "general-automation|synthetic-staff", { chips: 0.06, power: 0.05 }, "compute"),
    way("smithies", "arms", 0.2, 5, "bronze", { metals: 0.15, timber: 0.05 }),
    way("arsenals", "arms", 0.5, 2.5, "coke-iron gunpowder", { iron: 0.2 }),
    way("arms-industry", "arms", 1, 1, "assembly-line", now.arms),
    way("personal-service", "services", 0.25, 4),
    way("clerks", "services", 0.45, 2.4, "postal-service printing"),
    way("offices", "services", 0.7, 1.5, "telephone"),
    way("engine-offices", "services", 0.65, 1.5, "mechanical-computing", { machinery: 0.03 }, "steam"),
    way("networked-services", "services", 1, 1, "computer", now.services),
    way("agent-services", "services", 1.5, 0.35, "general-automation|synthetic-staff", { power: 0.04, chips: 0.02 }, "compute"),
    way("data-harvest", "data", 1, 1, "private-networks", { power: 0.1, electronics: 0.05 })
  ];
  const marks = (w, list2) => list2.split(" ").map((t) => `tech.${t} ${w}`).join(", ");
  const era = (id2, calendar, step2, f2) => ({ id: id2, calendar, step: step2, fit: terms(f2), terms: {} });
  const eras = [
    era("ancient", "common", "season", "1"),
    era("medieval", "common", "season", `.2, ${marks(0.5, "heavy-plough watermill stirrup universities compass")}`),
    era("early", "common", "season", `.2, ${marks(0.6, "printing gunpowder ocean-ships scientific-method joint-stock double-entry")}`),
    era("modern", "common", "month", `.2, ${marks(0.75, "steam-engine railways telegraph steelmaking mass-schooling textile-machines")}`),
    era("contemporary", "common", "month", `.2, ${marks(0.9, "electricity combustion-engine radio antibiotics computer internet")}`),
    era("future", "common", "month", `.2, tech.machine-learning .6, ${marks(1.8, "general-automation fusion gene-medicine digital-ledger")}`)
  ];
  const paths = [
    { id: "industrial-society", kind: "historical", ...when("steam-engine|textile-machines"), score: terms("-1.5, metric.industry 2, metric.urban 1, metric.automation -.5"), effects: { urban: 0.2, labor: 0.2 }, rivalries: [{ id: "capital-labor", a: "industrialists", b: "unions", driver: terms("-1, metric.inequality 1.6, metric.labor .8") }] },
    { id: "information-society", kind: "historical", ...when("internet"), score: terms("-1, metric.comms 1, metric.media .8, power.compute 1"), effects: { comms: 0.2 }, rivalries: [{ id: "press-power", a: "publishers", b: "conglomerates", driver: terms("-1, metric.information 1.5") }] },
    {
      id: "steampunk",
      kind: "fictional",
      ...when("steam-engine steelmaking"),
      score: terms("-4.5, power.steam 3.6, metric.industry .8, tech.precision-steam .9, tech.mechanical-computing .9, tech.steam-carriage .5, tech.airship-fleet .5, tech.computer -2"),
      effects: { industry: 0.4, transport: 0.3, labor: 0.3, inequality: 0.2 },
      rivalries: [{ id: "engineer-noble", a: "engineers", b: "aristocrats", driver: terms("-.6, metric.schooling .8, metric.mobility -.8, institution.estates .8") }, { id: "mill-strike", a: "industrialists", b: "unions", driver: terms("-.6, metric.inequality 1.5, metric.labor .8") }]
    },
    {
      id: "dieselpunk",
      kind: "fictional",
      ...when("combustion-engine assembly-line"),
      score: terms("-4.2, power.combustion 3.6, metric.industry .8, metric.media .6, metric.capital .8, metric.central .6, tech.heavy-diesel .9, tech.synthetic-fuel .7, tech.mass-loudspeakers .7, tech.diesel-electric-works 1.6, tech.internet -2"),
      effects: { capital: 0.4, central: 0.4, media: 0.3, information: 0.3 },
      rivalries: [{ id: "state-trust", a: "officials", b: "conglomerates", driver: terms("-.8, metric.capital 1.2, metric.central .8") }, { id: "plant-strike", a: "conglomerates", b: "unions", driver: terms("-.8, metric.inequality 1.4, metric.labor .8") }]
    },
    {
      id: "cyberpunk",
      kind: "fictional",
      ...when("internet"),
      score: terms("-3.8, metric.capital 2, metric.information 1.8, metric.automation 1, metric.surveillance .8, power.compute 2, tech.private-networks .8, tech.synthetic-staff .6, institution.antitrust -.6, institution.rights-charter -.5"),
      effects: { inequality: 0.4, surveillance: 0.4, information: 0.4, central: -0.3 },
      rivalries: [{ id: "state-company", a: "officials", b: "conglomerates", driver: terms("-.6, metric.capital 1.4, metric.central .6") }, { id: "data-rights", a: "net-activists", b: "conglomerates", driver: terms("-.6, metric.information 1.2, metric.surveillance 1") }]
    }
  ];
  const features = [
    ["elections", "i:citizen-franchise|i:property-franchise|i:universal-franchise|i:stake-franchise"],
    ["campaigning", "i:citizen-franchise|i:property-franchise|i:universal-franchise"],
    ["referendum", "i:citizen-franchise|i:universal-franchise"],
    ["polls", "survey-sampling"],
    ["press", "printing"],
    ["constitution", "i:constitution|i:rights-charter|i:contract-law"],
    ["courts", "writing"],
    ["economic-zones", "joint-stock"],
    // Issues that only make sense once something exists. The id is "issue-" and the id in js/features/issue-list.js.
    ["issue-prices", "minting"],
    ["issue-layoffs", "i:wage-labor|i:labor-code|i:managed-automation"],
    ["issue-fuel", "oil-refining"],
    ["issue-minwage", "i:labor-code|i:trade-unions|i:factory-acts"],
    ["issue-pension", "i:social-insurance|i:basic-income"],
    ["issue-platform", "internet"],
    ["issue-robots", "robotics"],
    ["issue-broke", "banking"],
    ["issue-clinic", "vaccination"],
    ["issue-tuition", "universities"],
    ["issue-births", "antibiotics"],
    ["issue-textbook", "mass-schooling"],
    ["issue-climate", "satellites"],
    ["issue-power", "electricity|steam-engine"],
    ["issue-press", "printing"],
    ["issue-spying", "printing"],
    ["issue-strike", "i:wage-labor|i:labor-code|i:platform-work"],
    ["issue-ruling", "i:constitution|i:rights-charter|i:contract-law"]
  ].map(([id2, r]) => ({ id: id2, ...when(r) }));
  const unit = (id2, branch, requires2, [men, gear, attack, defense, speed2, supply], more2 = {}) => ({ id: id2, branch, ...when(requires2), men, gear, attack, defense, speed: speed2, supply, arms: "arms", ...more2 });
  const units = [
    unit("warband", "land", "", [1, 0.05, 0.05, 0.05, 0.6, 0.3]),
    unit("spearmen", "land", "bronze", [1, 0.1, 0.08, 0.12, 0.5, 0.4]),
    unit("heavy-foot", "land", "ironworking", [1, 0.15, 0.14, 0.16, 0.5, 0.45]),
    unit("horsemen", "land", "", [0.3, 0.2, 0.14, 0.06, 1, 0.7], { fuel: { horses: 0.05 } }),
    unit("galleys", "sea", "sailing", [0.6, 0.3, 0.1, 0.08, 0.5, 0.5]),
    unit("siege-train", "land", "siegecraft", [0.4, 0.4, 0.2, 0.05, 0.3, 0.6]),
    unit("knights", "land", "stirrup", [0.2, 0.4, 0.28, 0.15, 0.9, 0.9], { fuel: { horses: 0.08 } }),
    unit("musketeers", "land", "gunpowder", [1, 0.3, 0.3, 0.25, 0.5, 0.6]),
    unit("cannon", "land", "gunpowder", [0.3, 0.6, 0.45, 0.15, 0.35, 0.9]),
    unit("ships-of-line", "sea", "gunpowder ocean-ships", [0.5, 0.8, 0.3, 0.3, 0.6, 0.7]),
    unit("riflemen", "land", "rifling", [1, 0.5, 0.5, 0.55, 0.55, 0.75]),
    unit("ironclads", "sea", "steam-engine coke-iron", [0.4, 1.2, 0.6, 0.7, 0.8, 1], { fuel: { coal: 0.1 } }),
    unit("infantry", "land", "assembly-line rifling", [1, 1, 1, 1, 1, 1]),
    unit("armoured", "land", "armour", [0.5, 3, 2.4, 1.6, 1.8, 2.2], { fuel: { oil: 0.12 } }),
    unit("artillery", "land", "assembly-line steelmaking", [0.6, 1.8, 2, 0.6, 0.8, 1.6]),
    unit("fighters", "air", "aviation", [0.1, 3, 1.6, 1.6, 4, 2], { fuel: { oil: 0.15 }, range: 2 }),
    unit("destroyers", "sea", "combustion-engine radio", [0.3, 3, 1.6, 1.4, 1.4, 1.8], { fuel: { oil: 0.12 } }),
    unit("drones", "air", "machine-learning", [0.03, 1.5, 1.3, 0.5, 3, 0.8], { range: 1.5 }),
    unit("steam-armour", "land", "precision-steam rifling", [0.5, 2, 1.3, 1.4, 0.8, 2], { fuel: { coal: 0.15 }, fictional: true }),
    unit("airships", "air", "airship-fleet", [0.3, 2, 0.9, 0.5, 1.5, 1.6], { fuel: { coal: 0.1 }, range: 3, fictional: true }),
    unit("land-battleships", "land", "land-battleship", [0.8, 7, 4, 4, 0.7, 5], { fuel: { oil: 0.3 }, fictional: true }),
    unit("company-troops", "land", "neural-link", [0.3, 3, 2.2, 1.8, 1.4, 1.2], { fictional: true })
  ];
  const starts$1 = [
    {
      id: "ancient",
      era: "ancient",
      government: "senatorial-republic",
      techs: ids("writing irrigation ironworking roads sailing masonry minting alphabet philosophy siegecraft"),
      institutions: ids("citizen-slave freehold slavery tribute-tax coinage private-tutors folk-medicine kin-care civic-cult citizen-militia heralds written-law moneylenders"),
      metrics: levels(18, 20, 15, 8, 8, 5, 15, 15, 5, 22, 10, 3, 2, 5, 30, 5, 70, 55, 30),
      power: { muscle: 1 }
    },
    {
      id: "medieval",
      era: "medieval",
      government: "feudal-monarchy",
      techs: ids("writing alphabet philosophy ironworking masonry heavy-plough windmill stirrup guildcraft sailing roads siegecraft minting irrigation"),
      institutions: ids("estates fiefs serfdom feudal-dues coinage temple-schools charity-hospitals alms church-authority knight-service heralds custom moneylenders"),
      metrics: levels(15, 12, 12, 8, 7, 6, 8, 10, 6, 18, 8, 3, 3, 4, 45, 10, 68, 55, 30),
      power: { muscle: 0.8, water: 0.2 }
    },
    {
      id: "early",
      era: "early",
      government: "royal-absolutism",
      techs: ids("alphabet printing joint-stock gunpowder postal-service siegecraft heavy-plough windmill stirrup clockwork guildcraft irrigation"),
      institutions: ids("estates freehold wage-labor tax-farming coinage chartered-universities charity-hospitals alms church-authority sold-offices standing-army licensed-print merchant-banks"),
      metrics: levels(30, 38, 25, 18, 22, 15, 14, 20, 14, 40, 22, 12, 5, 12, 40, 15, 68, 50, 32),
      power: { muscle: 0.7, water: 0.3 }
    },
    {
      id: "modern",
      era: "modern",
      government: "constitutional-monarchy",
      techs: ids("alphabet railways telegraph steelmaking vaccination sanitation mass-schooling rotary-press chemistry rifling textile-machines joint-stock postal-service irrigation heavy-plough windmill stirrup siegecraft machine-tools thermodynamics steamships gas-lighting official-statistics public-debt photography"),
      institutions: ids("legal-equality private-capital wage-labor excise metal-standard chartered-universities public-health poor-relief toleration merit-service conscription free-press central-bank patent-office"),
      metrics: levels(50, 55, 50, 45, 60, 40, 40, 32, 55, 60, 48, 40, 18, 25, 35, 40, 66, 52, 35),
      power: { muscle: 0.3, water: 0.1, steam: 0.6 }
    },
    {
      id: "contemporary",
      era: "contemporary",
      government: "presidential-democracy",
      techs: ids("alphabet internet robotics satellites container-shipping antibiotics synthetic-fertilizer armour survey-sampling television nuclear-fission oil-refining railways rotary-press sanitation textile-machines joint-stock postal-service solar-grid machine-learning irrigation heavy-plough windmill stirrup siegecraft"),
      institutions: ids("legal-equality private-capital labor-code income-tax fiat-money compulsory-school universal-care social-insurance secular-state merit-service professional-force open-network central-bank trade-unions patent-office antitrust"),
      metrics: levels(78, 65, 80, 85, 95, 78, 80, 58, 55, 82, 60, 82, 48, 45, 50, 45, 45, 52, 30),
      power: { combustion: 0.35, electricity: 0.4, compute: 0.25 }
    },
    {
      id: "future",
      era: "future",
      government: "network-democracy",
      alternate: true,
      techs: ids("alphabet general-automation fusion gene-medicine orbital-industry digital-ledger autonomous-weapons container-shipping synthetic-fertilizer survey-sampling television railways rotary-press sanitation textile-machines joint-stock postal-service solar-grid irrigation heavy-plough windmill stirrup siegecraft"),
      institutions: ids("legal-equality private-capital managed-automation data-levy digital-money compulsory-school universal-care basic-income secular-state algorithmic-offices professional-force open-network central-bank rights-charter"),
      metrics: levels(80, 62, 90, 95, 96, 88, 84, 55, 62, 88, 62, 88, 85, 55, 50, 30, 42, 56, 25),
      power: { electricity: 0.45, compute: 0.55 }
    }
  ];
  const base = {
    format: "hemicycle-era@1",
    id: "base",
    calendars: [{ id: "common" }, { id: "even", config: { months: Array.from({ length: 12 }, () => ({ days: 30 })), leap: null, hours: 24, minutes: 60, week: 6 } }],
    eras,
    actors,
    bodies,
    governments,
    institutions,
    economies,
    goods,
    methods,
    powers,
    classes,
    groups,
    techs: network(techs$1),
    paths,
    features,
    units,
    starts: starts$1,
    references: [
      { id: "acemoglu2020", entry: "Acemoglu, D., & Restrepo, P. (2020). Robots and jobs: Evidence from US labor markets.", journal: "Journal of Political Economy, 128", pages: "(6), 2188–2244.", doi: "10.1086/705716" },
      { id: "arthur1989", entry: "Arthur, W. B. (1989). Competing technologies, increasing returns, and lock-in by historical events.", journal: "The Economic Journal, 99", pages: "(394), 116–131.", doi: "10.2307/2234208" },
      { id: "caprettini2020", entry: "Caprettini, B., & Voth, H.-J. (2020). Rage against the machines: Labor-saving technology and unrest in industrializing England.", journal: "American Economic Review: Insights, 2", pages: "(3), 305–320.", doi: "10.1257/aeri.20190385" },
      { id: "comin2010", entry: "Comin, D., & Hobijn, B. (2010). An exploration of technology diffusion.", journal: "American Economic Review, 100", pages: "(5), 2031–2059.", doi: "10.1257/aer.100.5.2031" },
      { id: "squicciarini2015", entry: "Squicciarini, M. P., & Voigtländer, N. (2015). Human capital and industrialization: Evidence from the Age of Enlightenment.", journal: "The Quarterly Journal of Economics, 130", pages: "(4), 1825–1883.", doi: "10.1093/qje/qjv025" },
      ...technologySources
    ]
  };
  const isRow = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const num = (v, d, min = -Infinity, max = Infinity) => typeof v === "number" && Number.isFinite(v) ? clamp(v, min, max) : d;
  const idList = (v, max = 2e3) => Array.isArray(v) ? [...new Set(v.filter(validId))].slice(0, max) : [];
  const table = (v, make) => Object.fromEntries(Object.entries(isRow(v) ? v : {}).filter(([k]) => validId(k)).map(([k, x]) => [k, make(x)]).filter((e) => e[1] !== null));
  const id = (v) => validId(v) ? v : "";
  function research(v) {
    const d = freshResearch();
    if (!isRow(v)) return d;
    const fund = isRow(v.fund) ? v.fund : {}, labs = isRow(v.labs) ? v.labs : null;
    return {
      queue: idList(v.queue, 200),
      basic: num(v.basic, 50, 0, 100),
      open: num(v.open, 50, 0, 100),
      fund: Object.fromEntries(labIds.map((k) => [k, num(fund[k], 0, 0, 100)])),
      talentPolicy: talentPolicies.find((x) => x === v.talentPolicy) ?? "none",
      labs: labs && Object.fromEntries(labIds.map((k) => [k, num(labs[k], 0.5, 0, 2)])),
      science: num(v.science, 50, 0, 100),
      talent: num(v.talent, 50, 2, 98),
      lessons: table(v.lessons, (x) => num(x, 0, 0, 20)),
      licences: table(v.licences, (x) => typeof x === "string" ? x : null),
      support: idList(v.support, 100),
      restrain: idList(v.restrain, 100),
      hubs: Array.isArray(v.hubs) ? [...new Set(v.hubs.filter((x) => typeof x === "string" && x.length <= 120))].slice(0, 20) : [],
      standard: table(v.standard, (x) => id(x) || null),
      aging: num(v.aging, 0, 0, 60),
      jobs: typeof v.jobs === "number" && Number.isFinite(v.jobs) ? clamp(v.jobs, -50, 50) : null
    };
  }
  function country(v) {
    if (!isRow(v)) return null;
    const m = isRow(v.metrics) ? v.metrics : {}, o = isRow(v.offset) ? v.offset : {}, p = isRow(v.policies) ? v.policies : {}, f2 = v.reform;
    return {
      era: id(v.era),
      economy: id(v.economy),
      government: id(v.government),
      institutions: idList(v.institutions),
      techs: idList(v.techs),
      progress: table(v.progress, (x) => num(x, 0, 0, 1)),
      pilot: table(v.pilot, (x) => num(x, 0, 0, 1)),
      adoption: table(v.adoption, (x) => num(x, 1, 0, 1)),
      research: research(v.research),
      metrics: Object.fromEntries(metricIds.map((k) => [k, num(m[k], 50, 1, 99)])),
      offset: Object.fromEntries(metricIds.map((k) => [k, num(o[k], 0, -40, 40)])),
      power: table(v.power, (x) => num(x, 0, 0, 1)),
      paths: table(v.paths, (x) => isRow(x) ? { z: num(x.z, 0, 0, 1), stage: x.stage === 1 || x.stage === 2 ? x.stage : 0 } : null),
      groups: table(v.groups, (x) => isRow(x) ? { influence: num(x.influence, 0, 0, 1), stance: num(x.stance, 0, -1, 1), favor: num(x.favor, 0, -1.5, 1.5) } : null),
      policies: Object.fromEntries(policyIds.map((k) => [k, num(p[k], 0, 0, 100)])),
      focus: id(v.focus),
      reform: isRow(f2) && validId(f2.id) ? { id: f2.id, slot: String(f2.slot), done: num(f2.done, 0, 0, 9999), by: f2.by === "auto" ? "auto" : "player" } : null,
      displaced: num(v.displaced, 0, 0, 1),
      labor: num(v.labor, 0, -10, 10)
    };
  }
  function restore(v, home) {
    if (!isRow(v) || !isRow(v.countries)) return null;
    const countries = Object.fromEntries(Object.entries(v.countries).map(([k, c]) => [k, country(c)]).filter((e) => !!e[1] && !(e[0] in Object.prototype)));
    const at2 = typeof v.home === "string" && countries[v.home] ? v.home : home && countries[home] ? home : Object.keys(countries)[0];
    if (!at2) return null;
    const list2 = (x) => Array.isArray(x) ? x.filter(isRow) : [];
    return {
      v: 1,
      seed: num(v.seed, 1, 0, 4294967295) >>> 0,
      month: Math.floor(num(v.month, 0, 0, 1e6)),
      home: at2,
      alternate: v.alternate === true,
      lock: v.lock === true,
      start: id(v.start),
      countries,
      passed: num(v.passed, 0, -20, 20),
      baseCost: num(v.baseCost, 0, -200, 200),
      audit: Math.floor(num(v.audit, 0, 0, 120)),
      incidents: list2(v.incidents).filter((i) => validId(i.path) && validId(i.rivalry) && validId(i.a) && validId(i.b)).slice(0, 10).map((i) => ({ ...i, id: String(i.id), month: num(i.month, 0), heat: num(i.heat, 0.5, 0, 1) })),
      log: list2(v.log).filter((e) => typeof e.kind === "string").slice(-300).map((e) => ({ month: num(e.month, 0), country: String(e.country), kind: String(e.kind), ref: id(e.ref), ...typeof e.value === "number" && Number.isFinite(e.value) ? { value: e.value } : {} })),
      history: list2(v.history).filter((h) => Array.isArray(h.x) && h.x.length === metricIds.length).slice(-480).map((h) => ({ m: num(h.m, 0), x: h.x.map((n2) => num(n2, 50, 0, 100)), p: table(h.p, (n2) => num(n2, 0, 0, 1)) })),
      ...typeof v.listed === "number" ? { listed: Math.floor(num(v.listed, 0, 0, 1e6)) } : {},
      ...typeof v.elders === "number" ? { elders: num(v.elders, 0, 0, 60) } : {}
    };
  }
  function missing(content2, s) {
    const out = /* @__PURE__ */ new Map();
    const need2 = (section, x) => {
      if (x && !content2[section].has(x)) out.set(`${section}:${x}`, { section, id: x });
    };
    for (const c of Object.values(s.countries)) {
      need2("eras", c.era);
      need2("economies", c.economy);
      need2("governments", c.government);
      c.institutions.forEach((x) => need2("institutions", x));
      c.techs.forEach((x) => need2("techs", x));
    }
    return [...out.values()];
  }
  const sourcesOf = (packs) => {
    const fresh2 = packs.map((p) => isRow(p.pack) && p.pack.base === false).lastIndexOf(true);
    return fresh2 < 0 ? [{ id: "base", pack: base }, ...packs] : packs.slice(fresh2);
  };
  const armyEffects = {
    "tribal-levy": { organization: 0.75, supply: 0.8 },
    "citizen-militia": { defense: 1.1, organization: 0.9 },
    "knight-service": { attack: 1.05, organization: 0.8 },
    mercenaries: { attack: 1.05, organization: 0.9 },
    "standing-army": { organization: 1.1 },
    conscription: { defense: 1.05, organization: 1 },
    "professional-force": { attack: 1.05, organization: 1.15 },
    "private-security": { attack: 1.05, defense: 0.9 }
  };
  function military(content2, state, nameOf) {
    const units2 = () => [...content2.units.values()].map((u) => ({
      id: u.id,
      ...nameOf(u.id) ? { name: nameOf(u.id) } : {},
      branch: u.branch,
      men: u.men ?? 1,
      gear: u.gear ?? 1,
      attack: u.attack ?? 1,
      defense: u.defense ?? 1,
      speed: u.speed ?? 1,
      supply: u.supply ?? 1,
      fuel: u.fuel ?? {},
      ...u.arms ? { arms: u.arms } : {},
      ...u.range ? { range: u.range } : {},
      ...u.terrain ? { terrain: u.terrain } : {}
    }));
    return {
      id: "era",
      catalog: () => ({ version: 1, units: units2() }),
      /** Units this country may raise, or null when nothing is known about it. */
      access(country2) {
        const s = state(), c = s?.countries[country2];
        if (!s || !c) return null;
        const r = read(c);
        return [...content2.units.values()].filter((u) => (s.alternate || !u.fictional) && holds(r, u.requires)).map((u) => u.id);
      },
      /** Multipliers, 1 when neutral. Organisation follows the state's reach and standing, not the form of government. */
      modifiers(country2) {
        const c = state()?.countries[country2], out = { attack: 1, defense: 1, speed: 1, supply: 1, organization: 1 };
        if (!c) return out;
        const m = c.metrics;
        out.speed = 1 + 0.25 * z(m.transport);
        out.supply = 1 + 0.2 * z(m.transport) + 0.15 * z(m.admin);
        out.organization = 1 + 0.2 * z(m.admin) + 0.15 * z(m.comms) + 0.15 * z(m.legitimacy);
        for (const i of c.institutions) for (const [k, v] of Object.entries(armyEffects[i] ?? {})) out[k] *= v;
        for (const k of Object.keys(out)) out[k] = clamp(out[k], 0.5, 1.6);
        return out;
      }
    };
  }
  const PARTICLE = "은|는|이|가|을|를|의|과|와|에|에는|에서|에서는|에게|으로|로|도|만|별|별로|마다|까지|부터|이나|나|보다|끼리|들|들은|들이|들을|들의|들에게|들과|들로";
  const korean = { party: "정당", member: "의원", assembly: "의회", election: "선거", media: "언론", leader: "당대표" };
  const tail = (s) => {
    const c = s.charCodeAt(s.length - 1) - 44032;
    return c < 0 || c > 11171 ? 0 : c % 28;
  };
  const pairs = [["은", "는"], ["이", "가"], ["을", "를"], ["과", "와"], ["이나", "나"]];
  function particle(word, p) {
    const end = tail(word);
    if (p === "으로" || p === "로") return end && end !== 8 ? "으로" : "로";
    const pair = pairs.find((x) => x.includes(p));
    return pair ? pair[end ? 0 : 1] : p;
  }
  const rules = {
    party: [/\b(an? )?(party|parties)\b/gi, (w, many) => many ? plural(w) : w],
    assembly: [/\b(an? )?(parliament|parliaments)\b/gi, (w, many) => many ? plural(w) : w],
    member: [/\b(an? )?(member of parliament|members of parliament)\b/gi, (w, many) => many ? plural(w) : w],
    election: [/\b(an? )?(election|elections)\b/gi, (w, many) => many ? plural(w) : w],
    media: [/\b(an? )?(media)\b/gi, (w) => w],
    leader: [/\b(an? )?(party leader|party leaders)\b/gi, (w, many) => many ? plural(w) : w]
  };
  function plural(w) {
    const cut2 = w.search(/ (of|by) /), head = cut2 < 0 ? w : w.slice(0, cut2), rest = cut2 < 0 ? "" : w.slice(cut2);
    if (/(people|media|news|heralds|sheets|estates|mouth)$/i.test(head)) return w;
    return (/[^aeiou]y$/i.test(head) ? head.slice(0, -1) + "ies" : /(s|x|ch|sh)$/i.test(head) ? head + "es" : head + "s") + rest;
  }
  const matchCase = (model, w) => /^[A-Z]{2,}$/.test(model) ? w.toUpperCase() : /^[A-Z]/.test(model) ? w[0].toUpperCase() + w.slice(1) : w;
  function rewriter(lang, words2, labels = {}) {
    const list2 = Object.entries(words2).filter(([, w]) => w);
    if (lang === "kr") {
      const swaps2 = list2.filter(([k, w]) => korean[k] && w !== korean[k]).map(([k, w]) => [new RegExp(`(?<![가-힣])${korean[k]}(${PARTICLE})?(?![가-힣])`, "g"), w]);
      if (!swaps2.length && !Object.keys(labels).length) return null;
      return (text2, key2) => Object.hasOwn(labels, key2) ? labels[key2] : swaps2.reduce((t, [re, w]) => t.replace(re, (_, p) => w + (p ? particle(w, p) : "")), text2);
    }
    const normal = { party: "party", assembly: "parliament", member: "member", election: "election", media: "media", leader: "party leader" };
    const order2 = ["leader", "member", "party", "assembly", "election", "media"];
    const swaps = lang !== "en" ? [] : order2.filter((k) => words2[k] && words2[k].toLowerCase() !== normal[k]).map((k) => [rules[k], words2[k]]);
    if (!swaps.length && !Object.keys(labels).length) return null;
    return (text2, key2) => Object.hasOwn(labels, key2) ? labels[key2] : swaps.reduce((t, [[re, form], w]) => t.replace(re, (_, article, noun) => {
      const many = /(ies|ts|ns|rs|members of parliament)$/i.test(noun) && !/^media$/i.test(noun);
      const out = matchCase(article ? "" : noun, form(w, many));
      return article ? matchCase(article, /^[aeiou]/i.test(out) ? "an " : "a ") + out : out;
    }), text2);
  }
  function wordsOf(content2, c, names2) {
    const g2 = content2.governments.get(c.government), b = content2.bodies.get(g2?.body ?? ""), era2 = content2.eras.get(c.era);
    const own2 = (kind, id2) => {
      const w = names2.builtIn(kind, id2);
      return w && w[0].toLowerCase() + w.slice(1);
    };
    const words2 = {};
    if (b) {
      const actor = content2.actors.get(b.actor ?? "");
      words2.assembly = names2.text(b.name) || own2("bodies", b.id);
      words2.member = names2.text(b.member) || own2("members", b.id);
      if (b.selection !== "universal") words2.election = own2("selections", b.selection);
      if (actor) words2.party = names2.text(actor.name) || own2("actors", actor.id);
    }
    words2.media = own2("media", c.era);
    const lead = Object.entries(c.paths).filter(([, p]) => p.stage === 2).sort((a, b2) => b2[1].z - a[1].z)[0]?.[0];
    for (const source of [era2?.terms, content2.paths.get(lead ?? "")?.terms]) for (const [k, v] of Object.entries(source ?? {})) {
      const t = names2.text(v);
      if (t) words2[k] = t;
    }
    return words2;
  }
  function yearOf(content2, c, y) {
    const cal = content2.calendars.get(content2.eras.get(c.era)?.calendar ?? "");
    const reign = [...cal?.reigns ?? []].filter((r) => r.from <= y).sort((a, b) => b.from - a.from)[0];
    return { calendar: cal, reign: reign ? { name: reign.name, year: y - reign.from + 1 } : null, before: y <= 0, year: y <= 0 ? 1 - y : y };
  }
  function namer(i) {
    const say = (key2) => i.has(key2) ? i.t(key2) : "";
    const text2 = (v) => {
      if (typeof v === "string") return v;
      const o = v && typeof v === "object" ? v : {}, l = i.lang();
      return String(o[l] ?? (l === "kr" ? o.ko : void 0) ?? o.en ?? o.kr ?? o.ko ?? Object.values(o)[0] ?? "");
    };
    const builtIn = (kind, id2) => say(`era.b.${kind}.${id2}`);
    const older = (section, id2) => section === "goods" ? say("pv.foreign.g_" + id2) : section === "features" && id2.startsWith("issue-") ? say("pv.iss." + id2.slice(6)) : "";
    const entry2 = (content2, section, id2) => content2[section]?.get(id2);
    return {
      text: text2,
      builtIn,
      issue: (x) => i.t("era.issue." + x.code, { id: "", field: "", min: "", max: "", value: "", of: "", loop: "", origin: "", format: "", ...x.values, section: x.values?.section ? i.t("era.sec." + x.values.section) : "" }),
      name: (content2, section, id2) => text2(entry2(content2, section, id2)?.name) || builtIn(section, id2) || older(section, id2) || id2,
      describe: (content2, section, id2) => text2(entry2(content2, section, id2)?.text) || builtIn(section, id2 + "_t")
    };
  }
  const selectionWeights = {
    hereditary: { support: 0.05, present: 0.92, patronage: 0.03, noise: 0.02 },
    acclamation: { support: 0.45, present: 0.4, patronage: 0.15, noise: 0.05 },
    appointment: { support: 0.1, present: 0.5, patronage: 0.4, noise: 0.03 },
    lot: { support: 1, present: 0, patronage: 0, noise: 0 },
    property: { support: 0.65, present: 0.3, patronage: 0.05, noise: 0.05 },
    estates: { support: 0.4, present: 0.5, patronage: 0.1, noise: 0.04 },
    universal: { support: 1, present: 0, patronage: 0, noise: 0.04 },
    shares: { support: 0.05, present: 0.75, patronage: 0.2, noise: 0.03 },
    algorithm: { support: 1, present: 0, patronage: 0, noise: 0.02 }
  };
  const shares = (v) => {
    const t = sum$1(v);
    return v.map((x) => t > 0 ? x / t : 1 / Math.max(1, v.length));
  };
  function compose(selection2, rows2, total2, random2) {
    if (!rows2.length || total2 <= 0) return {};
    const w = selectionWeights[selection2], support2 = shares(rows2.map((r) => Math.max(0, r.support)));
    const present = sum$1(rows2.map((r) => r.seats)) > 0 ? shares(rows2.map((r) => r.seats)) : support2;
    const rulers = rows2.filter((r) => r.government).length;
    const weight2 = rows2.map((r, i) => Math.max(0, w.support * support2[i] + w.present * present[i] + w.patronage * (rulers ? r.government ? 1 / rulers : 0 : present[i])) * Math.exp(w.noise * 2 * (random2() - 0.5) * 3));
    const out = Object.fromEntries(rows2.map((r) => [r.id, 0]));
    const p = shares(weight2);
    if (selection2 === "lot") {
      for (let n2 = 0; n2 < total2; n2++) {
        let x = random2(), i = 0;
        while (i < p.length - 1 && (x -= p[i]) > 0) i++;
        out[rows2[i].id]++;
      }
      return out;
    }
    const quota = p.map((x) => x * total2);
    quota.forEach((q, i) => {
      out[rows2[i].id] = Math.floor(q);
    });
    const rest = quota.map((q, i) => ({ i, r: q - Math.floor(q) })).sort((a, b) => b.r - a.r || a.i - b.i);
    for (let n2 = total2 - sum$1(Object.values(out)), k = 0; n2 > 0; n2--, k++) out[rows2[rest[k].i].id]++;
    return out;
  }
  const index$1 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    FORMAT,
    LIMIT,
    LIMITS,
    STANDARD_GROWTH,
    accuracy,
    addCountry,
    adoption,
    advance,
    afterEconomy,
    agenda,
    agingCost,
    armyEffects,
    assumed,
    attitude,
    base,
    beginReform,
    budgetCost,
    capacity,
    checkPack,
    classShares,
    common,
    compose,
    conceptIds,
    concepts,
    conditionSections,
    contribution,
    countryFields,
    coupling,
    createCountry,
    createState,
    delivered,
    drive,
    economyInput,
    emptyContent,
    evidenceTerms,
    fields,
    goodsOf,
    holds,
    interest,
    labIds,
    logistic,
    logit,
    mapKeys,
    mergePacks,
    metricIds,
    metrics,
    military,
    missing,
    mood,
    namer,
    open,
    option,
    options,
    origins,
    pace,
    particle,
    place,
    plural,
    policyCost,
    policyEffects,
    policyIds,
    production,
    pushes,
    random,
    read,
    reasons,
    reported,
    research: research$1,
    resolve,
    restore,
    rewriter,
    rivalries,
    score,
    sections,
    sectorIds,
    selectionWeights,
    selections,
    settle,
    slots: slots$1,
    societyKeys,
    softmax,
    sourceSections,
    sourcesOf,
    steps,
    support,
    systems,
    talentPolicies,
    techFields,
    techSectors,
    techsOf,
    terrainKeys,
    unmet,
    unreachable,
    update,
    validId,
    wordsOf,
    yearOf,
    z
  }, Symbol.toStringTag, { value: "Module" }));
  const gain = (v, k) => 1 - Math.exp(-k * Math.max(0, v));
  function terrainTechnology(content2, r, country2, region = null) {
    const t = (k) => total(content2, r, "terrain", k);
    return {
      version: 1,
      country: country2,
      region,
      roadCost: 1 - 0.8 * gain(t("road"), 0.5),
      railCost: 1 - 0.85 * gain(t("rail"), 0.8),
      tunnelAccess: gain(t("tunnel"), 0.8),
      coldRange: 1 + 9 * gain(t("cold"), 0.9),
      airAccess: gain(t("air"), 0.6),
      informationCost: 1 - 0.99 * gain(t("information"), 0.7),
      waterRelief: gain(t("water"), 0.6),
      energyDependence: logistic(0.2 + 1.2 * z(r.c.metrics.industry) - 1.5 * t("energy"))
    };
  }
  function terrainProvider(content2, state, regions) {
    return {
      id: "era",
      version: 1,
      country(id2) {
        const s = state(), c = s?.countries[id2];
        return c ? terrainTechnology(content2(), read(c), id2) : null;
      },
      region(id2) {
        const s = state(), list2 = regions();
        if (!s || !list2.some((x) => x.id === id2)) return null;
        return terrainTechnology(content2(), inRegion(content2(), read(s.countries[s.home]), list2, id2), s.home, id2);
      }
    };
  }
  function crossing(t, g2) {
    const climb = Math.max(0, g2.climb ?? 0) * (g2.tunnel ? 1 - t.tunnelAccess : 1);
    return (Math.max(0, g2.base) + climb) * Math.min(g2.road ? t.roadCost : 1, g2.rail ? t.railCost : 1);
  }
  const foodRange = (t, days2) => Math.max(0, days2) * t.coldRange;
  const remoteness = (t, v) => clamp(v, 0, 1) * (1 - t.airAccess);
  const waterShortage = (t, v) => clamp(v, 0, 1) * (1 - t.waterRelief);
  const newsDelay = (t, v) => Math.max(0, v) * t.informationCost;
  const fuelImports = (t, own2) => t.energyDependence * (1 - clamp(own2, 0, 1));
  const CARD = { w: 156, h: 42 };
  const GAP = { x: 48, y: 16, lane: 22, top: 34 };
  function layout(content2, shown = () => true) {
    const list2 = [...content2.techs.values()].filter(shown), here = new Set(list2.map((t) => t.id)), eras2 = [...content2.eras.keys()];
    const col = /* @__PURE__ */ new Map(), start2 = /* @__PURE__ */ new Map();
    let end = 0;
    const column = (t, from, path2) => {
      const old2 = col.get(t.id);
      if (old2 !== void 0) return old2;
      let c = from;
      for (const n2 of needs(t.requires)) if (here.has(n2.id) && !path2.has(n2.id)) c = Math.max(c, 1 + column(content2.techs.get(n2.id), start2.get(content2.techs.get(n2.id).era ?? "") ?? from, new Set(path2).add(t.id)));
      col.set(t.id, c);
      end = Math.max(end, c + 1);
      return c;
    };
    for (const e of [...eras2, ""]) {
      const own2 = list2.filter((t) => e ? t.era === e : !t.era || !eras2.includes(t.era));
      if (!own2.length) continue;
      start2.set(e, end);
      for (const t of own2) column(t, start2.get(e), /* @__PURE__ */ new Set());
    }
    const places = /* @__PURE__ */ new Map(), lanes = [], step2 = CARD.w + GAP.x, line2 = CARD.h + GAP.y;
    let y = GAP.top, row2 = 0;
    for (const field2 of [...techFields, "other"]) {
      const own2 = list2.filter((t) => (t.field ?? "other") === field2);
      if (!own2.length) continue;
      const taken2 = /* @__PURE__ */ new Map(), lane = [];
      let deep = 0;
      for (const t of own2.sort((a, b) => col.get(a.id) - col.get(b.id))) {
        const c = col.get(t.id), used = taken2.get(c) ?? /* @__PURE__ */ new Set();
        const near = needs(t.requires).map((n2) => lane.find(([x]) => x.id === n2.id)?.[1]).filter((x) => x !== void 0);
        const wish = near.length ? Math.round(near.reduce((a, b) => a + b, 0) / near.length) : 0;
        let k = 0;
        for (let d = 0; ; d++) {
          if (!used.has(wish + d)) {
            k = wish + d;
            break;
          }
          if (wish - d >= 0 && !used.has(wish - d)) {
            k = wish - d;
            break;
          }
        }
        used.add(k);
        taken2.set(c, used);
        lane.push([t, k]);
        deep = Math.max(deep, k + 1);
      }
      for (const [t, k] of lane) places.set(t.id, { id: t.id, x: GAP.x + col.get(t.id) * step2, y: y + GAP.y + k * line2, col: col.get(t.id), row: row2 + k, field: field2 });
      const h = GAP.y + deep * line2;
      lanes.push({ field: field2, y, h });
      y += h + GAP.lane;
      row2 += deep;
    }
    const firsts = [...start2].sort((a, b) => a[1] - b[1]);
    const bands = firsts.filter(([e]) => e).map(([e, c]) => {
      const next = firsts.find(([, n2]) => n2 > c)?.[1] ?? end;
      return { era: e, x: GAP.x / 2 + c * step2, w: (next - c) * step2 };
    });
    return { places, lanes, bands, width: GAP.x + end * step2, height: y };
  }
  function wire(a, b) {
    const ya = a.y + CARD.h / 2, yb = b.y + CARD.h / 2, out = a.x + CARD.w;
    const from = out + 6 + a.row * 7 % 18, to = b.x - 6 - b.row * 5 % 14;
    if (b.col === a.col + 1) return ya === yb ? [[out, ya], [b.x, yb]] : [[out, ya], [from, ya], [from, yb], [b.x, yb]];
    const between = b.y - GAP.y / 2 + a.col * 3 % 9 - 4;
    return [[out, ya], [from, ya], [from, between], [to, between], [to, yb], [b.x, yb]];
  }
  const ALTERNATE = "technology-alternate-history";
  const n = (kr, en) => ({ kr, en });
  const need = (t) => ({ all: t.split(" ").map((g2) => g2.includes("/") ? { any: g2.split("/").map((tech2) => ({ tech: tech2 })) } : { tech: g2 }) });
  const tech = (id2, era2, name, cost, requires2, effects2, more2) => ({ id: id2, era: era2, kind: "fictional", name, cost, requires: need(requires2), effects: effects2, content: ALTERNATE, ...more2 });
  const techs = [
    tech("alt-steam-districts", "modern", n("구역 증기 공급망", "District steam grid"), 11, "precision-steam sanitation", { urban: 0.2 }, { field: "energy", sector: "state", power: "steam", terrain: { energy: 0.2 }, society: { pollution: 0.2 }, carriers: ["precision-steam"] }),
    tech("alt-brass-automata", "modern", n("황동 자동인형", "Brass automata"), 13, "mechanical-computing machine-tools", { automation: 0.3 }, { field: "industry", power: "steam", society: { jobs: -0.3 }, rivalries: [{ id: "alt-automata", name: n("자동인형 반대 운동", "Movement against automata"), a: "industrialists", b: "unions", driver: [{ on: [], w: -0.4 }, { on: ["metric.inequality"], w: 1 }] }] }),
    tech("alt-walking-engines", "modern", n("보행 기관", "Walking engines"), 12, "steam-carriage precision-steam", { transport: 0.1 }, { field: "transport", power: "steam", terrain: { road: 0.2, tunnel: 0.4 }, risk: 0.5 }),
    tech("alt-sky-harbours", "modern", n("공중 항구", "Sky harbours"), 14, "airship-fleet steelmaking", { commerce: 0.2 }, { field: "seaair", sector: "services", terrain: { air: 0.5 }, carriers: ["airship-fleet"] }),
    tech("alt-difference-state", "modern", n("계산 기관 행정", "Engine-run administration"), 15, "mechanical-computing official-statistics", { admin: 0.3, information: 0.2 }, { field: "administration", sector: "state", carriers: ["mechanical-computing"] }),
    tech("alt-diesel-arcology", "contemporary", n("디젤 탑상도시", "Diesel tower city"), 16, "heavy-diesel steel-structures", { urban: 0.3, central: 0.1 }, { field: "construction", sector: "state", power: "combustion", terrain: { energy: -0.2 }, society: { pollution: 0.2 } }),
    tech("alt-rail-fortress", "contemporary", n("초광궤 종단철도", "Giant-gauge trunk line"), 15, "heavy-diesel railways", { central: 0.2, transport: 0.2 }, { field: "transport", sector: "state", power: "combustion", terrain: { rail: 0.5 }, carriers: ["railways"] }),
    tech("alt-stratoliners", "contemporary", n("성층권 여객선", "Stratosphere liners"), 15, "aviation heavy-diesel", { mobility: 0.2 }, { field: "seaair", power: "combustion", terrain: { air: 0.5 }, risk: 0.5 }),
    tech("alt-wire-theatre", "contemporary", n("유선 극장망", "Wired theatre network"), 12, "mass-loudspeakers telephone", { media: 0.3, information: 0.2 }, { field: "communication", sector: "state", terrain: { information: 0.2 }, society: { voice: -0.1 }, adopt: [{ on: ["institution.free-press"], w: -0.3 }] }),
    tech("alt-street-clinics", "contemporary", n("거리 개조 시술소", "Street augmentation clinics"), 15, "private-networks antibiotics", { inequality: 0.2 }, { field: "medicine", society: { life: 0.1 }, risk: 0.5 }),
    tech("alt-corporate-passports", "contemporary", n("기업 시민증", "Corporate passports"), 13, "private-networks", { capital: 0.3, central: -0.2 }, { field: "administration", sector: "services", adopt: [{ on: ["institution.antitrust"], w: -0.5 }], rivalries: [{ id: "alt-passports", name: n("기업 시민권 분쟁", "Dispute over corporate citizenship"), a: "conglomerates", b: "officials", driver: [{ on: [], w: -0.4 }, { on: ["metric.capital"], w: 1 }] }] }),
    tech("alt-memory-market", "future", n("기억 거래소", "Memory exchange"), 20, "neural-link digital-ledger", { capital: 0.2, information: 0.3 }, { field: "future", power: "compute", risk: 0.6 }),
    tech("alt-diesel-minds", "contemporary", n("디젤 전산 기관", "Diesel computing plant"), 16, "diesel-electric-works internet", { automation: 0.3, central: 0.2 }, { field: "computing", sector: "state", power: "combustion", terrain: { energy: -0.2 }, society: { pollution: 0.2 } }),
    tech("alt-steam-networks", "contemporary", n("증기 정보망", "Steam information network"), 14, "pneumatic-network mechanical-computing telephone", { comms: 0.3 }, { field: "communication", sector: "state", power: "steam", terrain: { information: 0.5 }, replaces: ["pneumatic-network"] })
  ];
  const starts = [
    {
      id: "alt-engine-republic",
      content: ALTERNATE,
      era: "modern",
      alternate: true,
      government: "presidential-democracy",
      name: n("기관의 공화국", "Republic of engines"),
      text: n("증기 기관이 계산과 행정까지 맡은 공화국입니다. 동력은 19세기에 머물렀지만 제도는 더 앞서 있습니다.", "A republic where steam engines also do the sums and the paperwork. Its power is that of the nineteenth century, but its institutions are ahead of that."),
      techs: "alphabet railways telegraph steelmaking vaccination sanitation mass-schooling rotary-press chemistry rifling textile-machines joint-stock postal-service irrigation heavy-plough windmill stirrup siegecraft machine-tools thermodynamics steamships gas-lighting official-statistics public-debt precision-steam mechanical-computing pneumatic-network".split(" "),
      institutions: "legal-equality private-capital labor-code income-tax metal-standard compulsory-school public-health poor-relief secular-state merit-service conscription free-press central-bank trade-unions patent-office".split(" "),
      metrics: { admin: 62, central: 55, transport: 54, comms: 52, literacy: 76, schooling: 55, urban: 50, industry: 58, commerce: 56, capital: 42, automation: 30, surveillance: 25, labor: 48, inequality: 48, legitimacy: 58 },
      power: { steam: 0.9, muscle: 0.1 }
    },
    {
      id: "alt-diesel-net",
      content: ALTERNATE,
      era: "contemporary",
      alternate: true,
      government: "presidential-democracy",
      name: n("디젤과 전산망", "Diesel and the net"),
      text: n("무거운 디젤 산업과 기업이 쥔 전산망이 함께 자란 나라입니다. 두 길은 서로를 밀어내지 않습니다.", "A country where heavy diesel industry and networks owned by companies have grown side by side. Neither path pushes the other out."),
      techs: "alphabet internet robotics satellites container-shipping antibiotics synthetic-fertilizer armour survey-sampling television oil-refining railways rotary-press sanitation textile-machines joint-stock postal-service irrigation heavy-plough windmill stirrup siegecraft heavy-diesel synthetic-fuel mass-loudspeakers private-networks diesel-electric-works machine-learning".split(" "),
      institutions: "legal-equality private-capital wage-labor income-tax fiat-money compulsory-school universal-care secular-state merit-service professional-force open-network central-bank patent-office".split(" "),
      metrics: { admin: 62, central: 62, transport: 76, comms: 82, literacy: 90, schooling: 70, urban: 82, industry: 72, commerce: 66, capital: 86, media: 80, automation: 62, surveillance: 68, information: 80, labor: 40, inequality: 66, legitimacy: 48, unrest: 36 },
      power: { combustion: 0.7, compute: 0.3 }
    }
  ];
  const alternate = { format: "hemicycle-era@1", techs, starts };
  function withAlternate(sources2, listed) {
    const at2 = sources2.findIndex((s) => s.id === "base");
    return at2 < 0 || !listed(ALTERNATE) ? sources2 : [...sources2.slice(0, at2 + 1), { id: ALTERNATE, pack: alternate }, ...sources2.slice(at2 + 1)];
  }
  function channelBetween(w, a, b) {
    if (!w.countries[a] || !w.countries[b]) return 1;
    const r = relation(w, a, b), treaties = w.treaties.filter((t) => t.stage === "force" && t.parties.includes(a) && t.parties.includes(b));
    if (r.severed || r.manual === "war") return 0;
    const has = (c) => treaties.some((t) => t.clauses.includes(c));
    const ban = Math.max(0, ...w.sanctions.filter((s) => s.target === a && s.senders.includes(b) || s.target === b && s.senders.includes(a)).flatMap((s) => s.measures.map((m) => m.type === "tech" ? m.level / 100 : m.type === "embargo" ? 0.6 * (m.level / 100) : 0)));
    return clamp((0.4 + 1.2 * (r.trust / 100) + (has("tech") ? 0.6 : 0) + (has("border") ? 0.1 : 0) + (r.embassy ? 0.1 : -0.1) - 0.3 * (r.tension / 100)) * (1 - ban), 0, 2);
  }
  const index = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    ALTERNATE,
    CARD,
    GAP,
    absorption,
    agenda,
    alternate,
    attraction,
    blocking,
    ceiling,
    channelBetween,
    chooseStandards,
    crossing,
    directed,
    expected,
    followers,
    foodRange,
    forecast,
    freshResearch,
    fuelImports,
    govern,
    hazard,
    inRegion,
    labShares,
    labTargets,
    labsOf,
    layout,
    levels: levels$1,
    match,
    migration,
    needs,
    network,
    newsDelay,
    open,
    pace,
    pilotYears,
    profile,
    reach,
    readiness,
    regionPaths,
    regional,
    remoteness,
    research: research$1,
    researchCost,
    researchMonth,
    route,
    setQueue,
    setback,
    share: share$1,
    slots,
    society,
    speed,
    spreadMonth,
    stageOf,
    standardsOf,
    standing,
    successors,
    switchStandard,
    talentMonth,
    terrainProvider,
    terrainTechnology,
    total,
    townForms,
    use,
    waterShortage,
    wear,
    wire,
    withAlternate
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
  exports.electoral = index$3;
  exports.emergency = emergency;
  exports.empirical = empirical;
  exports.eras = index$1;
  exports.excludedParties = excludedParties;
  exports.finalizeSeats = finalizeSeats;
  exports.fiscal = fiscal;
  exports.geography = index$2;
  exports.government = government;
  exports.international = index$6;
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
  exports.powerNetwork = index$7;
  exports.procedures = procedures;
  exports.recountMandates = recountMandates;
  exports.regime = regime;
  exports.regimeField = regimeField;
  exports.regimeProfiles = index$8;
  exports.restoreBills = restoreBills;
  exports.roster = roster;
  exports.saveBackups = saveBackups;
  exports.saveGuard = saveGuard;
  exports.spillovers = spillovers;
  exports.technology = index;
  exports.territory = territory;
  exports.unions = unions;
  exports.unrest = unrest;
  exports.warfare = index$4;
  Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
  return exports;
})({});
