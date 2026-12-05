/* MFFL stats engine: turns raw weekly matchups into every number the site shows.
   Pure functions, no DOM, so it also runs under node for the checks in mffl/tests. */
(function (root) {
  'use strict';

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

  // Standings order: wins, then points for (this is how Yahoo ranks MFFL).
  const standingsSort = (a, b) => b.w - a.w || b.pf - a.pf;

  function build(D) {
    const teams = D.teams.map((t) => ({ ...t }));
    const byId = Object.fromEntries(teams.map((t) => [t.id, t]));
    const weeks = [...new Set(D.matchups.map((m) => m.week))].sort((a, b) => a - b);
    const lastWeek = weeks[weeks.length - 1];
    const regularSeasonWeeks = (D.settings && D.settings.regularSeasonWeeks) || 14;
    const playoffTeams = (D.settings && D.settings.playoffs && D.settings.playoffs.teams) || 8;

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
      weekly[w] = { median: median(pts), mean: mean(pts), high: hi, low: lo, rows };
    });

    teams.forEach((t) => {
      const g = log[t.id];
      g.forEach((x) => {
        x.win = x.pts > x.oppPts;
        x.margin = r2(x.pts - x.oppPts);
        x.vsProj = r2(x.pts - x.proj);
        x.upset = x.win && x.proj < x.oppProj;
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
      // Current streak.
      let n = 0;
      const lastWin = g[g.length - 1].win;
      for (let i = g.length - 1; i >= 0 && g[i].win === lastWin; i--) n++;
      t.streak = (lastWin ? 'W' : 'L') + n;
      t.streakWin = lastWin;
      t.streakLen = n;
    });

    const standings = [...teams].sort(standingsSort);
    standings.forEach((t, i) => (t.rank = i + 1));
    const byPF = [...teams].sort((a, b) => b.pf - a.pf);
    byPF.forEach((t, i) => (t.pfRank = i + 1));
    const byAP = [...teams].sort((a, b) => b.apPct - a.apPct || b.pf - a.pf);
    byAP.forEach((t, i) => (t.apRank = i + 1));

    // Power rankings: 50% all-play, 30% recent all-play (last 3), 20% record.
    function powerAt(week) {
      const rows = teams.map((t) => {
        const g = t.games.filter((x) => x.week <= week);
        const r = g.slice(-3);
        const ap = sum(g.map((x) => x.allPlayW)) / (g.length * 11);
        const rap = sum(r.map((x) => x.allPlayW)) / (r.length * 11);
        const win = g.filter((x) => x.win).length / g.length;
        return { id: t.id, score: 100 * (0.5 * ap + 0.3 * rap + 0.2 * win), ap, rap, win };
      });
      rows.sort((a, b) => b.score - a.score);
      rows.forEach((r, i) => (r.rank = i + 1));
      return rows;
    }
    const powerHistory = {};
    weeks.forEach((w) => (powerHistory[w] = powerAt(w)));
    const power = powerHistory[lastWeek].map((r) => {
      const prev = lastWeek > weeks[0] ? powerHistory[lastWeek - 1].find((p) => p.id === r.id).rank : r.rank;
      return { ...r, prev, move: prev - r.rank };
    });

    // Playoff picture. With the schedule for the remaining weeks unknown, every
    // team is allowed any result; that only widens the possibilities, so a
    // "clinched" or "eliminated" call made under it is always true.
    const left = regularSeasonWeeks - lastWeek;
    function playoffStatus(t, field) {
      const others = teams.filter((o) => o.id !== t.id);
      const worstAhead = others.filter((o) => o.w + left >= t.w).length; // ties broken against t
      const bestAhead = others.filter((o) => o.w > t.w + left).length; // ties broken for t
      if (worstAhead < field) return 'clinched';
      if (bestAhead >= field) return 'eliminated';
      return 'alive';
    }
    standings.forEach((t) => {
      t.playoff = playoffStatus(t, playoffTeams);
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

    const history = (D.history || []).map((h) => ({ ...h }));

    return {
      raw: D,
      teams,
      byId,
      weeks,
      lastWeek,
      left,
      playoffTeams,
      regularSeasonWeeks,
      weekly,
      standings,
      byPF,
      byAP,
      power,
      powerHistory,
      records,
      medianStandings,
      history,
      leagueAvg: mean(allGames.map((g) => g.pts)),
    };
  }

  const api = { build, mean, median, sd, standingsSort };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MFFLStats = api;
})(typeof window !== 'undefined' ? window : globalThis);
