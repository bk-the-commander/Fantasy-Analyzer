#!/usr/bin/env node
/*
 * Independent check of every season stat the site shows.
 * Recomputes records, points, all-play, median wins, the Week 5 standings and the
 * record book straight from data/league_*.json without using the stats engine,
 * then compares with what stats.js produces. Also lints every auto blurb.
 *
 *   node mffl/tests/verify.js
 */
const path = require('path');
const D = require(path.join(__dirname, '..', 'data', 'league_2026_wk13.json'));
const Stats = require(path.join(__dirname, '..', 'site', 'js', 'stats.js'));
const Blurbs = require(path.join(__dirname, '..', 'site', 'js', 'blurbs.js'));

let fails = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log('FAIL', msg); } };
const close = (a, b, eps = 0.005) => Math.abs(a - b) < eps;

const S = Stats.build(D);
const ids = D.teams.map((t) => t.id);
const weeks = [...new Set(D.matchups.map((m) => m.week))].sort((a, b) => a - b);

// 1. Records and points from raw matchups.
const own = Object.fromEntries(ids.map((id) => [id, { w: 0, l: 0, pf: 0, pa: 0, apW: 0, apL: 0, med: 0, gp: 0 }]));
for (const w of weeks) {
  const games = D.matchups.filter((m) => m.week === w);
  ok(games.length === ids.length / 2, `week ${w} has ${games.length} games`);
  const scores = [];
  for (const m of games) {
    scores.push([m.a, m.aPts], [m.b, m.bPts]);
    const aWin = m.aPts > m.bPts;
    own[m.a].w += aWin; own[m.a].l += !aWin; own[m.b].w += !aWin; own[m.b].l += aWin;
    own[m.a].pf += m.aPts; own[m.a].pa += m.bPts; own[m.b].pf += m.bPts; own[m.b].pa += m.aPts;
    own[m.a].gp++; own[m.b].gp++;
  }
  ok(new Set(scores.map((s) => s[0])).size === ids.length, `week ${w}: every team plays once`);
  const sorted = scores.map((s) => s[1]).sort((a, b) => a - b);
  const median = (sorted[5] + sorted[6]) / 2;
  ok(close(S.weekly[w].median, median), `week ${w} median ${S.weekly[w].median} vs ${median}`);
  for (const [id, pts] of scores) {
    const beat = scores.filter((s) => s[0] !== id && s[1] < pts).length;
    own[id].apW += beat; own[id].apL += scores.length - 1 - beat;
    if (pts > median) own[id].med++;
  }
}
for (const id of ids) {
  const t = S.byId[id], o = own[id], y = D.teams.find((x) => x.id === id);
  ok(t.w === o.w && t.l === o.l, `${id} record ${t.w}-${t.l} vs ${o.w}-${o.l}`);
  ok(y.w === o.w && y.l === o.l, `${id} Yahoo record ${y.w}-${y.l} vs matchups ${o.w}-${o.l}`);
  ok(close(t.pf, o.pf, 0.02), `${id} PF ${t.pf} vs ${o.pf}`);
  ok(close(y.pf, o.pf, 0.02), `${id} Yahoo PF ${y.pf} vs matchups ${o.pf.toFixed(2)}`);
  ok(close(t.pa, o.pa, 0.02), `${id} PA ${t.pa} vs ${o.pa}`);
  ok(t.apW === o.apW && t.apL === o.apL, `${id} all-play ${t.apW}-${t.apL} vs ${o.apW}-${o.apL}`);
  ok(t.medianW === o.med, `${id} weeks above median ${t.medianW} vs ${o.med}`);
  ok(close(t.expW, (o.apW / (o.apW + o.apL)) * o.gp, 0.01), `${id} expected wins`);
  ok(close(t.luck, o.w - t.expW, 0.01), `${id} luck`);
}

// 2. Standings: wins, then points for. Week 5 fixture from the commissioner.
const FIX5 = 'phippadelphia 4-1 703.06|cornbreads 3-2 717.84|saints 3-2 685.38|tribe 3-2 683.64|njigba 3-2 626.16|ryanc 3-2 537.60|metop 3-2 537.14|killerbs 3-2 498.40|fns 2-3 582.08|woodfellas 1-4 627.04|griddy 1-4 622.92|nohamstrings 1-4 525.30'.split('|');
const s5 = S.standingsAt(5);
FIX5.forEach((line, i) => {
  const [id, wl, pf] = line.split(' ');
  const r = s5[i];
  ok(r.id === id && `${r.w}-${r.l}` === wl && close(r.pf, +pf), `Week 5 #${i + 1}: expected ${line}, got ${r.id} ${r.w}-${r.l} ${r.pf.toFixed(2)}`);
});
const final = [...ids].sort((a, b) => own[b].w - own[a].w || own[b].pf - own[a].pf);
ok(final.join() === S.standings.map((t) => t.id).join(), 'current standings = wins then PF');

// 3. Record book.
const all = D.matchups.flatMap((m) => [
  { team: m.a, pts: m.aPts, opp: m.bPts, proj: m.aProj, win: m.aPts > m.bPts },
  { team: m.b, pts: m.bPts, opp: m.aPts, proj: m.bProj, win: m.bPts > m.aPts },
]);
const max = (f) => Math.max(...all.map(f)), min = (f) => Math.min(...all.map(f));
ok(close(S.records.high.pts, max((g) => g.pts)), 'record: highest score');
ok(close(S.records.low.pts, min((g) => g.pts)), 'record: lowest score');
ok(close(S.records.blowout.margin, max((g) => g.pts - g.opp)), 'record: biggest blowout');
ok(close(S.records.closest.margin, Math.min(...all.filter((g) => g.win).map((g) => g.pts - g.opp))), 'record: closest win');
ok(close(S.records.highLoss.pts, Math.max(...all.filter((g) => !g.win).map((g) => g.pts))), 'record: highest in a loss');
ok(close(S.records.lowWin.pts, Math.min(...all.filter((g) => g.win).map((g) => g.pts))), 'record: lowest in a win');
ok(close(S.records.bestVsProj.vsProj, max((g) => g.pts - g.proj)), 'record: furthest above projection');

// 4. Schedule: real pairings, every team once per week.
for (const w of [...new Set(D.schedule.map((g) => g.week))]) {
  const g = D.schedule.filter((x) => x.week === w).flatMap((x) => [x.a, x.b]);
  ok(g.length === 12 && new Set(g).size === 12 && g.every((id) => ids.includes(id)), `schedule week ${w} covers all 12 once`);
}

// 5. Playoff math: clinched teams must be in under every outcome, eliminated out under every outcome.
const P = S.playoffs({}, S.playoffTeams);
const free = P.games;
for (let mask = 0; mask < 1 << free.length; mask++) {
  const w = Object.fromEntries(ids.map((id) => [id, own[id].w]));
  free.forEach((g, i) => { w[(mask >> i) & 1 ? g.a : g.b]++; });
  for (const id of ids) {
    const better = ids.filter((o) => o !== id && w[o] > w[id]).length;
    const tiedOrBetter = ids.filter((o) => o !== id && w[o] >= w[id]).length;
    if (P.teams[id].status === 'clinched') ok(tiedOrBetter < S.playoffTeams, `${id} clinched but can miss (mask ${mask})`);
    if (P.teams[id].status === 'eliminated') ok(better >= S.playoffTeams, `${id} eliminated but can make it (mask ${mask})`);
  }
}
const oddsSum = ids.reduce((a, id) => a + P.teams[id].odds, 0);
ok(close(oddsSum, S.playoffTeams, 1e-6), `playoff odds sum to ${S.playoffTeams} (got ${oddsSum})`);

// 6. Power history is complete and ranks are a permutation each week.
for (const w of weeks) {
  const rows = S.powerHistory[w];
  ok(rows.length === 12 && rows.map((r) => r.rank).sort((a, b) => a - b).join() === '1,2,3,4,5,6,7,8,9,10,11,12', `power week ${w} ranks`);
  ok(rows.every((r) => Number.isFinite(r.score)), `power week ${w} scores finite`);
}

// 7. Blurbs: no NaN/undefined, chat format, team names only, roughly even length.
const knownNames = new Set(D.teams.map((t) => t.name));
for (const w of weeks) {
  const post = Blurbs.week(S, w);
  ok(!/NaN|undefined|null|\[object/.test(post.text), `week ${w} post has a bad value`);
  ok(post.teams.length === 12, `week ${w} has 12 blurbs`);
  post.teams.forEach((b, i) => {
    ok(new RegExp(`^#${i + 1} `).test(b.header), `week ${w} header format: ${b.header}`);
    ok(/^\d+-\d+ \| Standings: \d+(st|nd|rd|th)/.test(b.line2), `week ${w} line 2 format: ${b.line2}`);
    ok(b.key.startsWith(`🔑 Week ${w + 1} key: `), `week ${w} key format: ${b.key}`);
    ok(b.body.length >= 150 && b.body.length <= 460, `week ${w} ${b.id} blurb length ${b.body.length}`);
  });
  ok(!/\bowner\b|\bmanager\b/i.test(post.teams.map((b) => b.body).join(' ')), `week ${w} blurbs mention an owner or manager`);
}
ok(!JSON.stringify(D).match(/"owner"|"manager"|"nickname"/i), 'data file has owner fields');
ok(D.teams.every((t) => knownNames.has(t.name)), 'team names');

console.log(`${checks - fails}/${checks} checks passed`);
process.exit(fails ? 1 : 0);
