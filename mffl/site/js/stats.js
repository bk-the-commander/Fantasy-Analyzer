/* MFFL stats engine: turns raw weekly matchups into every number the site shows.
   Pure functions, no DOM, so it also runs under node (see mffl/tests/verify.js). */
(function (root) {
  'use strict';

  /* Power ranking model. Every knob lives here; the Power page prints this
     object in "How this works", so what the page says is what the code does. */
  const POWER = {
    // Share of the final score. A part with no data for a week (roster health
    // before Week 13, outlook after the last regular-season game) drops out and
    // the rest are rescaled to 100%.
    weights: { resume: 0.45, form: 0.3, roster: 0.15, outlook: 0.1 },
    resume: { allPlay: 0.6, record: 0.4 }, // inside "resume": season all-play vs win %
    formWeeks: 3, // "form" = all-play over the last N weeks
    outlookGames: 2, // "outlook" = how soft the next N opponents are
    roster: {
      // Penalty per starter by injury/bye status (1 = a likely zero).
      penalty: { O: 1, IR: 1, 'IR-R': 1, NA: 1, BYE: 1, D: 0.6, Q: 0.3 },
      // Kickers and defenses get no extra weight: half a normal slot.
      slotWeight: { K: 0.5, DEF: 0.5 },
      // A problem with a healthy, eligible sub on the bench is half as bad: it can be fixed.
      fixableShare: 0.5,
    },
    gapLabel: 3, // power rank this many spots from standings = "overrated" / "underrated"
  };

  const sum = (a) => a.reduce((s, x) => s + x, 0);
  const mean = (a) => (a.length ? sum(a) / a.length : 0);
  const sd = (a) => {
    const m = mean(a);
    return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
  };
  const median = (a) => {
    const s = [...a].sort((x, y) => x - y);
    const n = s.length;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  };
  const r2 = (x) => Math.round(x * 100) / 100;
  // Standard normal CDF (Abramowitz-Stegun 7.1.26), for win probabilities.
  const phi = (z) => {
    const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-(z * z) / 2);
    return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
  };

  // Standings order: wins, then points for. Verified against Yahoo's own
  // standings after Week 5 (seven 3-2 teams, ordered by PF, not head-to-head)
  // and after Week 12 (Cornbreads above RyanC despite losing to them).
  const standingsSort = (a, b) => b.w - a.w || b.pf - a.pf;

  // Which bench players can fill a lineup slot.
  const fits = (slot, pos) => (slot === 'FLEX' ? ['RB', 'WR', 'TE'].includes(pos) : slot === pos);

  /* Lineup health from a roster snapshot: 1 = every starter healthy. */
  function lineupHealth(r) {
    const cfg = POWER.roster;
    let total = 0;
    let pen = 0;
    const issues = [];
    const healthy = (p) => !p.status;
    r.starters.forEach((p) => {
      const w = cfg.slotWeight[p.slot] || 1;
      total += w;
      const base = p.status ? cfg.penalty[p.status] || 0 : 0;
      if (!base) return;
      // Only a healthy bench player who is eligible for this exact slot counts as a fix.
      const fix = r.bench.find((b) => healthy(b) && fits(p.slot, b.pos)) || null;
      const share = fix ? cfg.fixableShare : 1;
      pen += base * w * share;
      issues.push({ slot: p.slot, name: p.name, pos: p.pos, nfl: p.nfl, status: p.status, fix });
    });
    return { score: 1 - pen / total, issues };
  }

  function build(D) {
    const teams = D.teams.map((t) => ({ ...t }));
    const byId = Object.fromEntries(teams.map((t) => [t.id, t]));
    const weeks = [...new Set(D.matchups.map((m) => m.week))].sort((a, b) => a - b);
    const lastWeek = weeks[weeks.length - 1];
    const regularSeasonWeeks = (D.settings && D.settings.regularSeasonWeeks) || 14;
    const playoffTeams = (D.settings && D.settings.playoffs && D.settings.playoffs.teams) || 8;
    const schedule = (D.schedule || []).filter((g) => g.week > lastWeek && g.week <= regularSeasonWeeks);

    // Per-team game logs.
    const log = Object.fromEntries(teams.map((t) => [t.id, []]));
    D.matchups.forEach((m) => {
      log[m.a].push({ week: m.week, pts: m.aPts, proj: m.aProj, opp: m.b, oppPts: m.bPts, oppProj: m.bProj });
      log[m.b].push({ week: m.week, pts: m.bPts, proj: m.bProj, opp: m.a, oppPts: m.aPts, oppProj: m.aProj });
    });
    Object.values(log).forEach((g) => g.sort((a, b) => a.week - b.week));

    // League-wide weekly context.
    const weekly = {};
    weeks.forEach((w) => {
      const rows = teams.map((t) => ({ id: t.id, pts: log[t.id].find((g) => g.week === w).pts }));
      const pts = rows.map((r) => r.pts);
      const hi = rows.reduce((a, b) => (b.pts > a.pts ? b : a));
      const lo = rows.reduce((a, b) => (b.pts < a.pts ? b : a));
      const games = D.matchups.filter((m) => m.week === w);
      const upsets = games.filter((m) => m.aPts > m.bPts !== m.aProj > m.bProj).length;
      weekly[w] = { median: median(pts), mean: mean(pts), high: hi, low: lo, rows, upsets, games: games.length };
    });

    teams.forEach((t) => {
      const g = log[t.id];
      g.forEach((x) => {
        x.win = x.pts > x.oppPts;
        x.margin = r2(x.pts - x.oppPts);
        x.vsProj = r2(x.pts - x.proj);
        x.upset = x.win && x.proj < x.oppProj;
        x.upsetLoss = !x.win && x.proj > x.oppProj;
        const wk = weekly[x.week];
        x.beatMedian = x.pts > wk.median;
        x.weekHigh = wk.high.id === t.id;
        x.weekLow = wk.low.id === t.id;
        x.allPlayW = wk.rows.filter((r) => r.id !== t.id && r.pts < x.pts).length;
        x.allPlayL = wk.rows.filter((r) => r.id !== t.id && r.pts > x.pts).length;
      });
      const pts = g.map((x) => x.pts);
      t.games = g;
      t.gp = g.length;
      t.w = g.filter((x) => x.win).length;
      t.l = g.length - t.w;
      t.pf = r2(sum(pts));
      t.pa = r2(sum(g.map((x) => x.oppPts)));
      t.avg = mean(pts);
      t.sd = sd(pts);
      t.high = g.reduce((a, b) => (b.pts > a.pts ? b : a));
      t.low = g.reduce((a, b) => (b.pts < a.pts ? b : a));
      t.apW = sum(g.map((x) => x.allPlayW));
      t.apL = sum(g.map((x) => x.allPlayL));
      t.apPct = t.apW / (t.apW + t.apL);
      t.expW = t.apPct * t.gp;
      t.luck = t.w - t.expW;
      t.medianW = g.filter((x) => x.beatMedian).length;
      t.weekHighs = g.filter((x) => x.weekHigh).length;
      t.weekLows = g.filter((x) => x.weekLow).length;
      t.vsProjAvg = mean(g.map((x) => x.vsProj));
      t.beatProj = g.filter((x) => x.vsProj > 0).length;
      t.last3 = mean(pts.slice(-3));
      const s = streakAt(g, g.length);
      t.streak = s.text;
      t.streakWin = s.win;
      t.streakLen = s.len;
    });

    const standings = [...teams].sort(standingsSort);
    standings.forEach((t, i) => (t.rank = i + 1));
    const byPF = [...teams].sort((a, b) => b.pf - a.pf);
    byPF.forEach((t, i) => (t.pfRank = i + 1));
    const byAP = [...teams].sort((a, b) => b.apPct - a.apPct || b.pf - a.pf);
    byAP.forEach((t, i) => (t.apRank = i + 1));

    /* Who each team plays after a given week (played games, then the schedule). */
    function oppsAfter(id, week, n) {
      const out = [];
      for (let w = week + 1; w <= regularSeasonWeeks && out.length < n; w++) {
        const g = log[id].find((x) => x.week === w);
        if (g) out.push({ week: w, opp: g.opp });
        else {
          const s = schedule.find((x) => x.week === w && (x.a === id || x.b === id));
          if (s) out.push({ week: w, opp: s.a === id ? s.b : s.a });
        }
      }
      return out;
    }

    /* Standings as they stood after a given week. */
    function standingsAt(week) {
      const rows = teams.map((t) => {
        const g = t.games.filter((x) => x.week <= week);
        return { id: t.id, w: g.filter((x) => x.win).length, l: g.filter((x) => !x.win).length, pf: r2(sum(g.map((x) => x.pts))) };
      });
      rows.sort(standingsSort);
      rows.forEach((r, i) => (r.rank = i + 1));
      return rows;
    }

    // Roster snapshot: the rosters in the data are from before the next week's
    // games, so they inform the ranking made after the last played week.
    const rosterWeek = D.rosters ? (D.asOfWeek || lastWeek + 1) - 1 : null;
    const health = {};
    if (D.rosters) teams.forEach((t) => D.rosters[t.id] && (health[t.id] = lineupHealth(D.rosters[t.id])));

    /* Power rankings after a given week. */
    function powerAt(week) {
      const st = Object.fromEntries(standingsAt(week).map((r) => [r.id, r]));
      const apThrough = Object.fromEntries(
        teams.map((t) => {
          const g = t.games.filter((x) => x.week <= week);
          return [t.id, sum(g.map((x) => x.allPlayW)) / (g.length * (teams.length - 1))];
        })
      );
      const W = POWER.weights;
      const rows = teams.map((t) => {
        const g = t.games.filter((x) => x.week <= week);
        const recent = g.slice(-POWER.formWeeks);
        const ap = apThrough[t.id];
        const winPct = g.filter((x) => x.win).length / g.length;
        const comps = {
          resume: POWER.resume.allPlay * ap + POWER.resume.record * winPct,
          form: sum(recent.map((x) => x.allPlayW)) / (recent.length * (teams.length - 1)),
          roster: week === rosterWeek && health[t.id] ? health[t.id].score : null,
          outlook: null,
        };
        const next = oppsAfter(t.id, week, POWER.outlookGames);
        if (next.length) comps.outlook = 1 - mean(next.map((n) => apThrough[n.opp]));
        let num = 0;
        let den = 0;
        Object.keys(W).forEach((k) => {
          if (comps[k] === null) return;
          num += W[k] * comps[k];
          den += W[k];
        });
        return { id: t.id, score: (100 * num) / den, comps, ap, winPct, next, standRank: st[t.id].rank, w: st[t.id].w, l: st[t.id].l, pf: st[t.id].pf };
      });
      rows.sort((a, b) => b.score - a.score || a.standRank - b.standRank);
      rows.forEach((r, i) => {
        r.rank = i + 1;
        r.gap = r.standRank - r.rank; // + = better than their record says
        r.label = r.gap >= POWER.gapLabel ? 'underrated' : r.gap <= -POWER.gapLabel ? 'overrated' : null;
      });
      return rows;
    }
    const powerHistory = {};
    weeks.forEach((w) => {
      const rows = powerAt(w);
      const prev = powerHistory[w - 1];
      rows.forEach((r) => {
        r.prev = prev ? prev.find((p) => p.id === r.id).rank : null;
        r.move = r.prev === null ? 0 : r.prev - r.rank;
      });
      powerHistory[w] = rows;
    });
    const power = powerHistory[lastWeek];

    /* Playoff picture from the real remaining schedule. */
    const covered = new Set(schedule.map((g) => g.week));
    let schedOK = true;
    for (let w = lastWeek + 1; w <= regularSeasonWeeks; w++) if (!covered.has(w)) schedOK = false;
    function playoffs(picks, field) {
      return schedOK ? playoffCalc(teams, schedule, field || playoffTeams, picks || {}) : playoffBounds(teams, regularSeasonWeeks - lastWeek, field || playoffTeams);
    }
    const P = playoffs({}, playoffTeams);
    standings.forEach((t) => {
      Object.assign(t, { playoff: P.teams[t.id].status, odds: P.teams[t.id].odds, clinchWins: P.teams[t.id].clinchWins, destiny: P.teams[t.id].destiny });
      t.inLine = t.rank <= playoffTeams;
    });
    const cut = standings[playoffTeams - 1];
    standings.forEach((t) => {
      t.gamesBack = t.inLine ? 0 : cut.w - t.w;
    });

    // Season records.
    const allGames = [];
    teams.forEach((t) => t.games.forEach((g) => allGames.push({ team: t.id, ...g })));
    const wins = allGames.filter((g) => g.win);
    const losses = allGames.filter((g) => !g.win);
    const pick = (arr, f) => arr.reduce((a, b) => (f(b) > f(a) ? b : a));
    const records = {
      high: pick(allGames, (g) => g.pts),
      low: pick(allGames, (g) => -g.pts),
      blowout: pick(wins, (g) => g.margin),
      closest: pick(wins, (g) => -g.margin),
      highLoss: pick(losses, (g) => g.pts),
      lowWin: pick(wins, (g) => -g.pts),
      bestVsProj: pick(allGames, (g) => g.vsProj),
      worstVsProj: pick(allGames, (g) => -g.vsProj),
    };

    // What-if: a second weekly game against the league median.
    function medianStandings() {
      return teams
        .map((t) => ({ id: t.id, w: t.w + t.medianW, l: t.l + (t.gp - t.medianW), pf: t.pf, realRank: t.rank }))
        .sort(standingsSort)
        .map((r, i) => ({ ...r, rank: i + 1, move: r.realRank - (i + 1) }));
    }

    // NFL teams on bye in the roster-snapshot week (from players marked BYE).
    const byes = D.rosters
      ? [...new Set(Object.values(D.rosters).flatMap((r) => [...r.starters, ...r.bench]).filter((p) => p.status === 'BYE').map((p) => p.nfl))].sort()
      : [];

    return {
      raw: D,
      teams,
      byId,
      weeks,
      lastWeek,
      left: regularSeasonWeeks - lastWeek,
      playoffTeams,
      regularSeasonWeeks,
      schedule,
      weekly,
      standings,
      standingsAt,
      byPF,
      byAP,
      power,
      powerHistory,
      rosterWeek,
      health,
      byes,
      playoffs,
      records,
      medianStandings,
      history: (D.history || []).map((h) => ({ ...h })),
      leagueAvg: mean(allGames.map((g) => g.pts)),
      config: POWER,
    };
  }

  function streakAt(g, n) {
    if (!n) return { text: '', win: false, len: 0 };
    const lastWin = g[n - 1].win;
    let len = 0;
    for (let i = n - 1; i >= 0 && g[i].win === lastWin; i--) len++;
    return { text: (lastWin ? 'W' : 'L') + len, win: lastWin, len };
  }

  /* Exact playoff math over every way the remaining games can go.
     - clinched / eliminated: true in every outcome, with every tie in wins
       broken against (or for) the team, so a points-for swing can't undo it.
     - odds: each game weighted by the two teams' season scoring (normal
       approximation), ties broken by projected points for.
     picks: { "week:a:b": winnerId } fixes games for the scenario tool. */
  function playoffCalc(teams, games, field, picks) {
    const ids = teams.map((t) => t.id);
    const ix = Object.fromEntries(ids.map((id, i) => [id, i]));
    const n = ids.length;
    const key = (g) => `${g.week}:${g.a}:${g.b}`;
    const left = new Array(n).fill(0);
    games.forEach((g) => { left[ix[g.a]]++; left[ix[g.b]]++; });
    const gs = games.map((g) => {
      const A = teams[ix[g.a]], B = teams[ix[g.b]];
      const pA = phi((A.avg - B.avg) / Math.sqrt(A.sd ** 2 + B.sd ** 2 || 1));
      const pk = picks[key(g)];
      return { ...g, key: key(g), pA, pick: pk || null };
    });
    const free = gs.filter((g) => !g.pick);
    const projPF = teams.map((t, i) => t.pf + t.avg * left[i]);
    const baseW = teams.map((t) => t.w);
    const alwaysIn = new Array(n).fill(true);
    const alwaysOut = new Array(n).fill(true);
    const odds = new Array(n).fill(0);
    // allInWith[i][k]: in every outcome where team i wins >= k more games, it is in.
    const allInWith = ids.map((_, i) => new Array(left[i] + 1).fill(true));
    const seenWith = ids.map((_, i) => new Array(left[i] + 1).fill(false));
    let totalP = 0;
    const order = ids.map((_, i) => i);
    for (let mask = 0; mask < 1 << free.length; mask++) {
      const w = baseW.slice();
      const more = new Array(n).fill(0);
      let p = 1;
      gs.forEach((g) => {
        let aWins;
        if (g.pick) aWins = g.pick === g.a;
        else {
          const bit = (mask >> free.indexOf(g)) & 1;
          aWins = bit === 1;
          p *= aWins ? g.pA : 1 - g.pA;
        }
        const wi = aWins ? ix[g.a] : ix[g.b];
        w[wi]++;
        more[wi]++;
      });
      totalP += p;
      order.sort((a, b) => w[b] - w[a] || projPF[b] - projPF[a]);
      order.forEach((ti, pos) => { if (pos < field) odds[ti] += p; });
      for (let i = 0; i < n; i++) {
        let ge = 0;
        let gt = 0;
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          if (w[j] >= w[i]) ge++;
          if (w[j] > w[i]) gt++;
        }
        const worstIn = ge < field; // in even if every tie goes against them
        const bestIn = gt < field; // in if every tie goes their way
        if (!worstIn) alwaysIn[i] = false;
        if (bestIn) alwaysOut[i] = false;
        for (let k = 0; k <= more[i]; k++) {
          seenWith[i][k] = true;
          if (!worstIn) allInWith[i][k] = false;
        }
      }
    }
    const out = {};
    ids.forEach((id, i) => {
      let clinchWins = null;
      for (let k = 0; k <= left[i]; k++) if (seenWith[i][k] && allInWith[i][k]) { clinchWins = k; break; }
      out[id] = {
        status: alwaysIn[i] ? 'clinched' : alwaysOut[i] ? 'eliminated' : 'alive',
        odds: totalP ? odds[i] / totalP : 0,
        clinchWins, // fewest more wins that guarantee a spot (null = can't do it alone)
        destiny: seenWith[i][left[i]] && allInWith[i][left[i]], // win out = in
        left: left[i],
      };
    });
    return { exact: true, games: gs, teams: out, field };
  }

  /* Fallback when the remaining schedule is unknown: any team can win any game. */
  function playoffBounds(teams, left, field) {
    const out = {};
    teams.forEach((t) => {
      const others = teams.filter((o) => o.id !== t.id);
      const worstAhead = others.filter((o) => o.w + left >= t.w).length;
      const bestAhead = others.filter((o) => o.w > t.w + left).length;
      out[t.id] = { status: worstAhead < field ? 'clinched' : bestAhead >= field ? 'eliminated' : 'alive', odds: null, clinchWins: null, destiny: false, left };
    });
    return { exact: false, games: [], teams: out, field };
  }

  const api = { build, mean, median, sd, standingsSort, lineupHealth, playoffCalc, POWER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MFFLStats = api;
})(typeof window !== 'undefined' ? window : globalThis);
