# Serie A Analytics

**Live site: https://sofiaroveda.github.io/Serie_A_Analytics/**

A forecasting project: my own models put a probability on every Serie A match, the rest of the season is simulated 10,000 times, and everything is tested honestly against the betting market. The site updates itself within hours of each match.

It is an analysis project, not a betting product.

## In 60 seconds

- **Two models built from scratch in Python**: an Elo rating system and a Dixon-Coles goals model (attack and defence strengths, fitted by weighted maximum likelihood with an exact gradient).
- **Tested walk-forward over 12 seasons (4,378 matches)**: every forecast uses only data from before its match, enforced by an automated test. All settings were tuned on earlier seasons.
- **The honest result**: the goals model gets about **85% of the way from no skill to the sharpest bookmaker** (Pinnacle's closing odds), but does not beat it. That is expected: the market knows about injuries and team news.

  | Forecast | Ranked Probability Score (lower is better) | Picks the right result |
  |---|---|---|
  | No skill (base rates) | 0.2316 | 42.2% |
  | Elo | 0.1960 | 53.4% |
  | **Goals model** | **0.1946** | **54.1%** |
  | Pinnacle closing odds | 0.1881 | 55.2% |

- **Season simulation**: 10,000 Monte Carlo seasons give each team's chance of the title, the top 4 and relegation, with the uncertainty level calibrated on past seasons and Serie A's real tie-break rules.
- **Runs itself**: a GitHub Actions pipeline (every 2 hours) downloads results, refits the models, checks the data and republishes the site. Forecasts are saved to an append-only public record before kick-off, and CI blocks any edit to a past prediction.

## What's on the site

| Page | What it shows |
|---|---|
| Matches | Every match by matchday: our prediction, the result and a plain-English verdict; the season's talking points |
| Match pages | A written report generated from the data, goals, stats (shots, xG, corners, cards), past meetings |
| Table | Current standings, the predicted final table, and a **"what if?" simulator** that re-runs 10,000 seasons in the browser |
| Market | Every team's title / top-4 / relegation chances tracked like share prices after each matchday |
| Upsets | The Surprise Index: every result ranked by how unlikely our pre-match prediction made it ("1 in 10"), who pulls off and suffers upsets, and a check that upsets happen as often as our chances say |
| Team pages | Price chart and biggest moves, form, ratings, next matches |
| How it works | The methods in plain English, and how often each one is right |
| Data lab | Our models side by side with the bookmakers, and the full backtest |

## How it's built

- **Python** (pandas, NumPy, SciPy, pytest): data pipeline, models, evaluation, simulation. 98 tests.
- **Website**: plain HTML, CSS and JavaScript, no framework; charts drawn as SVG by hand.
- **Automation and hosting**: GitHub Actions and GitHub Pages, free tier.
- The maths, a worked example, the tuning and all results: [docs/model-guide.md](docs/model-guide.md).

```
pipeline/   download and clean data, Elo, Dixon-Coles, simulation, evaluation, reports, export
tests/      pytest, including the no-look-ahead test
site/       the website; site/data/ is written by the pipeline
predictions/  the append-only prediction record
docs/       the model guide
.github/workflows/  scheduled update (every 2 hours) and deploy
```

## Run it yourself

Requires Python 3.11+.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
python -m pipeline.data      # download all seasons since 2005/06 and clean them
python -m pipeline.export    # run the models and write the site's data
pytest                       # run the tests
python3 tools/serve.py       # preview the site at http://localhost:8000
```

`python -m pipeline.elo`, `python -m pipeline.dixon_coles` and `python -m pipeline.simulate` re-run the tuning and backtests.

## Data and credits

- Results, odds and match statistics: [football-data.co.uk](https://www.football-data.co.uk/), free of charge.
- Matchday numbers, fixtures and goal scorers: [openfootball](https://github.com/openfootball) (public domain).
- Latest results within hours of the final whistle: data provided by [football-data.org](https://www.football-data.org/) (free plan; optional `FOOTBALL_DATA_ORG_KEY`).
- Not affiliated with Lega Serie A or any club. Team colours are shown only to make teams easy to recognise.

## About me

Built by Sofia, a materials science and engineering student at Imperial College London, as a project in forecasting, data analysis and building things that run on their own.

---

# Project notes

Reference documentation for working on the project: data sources, model settings, design rules and the roadmap. Update this section when a decision changes.

## Principles

- **Analysis, not betting.** No tips, no affiliate links, no "sure bets" language. A hypothetical "value" analysis is fine only if clearly labelled as hypothetical, with the caveat that the market is hard to beat and past results don't predict future ones.
- **Walk-forward only.** Every forecast uses only matches played before it. `tests/conftest.py::assert_no_lookahead` scrambles results on or after a cut date and checks earlier predictions don't change; every model is tested with it.
- **Report results honestly.** The models are not expected to beat the sharpest bookmaker. Never tune on the test seasons to make numbers look better.
- **Respect data terms.** Never scrape Transfermarkt or any site that forbids it; if a source's terms are unclear, don't use it until they're checked. No API keys or secrets in the repository: they go in GitHub Actions secrets.
- No paid service, account or API without a deliberate decision first.

## Data sources

**football-data.co.uk** (free): results, odds and match stats per season.
- Season file: `https://www.football-data.co.uk/mmz4281/{season}/I1.csv` (`{season}` like `2425` for 2024/25; Serie B is `I2`). Upcoming fixtures with odds: `fixtures.csv` (all leagues, filter `Div == "I1"`; can have zero Serie A rows between rounds).
- Columns used: `Date`, `HomeTeam`, `AwayTeam`, `FTHG`, `FTAG`, `FTR`; Pinnacle `PSH/PSD/PSA` and closing `PSCH/PSCD/PSCA`; market average and Bet365 odds; shots, shots on target, corners, fouls, cards; xG from 2026/27.
- Raw CSVs are saved to `data/raw/` untouched; all cleaning happens in code. A team-name table (`data/team_names.csv`) maps spelling variants to one name.
- Coverage (checked Sep 2026): 22 seasons from 2005/06, 8,030 matches. Pinnacle closing odds cover 2012/13 to 14 Jan 2026 only. Market-average and Bet365 closing odds exist from 2019/20.

**openfootball** (public domain): official matchday numbers and the full fixture list, `https://raw.githubusercontent.com/openfootball/football.json/master/{2026-27}/it.1.json` (from 2014-15), plus goal scorers from its text files when volunteers add them.
- Joined to football-data by (season, home team, away team), which is unique per season, so postponed matches keep their official matchday. Deriving matchdays from dates fails in 12 of 22 seasons because of postponements.
- `check_schedule_matches_results` stops the pipeline if a played match is missing from the schedule or the two sources disagree on a score.

**football-data.org** (free plan): scores within hours of the final whistle, since football-data.co.uk adds a round a day or two after it ends.
- `pipeline/live_results.py` fills only the gap: matches football-data.co.uk doesn't have yet get the score, with odds and stats blank until it catches up. Once both sources have a match, the scores must agree or the pipeline stops. Rows carry a `source` column.
- Terms: non-commercial, one app / one domain, 10 requests per minute, and the visible credit "Data provided by football-data.org" (every footer, About page and this README).
- The key lives in the `FOOTBALL_DATA_ORG_KEY` GitHub Actions secret. Without it the source is skipped.

Downloads are retried twice (after 10 and 30 seconds) before an update gives up.

## Models

Season split (`pipeline/evaluate.py`): warm-up 2005/06-2007/08, tuning 2008/09-2013/14, test 2014/15-2025/26.

**Elo** (`pipeline/elo.py`; `python -m pipeline.elo` re-runs tuning and backtest)
- World Football Elo goal-difference multiplier; ratings recorded per date before any same-day update; carried across seasons with regression to the mean, promoted teams start below average.
- An ordered logit turns the rating gap into home/draw/away chances, refitted each season on earlier seasons only.
- Tuned: K = 10, home advantage 0 (the logit thresholds absorb it), regression 0.3, promoted gap 50.

**Dixon-Coles goals model** (`pipeline/dixon_coles.py`; `python -m pipeline.dixon_coles`)
- Attack and defence per team plus home advantage; Poisson goals with the low-score correction (ρ) for 0-0, 1-0, 0-1, 1-1.
- Refitted before every match date on the previous 4 years, weighted by time decay (half-life 270 days); analytic gradient, checked against a numerical one in the tests; ridge pull (2.0) towards a prior, weaker for promoted teams (promoted prior 0.3).
- Outputs a scoreline grid up to 8-8, and from it home/draw/away, over/under 2.5, both teams to score and the most likely scores.

**Results on the test seasons** (4,378 matches with Pinnacle closing odds), RPS: base rates 0.2316, Elo 0.1960, goals model 0.1946, Pinnacle 0.1881. Elo loses to Pinnacle in all 12 seasons; the goals model beats Elo in 9 of 12 and gets about 85% of Pinnacle's edge over base rates. Hit rates: Pinnacle 55.2%, goals model 54.1%, Elo 53.4%, always-home 42.2%, guessing 33.3%.

**Season simulation** (`pipeline/simulate.py`; `python -m pipeline.simulate`): 10,000 Monte Carlo seasons of the remaining fixtures with the goals model. Each run adds a random shock to team strengths (σ = 0.10, tuned on 2008/09-2013/14 by Brier score of title/top-4/relegation chances at four checkpoints). Output: expected points and chances of the title, top 4, Europe and relegation.

**Tie-breaks** (`pipeline/tiebreak.py`): head-to-head points, head-to-head goal difference, goal difference, goals scored, lots. A two-team tie for first place or across the relegation line is a play-off, simulated as a coin toss. Used by the current table, the simulation and the Market page, and mirrored in `site/js/whatif.js`.

**Stat predictions** (`pipeline/stats_model.py`): corners, yellow cards, shots and shots on target with the goals-model structure (ρ fixed at 0) and a negative binomial spread for over/under; tuned half-lives 730/365/180/365 days. Against a league-average baseline only shots are clearly better, and the site says so. `site/data/stats_backtest.json` is written offline by `python -m pipeline.stats_model`.

The formulas, a worked example, the tuning and limitations are in [docs/model-guide.md](docs/model-guide.md). Keep it updated when models or settings change.

## Market comparison

- Implied probability = 1 / decimal odds, normalised proportionally to remove the bookmaker's margin.
- Benchmark: **Pinnacle closing odds** where available (to Jan 2026). From 2026/27, football-data has no Pinnacle odds, so the benchmark is **market-average closing odds** for the same match. Over 2019/20-2025/26 the two sit about 0.5 points apart on average (log loss 0.9624 vs 0.9617), so the switch barely matters. Never use another season's odds as a benchmark: odds are per match.

## Website

Static site in `site/`: plain HTML, CSS and JavaScript (ES modules), no framework or build step. `python -m pipeline.export` writes `site/data/*.json`, which is committed so GitHub Pages can serve it. Preview locally with `python3 tools/serve.py`, a no-cache server (plain `http.server` lets browsers reuse stale files, and pages opened as files can't load the JSON).

**Pages:** Matches (`index.html`), Table (Now / Predicted / What if?), Market, Upsets, and under **More**: How it works (`model.html`), Data lab (`lab.html`), About. Team pages are `team.html?team=X`; match pages `match.html?id=...`. Shared code: `common.js`, `match.js`, `strip.js` (matchday chips), `teams.js` (kit shirts), `stocks.js`, `chart.js`.

**Design rules**
- "Floodlights" look: near-black header and hero (`--pitch: #0c1210`) with the green-white-red stripe on top, a whole pitch drawn faintly in the hero (never cut off), bright green (`--neon`) for highlights, rounded pill chips, Barlow / Barlow Condensed fonts, our own football logo.
- Flat and clean: no drop shadows, hairline borders, rows grouped in one box rather than a box each, soft tints rather than solid colour blocks in tables, sections left out rather than shown empty. The Data lab shows each matchday as one comparison table (a small block per match on phones). Rejected looks: plain white, mown-pitch stripes, a cut-off centre circle, a plain dropdown for matchdays.
- Teams are shown as **mini kit shirts** of each club's traditional home colours. **Never use the official Serie A logo or club crests** (trademarks; the site must not look official). The footer says the site is independent.
- **Keep it simple for casual fans:** the Matches page shows only our prediction (the goals model) and a plain verdict (✓ Called it / ✗ Upset / ✗ Not this time). Bookmaker and Elo comparisons live in the Data lab. Don't show a "results we called right" talking point.
- **No formulas on the site:** plain descriptions and numbers only; the maths stays in the model guide.
- Change badges read "+12%" (never "▲12", which looks like table places). On a team's page, chances are shown from that team's point of view (win / draw / lose).
- Mobile-friendly with no sideways scrolling at phone width.

**Features and how they work**
- *Matches page:* a swipeable strip of matchday chips, address `#matchday-N`, opens on the next matchday. "The story so far" cards are computed in the browser: title race, relegation battle, biggest shock (links to Upsets), in form, struggling, goal machine.
- *Prediction record:* `pipeline/ledger.py` appends forecasts for the next round to `predictions/<season>/matchday-NN.json` before kick-off. Append-only: an existing entry is never changed and nothing is recorded after kick-off (`tests/test_ledger.py`); CI checks every push. The strong proof of timing is GitHub's record of when the bot pushed, not local commit dates; the site says this plainly.
- *Market:* `market.json` is a walk-forward simulation at the start and after each completed matchday (8 or more of 10 played), via `simulate.simulate_as_of`; tracked like share prices with movers and sparklines.
- *What if?:* re-simulates 10,000 seasons in the browser with the same method as `pipeline/simulate.py`, using a seeded random generator with common random numbers so changes reflect the picks. Browser and Python agree within Monte Carlo noise.
- *Upsets (Surprise Index):* each result rated "1 in N", where N = 1 / our pre-match chance of what happened. Top 10, upsets pulled off and suffered by team, wildest and calmest matchday, and a check of how many sub-25% results happened against how many our chances implied.
- *Match pages:* a report generated from the data (`pipeline/report.py`, every sentence from a fact), stats, scorers when openfootball has them (only shown if they add up to the score), stat predictions vs actual, last meetings. Possession, line-ups and who got the cards need a paid source.
- *Link previews:* Open Graph tags on every page and `site/img/share.png` from `tools/make_share_image.py` (Pillow, `pip install -e ".[tools]"`).

## Automation

- `.github/workflows/update.yml` ("Results update") runs every 2 hours and on demand: tests, download (finished seasons cached), `pipeline.export` (also saves next-round forecasts), `python -m pipeline.check --since HEAD` (data sanity and the append-only check), then commits only if something besides `summary.json` changed and calls the deploy workflow.
- `.github/workflows/deploy.yml` deploys `site/` to GitHub Pages on every push to `main` once the tests pass, checks that no past prediction was edited, and tags CSS/JS links with the commit ID so browsers fetch fresh files. A failed Pages publish is retried once after a minute.
- If anything fails, nothing is committed or published: the live site keeps its last good data and GitHub emails the owner.
- GitHub pauses scheduled workflows after 60 days without repository activity. Bot commits keep it alive during the season; check it after the summer break.

## Conventions

- Python 3.11+, virtual environment, dependencies pinned in `pyproject.toml`. pandas, NumPy, SciPy, pytest; avoid heavy dependencies.
- Type hints and short docstrings on public functions; small, testable functions. Every model and metric has at least one test; run the tests before committing.
- Small, descriptive commits. Never commit large data dumps, secrets or build output (the site JSON is the exception).
- With collaborators: no direct pushes to `main` (a branch and a reviewed pull request each), work split by area, GitHub Issues as the to-do list.

## Roadmap

Done: data pipeline, Elo, Dixon-Coles, walk-forward backtest, the site, automation every 2 hours, season simulation, Market and team pages, the what-if simulator, the model guide, match pages, stat predictions, table tie-breaks, link previews, the Upsets page, a cleaner layout.

Next, from reader feedback (in order):
1. Accuracy over time against the bookmakers, matchday by matchday (a running average, so small samples don't jump around).
2. Over- and underperformance on team pages: actual points against the points our predictions expected, goals against xG.
3. A weekly piece written automatically from the data: what the model sees (biggest movers, the most uncertain match, where we disagree with the bookmakers).
4. A weekly shareable image for social media, posted by hand.

Later or undecided:
- The site's name (avoid "Serie A" in a domain). When renamed: `SITE_NAME` in the share-image script, the brand text, `<title>`s and `og:` tags, and the base URL.
- Visitor counts with a cookie-free service such as GoatCounter (needs an account).
- Players and transfer valuations, from a licensed source whose terms allow this use (never Transfermarkt); the key would go in GitHub Actions secrets.
- An Italian version, Serie B.
