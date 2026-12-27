var HemiElection = (function(exports) {
  "use strict";
  function empty(weights) {
    return Object.fromEntries(weights.map(({ id }) => [id, 0]));
  }
  function largestRemainderAlloc(weights, total) {
    const result = empty(weights);
    const eligible = weights.filter((p) => p.w > 0);
    const sum = eligible.reduce((n, p) => n + p.w, 0);
    if (!sum || total <= 0) return result;
    let left = total;
    const order = eligible.map(({ id, w }) => {
      const quota = w / sum * total;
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
    const rate = Math.max(0, Math.min(100, compensationPct ?? 100)) / 100;
    let left = pool;
    const order = eligible.map(({ id }) => {
      const shortfall = Math.max(0, target[id] - (districtWins[id] ?? 0));
      const quota = parallel[id] + (shortfall - parallel[id]) * rate;
      result[id] = Math.floor(quota);
      left -= result[id];
      return { id, remainder: quota - result[id] };
    });
    const step = left < 0 ? -1 : 1;
    order.sort((a, b) => step * (b.remainder - a.remainder));
    while (left !== 0) {
      for (const { id } of order) {
        if (!left) break;
        if (step < 0 && result[id] === 0) continue;
        result[id] += step;
        left -= step;
      }
    }
    return result;
  }
  function districtWinners(running, seats, noise, random = Math.random) {
    if (!Number.isSafeInteger(seats) || seats <= 0 || !running.length) return [];
    const supported = running.filter((p) => p.w > 0);
    const pool = supported.length ? supported : running;
    const scored = pool.map(({ id, w }) => ({ id, w: Math.max(0, w + noise()) }));
    if (!scored.some((p) => p.w > 0)) return Array(seats).fill(pool[Math.floor(random() * pool.length)].id);
    const counts = largestRemainderAlloc(scored, seats);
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
    const excluded = new Set([...excludedParties(sys, weights, results)].map(String));
    const allowed = (votes) => votes.map((p) => excluded.has(String(p.id)) ? { ...p, w: 0 } : p);
    if (!regions.length) return computeListSeats(allowed(weights), countWins(results), pool, total, sys.compensationPct);
    const pools = largestRemainderAlloc(regions.map((r) => ({ id: r.id, w: r.keys.length })), pool);
    const seats = empty(weights);
    for (const region of regions) {
      const keys = new Set(region.keys);
      const wins = countWins(results.filter((d) => keys.has(d.key)));
      const size = pools[region.id];
      const local = computeListSeats(allowed(region.weights), wins, size, region.keys.length + size, sys.compensationPct);
      for (const [id, n] of Object.entries(local)) seats[id] = (seats[id] ?? 0) + n;
    }
    return seats;
  }
  function percentages(weights, even) {
    const sum = weights.reduce((n, p) => n + p.w, 0);
    return weights.map(({ id, w }) => ({ partyId: id, pct: sum ? w / sum * 100 : even ? 100 / weights.length : 0 })).sort((a, b) => b.pct - a.pct);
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
    const sample = (prob, err = 0) => Math.max(0, prob + (random() * 2 - 1) * err);
    const weights = parties2.map(({ id, runs }) => {
      const poll = effective[id] ?? { prob: 0 };
      const origProb = separate ? (Number(separate[id]) || 0) + (poll.prob - (polls[id]?.prob || 0)) : poll.prob;
      return { id, w: runs ? sample(origProb, poll.err) : 0, origProb };
    });
    const swing = polls.__swing__ ?? { prob: 0 };
    const votes = sample(swing.prob, swing.err);
    const ratio = random();
    const accepts = parties2.map((p) => p.runs && (!p.independent || swing.includeInd));
    const uniform = accepts.map((ok) => ok ? random() : 0);
    const affinity = weights.map((p, i) => {
      const factor = 0.5 + random();
      return accepts[i] ? p.w * factor : 0;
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
        const count = wins[p.id] || 0;
        listSeatMap[p.id] = Math.max(0, p.n - count);
        if (count <= p.n) continue;
        const mine = districts.flatMap((d, i) => d.partyId === p.id ? [i] : []);
        for (let i = mine.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1));
          [mine[i], mine[j]] = [mine[j], mine[i]];
        }
        for (const i of mine.slice(0, count - p.n)) dropped.add(i);
      }
    }
    return {
      seatMap,
      listSeatMap,
      districtResults: districts.filter((_, i) => !dropped.has(i)),
      droppedDistrictKeys: Array.from(dropped, (i) => districts[i].key)
    };
  }
  function applyChamberSeats(parties2, ch, results, reserved, split) {
    const key = { house: "seatsHouse", senate: "seatsSenate", third: "seatsThird" }[ch];
    const totals = new Map(results.map((p) => [p.id, p.n]));
    let hadSplit = false, hadFactions = false;
    for (const p of parties2) {
      const previous = p[key] || 0;
      const factions = p.factions ?? [];
      p[key] = (totals.get(p.id) || 0) + (reserved[p.id] || 0);
      if (!factions.length) continue;
      if (p.factionElection === "split") {
        const seats = split(p, ch, p[key], previous, factions.map((f) => f[key] || 0));
        for (const f of factions) f[key] = seats[f.id] || 0;
        hadSplit = true;
      } else {
        for (const f of factions) f[key] = 0;
        hadFactions = true;
      }
    }
    return { hadSplit, hadFactions };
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
  function status(b, active, veto) {
    if (b.committeeStatus === "fail" && (b.tabledTo || "parliament") === "parliament") return "failed";
    if (active.some((c) => b[`${c}Status`] === "fail" || c !== "house" && b[`${c}Status`] === "skip")) return "failed";
    if (!active.every((c) => b[`${c}Status`] === "pass")) return "pending";
    if (veto !== "none" && !(b.isNoConfidence && veto === "pm")) {
      if (b.vetoStatus === "vetoed") return "vetoed";
      if (b.vetoStatus !== "signed") return "awaiting_veto";
    }
    return "passed";
  }
  function blocked(b, ch, active) {
    const i = active.indexOf(ch);
    if (i < 0) return "inactive";
    const prior = active.slice(0, i).map((c) => b[`${c}Status`]);
    if (prior.includes("fail") || prior.includes("skip")) return "failed";
    if (prior.includes("pending")) return "waiting";
    const current = b[`${ch}Status`];
    return current && current !== "pending" ? "recorded" : null;
  }
  function vacant(d) {
    return d.partyId == null && d.partyName === "Vacant";
  }
  function tally(rows, eligible, vote) {
    const counts = { yea: 0, nay: 0, abs: 0, total: 0 };
    rows.forEach((d, i) => {
      if (!eligible(d)) return;
      counts.total++;
      const v = vote(d, i);
      if (v === "yea" || v === "nay" || v === "abs") counts[v]++;
    });
    return counts;
  }
  function chamberCount(seats, votes, cast) {
    return tally(
      seats,
      (d) => !vacant(d) && d.partyStatus !== "banned",
      (_, i) => !cast || cast.has(i) ? votes[i] : void 0
    );
  }
  function council(rows, votes, threshold) {
    const counts = tally(rows, (d) => !d.vacant, (d) => votes[d.voteKey]);
    const required = requiredSeats(counts.total, threshold);
    return { ...counts, required, result: counts.yea >= required ? "pass" : "fail" };
  }
  function resolve(b, ch, active, counts, at) {
    const error = blocked(b, ch, active);
    if (error) throw Error(error);
    const rule = thresholdFor(b, ch);
    const required = requiredSeats(counts.total, rule.threshold);
    const result = counts.yea >= required ? "pass" : "fail";
    const vote = { ...counts, required };
    const patch = {};
    patch[`${ch}Status`] = result;
    patch[`${ch}Vote`] = vote;
    const skipped = result === "fail" ? active.slice(active.indexOf(ch) + 1) : [];
    for (const c of skipped) {
      patch[`${c}Status`] = "skip";
      patch[`${c}Vote`] = null;
    }
    return { patch, history: [
      { chamber: ch, result, date: b.voteDate || "", ...vote, ...rule, at },
      ...skipped.map((chamber) => ({ chamber, result: "skip", date: "", at }))
    ] };
  }
  function committeeTally(seats) {
    return tally(seats, () => true, (seat) => seat.v);
  }
  function committee(seats, composition) {
    const { yea, nay, abs } = committeeTally(seats);
    const stances = Object.fromEntries(composition.map((p) => {
      const t = committeeTally(seats.filter((s) => String(s.pid) === String(p.id)));
      const options = ["yea", "nay", "abs"];
      return [p.id, options.reduce((a, k) => t[k] > t[a] ? k : a)];
    }));
    const total = composition.reduce((sum, p) => sum + p.n, 0);
    const required = requiredSeats(total, 0.5);
    return { yea, nay, abs, total, required, stances, result: yea >= required ? "pass" : "fail" };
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
    tally,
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
  const same$2 = (a, b) => a != null && b != null && String(a) === String(b);
  function coalition(s, id) {
    const c = s.coalitions.find((c2) => same$2(c2.id, id));
    if (!c) throw Error("unknown-coalition");
    return c;
  }
  const party$1 = (s, id) => s.parties.find((p) => same$2(p.id, id));
  function decideCoalition(s, a) {
    switch (a.kind) {
      case "settle":
        if (!a.ids.some((id) => same$2(id, a.lead)) || a.ids.some((id) => !party$1(s, id)) || new Set(a.ids.map(String)).size !== a.ids.length || a.ids.length < 2) throw Error("invalid-agreement");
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
  const owns = (key, pid) => same$2(key, pid) || String(key).startsWith(String(pid) + "__");
  function settlementTarget(s, a) {
    return s.coalitions.find((c) => c.members.some((x) => owns(x, a.lead)) && c.members.every((x) => a.ids.some((id) => owns(x, id))))?.id ?? a.id;
  }
  function settle(s, a) {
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
      if (r.winnerPartyId == null || (r.round2 ?? r.round1)[0]?.partyId !== r.winnerPartyId) throw Error("invalid-winner");
      return { type: "election.finished", office: c.office, result: r };
    }
    const result = c.office === "pm" ? s.pmElectionLastResult : s.presElectionLastResult;
    if (!result || result.winnerPartyId == null || !s.parties.some((p) => p.id === result.winnerPartyId)) throw Error("unknown-winner");
    if (s.presElectionRecords?.some((r) => r.id === c.id)) throw Error("duplicate-record");
    const { mode, chamber, title, year, gameDate, winnerPartyId } = result;
    return { type: "election.applied", photo: c.photo, record: {
      office: c.office,
      id: c.id,
      date: c.date,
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
  const seatKeys = { house: "seatsHouse", senate: "seatsSenate", third: "seatsThird" };
  function emptyRoster() {
    return { listMembers: { house: {}, senate: {}, third: {} }, districtMembers: { house: {}, senate: {}, third: {} }, independents: [] };
  }
  const same$1 = (a, b) => a != null && b != null && String(a) === String(b);
  const independent = (p) => same$1(p.ideologyId, 9999);
  function party(s, id) {
    const p = s.parties.find((p2) => same$1(p2.id, id));
    if (!p) throw Error("unknown-party");
    return p;
  }
  function lookup(s, r) {
    if (r.type !== "independent" && !chambers.includes(r.chamber)) throw Error("invalid-chamber");
    let m;
    if (r.type === "list") {
      const lists = s.listMembers[r.chamber];
      if (Object.hasOwn(lists, r.partyId)) m = lists[r.partyId].find((x) => same$1(x.id, r.memberId));
    } else if (r.type === "district") {
      const districts = s.districtMembers[r.chamber];
      if (Object.hasOwn(districts, r.key)) m = districts[r.key];
    } else if (r.type === "independent") m = s.independents.find((x) => same$1(x.id, r.memberId));
    if (!m) throw Error("unknown-member");
    if (m.vacant) throw Error("vacant");
    return m;
  }
  function decideRoster(s, c) {
    const m = lookup(s, c.ref);
    if (c.type === "member.change") {
      const { ref: ref2, field, value } = c;
      const id = value === null || typeof value === "string" || Number.isSafeInteger(value);
      const valid = (field === "name" || field === "photo") && typeof value === "string" || (ref2.type === "independent" ? field === "status" && (value === "active" || value === "banned") || field === "ideologyId" && id : field === "factionId" && id);
      if (!valid) throw Error("invalid-member-field");
      return { type: "member.changed", ref: ref2, field, value };
    }
    const ref = c.ref;
    const source = ref.type === "list" ? ref.partyId : m.partyId;
    if (source == null) throw Error("missing-affiliation");
    const from = party(s, source);
    const key = seatKeys[ref.chamber];
    const n = Number(from[key] ?? 0);
    if (!Number.isSafeInteger(n) || n < 1) throw Error("invalid-seats");
    if (c.type === "member.vacate") return { type: "member.vacated", ref: c.ref, from: from.id };
    const to = party(s, c.to);
    if (same$1(from.id, to.id)) throw Error("same-party");
    const flag = ref.chamber === "house" ? "inHouse" : ref.chamber === "senate" ? "inSenate" : "inThird";
    if (to.status === "dissolved" || to[flag] === false) throw Error("inactive-party");
    const next = Number(to[key] ?? 0) + 1;
    if (!Number.isSafeInteger(next) || next < 1) throw Error("invalid-seats");
    return { type: "member.transferred", ref, from: from.id, to: to.id };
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
    const ref = e.ref, ch = ref.chamber, key = seatKeys[ch];
    const from = party(s, e.from);
    if (e.type === "member.vacated") {
      from[key] = Number(from[key]) - 1;
      m.vacant = true;
      return;
    }
    const to = party(s, e.to);
    if (ref.type === "list") {
      const lists = s.listMembers[ch], source = lists[ref.partyId];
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
        if (link?.type === "list" && link.chamber === ch && same$1(link.partyId, from.id) && same$1(link.memberId, ref.memberId)) {
          post.linkedSeat = independent(to) ? { type: "independent", memberId: listed.id } : { ...ref, partyId: to.id };
        }
      }
    } else {
      const district = m;
      district.partyId = to.id;
      district.factionId = null;
      const old = s.independents.find((x) => x.chamber === ch && x.districtKey === ref.key);
      if (old) {
        district.name = old.name;
        district.photo = old.photo;
        s.independents.splice(s.independents.indexOf(old), 1);
      }
      if (independent(to)) {
        const id = "ind_district_" + ch + "_" + Array.from(ref.key, (c) => c.codePointAt(0).toString(16)).join("_");
        s.independents.push({
          id,
          name: m.name,
          photo: m.photo,
          personId: m.personId,
          chamber: ch,
          seatIndex: 1e5,
          ideologyId: null,
          districtKey: ref.key
        });
      }
    }
    from[key] = Number(from[key]) - 1;
    to[key] = Number(to[key] ?? 0) + 1;
  }
  function districtCount(s, ch, id) {
    return Object.values(s.districtMembers[ch] ?? {}).filter((m) => !m.vacant && same$1(m.partyId, id)).length;
  }
  function syncLists(s, active, stamp) {
    for (const ch of chambers) {
      if (!active.includes(ch)) {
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
      for (const id of Object.keys(lists)) if (!s.parties.some((p) => same$1(p.id, id))) delete lists[id];
    }
  }
  function newIndependent(chamber, seatIndex, stamp, districtKey) {
    return { id: "ind_" + chamber + "_" + stamp + "_" + seatIndex, chamber, seatIndex, name: "", photo: "", ideologyId: null, districtKey };
  }
  function ensureIndependent(s, ch, key, stamp) {
    const seats = s.independents.filter((x) => x.chamber === ch);
    const linked = seats.find((x) => x.districtKey === key);
    if (linked) return linked;
    const spare = seats.find((x) => !x.districtKey);
    if (spare) {
      spare.districtKey = key;
      return spare;
    }
    const index = seats.reduce((max, x) => Math.max(max, x.seatIndex || 0), 0) + 1;
    const member = newIndependent(ch, index, stamp, key);
    s.independents.push(member);
    return member;
  }
  function linkIndependents(s, active, id, order, stamp) {
    for (const ch of active) {
      const districts = s.districtMembers[ch] ?? {};
      const keys = new Set(Object.keys(districts).filter((k) => !districts[k].vacant && same$1(districts[k].partyId, id)));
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
  function syncIndependents(s, active, stamp) {
    const group = s.parties.find(independent);
    if (!group) {
      s.independents = [];
      return;
    }
    for (const ch of active) {
      const total = Number(group[seatKeys[ch]] ?? 0);
      if (!Number.isSafeInteger(total) || total < 0) throw Error("invalid-seats");
      const seats = s.independents.filter((x) => x.chamber === ch).sort((a, b) => a.seatIndex - b.seatIndex);
      for (let i = seats.length + 1; i <= total; i++) s.independents.push(newIndependent(ch, i, stamp, null));
      if (seats.length > total) {
        seats.sort((a, b) => Number(!!a.districtKey) - Number(!!b.districtKey));
        const removed = new Set(seats.slice(0, seats.length - total));
        s.independents = s.independents.filter((x) => !removed.has(x));
      }
      s.independents.filter((x) => x.chamber === ch).sort((a, b) => a.seatIndex - b.seatIndex).forEach((x, i) => {
        x.seatIndex = i + 1;
      });
    }
    s.independents = s.independents.filter((x) => active.includes(x.chamber));
  }
  function removeParty(s, id) {
    const target = party(s, id);
    s.parties.splice(s.parties.indexOf(target), 1);
    const keep = (x) => !same$1(x, id) && !String(x).startsWith(id + "__");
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
        if (same$1(m.partyId, id)) {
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
      if (same$1(post.partyId, id)) post.partyId = null;
      if (post.linkedSeat?.type === "list" && same$1(post.linkedSeat.partyId, id)) post.linkedSeat = null;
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
  function selection(s) {
    return s.pmDirectElectionEnabled ? "direct" : s.govType === "presidential" ? "appoint" : "majority";
  }
  function leadingParty(s, ch, independent2) {
    const [active, seats] = {
      house: ["inHouse", "seatsHouse"],
      senate: ["inSenate", "seatsSenate"],
      third: ["inThird", "seatsThird"]
    }[ch];
    const eligible = s.parties.filter((p) => p[active] && p.status !== "banned" && p.status !== "dissolved" && p.ideologyId !== independent2);
    return eligible.length ? eligible.reduce((a, b) => Number(b[seats] || 0) > Number(a[seats] || 0) ? b : a) : null;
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
        const index = posts.findIndex((p) => String(p.id) === a.id);
        if (index < 0) throw Error("unknown-office");
        posts.splice(index, 1);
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
          const required = requiredSeats(total, c.threshold);
          const result = yea >= required ? "pass" : "fail";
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
              required,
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
        const { index, target } = e;
        const party2 = s.parties[index];
        s.parties[index] = s.parties[target];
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
    return { simState, viewState, localState, commands, send };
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
      const sum = vals.reduce((a, b) => a + b, 0);
      members.forEach((p, i) => pairs.push([sum > 0 ? vals[i] / sum : 1 / members.length, k, i]));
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
  function transfer(u, method) {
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
  function leadFor(u, members, out, scope, ctx, M, assignment, support) {
    const top = () => members.reduce((best, p) => (out[p.id] || 0) > (out[best.id] || 0) ? p : best, members[0]);
    const byId = (id) => members.find((p) => String(p.id) === String(id)) || null;
    if (M.kind === "top") return top();
    if (scope === "pres") return byId(u.nominee) || top();
    const ch = ctx?.chamber || "house";
    if (M.kind === "split") return ctx?.key != null && byId(assignment()[ctx.key]) || top();
    if (M.kind === "pick") return M.pick && M.pick(members, (p) => out[p.id] || 0, { ...ctx, chamber: ch }) || top();
    const total = members.reduce((a, p) => a + (out[p.id] || 0), 0);
    if (total <= 0) return top();
    const sc = primaryScores(members, (p) => (out[p.id] || 0) / total, ch, u.mix, support);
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
  function combine(scores, scope, ctx, groups, support) {
    const out = { ...scores };
    const withdrawn = /* @__PURE__ */ new Set();
    groups.forEach(({ union: u, members: all, method, assignment }) => {
      const members = all.filter((p) => Object.hasOwn(out, p.id));
      if (members.length < 2) return;
      const lead = leadFor(u, members, out, scope, ctx, method, assignment, support);
      const others = members.reduce((sum, p) => sum + (p !== lead ? out[p.id] || 0 : 0), 0);
      const t = transfer(u, method);
      members.forEach((p) => {
        if (p !== lead) {
          out[p.id] = 0;
          withdrawn.add(String(p.id));
        }
      });
      out[lead.id] = (out[lead.id] || 0) + others * t;
      if (t < 1 && scope === "district") {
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
  function nomineeSupport(id, store, members, rate) {
    const others = members.filter((p) => String(p.id) !== String(id)).reduce((sum, p) => sum + (store[p.id]?.prob || 0), 0);
    return (store[id]?.prob || 0) + others * rate;
  }
  const unions = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    combine,
    nominate,
    nomineeSupport,
    primaryScores,
    splitAssign,
    transfer
  }, Symbol.toStringTag, { value: "Module" }));
  function shares$1(fs, votes, prevTotal, prevF, grid) {
    const newTotal = 1;
    const all = Object.keys(votes);
    const allVotes = all.reduce((sum, k) => sum + votes[k], 0);
    const items = [];
    let homeSum = 0;
    fs.forEach((f) => {
      const keys = (f.homeDistricts || []).filter((k) => Object.hasOwn(votes, k) && (!grid || grid[k]));
      if (!keys.length || allVotes <= 0) return;
      const share = keys.reduce((sum, k) => sum + votes[k], 0) / allVotes;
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
    const seats = { house: "seatsHouse", senate: "seatsSenate", third: "seatsThird" }[ch];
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
      let index = 0;
      for (const key of keys) {
        if (!districts[key]?.vacant) continue;
        const id = ranked[index++ % ranked.length];
        const party2 = state.parties.find((p) => String(p.id) === id);
        if (!party2) continue;
        party2[seats] = (party2[seats] || 0) + 1;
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
  const clamp$1 = (x, min = 0, max = 100) => Math.max(min, Math.min(max, x));
  const r1 = (x) => Math.round(x * 10) / 10;
  function normalize(values) {
    const sum = values.reduce((a, b) => a + b, 0);
    return values.map((x) => sum > 0 ? x / sum * 100 : 100 / values.length);
  }
  function round100(values) {
    const out = normalize(values).map(r1);
    const i = out.indexOf(Math.max(...out));
    if (i >= 0) out[i] = r1(out[i] + 100 - out.reduce((a, b) => a + b, 0));
    return out;
  }
  function gaussian(random) {
    let u = 0;
    while (!u) u = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  }
  function percent(value, fallback) {
    return value == null || value === "" || !Number.isFinite(Number(value)) ? fallback : clamp$1(Number(value));
  }
  function shares(blocs, configured) {
    const total = blocs.reduce((s, b) => s + b.seats, 0);
    const base = (b) => total ? b.seats / total * 100 : 100 / blocs.length;
    if (!configured) return Object.fromEntries(blocs.map((b) => [b.id, base(b)]));
    const out = {};
    let sum = 0;
    for (const b of blocs) if (b.id) {
      out[b.id] = configured[b.id] == null ? base(b) : percent(configured[b.id], 0);
      sum += out[b.id];
    }
    if (sum > 100) for (const id of Object.keys(out)) out[id] = out[id] / sum * 100;
    out[""] = Math.max(0, 100 - sum);
    return out;
  }
  function autoSupport(blocs, candidates, sharesOf, tension) {
    for (const body of bodies) {
      const sh = sharesOf(body), values = candidates.map(() => 0);
      for (const b of blocs) {
        const mine = candidates.map((c) => Number(!!b.id && String(c.fid) === b.id));
        const count = mine.reduce((a, x) => a + x, 0);
        const near = normalize(candidates.map((c) => 105 - tension(b.id, c.fid)));
        candidates.forEach((_, i) => {
          values[i] += sh[b.id] / 100 * (count ? mine[i] / count * 80 + near[i] * 0.2 : near[i]);
        });
      }
      round100(values).forEach((x, i) => {
        candidates[i][body] = x;
      });
    }
  }
  function contest(ct, weights, turnout, tension, random = Math.random) {
    const sum = bodies.reduce((s, b) => s + weights[b], 0) || 1;
    function round(candidates) {
      const rows = candidates.map(({ id }) => ({ id, total: 0, m: 0, d: 0, c: 0 }));
      for (const body of bodies) {
        const sd = !ct.noise ? 0 : body === "m" ? 1.5 + (100 - turnout) / 25 : body === "d" ? 2.5 : 1.5;
        const values = round100(candidates.map((c) => Math.max(0, c[body] + (c[body] > 0 ? gaussian(random) * sd : 0))));
        rows.forEach((row, i) => {
          row[body] = values[i];
          row.total += values[i] * weights[body] / sum;
        });
      }
      round100(rows.map((r) => r.total)).forEach((x, i) => {
        rows[i].total = x;
      });
      rows.sort((a, b) => b.total - a.total);
      return { turnout, rows };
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
    const gap = second ? r1(winner.total - second.total) : 100;
    const rival = second ? base[second.id].fid : "";
    return {
      rounds,
      winner: winner.id,
      gap,
      rival,
      cohesion: second ? -r1(clamp$1((25 - gap) / 3, -3, 8)) : 2,
      tension: second && String(base[winner.id].fid) !== String(rival) ? Math.round(clamp$1((40 - gap) / 4, 0, 10)) : 0
    };
  }
  function motionYes(blocs, weights, sharesOf, positions) {
    const sum = bodies.reduce((s, b) => s + weights[b], 0) || 1;
    return bodies.reduce((s, body) => {
      const sh = sharesOf(body);
      return s + weights[body] / sum * blocs.reduce((n, b) => n + sh[b.id] / 100 * percent(positions[b.id], 50), 0);
    }, 0);
  }
  function decideMotion(appointed, support, random = Math.random) {
    const yes = appointed ? 100 : r1(clamp$1(support + gaussian(random) * 2));
    return { yes, passed: yes > 50, cohesion: appointed || Math.abs(yes - 50) < 5 ? -2 : yes > 70 ? 1.5 : 0 };
  }
  function dissentChance(position, cohesion, binding) {
    return (1 - percent(position, 80) / 100) * (1 - cohesion / 100 * (binding ? 0.85 : 0.45));
  }
  function splitPlan(picks, s, shares2, total) {
    const auto = r1(s.fids.length ? s.fids.reduce((n, id) => n + (shares2[id] || 0), 0) * s.follow / 100 : picks.length / (total || 1) * 50);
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
  const clamp = (n, min = 0, max = 100) => Math.max(min, Math.min(max, n));
  const same = (a, b) => String(a) === String(b);
  const weight = (p) => p.id === "pm" ? 3 : 1;
  function satisfaction(t, m, seats) {
    const total = t.members.reduce((s, x) => s + seats(x.pid), 0) || 1;
    const fair = seats(m.pid) / total;
    const mine = t.posts.length ? t.posts.reduce((s, p) => s + (same(p.pid, m.pid) ? weight(p) : 0), 0) / t.posts.reduce((s, p) => s + weight(p), 0) : fair;
    let score = 50 + clamp((mine - fair) * 120, -35, 35) - (m.ask - 50) * 0.4;
    for (const i of t.items) {
      const sign = i.status === "agreed" ? 1 : i.status === "dropped" ? -1 : 0;
      const own = same(i.by, m.pid);
      if (own || i.pos[m.pid] === "yes") score += sign * (own ? 12 : 5);
      if (i.pos[m.pid] === "no") score -= sign * 12;
    }
    return clamp(score);
  }
  function negotiate(t, seats, random = Math.random) {
    const events = [];
    t.round++;
    for (const i of t.items) {
      if (i.status !== "open") continue;
      let yes = 0, no = 0;
      for (const m of t.members) {
        const pos = same(i.by, m.pid) ? "yes" : i.pos[m.pid];
        const w = Math.sqrt(seats(m.pid) || 1);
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
      m.ask = clamp(m.ask + (satisfaction(t, m, seats) < 40 ? -4 : -2) + (random() - 0.5) * 4, 10, 90);
      m.sat = Math.round(satisfaction(t, m, seats) * 10) / 10;
    }
    const unhappy = t.members.find((m) => m.sat < 22 && !same(m.pid, t.lead));
    if (unhappy && t.round > 2 && random() < 0.35) {
      t.members = t.members.filter((m) => m !== unhappy);
      for (const post of t.posts) if (same(post.pid, unhappy.pid)) post.pid = "";
      events.push({ kind: "hLeave", pid: unhappy.pid });
    }
    return events;
  }
  function distribute(t, seats) {
    const weights = Object.fromEntries(t.members.map((m) => [m.pid, seats(m.pid) || 0.1]));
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
    for (const id of Object.keys(trust)) trust[id] = clamp(trust[id] + delta * (same(author, id) ? 1.5 : 0.8));
  }
  function monthlyTrust(value, approval, months, random = Math.random) {
    const trend = approval < 30 ? -1.2 : approval > 55 ? 0.4 : -0.2;
    return clamp(value + (trend + (random() - 0.5) * 2) * months);
  }
  const negotiations = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    distribute,
    monthlyTrust,
    negotiate,
    promise,
    satisfaction
  }, Symbol.toStringTag, { value: "Module" }));
  exports.allocateLists = allocateLists;
  exports.applyChamberSeats = applyChamberSeats;
  exports.coalitionRules = coalitions;
  exports.computeListSeats = computeListSeats;
  exports.constituencies = constituencies;
  exports.createGame = createGame;
  exports.districtBreakdown = districtBreakdown;
  exports.districtWinners = districtWinners;
  exports.electionRounds = electionRounds;
  exports.excludedParties = excludedParties;
  exports.finalizeSeats = finalizeSeats;
  exports.government = government;
  exports.largestRemainderAlloc = largestRemainderAlloc;
  exports.legislation = legislation;
  exports.listWeights = listWeights;
  exports.negotiations = negotiations;
  exports.partyPolitics = partyPolitics;
  exports.partyRules = parties;
  exports.restoreBills = restoreBills;
  exports.roster = roster;
  exports.unions = unions;
  Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
  return exports;
})({});
