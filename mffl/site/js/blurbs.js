/* MFFL power-ranking blurbs, written for the group chat.
   Every number comes from the stats engine; the words around them are
   templates. Voice: a neutral NFL reporter with a mean streak. No past
   seasons, no waiver or trade talk, no favorites. */
(function (root) {
  'use strict';

  const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
  const f2 = (x) => (Math.round(x * 100) / 100).toFixed(2);
  const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  // Stable choice of wording per team and week, so text doesn't change on reload.
  const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const pickV = (arr, seed) => arr[hash(seed) % arr.length];
  // Two facts in one sentence (keeps every blurb at 3-4 sentences).
  const join2 = (x, y) => {
    const lower = /^(They|That’s|Their|Every|Only)\b/.test(y) ? y.charAt(0).toLowerCase() + y.slice(1) : y;
    return x.replace(/\.$/, '') + ', and ' + lower;
  };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] === undefined ? `{${k}}` : v[k]));

  /* The week's connecting theme. */
  function theme(S, w) {
    const W = S.weekly[w];
    const medAll = S.weeks.map((x) => S.weekly[x].median).sort((a, b) => a - b)[Math.floor(S.weeks.length / 2)];
    const rows = S.powerHistory[w];
    const bigMove = rows.reduce((a, b) => (Math.abs(b.move) > Math.abs(a.move) ? b : a));
    if (W.upsets >= 4)
      return { key: 'chaos', title: 'Projection carnage', line: `Yahoo’s projected favorites went ${W.games - W.upsets}-${W.upsets} in Week ${w}.`, sign: 'Projections are a suggestion. Set your lineups anyway.' };
    if (W.upsets === 0)
      return { key: 'chalk', title: 'Chalk week', line: `Every projected favorite won in Week ${w}. All ${W.games} of them.`, sign: 'The favorites held. Enjoy it while it lasts.' };
    if (W.median >= medAll + 10)
      return { key: 'shootout', title: 'Shootout', line: `Week ${w} was a shootout: the league median hit ${f2(W.median)}, ${f1(W.median - medAll)} above a normal week.`, sign: 'Bring points or bring excuses.' };
    if (W.median <= medAll - 10)
      return { key: 'rockfight', title: 'Rock fight', line: `Week ${w} was a rock fight: the league median was ${f2(W.median)}, ${f1(medAll - W.median)} below a normal week.`, sign: 'Ugly week. The next one can only be prettier.' };
    if (Math.abs(bigMove.move) >= 3)
      return { key: 'shakeup', title: 'Shake-up', line: `Week ${w} reshuffled the middle: ${S.byId[bigMove.id].name} moved ${Math.abs(bigMove.move)} spots ${bigMove.move > 0 ? 'up' : 'down'}.`, sign: 'Same board next week? Not a chance.' };
    return { key: 'grind', title: 'The grind', line: `Week ${w} was a grind: ${plural(W.upsets, 'upset')} and a ${f2(W.median)} median.`, sign: 'That’s the board. Argue in the chat.' };
  }

  /* Everything notable about one team after week w, scored by how much it stands out. */
  function facts(S, w, row, th) {
    const t = S.byId[row.id];
    const g = t.games.find((x) => x.week === w);
    const O = S.byId[g.opp];
    const W = S.weekly[w];
    const F = [];
    const add = (score, tone, text, tag) => F.push({ score, tone, text, tag });
    const vs = { pts: f2(g.pts), opp: O.name, oppPts: f2(g.oppPts), m: f2(Math.abs(g.margin)), proj: f2(g.proj), d: f2(Math.abs(g.vsProj)) };

    if (g.weekHigh) add(9, '+', fill(`{pts} was the top score in the league.`, vs), 'high');
    if (g.weekLow) add(9, '-', fill(`{pts} was the lowest score in the league.`, vs), 'low');
    if (!g.win && g.allPlayW >= 8)
      add(8, '+', `${vs.pts} would have beaten ${g.allPlayW} of 11 teams; they drew ${g.allPlayL === 1 ? 'the only one it wouldn’t' : `one of the ${g.allPlayL} it wouldn’t`}.`, 'robbed');
    if (g.win && g.allPlayW <= 3) add(8, '-', `Only ${g.allPlayW} of 11 teams scored less, and ${O.name} was one of them.`, 'stole');
    if (g.vsProj >= 25) add(7, '+', fill(`They beat Yahoo’s {proj} projection by {d}.`, vs), 'projup');
    if (g.vsProj <= -25) add(7, '-', fill(`They missed Yahoo’s {proj} projection by {d}.`, vs), 'projdown');
    const gs = t.games.filter((x) => x.week <= w);
    let len = 0;
    for (let i = gs.length - 1; i >= 0 && gs[i].win === g.win; i--) len++;
    if (len >= 3) add(6, g.win ? '+' : '-', g.win ? `That’s ${len} straight wins.` : `That’s ${len} straight losses.`, g.win ? 'streakW' : 'streakL');
    if (row.move >= 3) add(6, '+', `They climb ${plural(row.move, 'spot')} this week.`, 'up');
    if (row.move <= -3) add(6, '-', `They drop ${plural(-row.move, 'spot')} this week.`, 'down');
    if (row.label === 'underrated') add(6, '+', `The model has them ${plural(row.gap, 'spot')} better than their ${ord(row.standRank)}-place record.`, 'under');
    if (row.label === 'overrated') add(6, '-', `The model has them ${plural(-row.gap, 'spot')} worse than their ${ord(row.standRank)}-place record.`, 'over');
    const expW = row.ap * gs.length;
    const luck = row.w - expW;
    if (luck >= 1.5) add(5, '-', `They have ${f1(luck)} more wins than their scoring has earned.`, 'lucky');
    if (luck <= -1.5) add(5, '+', `Their scoring says ${f1(expW)} wins; they have ${row.w}.`, 'unlucky');
    if (w === S.rosterWeek && S.health[t.id]) {
      const iss = S.health[t.id].issues;
      const hard = iss.filter((i) => i.status !== 'Q' && i.status !== 'D');
      const fixable = hard.filter((i) => i.fix);
      const q = iss.filter((i) => i.status === 'Q');
      if (fixable.length) add(8, '-', `${fixable[0].name} (${fixable[0].status}) is in the lineup with ${fixable[0].fix.name} healthy on the bench.`, 'blunder');
      else if (hard.length) add(7, '-', `${hard[0].name} (${hard[0].status}) is starting with no healthy sub on the bench.`, 'hole');
      if (q.length >= 2) add(6, '-', `They head into Week ${w + 1} with ${q.length} questionable starters: ${q.map((i) => i.name).join(', ')}.`, 'qs');
      else if (q.length === 1 && !iss.some((i) => i !== q[0])) add(3, '-', `${q[0].name} is questionable for Week ${w + 1}.`, 'q1');
      if (!iss.length) add(3, '+', `Every starter is healthy for Week ${w + 1}.`, 'healthy');
    }
    if (w === S.lastWeek) {
      const st = S.byId[t.id];
      if (st.playoff === 'clinched') add(6, '+', 'Their playoff spot is locked.', 'clinched');
      else if (st.playoff === 'eliminated') add(6, '-', 'They are officially out of the playoff race.', 'out');
    }
    // Season context, always true: a fallback so quiet weeks still get full-length blurbs.
    const apRank = 1 + S.powerHistory[w].filter((r) => r.ap > row.ap).length;
    add(2, apRank <= 4 ? '+' : apRank >= 9 ? '-' : '+', `On the season their scoring ranks ${ord(apRank)} in all-play, winning ${Math.round(row.ap * 100)}% of every possible matchup.`, 'season');
    // Something to say about a quiet week, always true.
    add(1, g.pts >= W.median ? '+' : '-', `${vs.pts} ${g.pts >= W.median ? 'beat' : 'trailed'} the ${f2(W.median)} league median${g.allPlayW >= 6 ? `, good for ${g.allPlayW}-${g.allPlayL} in all-play` : ''}.`, 'median');
    F.sort((a, b) => b.score - a.score);
    return { t, g, O, F };
  }

  const QUIPS = {
    high: ['That is what a lineup is supposed to look like.', 'The rest of the league got the memo late.', 'Somebody frame that box score.'],
    low: ['That was not a lineup, that was a cry for help.', 'The league thanks them for the donation.', 'Burn the tape and move on.'],
    robbed: ['Fantasy football is not fair, and this team has the receipts.', 'Right score, wrong opponent, wrong week.', 'The schedule gods picked a target.'],
    stole: ['Wins count the same either way, and they know it.', 'Ugly, but the standings don’t do style points.', 'A heist, plain and simple.'],
    projup: ['Yahoo did not see this coming.', 'The projection department owes them an apology.'],
    projdown: ['Yahoo believed in them more than their lineup did.', 'The projection was a compliment they didn’t earn.'],
    streakW: ['Nobody wants this matchup right now.', 'Hot teams are dangerous, and this one is hot.'],
    streakL: ['The slide is becoming a lifestyle.', 'At some point a streak becomes an identity.'],
    up: ['The climb is real.', 'Momentum looks good on them.'],
    down: ['The fall was fast and earned.', 'Gravity checked in.'],
    under: ['Better than the record. Nobody should want them in January.', 'The standings haven’t caught up yet.'],
    over: ['The record is real. The team behind it is under review.', 'Enjoy the standings while they last.'],
    lucky: ['Fortune favors the bold, and also this team specifically.', 'Luck is a skill until it isn’t.'],
    unlucky: ['The schedule owes them an apology.', 'Bad luck has a favorite, and it’s them.'],
    blunder: ['That one is on the manager, not the injury report.'],
    hole: ['That slot is a zero waiting to happen.'],
    qs: ['The injury report is doing a lot of heavy lifting.', 'Sunday morning is going to be stressful.'],
    clinched: ['Already booking playoff reservations.', 'The regular season is now a dress rehearsal.'],
    out: ['Spoiler season starts now.', 'Nothing left to play for but pride.'],
    win: ['Business handled.', 'Clean, simple, effective.', 'No notes.'],
    loss: ['Back to the film room.', 'Not the week to brag about.', 'Forgettable, and they should forget it fast.'],
  };
  const THEME_QUIPS = {
    chaos: { upsetWin: 'Exactly the kind of chaos this week was built on.', upsetLoss: 'Another favorite fed to the carnage.' },
    shootout: { hot: 'Points were cheap this week, and they bought in bulk.', cold: 'A shootout, and they showed up with a water pistol.' },
    rockfight: { hot: 'In a week of rock fights, they brought a real lineup.', cold: 'Points were scarce, and they found even fewer.' },
  };

  function resultLine(S, f, seed) {
    const { t, g, O } = f;
    const v = { N: t.name, O: O.name, a: f2(g.pts), b: f2(g.oppPts), m: f2(Math.abs(g.margin)) };
    const m = Math.abs(g.margin);
    let opts;
    if (g.win) {
      if (g.upset) opts = ['{N} beat {O} {a}-{b} as Yahoo’s projected underdog.', '{N} upset {O} {a}-{b}, projections be damned.'];
      else if (m >= 40) opts = ['{N} flattened {O} {a}-{b}, a {m}-point beating.', '{N} ran {O} out of the building, {a}-{b}.'];
      else if (m < 5) opts = ['{N} escaped {O} {a}-{b}, a {m}-point sweat.', '{N} survived {O} by {m}, {a}-{b}.'];
      else opts = ['{N} beat {O} {a}-{b}.', '{N} took care of {O}, {a}-{b}.', '{N} handled {O} {a}-{b}.'];
    } else {
      if (g.upsetLoss) opts = ['{N} lost to {O} {a}-{b} despite Yahoo favoring them.', '{N} fell to {O} {a}-{b} as the projected favorite.'];
      else if (m >= 40) opts = ['{N} got buried by {O}, {a}-{b}.', '{N} got run over by {O}, {a}-{b}.'];
      else if (m < 5) opts = ['{N} lost a {m}-point heartbreaker to {O}, {a}-{b}.', '{N} came up {m} short against {O}, {a}-{b}.'];
      else opts = ['{N} lost to {O} {a}-{b}.', '{N} fell to {O}, {a}-{b}.'];
    }
    return fill(pickV(opts, seed + 'r'), v);
  }

  // A quip ties the blurb to the week's theme where it fits, and is never
  // repeated within one week's post.
  function quip(f, th, seed, used) {
    const g = f.g;
    const tq = THEME_QUIPS[th.key];
    const take = (q) => { used.add(q); return q; };
    if (tq) {
      let q = null;
      if (th.key === 'chaos') q = g.upset ? tq.upsetWin : g.upsetLoss ? tq.upsetLoss : null;
      else q = g.allPlayW >= 10 ? tq.hot : g.allPlayW <= 1 ? tq.cold : null;
      if (q && !used.has(q)) return take(q);
    }
    const lists = f.F.filter((x) => x.score >= 5 && QUIPS[x.tag]).map((x) => QUIPS[x.tag]).concat([QUIPS[g.win ? 'win' : 'loss']]);
    for (const list of lists) {
      const start = hash(seed + 'q') % list.length;
      for (let i = 0; i < list.length; i++) {
        const q = list[(start + i) % list.length];
        if (!used.has(q)) return take(q);
      }
    }
    return take(pickV(QUIPS[g.win ? 'win' : 'loss'], seed));
  }

  function nextLine(S, w, row, f, ranks) {
    const nx = row.next[0];
    if (!nx) return { text: 'The regular season is over; the playoffs decide the rest.', key: 'survive and advance' };
    const O = S.byId[nx.opp];
    const or = ranks[nx.opp];
    const diff = or - row.rank; // + = opponent ranked worse
    const flavor = diff <= -3 ? 'a real test' : diff >= 3 ? 'a game they should win' : 'a coin flip on paper';
    let stakes = '';
    let key;
    if (w === S.lastWeek) {
      const st = S.byId[row.id];
      if (st.playoff === 'alive' && st.clinchWins === 1) { stakes = '; a win clinches a playoff spot'; key = 'win and you’re in'; }
      else if (st.playoff === 'alive' && !st.destiny && st.odds > 0) key = 'win and get help';
      else if (st.playoff === 'alive' && st.odds === 0) key = 'win out and pray';
      else if (st.playoff === 'eliminated') key = 'play spoiler';
    }
    if (!key) {
      const qs = w === S.rosterWeek && S.health[row.id] ? S.health[row.id].issues.length : 0;
      const g = f.g;
      if (qs >= 2) key = 'get the questionables on the field';
      else if (!g.win && f.F.some((x) => x.tag === 'streakL')) key = 'stop the bleeding';
      else if (diff <= -3) key = `survive ${O.short}`;
      else if (diff >= 3) key = `don’t trip over ${O.short}`;
      else key = `beat ${O.short}`;
    }
    return { text: `Next up: ${O.name} (#${or})${stakes ? '' : `, ${flavor}`}${stakes}.`, key };
  }

  /* The full week: intro, 12 blurbs, sign-off, and the copy-ready text. */
  function week(S, w) {
    const rows = S.powerHistory[w];
    const th = theme(S, w);
    const ranks = Object.fromEntries(rows.map((r) => [r.id, r.rank]));
    const top = S.byId[rows[0].id];
    let topRun = 0;
    for (let x = w; x >= S.weeks[0] && S.powerHistory[x][0].id === rows[0].id; x--) topRun++;
    const intro = [
      `MFFL Power Rankings · Week ${w + 1} (through Week ${w})`,
      `${th.line} ${top.name} ${topRun > 1 ? `holds #1 for a ${ord(topRun)} straight week` : 'takes the #1 spot'}.${w === S.rosterWeek && S.byes.length ? ` Byes: ${S.byes.join(', ')}.` : ''}`,
    ];
    const foot = S.byId.njigba && S.byId.njigba.footnoteWeeks && S.byId.njigba.footnoteWeeks.includes(w) ? S.byId.njigba : null;
    const used = new Set();
    const teams = rows.map((row) => {
      const seed = row.id + ':' + w;
      const f = facts(S, w, row, th);
      const nx = nextLine(S, w, row, f, ranks);
      // Lead with the fact that stands out most; add a second one when the
      // blurb would otherwise run short, so every team gets about the same room.
      const result = resultLine(S, f, seed);
      const pool = f.F.filter((x) => !(x.tag === 'projup' && f.g.upset) && !(x.tag === 'projdown' && f.g.upsetLoss));
      const lead = pool[0];
      const q = quip(f, th, seed, used);
      const sentences = [result, lead.text, q, nx.text];
      const len = sentences.join(' ').length;
      const second = pool.slice(1).find((x) => x.score >= 3 && x.tag !== 'median') || (len < 150 ? pool[1] : null);
      if (len < 175 && second) sentences[1] = join2(lead.text, second.text);
      const gap = row.gap;
      const arrows = gap > 0 ? '🔼'.repeat(gap) : gap < 0 ? '🔽'.repeat(-gap) : '➖';
      const t = f.t;
      const dagger = t.footnoteWeeks && t.footnoteWeeks.includes(w) ? '†' : '';
      return {
        id: row.id,
        header: `#${row.rank} ${t.name}${dagger}`,
        line2: `${row.w}-${row.l} | Standings: ${ord(row.standRank)} ${arrows}`,
        body: sentences.map(cap).join(' '),
        key: `🔑 Week ${w + 1} key: ${nx.key}`,
        facts: f.F.map((x) => x.tag),
      };
    });
    const signoff = th.sign;
    const block = (b) => `${b.header}\n${b.line2}\n${b.body}\n${b.key}`;
    const text = [intro.join('\n'), ...teams.map(block), signoff + (foot ? `\n† ${foot.name}: ${foot.footnote}` : '')].join('\n\n');
    return { week: w, theme: th, intro, teams, signoff, text, block };
  }

  const api = { week, theme };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MFFLBlurbs = api;
})(typeof window !== 'undefined' ? window : globalThis);
