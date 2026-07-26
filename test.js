#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

// ── Test runner ────────────────────────────────────────────────────────────
let pass = 0, fail = 0;
function eq(label, actual, expected) {
  const ok = Math.abs(actual - expected) < 0.001;
  if (ok) { pass++; }
  else { fail++; console.error(`  FAIL [${label}] got ${actual}, want ${expected}`); }
}
function ok(label, val) {
  if (val) { pass++; }
  else { fail++; console.error(`  FAIL [${label}]`); }
}
function section(name) { console.log(`\n── ${name}`); }

// ── Extract pure globals via vm ────────────────────────────────────────────
const sandbox = { Math, parseInt, parseFloat, isNaN };
vm.createContext(sandbox);
for (const fn of ['hcpH', 'sfP', 'beerSlag']) {
  const m = src.match(new RegExp(`function ${fn}\\([^)]*\\)\\{[^\\n]*\\}`));
  if (!m) { console.error(`Could not extract ${fn}`); process.exit(1); }
  vm.runInContext(m[0], sandbox);
}
const { hcpH, sfP, beerSlag } = sandbox;

// ── Extract BUILTIN_COURSES ────────────────────────────────────────────────
const courseMatch = src.match(/const BUILTIN_COURSES=(\[[\s\S]*?\]);/);
if (!courseMatch) { console.error('Could not extract BUILTIN_COURSES'); process.exit(1); }
const BUILTIN_COURSES = JSON.parse(courseMatch[1]);

// ── Extract HOLE_PARS ─────────────────────────────────────────────────────
const hpMatch = src.match(/const HOLE_PARS=(\[.*?\]);/);
const HOLE_PARS = hpMatch ? JSON.parse(hpMatch[1]) : [null,4,4,3,4,5,3,4,4,4,4,3,5,4,4,3,4,5,4];

// ── Extract setSc targets and scr=== branches ─────────────────────────────
const setScTargets = new Set([...src.matchAll(/setSc\(\s*["'](\w+)["']\s*\)/g)].map(m => m[1]));
const scrBranches  = new Set([...src.matchAll(/scr\s*===\s*["'](\w+)["']/g)].map(m => m[1]));

// ═══════════════════════════════════════════════════════════════════════════
// 1. hcpH — handicap stroke distribution
// ═══════════════════════════════════════════════════════════════════════════
section('hcpH — stroke distribution');

// For any integer hcp and hc, sum over all holes must equal hcp
function sumHcpH(hcp, hc) {
  let s = 0; for (let i = 0; i < hc; i++) s += hcpH(hcp, i, hc); return s;
}
for (const [hcp, hc] of [[0,18],[1,18],[9,18],[18,18],[19,18],[27,18],[36,18],[54,18],[0,9],[9,9],[14,9]]) {
  eq(`sum hcpH(${hcp},*,${hc})`, sumHcpH(hcp, hc), hcp);
}

// Specific values
eq('hcpH(18,0,18)',  hcpH(18,  0, 18), 1);  // every hole gets exactly 1
eq('hcpH(18,17,18)', hcpH(18, 17, 18), 1);
eq('hcpH(19,0,18)',  hcpH(19,  0, 18), 2);  // idx 0 gets extra stroke
eq('hcpH(19,1,18)',  hcpH(19,  1, 18), 1);
eq('hcpH(0,0,18)',   hcpH(0,   0, 18), 0);
eq('hcpH(1,0,18)',   hcpH(1,   0, 18), 1);  // only idx 0 gets stroke
eq('hcpH(1,1,18)',   hcpH(1,   1, 18), 0);
eq('hcpH(36,0,18)',  hcpH(36,  0, 18), 2);
eq('hcpH(36,17,18)', hcpH(36, 17, 18), 2);
eq('hcpH(27,0,18)',  hcpH(27,  0, 18), 2);  // floor(27/18)=1, 27%18=9 → idx<9 get 2
eq('hcpH(27,8,18)',  hcpH(27,  8, 18), 2);
eq('hcpH(27,9,18)',  hcpH(27,  9, 18), 1);

// 9-hole
eq('hcpH(9,0,9)',  hcpH(9, 0, 9), 1);
eq('hcpH(14,0,9)', hcpH(14, 0, 9), 2); // floor(14/9)=1, 14%9=5 → idx<5 get 2
eq('hcpH(14,4,9)', hcpH(14, 4, 9), 2);
eq('hcpH(14,5,9)', hcpH(14, 5, 9), 1);

// ═══════════════════════════════════════════════════════════════════════════
// 2. sfP — stableford points
// ═══════════════════════════════════════════════════════════════════════════
section('sfP — stableford');

// No strokes (scratch on this hole)
eq('eagle (strokes=0)', sfP(2, 4, 0), 4);
eq('birdie (strokes=0)', sfP(3, 4, 0), 3);
eq('par (strokes=0)', sfP(4, 4, 0), 2);
eq('bogey (strokes=0)', sfP(5, 4, 0), 1);
eq('double (strokes=0)', sfP(6, 4, 0), 0);
eq('triple (strokes=0)', sfP(7, 4, 0), 0); // min 0
eq('1 under par 3 (strokes=0)', sfP(2, 3, 0), 3);
eq('par on par-3 (strokes=0)', sfP(3, 3, 0), 2);

// With strokes
eq('par+1stroke → birdie pts', sfP(5, 4, 1), 2); // net=par → 2 pts
eq('bogey+1stroke → par pts', sfP(6, 4, 1), 1);
eq('double+1stroke → bogey pts', sfP(7, 4, 1), 0);
// sfP(score,par,strokes) = max(0, 2-((score-strokes)-par))
eq('albatross par-5 2strokes', sfP(3, 5, 2), 6); // 2-((3-2)-5) = 2+4 = 6
eq('eagle par-5 2strokes', sfP(4, 5, 2), 5);   // 2-((4-2)-5)=2-(-3)=5
eq('birdie par-5 2strokes', sfP(5, 5, 2), 4);   // 2-((5-2)-5)=2-(-2)=4
eq('floor 0', sfP(10, 4, 0), 0);

// ═══════════════════════════════════════════════════════════════════════════
// 3. beerSlag — BAC to extra strokes
// ═══════════════════════════════════════════════════════════════════════════
section('beerSlag — BAC thresholds');

eq('bac=0.0 → 0', beerSlag(0.0),   0);
eq('bac=0.19 → 0', beerSlag(0.19), 0);
eq('bac=0.2 → 1', beerSlag(0.2),   1);
eq('bac=0.5 → 1', beerSlag(0.5),   1);
eq('bac=0.69 → 1', beerSlag(0.69), 1);
eq('bac=0.7 → 2', beerSlag(0.7),   2);
eq('bac=1.0 → 2', beerSlag(1.0),   2);
eq('bac=1.19 → 2', beerSlag(1.19), 2);
eq('bac=1.2 → 3', beerSlag(1.2),   3);
eq('bac=2.0 → 3', beerSlag(2.0),   3);

// ═══════════════════════════════════════════════════════════════════════════
// 4. makeCtx — mirrors App closure for testing game logic
// ═══════════════════════════════════════════════════════════════════════════

function makeCtx(state) {
  const {
    players, scores, gid,
    money = true, uval = 10, hc = 18,
    hmode = 'stroke', hi = null, hp = null,
    snake = false, sh = null, hd = {},
    wolfHoles = {}, bingoClaims = {},
    bankerIdx = 0, bankerHoles = {},
    teamPick = {}, sixesPick = null,
  } = state;

  // Default: identity hi mapping (rank = hole-1)
  const hiSrc = hi || (() => { const o = {}; for (let i = 1; i <= hc; i++) o[String(i)] = i; return o; })();
  const hpSrc = hp || (() => { const o = {}; for (let i = 1; i <= hc; i++) o[String(i)] = HOLE_PARS[i] || 4; return o; })();

  const arr = [];
  for (let i = 1; i <= hc; i++) arr.push([i, hiSrc[String(i)] || i]);
  arr.sort((a, b) => a[1] - b[1]);
  const hiRank = {};
  arr.forEach(([hh], rank) => { hiRank[hh] = rank; });

  function effHcp(p) {
    if (hmode === 'scratch') return 0;
    return parseFloat(p.hcp) || 0;
  }
  function holeStrokes(p, h_) {
    return hcpH(Math.round(effHcp(p)), hiRank[h_] != null ? hiRank[h_] : h_ - 1, hc);
  }
  function netFor(pid, hh) {
    const s = scores[pid] && scores[pid][hh];
    if (s == null) return null;
    const pl = players.find(p => p.id === pid);
    if (!pl) return s;
    return s - holeStrokes(pl, hh);
  }
  function bankerFor(hh) {
    return bankerHoles[String(hh)] || players[bankerIdx % players.length]?.id || null;
  }
  function bbTeams() {
    const pickOf = (p, i) => teamPick[p.id] || (i < Math.ceil(players.length / 2) ? 'A' : 'B');
    return {
      A: players.filter((p, i) => pickOf(p, i) === 'A'),
      B: players.filter((p, i) => pickOf(p, i) === 'B'),
    };
  }
  function matchStatus() {
    if (players.length !== 2) return null;
    const a = players[0], b = players[1];
    let lead = 0, played = 0, closed = null, lastHole = 0;
    for (let h_ = 1; h_ <= hc; h_++) {
      const na = netFor(a.id, h_), nb = netFor(b.id, h_);
      if (na == null || nb == null) continue;
      played++; lastHole = h_;
      if (na < nb) lead++; else if (nb < na) lead--;
      const rem = hc - h_;
      if (!closed && Math.abs(lead) > rem) {
        closed = { winner: lead > 0 ? a : b };
      }
    }
    const remaining = hc - lastHole;
    const finished = played > 0 && lastHole >= hc;
    const winner = closed ? closed.winner : (finished && lead !== 0 ? (lead > 0 ? a : b) : null);
    return { a, b, lead, played, lastHole, remaining, finished, winner, done: !!closed || finished };
  }
  function quotaOf(p) {
    let pts = 0;
    for (let h_ = 1; h_ <= hc; h_++) {
      const s = scores[p.id] && scores[p.id][h_];
      if (s == null) continue;
      const par = hpSrc[String(h_)] || HOLE_PARS[h_] || 4;
      const d = s - par;
      pts += d >= 2 ? 0 : d === 1 ? 1 : d === 0 ? 2 : d === -1 ? 4 : 8;
    }
    const quota = 36 - Math.round(parseFloat(p.hcp) || 0);
    return { pts, quota, diff: pts - quota };
  }
  function sixesOrder() {
    const ps4 = [players[0], players[1], players[2], players[3]].filter(Boolean);
    if (ps4.length < 4) return ps4;
    const valid = sixesPick && ps4.some(p => p.id === sixesPick) && sixesPick !== ps4[0].id;
    const pk = valid ? sixesPick : ps4[1].id;
    const partner = ps4.find(p => p.id === pk);
    const rest = ps4.filter(p => p.id !== ps4[0].id && p.id !== pk);
    return [ps4[0], partner, rest[0], rest[1]];
  }
  function gsTeams() {
    const { A, B } = bbTeams();
    const tHcp = mem => {
      const hs = mem.map(p => parseFloat(p.hcp) || 0).sort((a, b) => a - b);
      return hs.length >= 2 ? 0.6 * hs[0] + 0.4 * hs[hs.length - 1] : (hs[0] || 0);
    };
    const strokesAt = (mem, h_) => hcpH(Math.round(tHcp(mem)), hiRank[h_] != null ? hiRank[h_] : h_ - 1, hc);
    const netAt = (mem, h_) => {
      const carrier = mem[0]; if (!carrier) return null;
      const s = scores[carrier.id] && scores[carrier.id][h_]; if (s == null) return null;
      return s - strokesAt(mem, h_);
    };
    return { A, B, netAt };
  }
  function wolfT() {
    const ws = {}; players.forEach(p => ws[p.id] = 0);
    if (gid !== 'wolf') return ws;
    for (let hh = 1; hh <= hc; hh++) {
      const wIdx = (hh - 1) % players.length;
      const wolf = players[wIdx]; if (!wolf) continue;
      const dec = wolfHoles[hh] || {};
      const partner = dec.par ? players.find(p => p.id === dec.par) : null;
      const lone = dec.lone || false;
      const wolfScore = netFor(wolf.id, hh); if (wolfScore == null) continue;
      const opponents = players.filter(p => p.id !== wolf.id && (!partner || p.id !== partner.id));
      const oppScores = opponents.map(p => netFor(p.id, hh)).filter(s => s != null);
      if (!oppScores.length) continue;
      const mult = lone ? 3 : 1; const bet = money ? uval : 1;
      if (lone) {
        const bestOpp = Math.min(...oppScores);
        if (wolfScore < bestOpp) { opponents.forEach(p => { ws[wolf.id] += bet * mult; ws[p.id] -= bet * mult; }); }
        else if (wolfScore > bestOpp) { opponents.forEach(p => { ws[wolf.id] -= bet * mult; ws[p.id] += bet * mult; }); }
      } else if (partner) {
        const pScore = netFor(partner.id, hh); if (pScore == null) continue;
        const teamBest = Math.min(wolfScore, pScore); const oppBest = Math.min(...oppScores);
        const k = opponents.length;
        if (teamBest < oppBest) { ws[wolf.id] += bet; ws[partner.id] += bet; opponents.forEach(p => ws[p.id] -= 2 * bet / k); }
        else if (teamBest > oppBest) { ws[wolf.id] -= bet; ws[partner.id] -= bet; opponents.forEach(p => ws[p.id] += 2 * bet / k); }
      } else {
        const bestOpp = Math.min(...oppScores);
        if (wolfScore < bestOpp) { opponents.forEach(p => { ws[wolf.id] += bet; ws[p.id] -= bet; }); }
        else if (wolfScore > bestOpp) { opponents.forEach(p => { ws[wolf.id] -= bet; ws[p.id] += bet; }); }
      }
    }
    return ws;
  }
  function gameT() {
    const t = {}; players.forEach(p => t[p.id] = 0);
    const bet = money ? uval : 1;
    if (gid === 'wolf') return wolfT();
    if (gid === 'skins') {
      const skinMap = {}; players.forEach(p => skinMap[p.id] = 0); let pot = 1;
      for (let hh = 1; hh <= hc; hh++) {
        const hs = players.map(p => ({ id: p.id, s: netFor(p.id, hh) })).filter(x => x.s != null);
        if (hs.length < players.length) continue;
        const mn = Math.min(...hs.map(x => x.s));
        const ws = hs.filter(x => x.s === mn);
        if (ws.length === 1) { skinMap[ws[0].id] += pot; pot = 1; } else pot++;
      }
      const totalSkins = Object.values(skinMap).reduce((a, b) => a + b, 0);
      players.forEach(p => { t[p.id] = skinMap[p.id] * bet * (players.length - 1) - (totalSkins - skinMap[p.id]) * bet; });
      return t;
    }
    if (gid === 'nassau') {
      const holeWinner = hh => {
        const hs = players.map(p => ({ id: p.id, s: netFor(p.id, hh) })).filter(x => x.s != null);
        if (hs.length < 2) return null;
        const mn = Math.min(...hs.map(x => x.s));
        const ws = hs.filter(x => x.s === mn);
        return ws.length === 1 ? ws[0].id : null;
      };
      const periodScore = (from, to_) => {
        const wins = {}; players.forEach(p => wins[p.id] = 0);
        for (let hh = from; hh <= to_; hh++) { const w = holeWinner(hh); if (w) wins[w]++; }
        const sorted = Object.entries(wins).sort((a, b) => b[1] - a[1]);
        if (!sorted.length || sorted[0][1] === 0) return null;
        if (sorted.length > 1 && sorted[0][1] === sorted[1][1]) return { winner: null, tied: true };
        return { winner: sorted[0][0], tied: false };
      };
      const periods = hc <= 9 ? [periodScore(1, hc)] : [periodScore(1, 9), periodScore(10, hc), periodScore(1, hc)];
      periods.forEach(res => {
        if (res && res.winner) {
          t[res.winner] += bet * (players.length - 1);
          players.filter(p => p.id !== res.winner).forEach(p => t[p.id] -= bet);
        }
      });
      return t;
    }
    if (gid === 'high_low') {
      for (let hh = 1; hh <= hc; hh++) {
        const hs = players.map(p => ({ id: p.id, s: netFor(p.id, hh) })).filter(x => x.s != null);
        if (hs.length < 2) continue;
        const mn = Math.min(...hs.map(x => x.s)), mx = Math.max(...hs.map(x => x.s));
        if (mn === mx) continue;
        const lows = hs.filter(x => x.s === mn), highs = hs.filter(x => x.s === mx);
        if (lows.length === 1 && highs.length === 1) { t[lows[0].id] += bet; t[highs[0].id] -= bet; }
      }
      return t;
    }
    if (gid === 'nines') {
      const nP = Math.min(players.length, 4); const ps = players.slice(0, nP);
      const map = {}; ps.forEach(p => map[p.id] = 0);
      for (let hh = 1; hh <= hc; hh++) {
        const hs = ps.map(p => ({ id: p.id, s: netFor(p.id, hh) })).filter(x => x.s != null);
        if (hs.length < 2) continue; hs.sort((a, b) => a.s - b.s);
        if (hs.length === 3) {
          const [a, b_, c] = hs;
          if (a.s < b_.s && b_.s < c.s)        { map[a.id] += 5; map[b_.id] += 3; map[c.id] += 1; }
          else if (a.s === b_.s && b_.s < c.s)  { map[a.id] += 4; map[b_.id] += 4; map[c.id] += 1; }
          else if (a.s < b_.s && b_.s === c.s)  { map[a.id] += 5; map[b_.id] += 2; map[c.id] += 2; }
          else                                   { map[a.id] += 3; map[b_.id] += 3; map[c.id] += 3; }
        } else if (hs.length >= 4) {
          const pts = [4, 3, 2, 0]; let i = 0;
          while (i < hs.length) {
            let j = i;
            while (j < hs.length && hs[j].s === hs[i].s) j++;
            const avg = pts.slice(i, j).reduce((a, b) => a + b, 0) / (j - i);
            for (let k = i; k < j; k++) map[hs[k].id] += avg;
            i = j;
          }
        }
      }
      const totPts = Object.values(map).reduce((a, b) => a + b, 0);
      const avgP = ps.length ? totPts / ps.length : 0;
      ps.forEach(p => { t[p.id] = (map[p.id] - avgP) * bet; });
      return t;
    }
    if (gid === 'banker') {
      for (let hh = 1; hh <= hc; hh++) {
        const bId = bankerFor(hh); if (!bId || t[bId] === undefined) continue;
        const bS = netFor(bId, hh); if (bS == null) continue;
        players.filter(p => p.id !== bId).forEach(op => {
          const oS = netFor(op.id, hh); if (oS == null) return;
          if (bS < oS) { t[bId] += bet; t[op.id] -= bet; }
          else if (bS > oS) { t[bId] -= bet; t[op.id] += bet; }
        });
      }
      return t;
    }
    if (gid === 'bingo') {
      const tot = {}; players.forEach(p => tot[p.id] = 0);
      Object.values(bingoClaims).forEach(s => {
        if (!s) return;
        ['bingo', 'bango', 'bongo'].forEach(k => { if (s[k] && tot[s[k]] !== undefined) tot[s[k]]++; });
      });
      const totPts = Object.values(tot).reduce((a, b) => a + b, 0);
      const avgP = players.length ? totPts / players.length : 0;
      players.forEach(p => { t[p.id] = (tot[p.id] - avgP) * bet; });
      return t;
    }
    if (gid === 'bestball' || gid === 'shamble') {
      const { A, B } = bbTeams();
      if (!A.length || !B.length) return t;
      for (let hh = 1; hh <= hc; hh++) {
        const nA = A.map(p => netFor(p.id, hh)).filter(v => v != null);
        const nB = B.map(p => netFor(p.id, hh)).filter(v => v != null);
        if (!nA.length || !nB.length) continue;
        const a = Math.min(...nA), b = Math.min(...nB);
        if (a === b) continue;
        const win = a < b ? A : B, los = a < b ? B : A;
        los.forEach(p => { t[p.id] -= bet; });
        win.forEach(p => { t[p.id] += bet * los.length / win.length; });
      }
      return t;
    }
    if (gid === 'matchplay') {
      const m = matchStatus();
      if (!m || !m.winner) return t;
      const loser = m.winner.id === m.a.id ? m.b : m.a;
      t[m.winner.id] += bet; t[loser.id] -= bet;
      return t;
    }
    if (gid === 'quota') {
      const qd = {}; let sum = 0;
      players.forEach(p => { qd[p.id] = quotaOf(p).diff; sum += qd[p.id]; });
      const avg = players.length ? sum / players.length : 0;
      players.forEach(p => { t[p.id] = (qd[p.id] - avg) * bet; });
      return t;
    }
    if (gid === 'greensomes') {
      const { A, B, netAt } = gsTeams();
      if (A.length < 2 || B.length < 2) return t;
      for (let hh = 1; hh <= hc; hh++) {
        const a = netAt(A, hh), b = netAt(B, hh);
        if (a == null || b == null || a === b) continue;
        const win = a < b ? A : B, los = a < b ? B : A;
        los.forEach(p => { t[p.id] -= bet; });
        win.forEach(p => { t[p.id] += bet * los.length / win.length; });
      }
      return t;
    }
    if (gid === 'rabbit') {
      const holderAt = (from, to_) => {
        let holder = null;
        for (let hh = from; hh <= to_; hh++) {
          const hs = players.map(p => ({ id: p.id, s: netFor(p.id, hh) })).filter(x => x.s != null);
          if (hs.length < 2) continue;
          const mn = Math.min(...hs.map(x => x.s));
          const ws = hs.filter(x => x.s === mn);
          if (ws.length === 1) holder = ws[0].id;
        }
        return holder;
      };
      const award = (winnerId, pot) => {
        if (!winnerId) return;
        const others = players.filter(p => p.id !== winnerId);
        t[winnerId] += pot * bet * others.length;
        others.forEach(p => t[p.id] -= pot * bet);
      };
      const frontComplete = players.every(p => scores[p.id] && scores[p.id][9] != null) || hc < 9;
      if (hc >= 9 && frontComplete) award(holderAt(1, 9), 1);
      if (hc >= 18) {
        const backComplete = players.every(p => scores[p.id] && scores[p.id][18] != null);
        if (backComplete) award(holderAt(10, 18), 2);
      }
      return t;
    }
    return t;
  }
  function moneyT() {
    const t = {}; players.forEach(p => t[p.id] = 0);
    const ids = players.map(p => p.id); const n = ids.length;
    const gt = gameT(); ids.forEach(id => { if (t[id] !== undefined) t[id] += gt[id] || 0; });
    Object.values(hd).forEach(({ pid, value }) => {
      if (t[pid] === undefined || n < 2) return;
      t[pid] += value; const share = value / (n - 1);
      ids.forEach(id => { if (id !== pid && t[id] !== undefined) t[id] -= share; });
    });
    if (snake && sh && t[sh] !== undefined && n >= 2) {
      const pen = uval * 2; t[sh] -= pen; const share = pen / (n - 1);
      ids.forEach(id => { if (id !== sh && t[id] !== undefined) t[id] += share; });
    }
    let sumR = 0; ids.forEach(id => { if (t[id] !== undefined) { t[id] = Math.round(t[id] * 10) / 10; sumR += t[id]; } });
    sumR = Math.round(sumR * 10) / 10;
    if (sumR !== 0 && n) {
      let fix = ids[0]; ids.forEach(id => { if (t[id] !== undefined && Math.abs(t[id]) > Math.abs(t[fix])) fix = id; });
      t[fix] = Math.round((t[fix] - sumR) * 10) / 10;
    }
    return t;
  }
  return { gameT, moneyT, netFor, holeStrokes };
}

// ═══════════════════════════════════════════════════════════════════════════
// 5. Nullsum helper
// ═══════════════════════════════════════════════════════════════════════════
function isNullsum(t) {
  const s = Object.values(t).reduce((a, b) => a + b, 0);
  return Math.abs(s) < 0.01;
}

// Flat score helper: every player shoots par on every hole
function flatScores(players, hc, offset) {
  const s = {};
  players.forEach((p, i) => {
    s[p.id] = {};
    for (let h = 1; h <= hc; h++) s[p.id][h] = (HOLE_PARS[h] || 4) + (offset ? offset[i] || 0 : 0);
  });
  return s;
}

// ═══════════════════════════════════════════════════════════════════════════
// 6. Skins nullsum
// ═══════════════════════════════════════════════════════════════════════════
section('skins — nullsum');

const skP = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];

// p1 wins hole 1 (score 3), everyone else par 4, holes 2-18 all par
{
  const sc = {}; skP.forEach(p => { sc[p.id] = {}; for (let h = 1; h <= 18; h++) sc[p.id][h] = 4; });
  sc['a'][1] = 3;
  const { moneyT } = makeCtx({ players: skP, scores: sc, gid: 'skins', uval: 10 });
  const t = moneyT();
  ok('skins 1win nullsum', isNullsum(t));
  eq('skins p1 wins hole 1 → +20', t['a'], 20);  // 1 skin × 10 × 2 others
  eq('skins p2 → -10', t['b'], -10);
  eq('skins p3 → -10', t['c'], -10);
}

// All holes tied → all zero
{
  const sc = flatScores(skP, 18);
  const { moneyT } = makeCtx({ players: skP, scores: sc, gid: 'skins', uval: 10 });
  const t = moneyT();
  ok('skins all-tied nullsum', isNullsum(t));
  ok('skins all-tied all-zero', Object.values(t).every(v => Math.abs(v) < 0.01));
}

// Carryover: tie H1, p1 wins H2 → 2 skins
{
  const sc = {}; skP.forEach(p => { sc[p.id] = {}; for (let h = 1; h <= 18; h++) sc[p.id][h] = 4; });
  sc['b'][1] = 3; sc['c'][1] = 3; // tie H1
  sc['a'][2] = 3;                   // p1 wins H2 with carryover
  const { moneyT } = makeCtx({ players: skP, scores: sc, gid: 'skins', uval: 10 });
  const t = moneyT();
  ok('skins carryover nullsum', isNullsum(t));
  eq('skins carryover p1 wins 2 skins → +40', t['a'], 40);
}

// 4-player: p1 wins all 18 holes
{
  const p4 = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0},{id:'d',hcp:0}];
  const sc = {}; p4.forEach(p => { sc[p.id] = {}; for (let h = 1; h <= 18; h++) sc[p.id][h] = 4; });
  for (let h = 1; h <= 18; h++) sc['a'][h] = 3;
  const { moneyT } = makeCtx({ players: p4, scores: sc, gid: 'skins', uval: 10 });
  const t = moneyT();
  ok('skins 4p nullsum', isNullsum(t));
  eq('skins 4p p1 wins all → +540', t['a'], 540); // 18 skins × 10 × 3
}

// ═══════════════════════════════════════════════════════════════════════════
// 7. Nassau nullsum
// ═══════════════════════════════════════════════════════════════════════════
section('nassau — nullsum');

const naP = [{id:'a',hcp:0},{id:'b',hcp:0}];

// p1 wins all holes → wins front/back/total = 3 bets
{
  const sc = {};
  naP.forEach(p => { sc[p.id] = {}; for (let h = 1; h <= 18; h++) sc[p.id][h] = 4; });
  for (let h = 1; h <= 18; h++) sc['a'][h] = 3;
  const { moneyT } = makeCtx({ players: naP, scores: sc, gid: 'nassau', uval: 10 });
  const t = moneyT();
  ok('nassau 2p nullsum', isNullsum(t));
  eq('nassau p1 wins all → +30', t['a'], 30); // 3 periods × 10 × 1 opponent
  eq('nassau p2 all-loss → -30', t['b'], -30);
}

// 3-player: p1 wins all
{
  const p3 = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];
  const sc = {}; p3.forEach(p => { sc[p.id] = {}; for (let h = 1; h <= 18; h++) sc[p.id][h] = 4; });
  for (let h = 1; h <= 18; h++) sc['a'][h] = 3;
  const { moneyT } = makeCtx({ players: p3, scores: sc, gid: 'nassau', uval: 10 });
  const t = moneyT();
  ok('nassau 3p nullsum', isNullsum(t));
  eq('nassau 3p winner +60', t['a'], 60); // 3 periods × 10 × 2
}

// All tied → all zero
{
  const sc = flatScores(naP, 18);
  const { moneyT } = makeCtx({ players: naP, scores: sc, gid: 'nassau', uval: 10 });
  const t = moneyT();
  ok('nassau all-tied nullsum', isNullsum(t));
  ok('nassau all-tied all-zero', Object.values(t).every(v => Math.abs(v) < 0.01));
}

// ═══════════════════════════════════════════════════════════════════════════
// 8. High-Low nullsum
// ═══════════════════════════════════════════════════════════════════════════
section('high_low — nullsum');

// 4 players: p1 low, p4 high on every hole
{
  const p4 = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0},{id:'d',hcp:0}];
  const sc = {};
  p4.forEach((p, i) => { sc[p.id] = {}; for (let h = 1; h <= 18; h++) sc[p.id][h] = 3 + i; });
  const { moneyT } = makeCtx({ players: p4, scores: sc, gid: 'high_low', uval: 10 });
  const t = moneyT();
  ok('high_low nullsum', isNullsum(t));
  eq('high_low winner +180', t['a'], 180);  // 18 holes × 10
  eq('high_low loser -180', t['d'], -180);
  eq('high_low mid 0', t['b'], 0);
}

// All tied
{
  const p4 = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0},{id:'d',hcp:0}];
  const sc = flatScores(p4, 18);
  const { moneyT } = makeCtx({ players: p4, scores: sc, gid: 'high_low', uval: 10 });
  const t = moneyT();
  ok('high_low all-tied nullsum', isNullsum(t));
  ok('high_low all-tied all-zero', Object.values(t).every(v => Math.abs(v) < 0.01));
}

// ═══════════════════════════════════════════════════════════════════════════
// 9. Nines nullsum — 3 players
// ═══════════════════════════════════════════════════════════════════════════
section('nines — nullsum (3p)');

const niP = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];

// All different: p1 low, p2 mid, p3 high every hole
// Per-hole points: a=5, b=3, c=1; total=9×18=162; avg=54
// a-score = 90-54=36 pts above avg → t[a] = 36*bet
{
  const sc = {}; niP.forEach((p,i) => { sc[p.id]={}; for(let h=1;h<=18;h++) sc[p.id][h]=3+i; });
  const { moneyT } = makeCtx({ players: niP, scores: sc, gid: 'nines', uval: 10 });
  const t = moneyT();
  ok('nines 3p all-diff nullsum', isNullsum(t));
  eq('nines p1 all-low +360', t['a'], 360);   // (90-54)*10
  eq('nines p2 mid 0', t['b'], 0);             // (54-54)*10
  eq('nines p3 all-high -360', t['c'], -360);  // (18-54)*10
}

// All tied: each gets 3 pts per hole; total=54; avg=18 → diff=0 → all zero
{
  const sc = flatScores(niP, 18);
  const { moneyT } = makeCtx({ players: niP, scores: sc, gid: 'nines', uval: 10 });
  const t = moneyT();
  ok('nines 3p all-tied nullsum', isNullsum(t));
  ok('nines 3p all-tied all-zero', Object.values(t).every(v => Math.abs(v) < 0.01));
}

// Mixed: p1+p2 tie low (4+4 pts), p3 high (1 pt) per hole
// a: 4×18=72, b: 4×18=72, c: 1×18=18; total=162; avg=54
{
  const sc = {}; niP.forEach(p => { sc[p.id]={}; for(let h=1;h<=18;h++) sc[p.id][h]=4; });
  niP.slice(0,2).forEach(p => { for(let h=1;h<=18;h++) sc[p.id][h]=3; });
  const { moneyT } = makeCtx({ players: niP, scores: sc, gid: 'nines', uval: 10 });
  const t = moneyT();
  ok('nines 3p p1p2-tied nullsum', isNullsum(t));
  eq('nines p1 low-tied +180', t['a'], 180);  // (72-54)*10
  eq('nines p2 same +180', t['b'], 180);
  eq('nines p3 high -360', t['c'], -360);
}

// 4-player: all diff
{
  const p4 = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0},{id:'d',hcp:0}];
  const sc = {}; p4.forEach((p,i) => { sc[p.id]={}; for(let h=1;h<=18;h++) sc[p.id][h]=3+i; });
  const { moneyT } = makeCtx({ players: p4, scores: sc, gid: 'nines', uval: 10 });
  const t = moneyT();
  ok('nines 4p all-diff nullsum', isNullsum(t));
  // pts per hole: 4,3,2,0 → sums: 72,54,36,0; total=162; avg=40.5
  eq('nines 4p p1 +315', t['a'], 315);   // (72-40.5)*10
  eq('nines 4p p2 +135', t['b'], 135);   // (54-40.5)*10
  eq('nines 4p p3 -45', t['c'], -45);    // (36-40.5)*10
  eq('nines 4p p4 -405', t['d'], -405);  // (0-40.5)*10
}

// ═══════════════════════════════════════════════════════════════════════════
// 10. Banker nullsum
// ═══════════════════════════════════════════════════════════════════════════
section('banker — nullsum');

// p1 is banker (idx=0), wins every hole
{
  const bP = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];
  const sc = {}; bP.forEach((p,i) => { sc[p.id]={}; for(let h=1;h<=18;h++) sc[p.id][h]=i===0?3:4; });
  const { moneyT } = makeCtx({ players: bP, scores: sc, gid: 'banker', uval: 10 });
  const t = moneyT();
  ok('banker win nullsum', isNullsum(t));
  eq('banker win +360', t['a'], 360);    // 18 holes × 2 opponents × 10
  eq('banker loser1 -180', t['b'], -180);
  eq('banker loser2 -180', t['c'], -180);
}

// p1 banker loses every hole
{
  const bP = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];
  const sc = {}; bP.forEach((p,i) => { sc[p.id]={}; for(let h=1;h<=18;h++) sc[p.id][h]=i===0?5:4; });
  const { moneyT } = makeCtx({ players: bP, scores: sc, gid: 'banker', uval: 10 });
  const t = moneyT();
  ok('banker lose nullsum', isNullsum(t));
  eq('banker lose -360', t['a'], -360);
}

// ═══════════════════════════════════════════════════════════════════════════
// 11. Bingo nullsum
// ═══════════════════════════════════════════════════════════════════════════
section('bingo — nullsum');

// Equal claims: each player gets 1 bingo, 1 bango, 1 bongo (6 pts each, avg=6)
{
  const bgP = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];
  const claims = {
    1: { bingo:'a', bango:'b', bongo:'c' },
    2: { bingo:'b', bango:'c', bongo:'a' },
    3: { bingo:'c', bango:'a', bongo:'b' },
  };
  const { moneyT } = makeCtx({ players: bgP, scores: flatScores(bgP, 18), gid: 'bingo', uval: 10, bingoClaims: claims });
  const t = moneyT();
  ok('bingo equal nullsum', isNullsum(t));
  ok('bingo equal all-zero', Object.values(t).every(v => Math.abs(v) < 0.01));
}

// p1 wins all 18 bingo, bango, bongo (54 pts), others 0 each
// avg = 54/3 = 18; p1 = (54-18)*10=360, others = (0-18)*10=-180
{
  const bgP = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];
  const claims = {};
  for (let h = 1; h <= 18; h++) claims[h] = { bingo:'a', bango:'a', bongo:'a' };
  const { moneyT } = makeCtx({ players: bgP, scores: flatScores(bgP, 18), gid: 'bingo', uval: 10, bingoClaims: claims });
  const t = moneyT();
  ok('bingo p1-all nullsum', isNullsum(t));
  eq('bingo p1-all +360', t['a'], 360);
  eq('bingo p1-all others -180', t['b'], -180);
}

// ═══════════════════════════════════════════════════════════════════════════
// 12. Wolf nullsum — 4 players
// ═══════════════════════════════════════════════════════════════════════════
section('wolf — nullsum');

// Wolf (p1 on H1) goes alone and wins
{
  const wP = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0},{id:'d',hcp:0}];
  const sc = {}; wP.forEach(p => { sc[p.id]={}; sc[p.id][1]=4; });
  sc['a'][1]=3; // wolf wins
  // Only 1 hole scored; wolf goes lone on H1
  const { moneyT } = makeCtx({
    players: wP, scores: sc, gid: 'wolf', uval: 10, hc: 1,
    wolfHoles: { 1: { lone: true } }
  });
  const t = moneyT();
  ok('wolf lone-win nullsum', isNullsum(t));
  eq('wolf lone-win +90', t['a'], 90); // 3 opponents × 10 × 3 mult
  eq('wolf lone-win opp -30', t['b'], -30);
}

// Wolf with partner: wolf+p2 beat p3,p4 on H1
{
  const wP = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0},{id:'d',hcp:0}];
  const sc = {}; wP.forEach(p => { sc[p.id]={}; sc[p.id][1]=4; });
  sc['a'][1]=3; sc['b'][1]=3; // wolf+partner win
  const { moneyT } = makeCtx({
    players: wP, scores: sc, gid: 'wolf', uval: 10, hc: 1,
    wolfHoles: { 1: { par: 'b' } }
  });
  const t = moneyT();
  ok('wolf partner-win nullsum', isNullsum(t));
  eq('wolf winner +10', t['a'], 10);
  eq('wolf partner +10', t['b'], 10);
}

// ═══════════════════════════════════════════════════════════════════════════
// 13. moneyT with sidespill (hd)
// ═══════════════════════════════════════════════════════════════════════════
section('moneyT — sidespill (hd)');

{
  const p3 = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];
  const sc = flatScores(p3, 18);
  // p1 earns +20 sidespill; p2 and p3 each pay -10
  const hd = { 'bet1': { pid: 'a', value: 20 } };
  const { moneyT } = makeCtx({ players: p3, scores: sc, gid: 'skins', uval: 0, money: false, hd });
  const t = moneyT();
  ok('sidespill nullsum', isNullsum(t));
  eq('sidespill p1 +20', t['a'], 20);
  eq('sidespill p2 -10', t['b'], -10);
  eq('sidespill p3 -10', t['c'], -10);
}

// ═══════════════════════════════════════════════════════════════════════════
// 14. moneyT with snake
// ═══════════════════════════════════════════════════════════════════════════
section('moneyT — snake');

{
  const p3 = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];
  const sc = flatScores(p3, 18);
  // p1 holds snake (uval=10 → penalty = 2×10 = 20; 10 to each other)
  const { moneyT } = makeCtx({
    players: p3, scores: sc, gid: 'skins', uval: 10, money: false,
    snake: true, sh: 'a'
  });
  const t = moneyT();
  ok('snake nullsum', isNullsum(t));
  eq('snake holder -20', t['a'], -20);
  eq('snake others +10', t['b'], 10);
  eq('snake others +10', t['c'], 10);
}

// ═══════════════════════════════════════════════════════════════════════════
// 15. Rounding: nullsum preserved across awkward uval values
// ═══════════════════════════════════════════════════════════════════════════
section('moneyT — rounding nullsum');

for (const uval of [1, 3, 7, 13, 50, 100, 333]) {
  const p3 = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];
  const sc = {}; p3.forEach((p,i) => { sc[p.id]={}; for(let h=1;h<=18;h++) sc[p.id][h]=3+i; });
  const { moneyT } = makeCtx({ players: p3, scores: sc, gid: 'nines', uval });
  const t = moneyT();
  ok(`nines rounding uval=${uval}`, isNullsum(t));
}

// With snake + sidespill combined
{
  const p3 = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];
  const sc = {}; p3.forEach((p,i) => { sc[p.id]={}; for(let h=1;h<=18;h++) sc[p.id][h]=3+i; });
  const hd = { x: { pid: 'b', value: 30 } };
  const { moneyT } = makeCtx({ players: p3, scores: sc, gid: 'nines', uval: 7, snake: true, sh: 'c', hd });
  const t = moneyT();
  ok('nines+snake+sidespill rounding', isNullsum(t));
}

// ═══════════════════════════════════════════════════════════════════════════
// 16. netFor + holeStrokes
// ═══════════════════════════════════════════════════════════════════════════
section('netFor + holeStrokes');

// hcp=0: no strokes on any hole
{
  const p = [{id:'a',hcp:0}];
  const sc = { a: {} }; for(let h=1;h<=18;h++) sc['a'][h]=5;
  const { netFor } = makeCtx({ players: p, scores: sc, gid: 'skins', hc:18 });
  for (let h = 1; h <= 18; h++) eq(`netFor hcp=0 hole${h}`, netFor('a',h), 5);
}

// hcp=18: 1 stroke per hole (identity hi)
{
  const p = [{id:'a',hcp:18}];
  const sc = { a: {} }; for(let h=1;h<=18;h++) sc['a'][h]=5;
  const { netFor } = makeCtx({ players: p, scores: sc, gid: 'skins', hc:18 });
  for (let h = 1; h <= 18; h++) eq(`netFor hcp=18 hole${h}`, netFor('a',h), 4);
}

// hcp=27: floor(27/18)=1, 27%18=9 → holes ranked 0-8 (first 9 by hi) get 2 strokes, rest get 1
{
  const p = [{id:'a',hcp:27}];
  const sc = { a: {} }; for(let h=1;h<=18;h++) sc['a'][h]=5;
  // Default identity hi: hiRank[h]=h-1, so holes 1-9 get rank 0-8, holes 10-18 get rank 9-17
  // idx<9 → 2 strokes (holes 1-9); idx>=9 → 1 stroke (holes 10-18)
  const { netFor } = makeCtx({ players: p, scores: sc, gid: 'skins', hc:18 });
  for (let h = 1; h <= 9; h++) eq(`netFor hcp=27 hole${h} (-2 strokes)`, netFor('a',h), 3);
  for (let h = 10; h <= 18; h++) eq(`netFor hcp=27 hole${h} (-1 stroke)`, netFor('a',h), 4);
}

// scratch mode: always 0 strokes
{
  const p = [{id:'a',hcp:18}];
  const sc = { a: {} }; for(let h=1;h<=18;h++) sc['a'][h]=5;
  const { netFor } = makeCtx({ players: p, scores: sc, gid: 'skins', hc:18, hmode:'scratch' });
  for (let h = 1; h <= 18; h++) eq(`netFor scratch hole${h}`, netFor('a',h), 5);
}

// null score → null netFor
{
  const p = [{id:'a',hcp:0}];
  const sc = { a: {} }; // no scores
  const { netFor } = makeCtx({ players: p, scores: sc, gid: 'skins', hc:18 });
  ok('netFor null score → null', netFor('a',1) == null);
}

// ═══════════════════════════════════════════════════════════════════════════
// 17. Screen state machine
// ═══════════════════════════════════════════════════════════════════════════
section('screen state machine');

ok('loading screen rendered', scrBranches.has('loading'));
ok('home screen rendered', scrBranches.has('home'));
ok('setup screen rendered', scrBranches.has('setup'));
ok('game screen rendered', scrBranches.has('game'));
ok('summary screen rendered', scrBranches.has('summary'));

// Every setSc("x") target must have a scr==="x" branch
for (const target of setScTargets) {
  ok(`setSc("${target}") has scr==="x" branch`, scrBranches.has(target));
}

// Log screens with no literal setSc entry (may be reached via computed navigation)
const computedNav = [];
for (const branch of scrBranches) {
  if (branch === 'loading') continue; // initial state
  if (!setScTargets.has(branch)) computedNav.push(branch);
}
if (computedNav.length) console.log(`  info: screens reached via computed setSc: ${computedNav.join(', ')}`);
// The above is informational only — not a test failure

// ═══════════════════════════════════════════════════════════════════════════
// 18. BUILTIN_COURSES validation
// ═══════════════════════════════════════════════════════════════════════════
section('BUILTIN_COURSES integrity');

ok('courses non-empty', BUILTIN_COURSES.length > 0);

const ids = BUILTIN_COURSES.map(c => c.id);
const uniqueIds = new Set(ids);
ok('all IDs unique', uniqueIds.size === ids.length);

const names = BUILTIN_COURSES.map(c => c.name);
const uniqueNames = new Set(names);
ok('all names unique', uniqueNames.size === names.length);

for (const c of BUILTIN_COURSES) {
  const pfx = `course ${c.id}`;
  ok(`${pfx} id starts with no_`, c.id.startsWith('no_'));
  ok(`${pfx} name non-empty`, typeof c.name === 'string' && c.name.length > 0);
  ok(`${pfx} hc is 9 or 18`, c.hc === 9 || c.hc === 18);
  ok(`${pfx} src defined`, typeof c.src === 'string');

  // CR and slope: allowed to be null for some courses
  if (c.cr != null)    ok(`${pfx} CR in [55,80]`, c.cr >= 55 && c.cr <= 80);
  if (c.slope != null) ok(`${pfx} slope in [55,155]`, c.slope >= 55 && c.slope <= 155);

  // hp: all par values should be 3,4, or 5
  ok(`${pfx} hp defined`, c.hp && typeof c.hp === 'object');
  for (let h = 1; h <= c.hc; h++) {
    const par = c.hp[String(h)];
    ok(`${pfx} hp[${h}] is 3/4/5`, par === 3 || par === 4 || par === 5);
  }

  // hi: must be a valid permutation of 1..18 (for 18-hole) or contain values in 1..18 (for 9-hole)
  ok(`${pfx} hi defined`, c.hi && typeof c.hi === 'object');
  const hiVals = [];
  for (let h = 1; h <= c.hc; h++) {
    const v = c.hi[String(h)];
    ok(`${pfx} hi[${h}] is number`, typeof v === 'number');
    hiVals.push(v);
  }
  const hiSet = new Set(hiVals);
  ok(`${pfx} hi values unique`, hiSet.size === hiVals.length);
  ok(`${pfx} hi values in 1..18`, hiVals.every(v => v >= 1 && v <= 18));

  // Par totals: realistic range
  const parTotal = Object.values(c.hp).reduce((a, b) => a + b, 0);
  if (c.hc === 18) ok(`${pfx} par total 60-76`, parTotal >= 60 && parTotal <= 76);
  if (c.hc === 9)  ok(`${pfx} par total 27-40`, parTotal >= 27 && parTotal <= 40);
}

// ═══════════════════════════════════════════════════════════════════════════
// 19. Additional game mode nullsums
// ═══════════════════════════════════════════════════════════════════════════
section('additional game modes — nullsum');

// matchplay 2p: p1 wins
{
  const mp = [{id:'a',hcp:0},{id:'b',hcp:0}];
  const sc = {}; mp.forEach((p,i) => { sc[p.id]={}; for(let h=1;h<=18;h++) sc[p.id][h]=i===0?3:4; });
  const { moneyT } = makeCtx({ players: mp, scores: sc, gid: 'matchplay', uval: 10, hc: 18 });
  const t = moneyT();
  ok('matchplay nullsum', isNullsum(t));
  eq('matchplay winner +10', t['a'], 10);
  eq('matchplay loser -10', t['b'], -10);
}

// rabbit: p1 holds front 9 and back 9
{
  const rbP = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0}];
  const sc = {}; rbP.forEach(p => { sc[p.id]={}; for(let h=1;h<=18;h++) sc[p.id][h]=4; });
  for (let h = 1; h <= 18; h++) sc['a'][h] = 3; // p1 wins every hole
  const { moneyT } = makeCtx({ players: rbP, scores: sc, gid: 'rabbit', uval: 10, hc: 18 });
  const t = moneyT();
  ok('rabbit nullsum', isNullsum(t));
  // front 9: 1 pot×10×2 = 20 to a; back 9: 2 pot×10×2 = 40 to a; total = 60
  eq('rabbit winner +60', t['a'], 60);
  eq('rabbit others -30', t['b'], -30);
}

// bestball 2v2: team A wins every hole
{
  const bbPl = [{id:'a',hcp:0},{id:'b',hcp:0},{id:'c',hcp:0},{id:'d',hcp:0}];
  const sc = {}; bbPl.forEach((p,i) => { sc[p.id]={}; for(let h=1;h<=18;h++) sc[p.id][h]=i<2?3:4; });
  // A=p0+p1 (first 2), B=p2+p3 (last 2)
  const { moneyT } = makeCtx({ players: bbPl, scores: sc, gid: 'bestball', uval: 10, hc: 18 });
  const t = moneyT();
  ok('bestball nullsum', isNullsum(t));
  ok('bestball A wins > 0', t['a'] > 0 && t['b'] > 0);
  ok('bestball B loses < 0', t['c'] < 0 && t['d'] < 0);
}

// ─── Summary ───────────────────────────────────────────────────────────────
const total = pass + fail;
console.log(`\n${fail === 0 ? '✓' : '✗'} ${pass}/${total} tests passed${fail > 0 ? `, ${fail} FAILED` : ''}`);
process.exit(fail > 0 ? 1 : 0);
