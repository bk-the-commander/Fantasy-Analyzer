# MFFL website: build brief

The working brief for building the MFFL league site. Decisions below were made
by the commissioner on 2026-12-05. Items marked **PENDING** are waiting on input.

## Goal

A mobile-first fantasy football league website for MFFL, a 12-team league in
its 16th season (currently on Yahoo). Phase 1 is a polished, clickable **demo**
whose home page is the pitch ("This is what MFFL could be": what is built, a
Yahoo comparison, the roadmap, two ways to run 2027) and that pitches moving the league off Yahoo for the 2027 season. League mates
open it from an iMessage link on their iPhones, so it must look better than
Yahoo on a phone and show a clean preview card in iMessage. The edge over
Yahoo is **depth of stats**: charts, trends and bragging-rights numbers.

## Decisions

| Topic | Decision |
| --- | --- |
| Scope | Demo first: real 2026 data built in, no logins, no live lineup setting. Logins and live scoring are phase 2. |
| Address | Free, and about the league only: no personal name or username in the link. **PENDING:** final address (see "Hosting"). |
| Names | Team names only. No owner names anywhere: site, data files or code. |
| Weekly scores | Real: from Yahoo scoreboard screenshots, Weeks 1-12 (in the data file). |
| Player stats | Real 2026 NFL game-by-game stats, scored in MFFL scoring. |
| Theme | Follows the phone's light/dark setting, with a toggle. |
| Palette | "Night game under the lights" (commissioner left it to the designer, 2026-12-05): turf green and chalk white at the core, **pylon orange** as the single accent (your team, leaders, key actions). Greys for every other team in charts. |
| Logos | Round emoji badges per team, swappable for images later. |
| Settings page | Commissioner mode: everyone sees the rules; a switch lets the commissioner change scoring and watch standings and charts recalculate (on that device only in the demo). |
| History | Champions by season, from the commissioner. Former members are not named. |
| League rules | From Yahoo settings (in the data file): 14-week regular season; 8-team playoffs Weeks 15-17 with reseeding; rolling waivers; trade deadline Nov 28; offline draft; not a cash league, so no payouts on the site. |

## League facts (source of truth; never invent beyond these)

- Data file: `mffl/data/league_2026_wk13.json`: 12 teams, standings through
  Week 12 (W-L, points for), and every roster (starters, bench, IR) as of Week 13.
- Lineup: QB, RB, RB, WR, WR, TE, W/R/T FLEX, K, DEF; 5 bench; 1 IR.
- Full league settings and scoring (with Yahoo defaults for comparison): `settings` in the data file.
- Scoring: full PPR. Pass yds 1/25, pass TD 4, INT -2; rush/rec yds 1/10, TD 6;
  reception 1; return yds 1/25, return TD 6; 2-pt 3; fumble lost -2.
  K: FG 1 point per 10 yards of distance, PAT 1, any missed FG or PAT -1.
  DEF: sack 1, INT 2, fumble recovery 2, TD 6, safety 3, blocked kick 3,
  ST return TD 4; points allowed 0 = 10, 1-6 = 7, 7-13 = 4, 14-20 = 2,
  21-27 = 1, 28-34 = 0, 35+ = -4.
- Rings (current teams): The Tribe 3, HardHittin'RyanC 3, the saints 3,
  No hamstrings 2, The FN's 1. Njigba please has 0: titles won under a previous manager
  belong to "Former member". Never guess a ring count or champion.

## Data rules

- Real numbers only where the site states facts. Anything not yet real is
  labeled "Demo data" on screen.
- The league fact-checks everything: totals must reconcile (weekly scores sum
  to each team's points for; wins and losses match the standings).

## Pages

1. **Home**: this week's matchups, standings snapshot, top performer, auto
   "storylines" (luckiest/unluckiest team, streaks, blowouts, close calls,
   biggest bench blunder).
2. **Standings**: W-L, PF, PA, streak, playoff picture, all-play record,
   expected wins, luck.
3. **Matchups**: any week; box scores starter by starter; bench points left behind.
4. **Team pages**: roster, weekly scores, best/worst week, position strengths.
5. **Players**: game log and per-game chart for every rostered player.
6. **Stats Lab**: the chart hub.
7. **Power rankings**: weekly, with movement arrows.
8. **History**: champions, rings, all-time records.
9. **League settings**: scoring, roster, rules, commissioner mode.

## Charts (the hook)

Points per week by team; points for vs against (luck); expected vs actual
wins; all-play record; weekly score heatmap; position breakdown per team;
bench points wasted; consistency (boom/bust); player game logs; playoff odds.

## Design

Sports-editorial: big numbers, tight type, generous spacing, no clutter, no
ads. Every screen works one-handed on an iPhone. Fast on cellular.

## Tech

Static site (no server, no logins in phase 1), hosted free. Tested at phone
sizes in light and dark before every release.

## Hosting

Wanted: a free address about the league only, e.g. `mffl-league.github.io`.
That needs a free GitHub organization named for the league; the
commissioner creates it, then the site moves there. **PENDING**

## Done when

The link opens from iMessage on an iPhone with a preview card, every page and
chart works, the numbers match Yahoo, and it looks like a product, not a
hobby project.

## How to build and check

`python3 mffl/build.py` writes `site/js/data.js` and `dist/mffl.html` (the
whole site in one file). Open `site/index.html` or `dist/mffl.html` in a
browser. Every page and click path was tested at iPhone size in light and
dark mode before release.
