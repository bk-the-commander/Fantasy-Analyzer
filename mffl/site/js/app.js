/* MFFL demo app: hash router, pages, tooltips, theme, "my team", commissioner what-ifs. */
(function () {
  'use strict';

  const C = window.MFFLCharts;
  const { esc, f1, f2, sign } = C;
  const D = window.MFFL_DATA;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('mffl.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mffl.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  const state = {
    me: store.get('me', null),
    theme: store.get('theme', 'auto'),
    commish: store.get('commish', { median: false, field: 8 }),
    focus: null,
    sort: { key: 'rank', dir: 1 },
    picks: store.get('picks', {}),
  };

  let S;
  function rebuild() {
    const field = state.commish.field || 8;
    const d = { ...D, settings: { ...D.settings, playoffs: { ...D.settings.playoffs, teams: field } } };
    S = window.MFFLStats.build(d);
    if (state.me && !S.byId[state.me]) state.me = null;
  }
  rebuild();

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const T = (id) => S.byId[id];
  const rec = (t) => `${t.w}-${t.l}`;
  const badge = (t, cls = '') => `<span class="badge ${cls}${state.me === t.id ? ' is-me' : ''}" aria-hidden="true">${t.emoji}</span>`;
  const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
  const dagger = (t, w) => (t.footnoteWeeks && t.footnoteWeeks.includes(w) ? '<sup title="See note">†</sup>' : '');
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const focusId = () => state.focus || state.me || S.standings[0].id;

  /* ---------------- Charts registry ---------------- */
  let charts = {};
  function chartCard({ key, title, sub, draw, table, legend, id }) {
    charts[key] = draw;
    return `<section class="card" ${id ? `id="${id}"` : ''}>
      <div class="card-h"><div><h3>${title}</h3>${sub ? `<p class="sub">${sub}</p>` : ''}</div></div>
      ${legend || ''}
      <div class="chart-box" data-chart="${key}"></div>
      ${table ? `<button class="toggle-table" aria-expanded="false" data-toggle-table>Show table</button><div class="chart-table" hidden><div class="table-wrap">${table}</div></div>` : ''}
    </section>`;
  }
  let lastWidths = new Map();
  function drawCharts(force) {
    $$('.chart-box[data-chart]').forEach((el) => {
      const w = Math.floor(el.clientWidth);
      if (!w) return;
      if (!force && lastWidths.get(el) === w) return;
      lastWidths.set(el, w);
      const fn = charts[el.dataset.chart];
      if (fn) el.innerHTML = fn(w);
    });
  }
  const heatRamp = () => {
    const cs = getComputedStyle(document.documentElement);
    return [0, 1, 2, 3, 4, 5, 6].map((i) => cs.getPropertyValue('--heat-' + i).trim());
  };
  const legendHl = (t, extra = '') =>
    `<div class="legend">${t ? `<span><i style="background:var(--acc)"></i>${esc(t.name)}</span>` : ''}<span><i style="background:var(--mute)"></i>Other teams</span>${extra}</div>`;

  function table(head, rows) {
    return `<table class="t"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows
      .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
      .join('')}</tbody></table>`;
  }

  /* ---------------- Derived stories ---------------- */
  function stories() {
    const ts = S.teams;
    const max = (f) => ts.reduce((a, b) => (f(b) > f(a) ? b : a));
    const lucky = max((t) => t.luck);
    const unlucky = max((t) => -t.luck);
    const hot = max((t) => (t.streakWin ? t.streakLen : 0) + t.pf / 1e6);
    const cold = max((t) => (!t.streakWin ? t.streakLen : 0) + t.pf / 1e6);
    const highs = max((t) => t.weekHighs + t.pf / 1e6);
    const R = S.records;
    const lw = S.weekly[S.lastWeek];
    const top = T(lw.high.id);
    const out = [
      { t: lucky, k: 'Luckiest team', h: `${lucky.name} has ${f1(lucky.luck)} more wins than their scoring earns.`, fig: sign(lucky.luck), small: 'wins vs expected' },
      { t: unlucky, k: 'Most robbed', h: `${unlucky.name} would be ${f1(unlucky.expW)}-${f1(unlucky.gp - unlucky.expW)} on points alone. They are ${rec(unlucky)}.`, fig: sign(unlucky.luck), small: 'wins vs expected' },
      { t: top, k: `Week ${S.lastWeek} top score`, h: `${top.name} put up the biggest number of the week.`, fig: f2(lw.high.pts), small: 'points' },
      { t: T(R.blowout.team), k: 'Biggest blowout', h: `${T(R.blowout.team).name} beat ${T(R.blowout.opp).name} by ${f2(R.blowout.margin)} in Week ${R.blowout.week}.`, fig: '+' + f2(R.blowout.margin), small: 'margin' },
      { t: T(R.closest.team), k: 'Closest call', h: `${T(R.closest.team).name} edged ${T(R.closest.opp).name} in Week ${R.closest.week}.`, fig: f2(R.closest.margin), small: 'points' },
      { t: T(R.highLoss.team), k: 'Robbery of the year', h: `${T(R.highLoss.team).name} scored ${f2(R.highLoss.pts)} in Week ${R.highLoss.week} and still lost.`, fig: f2(R.highLoss.pts), small: 'in a loss' },
    ];
    if (hot.streakWin && hot.streakLen >= 2) out.splice(2, 0, { t: hot, k: 'Heater', h: `${hot.name} have won ${hot.streakLen} straight.`, fig: hot.streak, small: 'streak' });
    if (!cold.streakWin && cold.streakLen >= 2) out.push({ t: cold, k: 'Ice cold', h: `${cold.name} have dropped ${cold.streakLen} in a row.`, fig: cold.streak, small: 'streak' });
    out.push({ t: highs, k: 'Points machine', h: `${highs.name} have the week's top score ${plural(highs.weekHighs, 'time')}.`, fig: '×' + highs.weekHighs, small: 'weekly highs' });
    return out;
  }
  const storyCard = (s) => `<a class="story" href="#/team/${s.t.id}">
      <div class="k">${badge(s.t)}<span class="eyebrow">${esc(s.k)}</span></div>
      <div class="headline">${esc(s.h)}</div>
      <div class="fig num">${esc(s.fig)}<small>${esc(s.small)}</small></div></a>`;

  /* ---------------- Pages ---------------- */
  function whatIfBanner() {
    const c = state.commish;
    if (!c.median && c.field === 8) return '';
    const bits = [];
    if (c.median) bits.push('a second weekly game vs the league median');
    if (c.field !== 8) bits.push(`a ${c.field}-team playoff`);
    return `<div class="notice" style="margin-bottom:14px"><span>Commissioner what-if on: ${bits.join(' and ')}. Only on this phone.</span><a class="link" href="#/settings">Change</a></div>`;
  }

  function playoffRace(limit) {
    const field = S.playoffTeams;
    const rows = state.commish.median ? medianRows() : S.standings.map((t) => ({ t, w: t.w, l: t.l, chip: t.playoff, odds: t.odds }));
    let h = '<div class="list">';
    rows.slice(0, limit || rows.length).forEach((r, i) => {
      const t = r.t;
      if (i === field) h += `<div class="cutline">Playoff line · top ${field} in</div>`;
      const chip = r.chip === 'clinched' ? '<span class="chip ink">Clinched</span>' : r.chip === 'eliminated' ? '<span class="chip">Out</span>' : r.odds !== null && r.odds !== undefined ? `<span class="chip">${r.odds > 0.995 ? '>99' : r.odds < 0.005 ? '<1' : Math.round(r.odds * 100)}%</span>` : '';
      h += `<a class="row-link${state.me === t.id ? ' is-me-row' : ''}" href="#/team/${t.id}">
        <span class="rank">${i + 1}</span>${badge(t)}
        <span class="grow"><span class="name">${esc(t.name)}</span><span class="meta">${f2(t.pf)} PF · ${t.streak}</span></span>
        ${chip}<span class="right big num">${r.w}-${r.l}</span></a>`;
    });
    return h + '</div>';
  }
  function medianRows() {
    return S.medianStandings().map((r) => ({ t: T(r.id), w: r.w, l: r.l, chip: '' }));
  }

  /* ---- Home: the pitch ---- */
  function pageHome() {
    const st = stories();
    const games = S.raw.matchups.length;
    const champs = S.history.filter((h) => h.champion).length;
    const fid = state.me;
    const luckItems = [...S.teams].sort((a, b) => b.luck - a.luck).map((t) => ({
      id: t.id, label: t.short, emoji: t.emoji, value: t.luck, text: sign(t.luck),
      tipHtml: `<b>${esc(t.name)}</b><div class="tt-row"><span>Actual</span><span>${rec(t)}</span></div><div class="tt-row"><span>Points say</span><span>${f1(t.expW)}-${f1(t.gp - t.expW)}</span></div>`,
    }));

    const yes = '<span class="ck yes" aria-label="Yes">✓</span>';
    const no = '<span class="ck no" aria-label="No">—</span>';
    const part = '<span class="ck part">Partly</span>';
    const compare = [
      ['Scores, standings, matchups', yes, yes],
      ['All-play record: your record if you played everyone, every week', no, yes],
      ['Luck index and expected wins', no, yes],
      ['Weekly score heatmap and trend lines', no, yes],
      ['Power rankings by formula, with weekly movement', no, yes],
      ['Beat-the-projection tracker', no, yes],
      ['16 seasons of champions and rings in one place', part, yes],
      ['Commissioner what-ifs: test a rule before we vote on it', no, yes],
      ['Our name, our colors, no ads', no, yes],
    ];

    const built = [
      ['📊', 'Stats Lab', 'Nine charts Yahoo never made: weekly trends, heatmap, consistency, PF vs PA, luck.', '#/stats'],
      ['🍀', 'Luck, exposed', 'All-play record and expected wins show who is good and who is lucky.', '#/standings'],
      ['⚡', 'Power rankings', 'A model you can read: resume, form, lineup health and schedule. Every week back to Week 1, with blurbs ready for the group chat.', '#/power'],
      ['🎯', 'Playoff machine', 'Real Week 13-14 pairings, exact clinch math and odds. Pick the winners and watch the race change.', '#/playoffs'],
      ['🏆', 'History and rings', 'Every champion since 2011 and the rings leaderboard, on one screen.', '#/history'],
      ['🎛️', 'Commissioner mode', 'Flip a rule (median game, playoff size) and watch the standings change.', '#/settings'],
    ];
    const roadmap = [
      {
        phase: 'Next', when: 'Before the 2027 draft', items: [
          ['🔐', 'Logins for all 12', 'One-tap sign-in by email link. No passwords to forget.'],
          ['📝', 'Weekly recap, written for us', 'Every Tuesday: winners, losers, robbery of the week, bench blunder of the week.'],
          ['👤', 'Player pages', 'Game-by-game logs for every rostered player, in MFFL scoring.'],
          ['🗳️', 'Rule votes', 'Propose a change, see its effect in commissioner mode, then the league votes.'],
          ['🏟️', 'Draft room recap', 'Draft board, grades and how every pick aged.'],
        ],
      },
      {
        phase: 'Then', when: 'During the 2027 season', items: [
          ['🔴', 'Live game-day scores', 'Scores update during games, with a win-probability bar.'],
          ['🎲', 'Playoff odds', 'Thousands of simulated finishes every week: your real chance to make it.'],
          ['🤝', 'Trade tracker', 'Who won the trade, scored over the rest of the season.'],
          ['⚔️', 'Rivalry pages', 'All-time head-to-head between any two teams.'],
          ['🔔', 'Home-screen app and alerts', 'Add it to your iPhone like an app. Alerts for scores and trades.'],
        ],
      },
      {
        phase: 'Forever', when: 'Every season after', items: [
          ['📚', 'The record book', 'Highs, lows and streaks across every season, updated automatically.'],
          ['🎖️', 'Trophy room', 'Banners for every champion, plus season awards we vote on.'],
          ['🗄️', 'Our history, owned by us', 'Nothing lost when an app changes or shuts down a feature.'],
        ],
      },
    ];

    const pickPrompt = state.me
      ? ''
      : `<div class="notice" style="margin:14px 0 0"><span>Pick your team and every chart lights up yours in orange.</span><button class="btn acc sm" data-open-picker>Pick team</button></div>`;

    return `
      <section class="hero">
        <div class="eyebrow">MFFL · Season XVI · A preview for 2027</div>
        <h1>This is what <em>MFFL</em> could be.</h1>
        <p>Sixteen seasons in, our league deserves more than a Yahoo tab. One site built only for the 12 of us, with the stats Yahoo never shows and the history it never kept.</p>
        <div class="hero-cta">
          <a class="btn acc" href="#/stats">Explore the stats</a>
          <button class="btn hero-ghost" data-open-picker>${state.me ? `${T(state.me).emoji} ${esc(T(state.me).short)}` : 'Pick your team'}</button>
        </div>
        <div class="hero-stats">
          <div class="hero-stat"><b class="num">${games}</b><span>Real games</span></div>
          <div class="hero-stat"><b class="num">16</b><span>Seasons</span></div>
          <div class="hero-stat"><b class="num">${champs}</b><span>Champions</span></div>
        </div>
      </section>
      ${pickPrompt}

      <div class="pitch-h">
        <div class="eyebrow acc-e">Live demo · real 2026 numbers</div>
        <h2>Every number below is ours.</h2>
        <p>Weeks 1-${S.lastWeek} of this season, pulled from our league. Tap anything.</p>
      </div>
      <div class="stories">${st.map(storyCard).join('')}</div>

      <div class="grid grid-2" style="margin-top:14px">
        <section class="card">
          <div class="card-h"><div><h3>The playoff race</h3><p class="sub">${S.left} weeks left · top ${S.playoffTeams} make it · % = playoff odds</p></div><a class="link" href="#/playoffs">Playoff machine</a></div>
          ${whatIfBanner()}
          ${playoffRace()}
        </section>
        ${chartCard({
          key: 'home-luck', title: 'Good or just lucky?',
          sub: 'Wins above (or below) what each team’s weekly scores would earn against the whole league',
          draw: (w) => C.hbars(luckItems, { width: w, diverging: true, highlight: fid, muted: !!fid, label: 'Luck: wins vs expected' }),
          table: table(['Team', 'Record', 'Expected', 'Luck'], [...S.teams].sort((a, b) => b.luck - a.luck).map((t) => [esc(t.name), rec(t), f1(t.expW), sign(t.luck)])),
        })}
      </div>

      <div class="pitch-h">
        <div class="eyebrow acc-e">Why switch</div>
        <h2>Yahoo gives us a scoreboard. MFFL gives us the story.</h2>
      </div>
      <section class="card compare">
        <div class="compare-h"><span></span><span>Yahoo</span><span class="me">MFFL</span></div>
        ${compare.map((r) => `<div class="compare-r"><span>${r[0]}</span><span>${r[1]}</span><span class="me">${r[2]}</span></div>`).join('')}
      </section>

      <div class="pitch-h">
        <div class="eyebrow acc-e">Built and working today</div>
        <h2>Already in this demo</h2>
        <p>Not mockups. Open each one.</p>
      </div>
      <div class="features">
        ${built.map((f) => `${f[3] ? `<a class="feature" href="${f[3]}">` : '<div class="feature">'}
          <span class="f-ico">${f[0]}</span><span class="f-t">${f[1]}</span><span class="f-d">${f[2]}</span>${f[3] ? '<span class="f-go">Open →</span></a>' : '</div>'}`).join('')}
      </div>

      <div class="pitch-h">
        <div class="eyebrow acc-e">The roadmap</div>
        <h2>Where we take it next</h2>
        <p>What we could add, in order, if the league is in.</p>
      </div>
      <div class="road">
        ${roadmap.map((p, i) => `<section class="phase">
          <div class="phase-h"><span class="phase-n">${i + 1}</span><div><b>${p.phase}</b><span>${p.when}</span></div></div>
          <div class="phase-items">${p.items.map((it) => `<div class="pi"><span class="f-ico">${it[0]}</span><div><b>${it[1]}</b><span>${it[2]}</span></div></div>`).join('')}</div>
        </section>`).join('')}
      </div>

      <div class="pitch-h">
        <div class="eyebrow acc-e">How we get there</div>
        <h2>Two ways to run 2027</h2>
      </div>
      <div class="grid grid-2">
        <section class="card option">
          <span class="chip acc">Easiest start</span>
          <h3>Keep Yahoo for the games, use MFFL for everything else</h3>
          <p>We draft, set lineups and make moves on Yahoo exactly like now. This site pulls our league’s results and turns them into stats, recaps and history. Nothing changes for anyone on game day.</p>
        </section>
        <section class="card option">
          <span class="chip">The full move</span>
          <h3>MFFL runs the whole league</h3>
          <p>Lineups, waivers, trades and live scoring here too. More to build, and it needs a live NFL stats feed, so it is the step after the first one works.</p>
        </section>
      </div>

      <section class="cta">
        <div class="eyebrow">Season XVII · 2027</div>
        <h2>Are you in?</h2>
        <p>Click around, find your team, check your luck. Then tell the group chat what you would add.</p>
        <div class="hero-cta" style="justify-content:center">
          <a class="btn acc" href="#/standings">See the standings</a>
          <a class="btn hero-ghost" href="#/history">Our history</a>
        </div>
      </section>`;
  }

  /* ---- Standings ---- */
  function pageStandings() {
    const field = S.playoffTeams;
    const median = state.commish.median;
    const mRows = median ? Object.fromEntries(S.medianStandings().map((r) => [r.id, r])) : null;
    const cols = [
      { key: 'rank', label: 'Team', get: (t) => (median ? mRows[t.id].rank : t.rank), dir: 1 },
      { key: 'w', label: 'W-L', get: (t) => (median ? mRows[t.id].rank : t.rank), dir: 1 },
      { key: 'pf', label: 'PF', get: (t) => t.pf, dir: -1 },
      { key: 'pa', label: 'PA', get: (t) => t.pa, dir: -1 },
      { key: 'ap', label: 'All-play', get: (t) => t.apPct, dir: -1 },
      { key: 'xw', label: 'Exp W', get: (t) => t.expW, dir: -1 },
      { key: 'luck', label: 'Luck', get: (t) => t.luck, dir: -1 },
      { key: 'streak', label: 'Strk', get: (t) => (t.streakWin ? 1 : -1) * t.streakLen, dir: -1 },
    ];
    const sc = cols.find((c) => c.key === state.sort.key) || cols[0];
    const rows = [...S.teams].sort((a, b) => (sc.get(a) - sc.get(b)) * sc.dir * state.sort.dir || a.rank - b.rank);
    const defaultSort = sc.key === 'rank' || sc.key === 'w';
    const th = cols
      .map((c) => {
        const on = c.key === sc.key;
        const ariaSort = on ? (state.sort.dir === 1 ? 'descending' : 'ascending') : null;
        return `<th class="sortable" data-sort="${c.key}" ${ariaSort ? `aria-sort="${ariaSort}"` : ''} tabindex="0" role="button">${c.label}</th>`;
      })
      .join('');
    const body = rows
      .map((t, i) => {
        const r = median ? mRows[t.id] : t;
        const chip = !median && t.playoff === 'clinched' ? ' <span class="chip ink" title="Clinched a playoff spot">x</span>' : !median && t.playoff === 'eliminated' ? ' <span class="chip">e</span>' : '';
        const cut = defaultSort && i === field - 1 && state.sort.dir === 1;
        return `<tr class="${state.me === t.id ? 'is-me' : ''}${cut ? ' cut' : ''}">
        <td class="team"><span class="rank">${median ? r.rank : t.rank}</span><a href="#/team/${t.id}">${badge(t)}<span>${esc(t.short)}</span></a>${chip}</td>
        <td><b>${r.w}-${r.l}</b>${median && r.move ? ` <span class="move ${r.move > 0 ? 'up' : 'down'}">${r.move > 0 ? '▲' : '▼'}${Math.abs(r.move)}</span>` : ''}</td>
        <td>${f2(t.pf)}</td><td>${f2(t.pa)}</td><td>${t.apW}-${t.apL}</td><td>${f1(t.expW)}</td>
        <td class="${t.luck > 0.5 ? 'pos' : t.luck < -0.5 ? 'neg' : ''}">${sign(t.luck)}</td><td>${t.streak}</td></tr>`;
      })
      .join('');
    const fid = focusId();
    const apItems = [...S.teams].sort((a, b) => b.apPct - a.apPct).map((t) => ({
      id: t.id, label: t.short, emoji: t.emoji, value: t.apPct * 100, text: `${t.apW}-${t.apL}`,
      tipHtml: `<b>${esc(t.name)}</b><div class="tt-row"><span>All-play</span><span>${t.apW}-${t.apL} (${f1(t.apPct * 100)}%)</span></div><div class="tt-row"><span>Real record</span><span>${rec(t)}</span></div>`,
    }));
    return `
      <h1 class="section-title">Standings</h1>
      <p class="section-sub">Through Week ${S.lastWeek} · ${S.left} weeks left · top ${field} make the playoffs${median ? ' · median what-if on' : ''}</p>
      ${whatIfBanner()}
      <section class="card">
        <div class="table-wrap"><table class="t standings"><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>
        <p class="sub" style="margin-top:10px">Tap a column to sort. <b>x</b> clinched. <b>All-play</b>: your record if you played all 11 teams every week. <b>Exp W</b>: wins that record is worth over ${S.lastWeek} games. <b>Luck</b>: real wins minus expected.</p>
      </section>
      <div class="grid grid-2" style="margin-top:14px">
        <section class="card">
          <div class="card-h"><div><h3>Playoff picture</h3><p class="sub">Clinched means in no matter how the last ${S.left} weeks go · % = playoff odds</p></div><a class="link" href="#/playoffs">Playoff machine</a></div>
          ${playoffRace()}
        </section>
        ${chartCard({
          key: 'st-ap', title: 'All-play record', sub: 'Win % if every team played every other team each week',
          legend: legendHl(T(fid)),
          draw: (w) => C.hbars(apItems, { width: w, highlight: fid, muted: true, label: 'All-play win percentage' }),
          table: table(['Team', 'All-play', 'Win %'], apItems.map((d) => [esc(T(d.id).name), d.text, f1(d.value) + '%'])),
        })}
      </div>`;
  }

  /* ---- Matchups ---- */
  function pageMatchups(week) {
    const wk = Math.min(S.lastWeek, Math.max(1, +week || S.lastWeek));
    const games = S.raw.matchups.filter((m) => m.week === wk);
    const W = S.weekly[wk];
    const bar = S.weeks.map((w) => `<a href="#/matchups/${w}" ${w === wk ? 'aria-current="true"' : ''}>Wk ${w}</a>`).join('');
    const cards = games
      .map((m) => {
        const A = T(m.a), B = T(m.b);
        const aWin = m.aPts > m.bPts;
        const margin = Math.abs(m.aPts - m.bPts);
        const winner = aWin ? A : B;
        const winProj = aWin ? m.aProj : m.bProj, loseProj = aWin ? m.bProj : m.aProj;
        const tags = [];
        if (winProj < loseProj) tags.push('<span class="chip acc">Upset</span>');
        if (margin < 5) tags.push('<span class="chip">Nail-biter</span>');
        if (margin >= 50) tags.push('<span class="chip">Blowout</span>');
        if (W.high.id === m.a || W.high.id === m.b) tags.push('<span class="chip ink">Week high</span>');
        const side = (t, pts, proj, win) => `<a class="mside ${win ? 'win' : 'lose'}" href="#/team/${t.id}">${badge(t)}
          <span class="grow"><span class="name">${esc(t.name)}${dagger(t, wk)}</span><span class="proj num">Proj ${f2(proj)} · ${sign(pts - proj)} vs proj</span></span>
          <span class="score">${f2(pts)}</span></a>`;
        return `<article class="mcard">${side(A, m.aPts, m.aProj, aWin)}${side(B, m.bPts, m.bProj, !aWin)}
          <div class="mfoot"><span>${esc(winner.short)} by ${f2(margin)}</span>${tags.join('')}</div></article>`;
      })
      .join('');
    const hi = T(W.high.id), lo = T(W.low.id);
    return `
      <h1 class="section-title">Matchups</h1>
      <p class="section-sub">Real Yahoo scores and projections, every week</p>
      <nav class="weekbar" aria-label="Choose week">${bar}</nav>
      <div class="weekstep"><a class="icon-btn" href="#/matchups/${wk - 1}" aria-label="Previous week" ${wk <= 1 ? 'aria-disabled="true" tabindex="-1"' : ''}>‹</a>
        <span style="text-align:center"><b>Week ${wk}</b><br><span class="swipe-hint">Swipe to change week</span></span>
        <a class="icon-btn" href="#/matchups/${wk + 1}" aria-label="Next week" ${wk >= S.lastWeek ? 'aria-disabled="true" tabindex="-1"' : ''}>›</a></div>
      <div data-swipe-weeks="${wk}">
      <div class="tiles" style="margin-bottom:14px">
        <div class="tile"><div class="label">Week high</div><div class="value num">${f2(W.high.pts)}</div><div class="note">${hi.emoji} ${esc(hi.short)}</div></div>
        <div class="tile"><div class="label">Week low</div><div class="value num">${f2(W.low.pts)}</div><div class="note">${lo.emoji} ${esc(lo.short)}</div></div>
        <div class="tile"><div class="label">Median</div><div class="value num">${f2(W.median)}</div><div class="note">Half the league beat this</div></div>
        <div class="tile"><div class="label">Upsets</div><div class="value num">${games.filter((m) => (m.aPts > m.bPts) === (m.aProj < m.bProj)).length}</div><div class="note">Lower projection won</div></div>
      </div>
      <div class="grid grid-2">${cards}</div></div>
      ${S.teams.filter((t) => t.footnoteWeeks && t.footnoteWeeks.includes(wk)).map((t) => `<p class="sub" style="margin-top:14px">† ${esc(t.name)}: ${esc(t.footnote)}</p>`).join('')}
      <p class="sub" style="margin-top:14px">Box scores player by player arrive with player stats in the next phase.</p>`;
  }

  /* ---- Teams ---- */
  function pageTeams() {
    return `
      <h1 class="section-title">Teams</h1>
      <p class="section-sub">All 12, in standings order. The line is points per week.</p>
      <section class="card"><div class="list">
        ${S.standings.map((t) => `<a class="row-link${state.me === t.id ? ' is-me-row' : ''}" href="#/team/${t.id}">
          <span class="rank">${t.rank}</span>${badge(t)}
          <span class="grow"><span class="name">${esc(t.name)}</span><span class="meta">${rec(t)} · ${f1(t.avg)} per week${t.rings ? ` · <span class="rings">${'◯'.repeat(t.rings)} ${plural(t.rings, 'ring')}</span>` : ''}</span></span>
          ${C.spark(t.games.map((g) => g.pts), { width: 72, height: 28 })}</a>`).join('')}
      </div></section>`;
  }

  function pageTeam(id) {
    const t = T(id);
    if (!t) return `<div class="empty">No such team. <a class="link" href="#/teams">All teams</a></div>`;
    const r = S.raw.rosters[id];
    const med = S.weeks.map((w) => S.weekly[w].median);
    const others = S.teams.filter((o) => o.id !== id);
    const statusChip = (s) => (!s ? '' : s === 'Q' ? '<span class="chip warn">Q</span>' : s === 'O' || s.startsWith('IR') ? `<span class="chip crit">${s}</span>` : `<span class="chip">${s}</span>`);
    const player = (p, slot) => `<div class="roster-row"><span class="slot">${esc(slot || p.pos)}</span><span class="p">${esc(p.name)}<span class="nfl">${esc(p.pos)} · ${esc(p.nfl)}</span></span>${statusChip(p.status)}</div>`;
    const best = t.high, worst = t.low;
    const log = t.games
      .map((g) => {
        const o = T(g.opp);
        const tags = [g.weekHigh ? '<span class="chip ink">High</span>' : '', g.weekLow ? '<span class="chip">Low</span>' : '', g.upset ? '<span class="chip acc">Upset</span>' : ''].join(' ');
        return `<tr><td>${g.week}${dagger(t, g.week)}</td><td class="team"><a href="#/team/${o.id}">${o.emoji} ${esc(o.short)}${dagger(o, g.week)}</a></td><td><b>${f2(g.pts)}</b></td><td>${f2(g.oppPts)}</td>
          <td><span class="wl ${g.win ? 'w' : 'l'}">${g.win ? 'W' : 'L'}</span></td><td>${sign(g.margin, f2)}</td><td>${sign(g.vsProj, f1)}</td><td>${g.allPlayW}-${g.allPlayL}</td><td>${tags}</td></tr>`;
      })
      .join('');
    const isMe = state.me === id;
    return `
      <section class="card">
        <div class="team-head">${badge(t, 'lg')}
          <div style="min-width:0"><h1>${esc(t.name)}</h1>
          <div class="meta">${rec(t)} · ${ord(t.rank)} place · ${ord(t.pfRank)} in points${t.rings ? ` · <span class="rings">${plural(t.rings, 'ring')}</span>` : ''}</div>
          <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">${t.playoff === 'clinched' ? '<span class="chip ink">Playoffs clinched</span>' : t.inLine ? '<span class="chip">In playoff position</span>' : `<span class="chip">${t.gamesBack} ${t.gamesBack === 1 ? 'game' : 'games'} out</span>`}<span class="chip">${t.streak}</span></div>
          <div class="team-actions"><button class="btn ${isMe ? 'acc' : 'ghost'}" data-set-me="${id}" aria-pressed="${isMe}">${isMe ? '★ My team' : '☆ This is my team'}</button></div></div>
        </div>
        <div class="tiles" style="margin-top:16px">
          <div class="tile"><div class="label">Points per week</div><div class="value num">${f1(t.avg)}</div><div class="note">League ${f1(S.leagueAvg)}</div></div>
          <div class="tile"><div class="label">All-play</div><div class="value num">${t.apW}-${t.apL}</div><div class="note">${ord(t.apRank)} best</div></div>
          <div class="tile"><div class="label">Luck</div><div class="value num">${sign(t.luck)}</div><div class="note">${f1(t.expW)} expected wins</div></div>
          <div class="tile"><div class="label">Beat median</div><div class="value num">${t.medianW}/${t.gp}</div><div class="note">weeks above half the league</div></div>
          <div class="tile"><div class="label">Best week</div><div class="value num">${f2(best.pts)}</div><div class="note">Week ${best.week} vs ${esc(T(best.opp).short)}</div></div>
          <div class="tile"><div class="label">Worst week</div><div class="value num">${f2(worst.pts)}</div><div class="note">Week ${worst.week} vs ${esc(T(worst.opp).short)}</div></div>
          <div class="tile"><div class="label">Vs Yahoo projection</div><div class="value num">${sign(t.vsProjAvg)}</div><div class="note">per week · beat it ${t.beatProj}×</div></div>
          <div class="tile"><div class="label">Points against</div><div class="value num">${f1(t.pa / t.gp)}</div><div class="note">per week · ${f2(t.pa)} total</div></div>
        </div>
      </section>
      <div class="grid" style="margin-top:14px">
        ${chartCard({
          key: 'team-line', title: 'Points by week', sub: `${esc(t.name)} against the league median and the other 11 teams`,
          legend: `<div class="legend"><span><i style="background:var(--acc)"></i>${esc(t.short)}</span><span><i style="background:var(--ref)"></i>League median</span><span><i style="background:var(--mute)"></i>Other teams</span></div>`,
          draw: (w) => C.lines([...others.map((o) => ({ id: o.id, values: o.games.map((g) => g.pts) })), { id, values: t.games.map((g) => g.pts) }], {
            width: w, height: 240, weeks: S.weeks, highlight: id, ref: { label: 'Median', values: med }, label: `${t.name} points by week`,
            bandTip: (i) => { const g = t.games[i]; return `<b>Week ${g.week}</b><div class="tt-row"><span>${esc(t.short)}</span><span>${f2(g.pts)}</span></div><div class="tt-row"><span>Median</span><span>${f2(med[i])}</span></div><div class="tt-row tt-muted"><span>${g.win ? 'Won' : 'Lost'} vs ${esc(T(g.opp).short)}</span><span>${f2(g.oppPts)}</span></div>`; },
          }),
          table: table(['Week', 'Points', 'Median', 'Result'], t.games.map((g, i) => [g.week, f2(g.pts), f2(med[i]), g.win ? 'W' : 'L'])),
        })}
        <section class="card">
          <div class="card-h"><div><h3>Game log</h3><p class="sub">AP = all-play that week</p></div></div>
          <div class="table-wrap"><table class="t"><thead><tr><th>Wk</th><th>Opp</th><th>Pts</th><th>Opp</th><th></th><th>Margin</th><th>Vs proj</th><th>AP</th><th></th></tr></thead><tbody>${log}</tbody></table></div>
          ${[t, ...t.games.map((g) => T(g.opp))].filter((x, i, a) => x.footnote && a.indexOf(x) === i && t.games.some((g) => (x === t || g.opp === x.id) && x.footnoteWeeks.includes(g.week))).map((x) => `<p class="sub" style="margin-top:10px">† ${esc(x.name)}: ${esc(x.footnote)}</p>`).join('')}
        </section>
        <section class="card">
          <div class="card-h"><div><h3>Roster</h3><p class="sub">As of Week ${D.asOfWeek}</p></div></div>
          ${r.starters.map((p) => player(p, p.slot)).join('')}
          <div class="roster-group"><div class="eyebrow">Bench</div>${r.bench.map((p) => player(p, 'BN')).join('')}</div>
          ${r.ir && r.ir.length ? `<div class="roster-group"><div class="eyebrow">Injured reserve</div>${r.ir.map((p) => player(p, 'IR')).join('')}</div>` : ''}
        </section>
      </div>`;
  }

  /* ---- Stats Lab ---- */
  function pageStats() {
    const fid = focusId();
    const ft = T(fid);
    const med = S.weeks.map((w) => S.weekly[w].median);
    const sorted = (f) => [...S.teams].sort((a, b) => f(b) - f(a));
    const opts = S.standings.map((t) => `<option value="${t.id}" ${t.id === fid ? 'selected' : ''}>${t.emoji} ${esc(t.name)}</option>`).join('');
    const ramp = heatRamp();
    const heatLegend = `<div class="scale"><span>Low</span><span class="bar"></span><span>High</span><span style="margin-left:10px">● small dot = loss</span></div>`;
    return `
      <h1 class="section-title">Stats Lab</h1>
      <p class="section-sub">Nine charts Yahoo doesn’t have. Pick a team to follow it in orange through all of them.</p>
      <div class="filters"><label class="select"><span class="sr">Highlight team</span><select data-focus>${opts}</select></label></div>
      <div class="grid grid-2">
        ${chartCard({
          key: 'sl-lines', title: 'Points per week', sub: 'Every team, every week. Gray line: league median.',
          legend: legendHl(ft, '<span><i style="background:var(--ref)"></i>League median</span>'),
          draw: (w) => C.lines(S.teams.map((t) => ({ id: t.id, values: t.games.map((g) => g.pts) })), {
            width: w, height: 260, weeks: S.weeks, highlight: fid, ref: { values: med }, label: 'Points per week',
            bandTip: (i) => { const W = S.weekly[S.weeks[i]]; const g = ft.games[i]; return `<b>Week ${S.weeks[i]}</b><div class="tt-row"><span>${esc(ft.short)}</span><span>${f2(g.pts)}</span></div><div class="tt-row"><span>High · ${esc(T(W.high.id).short)}</span><span>${f2(W.high.pts)}</span></div><div class="tt-row"><span>Median</span><span>${f2(W.median)}</span></div><div class="tt-row"><span>Low · ${esc(T(W.low.id).short)}</span><span>${f2(W.low.pts)}</span></div>`; },
          }),
          table: table(['Week', 'High', 'Median', 'Low'], S.weeks.map((w) => [w, `${f2(S.weekly[w].high.pts)} ${esc(T(S.weekly[w].high.id).short)}`, f2(S.weekly[w].median), `${f2(S.weekly[w].low.pts)} ${esc(T(S.weekly[w].low.id).short)}`])),
        })}
        ${chartCard({
          key: 'sl-luck', title: 'Luck index', sub: 'Real wins minus wins expected from all-play. Right = lucky.',
          draw: (w) => C.hbars(sorted((t) => t.luck).map((t) => ({ id: t.id, label: t.short, emoji: t.emoji, value: t.luck, text: sign(t.luck), tipHtml: `<b>${esc(t.name)}</b><div class="tt-row"><span>Record</span><span>${rec(t)}</span></div><div class="tt-row"><span>Expected</span><span>${f1(t.expW)} wins</span></div>` })), { width: w, diverging: true, highlight: fid, muted: true, label: 'Luck index' }),
          table: table(['Team', 'Wins', 'Expected', 'Luck'], sorted((t) => t.luck).map((t) => [esc(t.name), t.w, f1(t.expW), sign(t.luck)])),
        })}
        ${pfpaCard('sl-scatter', fid)}
        ${chartCard({
          key: 'sl-ranges', title: 'Consistency', sub: 'Each team’s lowest to highest week; the dot is the average',
          draw: (w) => C.ranges(sorted((t) => t.avg).map((t) => ({ id: t.id, label: t.short, emoji: t.emoji, min: t.low.pts, max: t.high.pts, avg: t.avg, tipHtml: `<b>${esc(t.name)}</b><div class="tt-row"><span>High</span><span>${f2(t.high.pts)}</span></div><div class="tt-row"><span>Average</span><span>${f2(t.avg)}</span></div><div class="tt-row"><span>Low</span><span>${f2(t.low.pts)}</span></div><div class="tt-row tt-muted"><span>Swing (SD)</span><span>${f1(t.sd)}</span></div>` })), { width: w, highlight: fid, label: 'Consistency ranges' }),
          table: table(['Team', 'Low', 'Avg', 'High', 'SD'], sorted((t) => t.avg).map((t) => [esc(t.name), f2(t.low.pts), f2(t.avg), f2(t.high.pts), f1(t.sd)])),
        })}
      </div>
      <div class="grid" style="margin-top:14px">
        ${chartCard({
          key: 'sl-heat', title: 'Weekly score heatmap', sub: 'Deeper orange = bigger score. Rows in standings order.',
          legend: heatLegend,
          draw: (w) => C.heatmap(S.standings.map((t) => ({ id: t.id, label: t.short, emoji: t.emoji, cells: t.games.map((g) => ({ v: g.pts, win: g.win, tipHtml: `<b>${esc(t.short)} · Week ${g.week}</b><div class="tt-row"><span>${g.win ? 'Won' : 'Lost'} vs ${esc(T(g.opp).short)}</span><span>${f2(g.pts)}</span></div><div class="tt-row tt-muted"><span>Opponent</span><span>${f2(g.oppPts)}</span></div>` })) })), S.weeks, { width: w, ramp, highlight: fid, label: 'Weekly score heatmap' }),
          table: table(['Team', ...S.weeks.map((w) => 'W' + w)], S.standings.map((t) => [esc(t.short), ...t.games.map((g) => f1(g.pts))])),
        })}
      </div>
      <div class="grid grid-2" style="margin-top:14px">
        ${chartCard({
          key: 'sl-proj', title: 'Beat the projection', sub: 'Average points above or below Yahoo’s projection each week',
          draw: (w) => C.hbars(sorted((t) => t.vsProjAvg).map((t) => ({ id: t.id, label: t.short, emoji: t.emoji, value: t.vsProjAvg, text: sign(t.vsProjAvg), tipHtml: `<b>${esc(t.name)}</b><div class="tt-row"><span>Per week</span><span>${sign(t.vsProjAvg)}</span></div><div class="tt-row"><span>Beat projection</span><span>${t.beatProj} of ${t.gp}</span></div>` })), { width: w, diverging: true, highlight: fid, muted: true, label: 'Points versus projection' }),
          table: table(['Team', 'Vs proj / wk', 'Weeks beaten'], sorted((t) => t.vsProjAvg).map((t) => [esc(t.name), sign(t.vsProjAvg), `${t.beatProj}/${t.gp}`])),
        })}
        ${chartCard({
          key: 'sl-highs', title: 'Weekly high scores', sub: 'Times each team had the top score of the week',
          draw: (w) => C.hbars(sorted((t) => t.weekHighs + t.avg / 1e4).map((t) => ({ id: t.id, label: t.short, emoji: t.emoji, value: t.weekHighs, text: String(t.weekHighs), tipHtml: `<b>${esc(t.name)}</b><div class="tt-row"><span>Week highs</span><span>${t.weekHighs}</span></div><div class="tt-row"><span>Week lows</span><span>${t.weekLows}</span></div>` })), { width: w, highlight: fid, muted: true, label: 'Weekly high score count' }),
          table: table(['Team', 'Highs', 'Lows'], sorted((t) => t.weekHighs).map((t) => [esc(t.name), t.weekHighs, t.weekLows])),
        })}
        ${chartCard({
          key: 'sl-slope', title: 'Standings vs points', sub: 'Left: place in the standings. Right: place by points scored.',
          draw: (w) => C.slope(S.teams.map((t) => ({ id: t.id, label: t.short, left: t.rank, right: t.pfRank, tipHtml: `<b>${esc(t.name)}</b><div class="tt-row"><span>Standings</span><span>${ord(t.rank)}</span></div><div class="tt-row"><span>Points</span><span>${ord(t.pfRank)}</span></div>` })), { width: w, highlight: fid, leftTitle: 'Standings', rightTitle: 'Points', label: 'Standings rank versus points rank' }),
          table: table(['Team', 'Standings', 'Points rank'], S.standings.map((t) => [esc(t.name), t.rank, t.pfRank])),
        })}
        ${chartCard({
          key: 'sl-median', title: 'Beat the median', sub: 'Weeks each team outscored half the league',
          draw: (w) => C.hbars(sorted((t) => t.medianW + t.avg / 1e4).map((t) => ({ id: t.id, label: t.short, emoji: t.emoji, value: t.medianW, text: `${t.medianW}/${t.gp}`, tipHtml: `<b>${esc(t.name)}</b><div class="tt-row"><span>Above median</span><span>${t.medianW} of ${t.gp} weeks</span></div>` })), { width: w, highlight: fid, muted: true, label: 'Weeks above the league median' }),
          table: table(['Team', 'Weeks above median'], sorted((t) => t.medianW).map((t) => [esc(t.name), `${t.medianW}/${t.gp}`])),
        })}
      </div>`;
  }

  /* ---- Power rankings ---- */
  const moveTag = (r) =>
    r.prev === null ? '<span class="move flat">New</span>'
      : r.move > 0 ? `<span class="move up" aria-label="Up ${r.move}">▲ ${r.move}</span>`
      : r.move < 0 ? `<span class="move down" aria-label="Down ${-r.move}">▼ ${-r.move}</span>`
      : '<span class="move flat" aria-label="No change">–</span>';
  const gapChip = (r) => (r.label === 'underrated' ? `<span class="chip acc">Underrated ${r.gap}</span>` : r.label === 'overrated' ? `<span class="chip">Overrated ${-r.gap}</span>` : '');
  const COMP_NAMES = { resume: 'Resume', form: 'Form', roster: 'Lineup health', outlook: 'Outlook' };
  let lastPost = null;

  function pagePower(arg) {
    const wk = Math.min(S.lastWeek, Math.max(S.weeks[0], +arg || S.lastWeek));
    const rows = S.powerHistory[wk];
    const post = window.MFFLBlurbs.week(S, wk);
    lastPost = post;
    const bt = Object.fromEntries(post.teams.map((b) => [b.id, b]));
    const cfg = S.config;
    const fid = focusId();
    const ft = T(fid);
    const pct = (x) => Math.round(x * 100);
    const comps = (r) => Object.keys(cfg.weights).map((k) => {
      const v = r.comps[k];
      return `<div class="comp"><span>${COMP_NAMES[k]}</span><span class="meter" aria-hidden="true">${v === null ? '' : `<i style="width:${pct(v)}%"></i>`}</span><span class="num">${v === null ? 'n/a' : pct(v)}</span></div>`;
    }).join('');
    const list = rows.map((r) => {
      const t = T(r.id);
      const b = bt[r.id];
      return `<details class="pr${state.me === t.id ? ' is-me-row' : ''}">
        <summary><span class="rank">${r.rank}</span>${badge(t)}
          <span class="grow"><span class="name">${esc(t.name)}${dagger(t, wk)}</span><span class="meta">${r.w}-${r.l} · ${ord(r.standRank)} place</span>${r.label ? `<span class="gap">${gapChip(r)}</span>` : ''}</span>
          <span class="right"><span class="big num">${f1(r.score)}</span><br>${moveTag(r)}</span></summary>
        <div class="pr-body">
          <div class="comps">${comps(r)}</div>
          <p class="blurb">${esc(b.body)}</p>
          <p class="blurb-key">${esc(b.key)}</p>
          <div class="pr-actions"><button class="btn ghost sm" data-copy-team="${r.id}">Copy blurb</button><a class="btn ghost sm" href="#/team/${t.id}">Team page</a></div>
        </div></details>`;
    }).join('');
    const prevRows = S.powerHistory[wk - 1];
    const risers = prevRows ? rows.filter((r) => r.move > 0).sort((a, b) => b.move - a.move).slice(0, 3) : [];
    const fallers = prevRows ? rows.filter((r) => r.move < 0).sort((a, b) => a.move - b.move).slice(0, 3) : [];
    const under = rows.filter((r) => r.gap > 0).sort((a, b) => b.gap - a.gap).slice(0, 3);
    const over = rows.filter((r) => r.gap < 0).sort((a, b) => a.gap - b.gap).slice(0, 3);
    const mini = (arr, f, empty) => (arr.length ? `<div class="list">${arr.map((r) => `<a class="row-link" href="#/team/${r.id}">${badge(T(r.id))}<span class="grow"><span class="name">${esc(T(r.id).name)}</span><span class="meta">${f(r)}</span></span></a>`).join('')}</div>` : `<p class="empty">${empty}</p>`);
    const bar = S.weeks.map((w) => `<a href="#/power/${w}" ${w === wk ? 'aria-current="true"' : ''}>Wk ${w}</a>`).join('');
    const W = cfg.weights;
    const wsum = Object.values(W).reduce((a, b) => a + b, 0);
    const foot = S.teams.find((t) => t.footnoteWeeks && t.footnoteWeeks.includes(wk));
    const series = S.teams.map((t) => ({ id: t.id, label: t.short, ranks: S.weeks.map((w) => S.powerHistory[w].find((r) => r.id === t.id).rank), scores: S.weeks.map((w) => S.powerHistory[w].find((r) => r.id === t.id).score) }));
    const opts = S.standings.map((t) => `<option value="${t.id}" ${t.id === fid ? 'selected' : ''}>${t.emoji} ${esc(t.name)}</option>`).join('');
    const ms = S.medianStandings();
    return `
      <h1 class="section-title">Power rankings</h1>
      <p class="section-sub">Week ${wk + 1} rankings, built on results through Week ${wk}. Tap a team for the breakdown and its blurb.</p>
      <nav class="weekbar" aria-label="Rankings through week">${bar}</nav>
      <div class="weekstep"><a class="icon-btn" href="#/power/${wk - 1}" aria-label="Previous week" ${wk <= S.weeks[0] ? 'aria-disabled="true" tabindex="-1"' : ''}>‹</a>
        <span style="text-align:center"><b>Through Week ${wk}</b><br><span class="swipe-hint">Swipe to change week</span></span>
        <a class="icon-btn" href="#/power/${wk + 1}" aria-label="Next week" ${wk >= S.lastWeek ? 'aria-disabled="true" tabindex="-1"' : ''}>›</a></div>
      <div data-swipe-weeks="${wk}" data-swipe-base="power" data-swipe-min="${S.weeks[0]}">
      <section class="card theme-card">
        <div class="eyebrow acc-e">${esc(post.theme.title)}</div>
        <p class="theme-line">${esc(post.intro[1])}</p>
        <div class="pr-actions"><button class="btn acc" data-copy-post>Copy for group chat</button><button class="btn ghost" data-preview-post>Preview post</button></div>
      </section>
      <div class="grid grid-2" style="margin-top:14px">
        <section class="card"><div class="list pr-list">${list}</div>
          ${foot ? `<p class="sub" style="margin-top:10px">† ${esc(foot.name)}: ${esc(foot.footnote)}</p>` : ''}</section>
        <div class="grid" style="align-content:start">
          <div class="grid grid-2 tight">
            <section class="card"><div class="card-h"><div><h3>Risers</h3><p class="sub">vs the week before</p></div></div>${mini(risers, (r) => `▲ ${r.move} to #${r.rank}`, wk === S.weeks[0] ? 'Movement starts in Week 2.' : 'Nobody moved up.')}</section>
            <section class="card"><div class="card-h"><div><h3>Fallers</h3><p class="sub">vs the week before</p></div></div>${mini(fallers, (r) => `▼ ${-r.move} to #${r.rank}`, wk === S.weeks[0] ? 'Movement starts in Week 2.' : 'Nobody moved down.')}</section>
            <section class="card"><div class="card-h"><div><h3>Underrated</h3><p class="sub">Power rank above standings</p></div></div>${mini(under, (r) => `#${r.rank} power · ${ord(r.standRank)} in standings`, 'Nobody is ranked above their record.')}</section>
            <section class="card"><div class="card-h"><div><h3>Overrated</h3><p class="sub">Standings above power rank</p></div></div>${mini(over, (r) => `#${r.rank} power · ${ord(r.standRank)} in standings`, 'Nobody is ranked below their record.')}</section>
          </div>
          ${chartCard({
            key: 'pw-bump', title: 'Rank, week by week', sub: `Every team’s power rank after each week. The dashed line marks Week ${wk}.`,
            legend: `<div class="filters" style="margin:0 0 8px"><label class="select"><span class="sr">Highlight team</span><select data-focus>${opts}</select></label></div>` + legendHl(ft),
            draw: (w) => C.bump(series, { width: w, weeks: S.weeks, highlight: fid, mark: wk, label: 'Power rank by week' }),
            table: table(['Team', ...S.weeks.map((w) => 'W' + w)], S.power.map((p) => [esc(T(p.id).short), ...series.find((x) => x.id === p.id).ranks])),
          })}
        </div>
      </div>
      </div>

      <section class="card" id="how" style="margin-top:14px">
        <div class="card-h"><div><h3>How this works</h3><p class="sub">The page reads these numbers straight from the model, so this is exactly what it does.</p></div></div>
        <dl class="how">
          <div><dt><span>Resume</span><b class="num">${Math.round((W.resume / wsum) * 100)}%</b></dt><dd>Season all-play win % (${Math.round(cfg.resume.allPlay * 100)}%) and real win % (${Math.round(cfg.resume.record * 100)}%)</dd></div>
          <div><dt><span>Form</span><b class="num">${Math.round((W.form / wsum) * 100)}%</b></dt><dd>All-play win % over the last ${cfg.formWeeks} weeks</dd></div>
          <div><dt><span>Lineup health</span><b class="num">${Math.round((W.roster / wsum) * 100)}%</b></dt><dd>Starters who are Out, on IR or on bye count fully against a team, questionable starters ${Math.round(cfg.roster.penalty.Q * 100)}%. Kickers and defenses count half. A problem with a healthy, eligible sub on the bench counts ${Math.round(cfg.roster.fixableShare * 100)}%. Only the latest week has a roster snapshot (Week ${S.rosterWeek + 1}).</dd></div>
          <div><dt><span>Outlook</span><b class="num">${Math.round((W.outlook / wsum) * 100)}%</b></dt><dd>How soft the next ${cfg.outlookGames} opponents are (1 minus their all-play win %), from the real schedule</dd></div>
        </dl>
        <p class="sub" style="margin-top:10px">Score = weighted average × 100. When a part has no data for a week, it drops out and the rest are rescaled. <b>Underrated / overrated</b>: power rank ${cfg.gapLabel}+ spots from the standings. Standings use wins, then points for, like Yahoo. Player-by-player points aren’t loaded yet, so the model can’t see bench points or individual flops.</p>
      </section>

      <div class="pitch-h"><div class="eyebrow acc-e">Season storylines</div><h2>Who’s good, who’s lucky, who’s cooked</h2></div>
      <div class="grid grid-2">
        ${chartCard({
          key: 'pw-luck', title: 'Luck index', sub: 'Real wins minus wins expected from all-play. Right = lucky.',
          draw: (w) => C.hbars([...S.teams].sort((a, b) => b.luck - a.luck).map((t) => ({ id: t.id, label: t.short, emoji: t.emoji, value: t.luck, text: sign(t.luck), tipHtml: `<b>${esc(t.name)}</b><div class="tt-row"><span>Record</span><span>${rec(t)}</span></div><div class="tt-row"><span>Expected</span><span>${f1(t.expW)} wins</span></div>` })), { width: w, diverging: true, highlight: fid, muted: true, label: 'Luck index' }),
          table: table(['Team', 'Wins', 'Expected', 'Luck'], [...S.teams].sort((a, b) => b.luck - a.luck).map((t) => [esc(t.name), t.w, f1(t.expW), sign(t.luck)])),
        })}
        ${pfpaCard('pw-pfpa', fid)}
        <section class="card">
          <div class="card-h"><div><h3>Wins vs median</h3><p class="sub">What if every week also counted a win for beating the league median?</p></div></div>
          <div class="table-wrap"><table class="t"><thead><tr><th>Team</th><th>Real</th><th>With median</th><th>Move</th></tr></thead><tbody>
          ${ms.map((r) => `<tr class="${state.me === r.id ? 'is-me' : ''}"><td class="team"><span class="rank">${r.rank}</span><a href="#/team/${r.id}">${badge(T(r.id))}<span>${esc(T(r.id).short)}</span></a></td><td>${rec(T(r.id))}</td><td><b>${r.w}-${r.l}</b></td><td>${r.move > 0 ? `<span class="move up">▲ ${r.move}</span>` : r.move < 0 ? `<span class="move down">▼ ${-r.move}</span>` : '<span class="move flat">–</span>'}</td></tr>`).join('')}
          </tbody></table></div>
        </section>
      </div>`;
  }

  /* PF vs PA with named quadrants; shared by Power and the Stats Lab. */
  function pfpaCard(key, fid) {
    const avg = S.leagueAvg * S.lastWeek;
    const quad = (t) => (t.pf >= avg ? (t.pa >= avg ? 'Robbed' : 'Legit') : t.pa >= avg ? 'Cooked' : 'Frauds');
    return chartCard({
      key, title: 'Points for vs points against', sub: `Crosshair at the league average (${f2(avg)}). Legit: score a lot, give up little. Robbed: score a lot, give up a lot. Cooked: score little, give up a lot. Frauds: score little, give up little.`,
      draw: (w) => C.scatter(S.teams.map((t) => ({ id: t.id, label: t.short, sub: rec(t), x: t.pf, y: t.pa, tipHtml: `<b>${esc(t.name)}</b> · ${quad(t)}<div class="tt-row"><span>Points for</span><span>${f2(t.pf)}</span></div><div class="tt-row"><span>Points against</span><span>${f2(t.pa)}</span></div><div class="tt-row"><span>Record</span><span>${rec(t)}</span></div>` })), {
        width: w, height: w < 420 ? 360 : 340, highlight: fid, meanX: avg, meanY: avg, xTitle: 'Points for', yTitle: 'Points against',
        quadrants: [{ x: 'r', y: 't', text: 'Robbed' }, { x: 'r', y: 'b', text: 'Legit' }, { x: 'l', y: 't', text: 'Cooked' }, { x: 'l', y: 'b', text: 'Frauds' }], label: 'Points for versus points against',
      }),
      table: table(['Team', 'PF', 'PA', 'Quadrant', 'Record'], [...S.teams].sort((a, b) => b.pf - a.pf).map((t) => [esc(t.name), f2(t.pf), f2(t.pa), quad(t), rec(t)])),
    });
  }

  /* ---- Playoffs ---- */
  function pagePlayoffs() {
    const field = S.playoffTeams;
    const picks = state.picks || {};
    const npicks = Object.keys(picks).length;
    const P = S.playoffs(picks, field);
    if (!P.exact) return `<h1 class="section-title">Playoffs</h1><div class="empty">The remaining schedule isn’t loaded, so only the conservative clinch math is available on the Standings page.</div>`;
    const rows = [...S.standings].sort((a, b) => P.teams[b.id].odds - P.teams[a.id].odds || a.rank - b.rank);
    const oddsTxt = (x, st) => (st === 'clinched' ? 'In' : st === 'eliminated' ? 'Out' : x > 0.995 ? '>99%' : x < 0.005 ? '<1%' : Math.round(x * 100) + '%');
    const need = (t, r) => {
      if (r.status === 'clinched') return 'Clinched';
      if (r.status === 'eliminated') return 'Eliminated';
      if (npicks) return 'Alive';
      if (r.clinchWins === 1) return 'One more win clinches';
      if (r.clinchWins === 2) return 'Win out to clinch';
      if (r.odds > 0) return 'Needs help';
      return 'Needs help and tiebreak luck';
    };
    const list = rows.map((t, i) => {
      const r = P.teams[t.id];
      return `<a class="row-link${state.me === t.id ? ' is-me-row' : ''}" href="#/team/${t.id}">
        <span class="rank">${t.rank}</span>${badge(t)}
        <span class="grow"><span class="name">${esc(t.name)}</span><span class="meta">${rec(t)} · ${need(t, r)}</span>
          <span class="odds" aria-hidden="true"><i style="width:${Math.round(r.odds * 100)}%"></i></span></span>
        <span class="right big num">${oddsTxt(r.odds, r.status)}</span></a>`;
    }).join('');
    const weeks = [...new Set(P.games.map((g) => g.week))];
    const games = weeks.map((w) => `<div class="eyebrow" style="margin:14px 0 6px">Week ${w}</div>` + P.games.filter((g) => g.week === w).map((g) => {
      const A = T(g.a), B = T(g.b);
      const pct = { [g.a]: Math.round(g.pA * 100), [g.b]: 100 - Math.round(g.pA * 100) };
      const btn = (t) => `<button data-pick-game="${g.key}" data-winner="${t.id}" aria-pressed="${g.pick === t.id}" aria-label="${esc(t.name)} wins, ${pct[t.id]}% chance"><span class="pk-name">${t.emoji} ${esc(t.short)}</span><span class="pk-pct num">${g.pick ? (g.pick === t.id ? 'Picked' : '') : pct[t.id] + '%'}</span></button>`;
      return `<div class="pickrow" role="group" aria-label="${esc(A.name)} vs ${esc(B.name)}">${btn(A)}<span class="pk-v" aria-hidden="true">vs</span>${btn(B)}</div>`;
    }).join('')).join('');
    return `
      <h1 class="section-title">Playoff machine</h1>
      <p class="section-sub">${S.left} weeks left · top ${field} of 12 make it · real Week ${weeks.join('-')} pairings</p>
      ${whatIfBanner()}
      <div class="grid grid-2">
        <section class="card">
          <div class="card-h"><div><h3>${npicks ? 'With your picks' : 'Playoff odds'}</h3><p class="sub">${npicks ? `${plural(npicks, 'game')} picked; the rest play out by the odds` : 'Every remaining outcome, weighted by each team’s scoring'}</p></div></div>
          <div class="list">${list}</div>
        </section>
        <section class="card">
          <div class="card-h"><div><h3>Pick the winners</h3><p class="sub">Percentages are win chances from season scoring. Tap a team to lock in the win; tap again to undo.</p></div>${npicks ? '<button class="link" data-picks-reset>Reset</button>' : ''}</div>
          ${games}
        </section>
      </div>
      <p class="sub" style="margin-top:14px"><b>Clinched</b> and <b>Eliminated</b> hold in every possible outcome, even if every tie in wins breaks the wrong way, so a points swing can’t undo them. <b>Odds</b> run all ${2 ** P.games.filter((g) => !g.pick).length} ways the open games can go, each weighted by the two teams’ season averages and swings; ties go to projected points for, which is how Yahoo breaks standings ties.</p>`;
  }

  /* ---- History ---- */
  function pageHistory() {
    const H = [...S.history].sort((a, b) => b.year - a.year);
    const rings = S.teams.filter((t) => t.rings).sort((a, b) => b.rings - a.rings || a.name.localeCompare(b.name));
    const R = S.records;
    const rr = (label, g, val) => `<div class="tl-row"><div class="grow" style="flex:1;min-width:0"><div class="eyebrow">${label}</div><div style="font-weight:750">${T(g.team).emoji} ${esc(T(g.team).name)}</div><div class="sub">Week ${g.week} vs ${esc(T(g.opp).short)}</div></div><div class="big num" style="font-weight:850;font-size:20px">${val}</div></div>`;
    return `
      <h1 class="section-title">History</h1>
      <p class="section-sub">Sixteen seasons of MFFL, 2011 to now</p>
      <div class="grid grid-2">
        <section class="card">
          <div class="card-h"><div><h3>Champions</h3><p class="sub">${esc(D.historyNote || '')}</p></div></div>
          <div class="timeline">${H.map((h) => {
            const t = h.champion && T(h.champion);
            const body = t ? `${badge(t)}<a class="grow" href="#/team/${t.id}" style="flex:1;font-weight:750">${esc(t.name)}</a><span class="chip acc">Champion</span>`
              : h.status === 'current' ? `<span class="badge">🏈</span><span style="flex:1;font-weight:750">Season XVI in progress</span><span class="chip ink">Live</span>`
              : h.status === 'unknown' ? `<span class="badge">?</span><span class="muted" style="flex:1">Champion unconfirmed</span>`
              : `<span class="badge">🏆</span><span class="muted" style="flex:1">Former member</span>`;
            const roman = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI'][h.year - 2011];
            return `<div class="tl-row"><div class="tl-year"><b>${h.year}</b><span>${roman}</span></div>${body}</div>`;
          }).join('')}</div>
        </section>
        <div class="grid" style="align-content:start">
          <section class="card">
            <div class="card-h"><div><h3>Rings leaderboard</h3><p class="sub">Current teams only</p></div></div>
            ${rings.map((t) => `<a class="ring-row" href="#/team/${t.id}">${badge(t)}<span style="font-weight:750">${esc(t.name)}</span><span class="ring-icons" aria-label="${plural(t.rings, 'ring')}">${'<i></i>'.repeat(t.rings)}</span></a>`).join('')}
          </section>
          <section class="card">
            <div class="card-h"><div><h3>2026 record book</h3><p class="sub">Through Week ${S.lastWeek}</p></div></div>
            <div class="timeline">
              ${rr('Highest score', R.high, f2(R.high.pts))}
              ${rr('Lowest score', R.low, f2(R.low.pts))}
              ${rr('Biggest blowout', R.blowout, '+' + f2(R.blowout.margin))}
              ${rr('Closest win', R.closest, '+' + f2(R.closest.margin))}
              ${rr('Highest score in a loss', R.highLoss, f2(R.highLoss.pts))}
              ${rr('Lowest score in a win', R.lowWin, f2(R.lowWin.pts))}
              ${rr('Furthest above projection', R.bestVsProj, sign(R.bestVsProj.vsProj, f2))}
            </div>
          </section>
        </div>
      </div>`;
  }

  /* ---- Settings ---- */
  function pageSettings() {
    const s = D.settings;
    const sc = s.scoring;
    const yd = s.vsYahooDefault;
    const kv = (rows) => `<div class="kv">${rows.map(([k, v, d]) => `<div>${k}${d ? `<span class="def">Yahoo default: ${esc(d)}</span>` : ''}</div><div>${v}</div>`).join('')}</div>`;
    const dflt = (k) => (yd[k] ? yd[k].replace(/^.*\(Yahoo\s*/, '').replace(/\)$/, '') : null);
    const c = state.commish;
    const teamsOpts = `<option value="">No team picked</option>` + S.standings.map((t) => `<option value="${t.id}" ${state.me === t.id ? 'selected' : ''}>${t.emoji} ${esc(t.name)}</option>`).join('');
    return `
      <h1 class="section-title">League settings</h1>
      <p class="section-sub">${esc(s.format)}</p>
      <div class="grid grid-2">
        <section class="card">
          <div class="card-h"><div><h3>This phone</h3><p class="sub">Saved on this device only</p></div></div>
          <div class="switch"><span>My team</span><label class="select"><span class="sr">My team</span><select data-me-select>${teamsOpts}</select></label></div>
          <div class="switch"><span>Appearance</span><div class="seg" role="group" aria-label="Appearance">${['auto', 'light', 'dark'].map((m) => `<button data-theme-set="${m}" aria-pressed="${state.theme === m}">${m === 'auto' ? 'Auto' : m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div></div>
        </section>
        <section class="card commish">
          <div class="card-h"><div><span class="chip acc">Commissioner mode</span><h3 style="margin-top:8px">Try a rule before we vote on it</h3><p class="sub">Changes the standings and playoff picture on this phone only. Nobody else sees it.</p></div></div>
          <label class="switch"><span><b>Median game</b><br><span class="sub">Each week, a second W or L for beating half the league</span></span><input type="checkbox" data-commish="median" ${c.median ? 'checked' : ''}></label>
          <div class="switch"><span><b>Playoff teams</b><br><span class="sub">Real setting: 8</span></span><div class="seg" role="group" aria-label="Playoff teams">${[4, 6, 8].map((n) => `<button data-field="${n}" aria-pressed="${c.field === n}">${n}</button>`).join('')}</div></div>
          ${c.median || c.field !== 8 ? '<div style="display:flex;gap:8px;margin-top:6px"><a class="btn" href="#/standings">See standings</a><button class="btn ghost" data-commish-reset>Reset</button></div>' : ''}
        </section>
        <section class="card">
          <div class="card-h"><div><h3>Season</h3></div></div>
          ${kv([
            ['Teams', '12'],
            ['Regular season', `Weeks 1-${s.regularSeasonWeeks}`],
            ['Playoffs', `${s.playoffs.teams} teams, Weeks ${s.playoffs.weeks[0]}-${s.playoffs.weeks[s.playoffs.weeks.length - 1]}`],
            ['Reseeding', s.playoffs.reseeding ? 'Yes' : 'No'],
            ['Standings tiebreaker', esc(s.standingsTiebreaker || 'Points for')],
            ['Tied playoff game', esc(s.playoffs.tiebreaker)],
            ['Draft', `${esc(s.draft.type)}, ${new Date(s.draft.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`],
            ['Trade deadline', new Date(s.trades.deadline + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })],
            ['Trade review', esc(s.trades.review)],
            ['Waivers', `${esc(s.waivers.type)}, ${esc(s.waivers.period)}`],
            ['Injured to IR directly', s.waivers.injuredDirectToIR ? 'Yes' : 'No'],
          ])}
        </section>
        <section class="card">
          <div class="card-h"><div><h3>Roster</h3></div></div>
          ${kv([
            ['Starters', s.roster.starters.join(', ')],
            ['Bench', String(s.roster.bench)],
            ['Injured reserve', String(s.roster.ir)],
          ])}
        </section>
        <section class="card">
          <div class="card-h"><div><h3>Offense scoring</h3><p class="sub">Full PPR</p></div></div>
          ${kv([
            ['Passing yards', `1 per ${sc.offense.passYdsPerPoint}`],
            ['Passing TD', sc.offense.passTD],
            ['Interception', sc.offense.int, dflt('int')],
            ['Rushing yards', `1 per ${sc.offense.rushYdsPerPoint}`],
            ['Rushing TD', sc.offense.rushTD],
            ['Reception', sc.offense.reception, dflt('reception')],
            ['Receiving yards', `1 per ${sc.offense.recYdsPerPoint}`],
            ['Receiving TD', sc.offense.recTD],
            ['Return yards', `1 per ${sc.offense.returnYdsPerPoint}`, dflt('returnYds')],
            ['Return TD', sc.offense.returnTD],
            ['2-point conversion', sc.offense.twoPoint, dflt('twoPoint')],
            ['Fumble lost', sc.offense.fumbleLost],
          ])}
        </section>
        <section class="card">
          <div class="card-h"><div><h3>Kicker and defense</h3></div></div>
          ${kv([
            ['FG made', `1 per ${sc.kicker.fgYdsPerPoint} yards`, dflt('fgYds')],
            ['FG missed', sc.kicker.fgMissedAnyDistance, dflt('fgMissed')],
            ['PAT made', sc.kicker.patMade],
            ['PAT missed', sc.kicker.patMissed, dflt('patMissed')],
            ['Sack', sc.defense.sack],
            ['Interception', sc.defense.int],
            ['Fumble recovery', sc.defense.fumbleRecovery],
            ['Defensive TD', sc.defense.td],
            ['Safety', sc.defense.safety, dflt('safety')],
            ['Blocked kick', sc.defense.blockedKick, dflt('blockedKick')],
            ['Kick/punt return TD', sc.defense.kickPuntReturnTD, dflt('kickPuntReturnTD')],
            ...sc.defense.pointsAllowed.map((p) => [`Points allowed ${p.range}`, p.pts, dflt({ '14-20': 'pa14to20', '21-27': 'pa21to27', '28-34': 'pa28to34' }[p.range] || '')]),
          ])}
        </section>
      </div>
      <p class="sub" style="margin-top:14px">Not a cash league. Rules shown are the real 2026 Yahoo settings.</p>`;
  }

  /* ---------------- Shell: nav, sheets, router ---------------- */
  const icons = {
    home: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/></svg>',
    standings: '<svg viewBox="0 0 24 24"><path d="M5 20V10M12 20V4M19 20v-7"/></svg>',
    matchups: '<svg viewBox="0 0 24 24"><path d="M7 4v16M17 4v16M3 12h18"/></svg>',
    stats: '<svg viewBox="0 0 24 24"><path d="M3 17l5-6 4 4 8-9"/><path d="M3 21h18"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></svg>',
  };
  const routes = {
    '': { title: 'Home', render: pageHome, nav: 'home' },
    standings: { title: 'Standings', render: pageStandings, nav: 'standings' },
    matchups: { title: 'Matchups', render: pageMatchups, nav: 'matchups' },
    stats: { title: 'Stats Lab', render: pageStats, nav: 'stats' },
    teams: { title: 'Teams', render: pageTeams, nav: 'more' },
    team: { title: 'Team', render: pageTeam, nav: 'more' },
    power: { title: 'Power rankings', render: pagePower, nav: 'more' },
    playoffs: { title: 'Playoff machine', render: pagePlayoffs, nav: 'standings' },
    history: { title: 'History', render: pageHistory, nav: 'more' },
    settings: { title: 'League settings', render: pageSettings, nav: 'more' },
  };
  const moreLinks = [
    ['teams', '👥', 'Teams', 'All 12 rosters and team pages'],
    ['power', '⚡', 'Power rankings', 'The model, every week, plus group-chat blurbs'],
    ['playoffs', '🎯', 'Playoff machine', 'Clinch math, odds and pick the last two weeks'],
    ['history', '🏆', 'History', 'Champions and rings since 2011'],
    ['settings', '⚙️', 'League settings', 'Scoring, rules, commissioner mode'],
  ];

  function shell() {
    document.body.innerHTML = `
      <a class="sr" href="#main">Skip to content</a>
      <header class="topbar"><div class="topbar-in">
        <a class="brand" href="#/" aria-label="MFFL home">MFFL<span class="xvi">XVI</span></a>
        <nav class="topnav" aria-label="Main">
          ${[['', 'Home'], ['standings', 'Standings'], ['matchups', 'Matchups'], ['stats', 'Stats Lab'], ['power', 'Power'], ['playoffs', 'Playoffs'], ['teams', 'Teams'], ['history', 'History'], ['settings', 'Settings']].map(([r, l]) => `<a href="#/${r}" data-route="${r}">${l}</a>`).join('')}
        </nav>
        <div class="top-actions"><button class="me-btn" data-open-picker aria-label="Pick your team"></button></div>
      </div></header>
      <main id="main" tabindex="-1"></main>
      <footer class="foot"><span>MFFL · Season XVI · Data through Week <span data-lastweek></span></span><span>Demo for 2027 · Not affiliated with Yahoo</span></footer>
      <nav class="botnav" aria-label="Main"><div class="botnav-in">
        <a href="#/" data-nav="home">${icons.home}<span>Home</span></a>
        <a href="#/standings" data-nav="standings">${icons.standings}<span>Standings</span></a>
        <a href="#/matchups" data-nav="matchups">${icons.matchups}<span>Matchups</span></a>
        <a href="#/stats" data-nav="stats">${icons.stats}<span>Stats</span></a>
        <button data-nav="more" data-open-more aria-haspopup="dialog">${icons.more}<span>More</span></button>
      </div></nav>
      <div class="tooltip" role="tooltip" id="tt"></div>
      <div class="scrim" hidden></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" hidden></div>
      <div class="toast" role="status" aria-live="polite"></div>`;
    $('[data-lastweek]').textContent = S.lastWeek;
    renderMeBtn();
  }

  function renderMeBtn() {
    const b = $('.me-btn');
    const t = state.me && T(state.me);
    b.innerHTML = t ? `<span class="badge is-me">${t.emoji}</span><span class="t">${esc(t.short)}</span>` : `<span class="badge">＋</span><span class="t">My team</span>`;
  }

  let lastFocus = null;
  function openSheet(html) {
    const sheet = $('.sheet');
    const scrim = $('.scrim');
    lastFocus = document.activeElement;
    sheet.innerHTML = `<div class="grab"></div>${html}`;
    sheet.hidden = false;
    scrim.hidden = false;
    sheet.style.transform = '';
    document.documentElement.classList.add('lock');
    requestAnimationFrame(() => { sheet.classList.add('on'); scrim.classList.add('on'); });
    const first = sheet.querySelector('button, a');
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 50);
  }
  function closeSheet() {
    const sheet = $('.sheet');
    const scrim = $('.scrim');
    if (sheet.hidden) return;
    sheet.classList.remove('on');
    scrim.classList.remove('on');
    sheet.style.transform = '';
    document.documentElement.classList.remove('lock');
    setTimeout(() => { sheet.hidden = true; scrim.hidden = true; }, 230);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  function openPicker() {
    openSheet(`<h2 id="sheet-title">Which team is yours?</h2><p class="sub">Your team shows in orange on every chart. Saved on this phone.</p>
      <div class="pick-grid">${S.standings.map((t) => `<button class="pick" data-pick="${t.id}" aria-pressed="${state.me === t.id}"><span class="badge">${t.emoji}</span>${esc(t.name)}</button>`).join('')}</div>
      ${state.me ? '<div style="margin-top:12px"><button class="btn ghost" data-pick="">Clear my team</button></div>' : ''}`);
  }
  function openMore() {
    openSheet(`<h2 id="sheet-title">More</h2>
      <div class="more-list">${moreLinks.map(([r, ico, l, d]) => `<a href="#/${r}" data-close><span class="ico">${ico}</span><span>${l}<small>${d}</small></span></a>`).join('')}</div>`);
  }

  let toastTimer = 0;
  function toast(msg) {
    const el = $('.toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 1800);
  }
  function showText(title, text, note) {
    openSheet(`<h2 id="sheet-title">${esc(title)}</h2>${note ? `<p class="sub">${esc(note)}</p>` : ''}
      <textarea class="post-text" readonly rows="14" aria-label="${esc(title)}">${esc(text)}</textarea>
      <div class="pr-actions" style="margin-top:12px"><button class="btn acc" data-copy-text>Copy</button><button class="btn ghost" data-close>Done</button></div>`);
  }
  async function copyText(text, label) {
    try {
      if (!navigator.clipboard || !window.isSecureContext) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      toast(label || 'Copied. Paste it in the group chat.');
    } catch (err) {
      showText('Copy for group chat', text, 'Your browser blocked the copy button. Press and hold the text, then Select All and Copy.');
      const ta = $('.post-text');
      if (ta) { ta.focus(); ta.select(); }
    }
  }
  function setPick(key, winner) {
    const p = { ...state.picks };
    if (!winner || p[key] === winner) delete p[key];
    else p[key] = winner;
    state.picks = p;
    store.set('picks', p);
    route(true);
  }

  function setTheme(m) {
    state.theme = m;
    store.set('theme', m);
    if (m === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', m);
    syncThemeColor();
    route(true);
  }
  function setMe(id) {
    state.me = id || null;
    store.set('me', state.me);
    state.focus = null;
    renderMeBtn();
    route(true);
  }

  function parse() {
    const h = location.hash.replace(/^#\/?/, '');
    const [name, arg] = h.split('/');
    return { name: routes[name] ? name : '', arg: arg ? decodeURIComponent(arg) : undefined };
  }
  let lastRoute = '';
  let navFresh = false;
  const scrollMemo = new Map();
  function syncThemeColor() {
    const page = getComputedStyle(document.documentElement).getPropertyValue('--page').trim();
    $$('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', page));
  }
  function route(keepScroll) {
    const r = parse();
    const def = routes[r.name];
    charts = {};
    lastWidths = new Map();
    hideTip();
    const main = $('main');
    main.innerHTML = `<div class="view">${def.render(r.arg)}</div>`;
    const key = r.name + '/' + (r.arg || '');
    const title = r.name === 'team' && T(r.arg) ? T(r.arg).name : def.title;
    document.title = r.name === '' ? 'MFFL · This is what our league could be' : `${title} · MFFL`;
    $$('[data-nav]').forEach((a) => a.toggleAttribute('aria-current', false));
    $$(`[data-nav="${def.nav}"]`).forEach((a) => a.setAttribute('aria-current', 'page'));
    $$('[data-route]').forEach((a) => {
      const on = a.dataset.route === r.name || (r.name === 'team' && a.dataset.route === 'teams');
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    drawCharts(true);
    if (!keepScroll && key !== lastRoute) {
      const y = navFresh ? 0 : scrollMemo.get(location.hash) || 0;
      window.scrollTo(0, y);
    }
    navFresh = false;
    lastRoute = key;
    const wb = $('.weekbar [aria-current="true"]');
    if (wb) wb.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  /* ---------------- Tooltip ---------------- */
  let tipEl = null;
  let tipOwner = null;
  function showTip(el, x, y) {
    const tt = $('#tt');
    if (tipEl && tipEl !== el) tipEl.classList.remove('on');
    tipEl = el;
    if (el.classList.contains('band')) el.classList.add('on');
    tt.innerHTML = el.getAttribute('data-tip');
    tt.classList.add('on');
    const r = tt.getBoundingClientRect();
    const vw = window.innerWidth;
    let left = x - r.width / 2;
    left = Math.max(8, Math.min(vw - r.width - 8, left));
    let top = y - r.height - 14;
    if (top < 60) top = y + 18;
    tt.style.left = left + 'px';
    tt.style.top = top + 'px';
  }
  function hideTip() {
    const tt = $('#tt');
    if (tt) tt.classList.remove('on');
    if (tipEl) tipEl.classList.remove('on');
    tipEl = null;
    tipOwner = null;
  }

  /* ---------------- Events ---------------- */
  function bind() {
    let prevHash = location.hash;
    window.addEventListener('scroll', () => scrollMemo.set(location.hash, window.scrollY), { passive: true });
    window.addEventListener('hashchange', () => { scrollMemo.set(prevHash, scrollMemo.get(prevHash) || 0); prevHash = location.hash; closeSheet(); route(); });
    bindGestures();
    let rt;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => drawCharts(false), 120); });
    window.addEventListener('scroll', () => { if (tipOwner !== 'mouse') hideTip(); }, { passive: true });
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onMq = () => { if (state.theme === 'auto') route(true); };
      if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
    }

    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.target.closest && e.target.closest('[data-tip]');
      if (el) { tipOwner = 'mouse'; showTip(el, e.clientX, e.clientY); }
      else if (tipOwner === 'mouse') hideTip();
    });
    document.addEventListener('focusin', (e) => {
      const el = e.target.closest && e.target.closest('[data-tip]');
      if (el && el.getBoundingClientRect) { const r = el.getBoundingClientRect(); tipOwner = 'focus'; showTip(el, r.left + r.width / 2, r.top); }
    });
    document.addEventListener('focusout', () => { if (tipOwner === 'focus') hideTip(); });

    document.addEventListener('click', (e) => {
      const t = e.target;
      const tipTarget = t.closest('[data-tip]');
      if (tipTarget && !t.closest('a')) {
        if (tipEl === tipTarget && tipOwner === 'tap') hideTip();
        else { tipOwner = 'tap'; showTip(tipTarget, e.clientX, e.clientY); }
        return;
      } else if (tipOwner === 'tap') hideTip();

      const nav = t.closest('a[href^="#/"]');
      if (nav) {
        navFresh = true;
        // Tapping the tab you're already on scrolls back to the top, like iOS.
        const target = nav.getAttribute('href').replace(/^#\/?/, '').replace(/\/$/, '');
        if (target === lastRoute.replace(/\/$/, '')) {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          closeSheet();
          return;
        }
      }
      if (t.closest('[data-open-picker]')) { e.preventDefault(); openPicker(); return; }
      if (t.closest('[data-open-more]')) { e.preventDefault(); openMore(); return; }
      if (t.closest('.scrim')) { closeSheet(); return; }
      const pick = t.closest('[data-pick]');
      if (pick) { closeSheet(); setMe(pick.dataset.pick); return; }
      if (t.closest('[data-close]')) { closeSheet(); return; }
      const sm = t.closest('[data-set-me]');
      if (sm) { setMe(state.me === sm.dataset.setMe ? null : sm.dataset.setMe); return; }
      const tg = t.closest('[data-toggle-table]');
      if (tg) {
        const box = tg.nextElementSibling;
        const open = box.hidden;
        box.hidden = !open;
        tg.setAttribute('aria-expanded', String(open));
        tg.textContent = open ? 'Hide table' : 'Show table';
        return;
      }
      const th = t.closest('th[data-sort]');
      if (th) { sortBy(th.dataset.sort); return; }
      const ts = t.closest('[data-theme-set]');
      if (ts) { setTheme(ts.dataset.themeSet); return; }
      const fb = t.closest('[data-field]');
      if (fb) { state.commish = { ...state.commish, field: +fb.dataset.field }; saveCommish(); return; }
      if (t.closest('[data-commish-reset]')) { state.commish = { median: false, field: 8 }; saveCommish(); return; }
      if (t.closest('[data-copy-post]') && lastPost) { copyText(lastPost.text); return; }
      if (t.closest('[data-preview-post]') && lastPost) { showText(`Week ${lastPost.week + 1} power rankings post`, lastPost.text, 'Exactly what the copy button sends.'); return; }
      const ct = t.closest('[data-copy-team]');
      if (ct && lastPost) { const row = lastPost.teams.find((x) => x.id === ct.dataset.copyTeam); if (row) copyText(lastPost.block(row), 'Copied ' + T(row.id).name + '.'); return; }
      if (t.closest('[data-copy-text]')) { const ta = $('.post-text'); if (ta) copyText(ta.value); return; }
      const pg = t.closest('[data-pick-game]');
      if (pg) { setPick(pg.dataset.pickGame, pg.dataset.winner); return; }
      if (t.closest('[data-picks-reset]')) { state.picks = {}; store.set('picks', {}); route(true); return; }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeSheet(); hideTip(); }
      const th = e.target.closest && e.target.closest('th[data-sort]');
      if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sortBy(th.dataset.sort); }
    });
    document.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches('[data-focus]')) { state.focus = t.value; route(true); }
      if (t.matches('[data-me-select]')) setMe(t.value);
      if (t.matches('[data-commish="median"]')) { state.commish = { ...state.commish, median: t.checked }; saveCommish(); }
    });
  }
  /* Swipe down on a sheet to close it; swipe sideways on Matchups to change week. */
  function bindGestures() {
    let sx = 0, sy = 0, dy = 0, dragging = false, mode = null, startT = 0;
    document.addEventListener('touchstart', (e) => {
      const p = e.touches[0];
      sx = p.clientX; sy = p.clientY; dy = 0; startT = Date.now();
      const sheet = e.target.closest && e.target.closest('.sheet');
      if (sheet && sheet.scrollTop <= 0) mode = 'sheet';
      else if (e.target.closest && e.target.closest('[data-swipe-weeks]')) mode = 'weeks';
      else mode = null;
      dragging = false;
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (mode !== 'sheet') return;
      const p = e.touches[0];
      dy = p.clientY - sy;
      if (dy > 6 && Math.abs(dy) > Math.abs(p.clientX - sx)) {
        dragging = true;
        const sheet = $('.sheet');
        sheet.classList.add('dragging');
        sheet.style.transform = `translateY(${dy}px)`;
      }
    }, { passive: true });
    document.addEventListener('touchend', (e) => {
      const p = e.changedTouches[0];
      if (mode === 'sheet') {
        const sheet = $('.sheet');
        sheet.classList.remove('dragging');
        if (dragging && (dy > 110 || (dy > 40 && Date.now() - startT < 250))) closeSheet();
        else sheet.style.transform = '';
      } else if (mode === 'weeks') {
        const dx = p.clientX - sx;
        const ddy = p.clientY - sy;
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(ddy) * 1.8) {
          const box = $('[data-swipe-weeks]');
          const wk = +box.dataset.swipeWeeks;
          const base = box.dataset.swipeBase || 'matchups';
          const min = +(box.dataset.swipeMin || 1);
          const next = dx < 0 ? wk + 1 : wk - 1;
          if (next >= min && next <= S.lastWeek) { location.hash = '#/' + base + '/' + next; }
        }
      }
      mode = null; dragging = false;
    }, { passive: true });
  }

  function sortBy(key) {
    if (state.sort.key === key) state.sort = { key, dir: -state.sort.dir };
    else state.sort = { key, dir: 1 };
    route(true);
    const th = $(`th[data-sort="${key}"]`);
    if (th) th.focus({ preventScroll: true });
  }
  function saveCommish() {
    store.set('commish', state.commish);
    rebuild();
    route(true);
  }

  shell();
  bind();
  if (state.theme !== 'auto') document.documentElement.setAttribute('data-theme', state.theme);
  syncThemeColor();
  route();
})();
