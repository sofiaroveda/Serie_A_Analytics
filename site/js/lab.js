// Data lab: our two models side by side with the bookmakers, this season's scoreboard,
// and the 12-season walk-forward backtest.
import { loadData, formatDate, percent, el, probs, probabilityBar, outcomeLegend, enableTooltips, showError } from "./common.js";
import { RESULT_TO_OUTCOME, OUTCOMES, groupByDate, matchdayStatus, matchUrl } from "./match.js";
import { kitBadge } from "./teams.js";
import { setUpStrip } from "./strip.js";

// Forecasters shown for each match: key prefix in the data files and label
const FORECASTERS = [
  { prefix: "p", key: "market", label: "Bookmakers" },
  { prefix: "dc", key: "dc", label: "Goals model" },
  { prefix: "elo", key: "elo", label: "Elo" },
];
const GAP_WORTH_MENTIONING = 0.05; // 5 percentage points

let allMatches = [];

async function main() {
  enableTooltips();
  try {
    const [summary, matches, backtest, statsBacktest] = await Promise.all([
      loadData("summary"), loadData("matches"), loadData("backtest"), loadData("stats_backtest"),
    ]);
    allMatches = matches;
    document.getElementById("updated").textContent = `Updated ${formatDate(summary.generated_at.slice(0, 10))}.`;
    setUpStrip({ matches, total: summary.matchdays, next: summary.current_matchday, onShow: renderMatchday });
    renderScoreboard(summary);
    renderBacktest(backtest);
    renderHitRates(backtest);
    renderStatsBacktest(statsBacktest);
  } catch (error) {
    showError(document.querySelector("main"), error);
  }
}

// ---------- Match by match ----------

function renderMatchday(n) {
  const container = document.getElementById("matchday");
  const matches = allMatches.filter((m) => m.matchday === n);
  const intro = el("div", "matchday-intro");
  intro.append(el("span", "muted small", "Home win · draw · away win, in %. Green = what happened. Tap a match for its page."), outcomeLegend());
  container.replaceChildren(el("h2", "", matchdayStatus(n, matches)), intro);

  const table = el("table", "compare");
  const head = el("tr");
  head.append(el("th", "team", "Match"));
  for (const { label } of FORECASTERS) head.append(el("th", "", label));
  head.append(el("th", "gap-head", "Biggest gap"));
  const thead = el("thead");
  thead.append(head);
  const body = el("tbody");
  for (const [date, dayMatches] of groupByDate(matches)) {
    for (const match of dayMatches) body.append(comparisonRow(match, formatDate(date)));
  }
  table.append(thead, body);
  const wrap = el("div", "table-wrap");
  wrap.append(table);
  container.append(wrap);
}

/** One match: teams and score, then each forecaster's home / draw / away chances, then the biggest gap. */
function comparisonRow(match, dateLabel) {
  const happened = match.status === "played" ? RESULT_TO_OUTCOME[match.result] : null;
  const tr = el("tr");
  const cell = el("td", "team");
  const link = el("a", "compare-match");
  link.href = matchUrl(match);
  const teams = el("span", "compare-teams");
  const score = match.status === "played" ? `${match.home_goals}–${match.away_goals}` : "v";
  teams.append(kitBadge(match.home_team), ` ${match.home_team} `, el("strong", "", score), ` ${match.away_team} `, kitBadge(match.away_team));
  link.append(teams, el("span", "muted small", dateLabel));
  cell.append(link);
  tr.append(cell);

  for (const { prefix, label } of FORECASTERS) {
    const p = probs(match, prefix);
    const td = el("td", "chances");
    td.dataset.label = label; // shown above the numbers on phones, where the header row is hidden
    if (!p) {
      td.append(el("span", "muted small", "–"));
      td.title = "Odds not published yet";
    } else {
      td.append(probabilityBar(p, match, label, happened));
      const numbers = el("span", "chance-numbers");
      OUTCOMES.forEach((o, i) => {
        if (i) numbers.append(" · ");
        numbers.append(el("span", o === happened ? "hit" : "", Math.round(p[o] * 100)));
      });
      td.append(numbers);
    }
    tr.append(td);
  }
  tr.append(gapCell(match));
  return tr;
}

/** Where the goals model and the bookmakers differ most: "+8 Inter" (our model higher), or "–" if within 5 points. */
function gapCell(match) {
  const td = el("td", "gap");
  td.dataset.label = "Biggest gap";
  const model = probs(match, "dc");
  const market = probs(match, "p");
  if (!model || !market) {
    td.classList.add("none");
    td.append(el("span", "muted", "–"));
    return td;
  }
  const biggest = OUTCOMES.reduce((a, b) => (Math.abs(model[a] - market[a]) >= Math.abs(model[b] - market[b]) ? a : b));
  const points = Math.round(model[biggest] * 100) - Math.round(market[biggest] * 100); // match the % shown
  if (Math.abs(points) < GAP_WORTH_MENTIONING * 100) {
    td.classList.add("none");
    td.append(el("span", "muted", "–"));
    td.title = "Model and bookmakers within 5 points on every outcome";
    return td;
  }
  const outcome = biggest === "draw" ? "Draw" : biggest === "home" ? match.home_team : match.away_team;
  td.append(el("strong", "", `${points > 0 ? "+" : "−"}${Math.abs(points)}`), ` ${outcome}`);
  td.title = `Our goals model rates ${biggest === "draw" ? "a draw" : `${outcome} winning`} ${points > 0 ? "higher" : "lower"} ` +
    `than the bookmakers (${percent(model[biggest])} vs ${percent(market[biggest])})`;
  return td;
}

// ---------- This season's scoreboard ----------

function renderScoreboard(summary) {
  const board = summary.scoreboard;
  const container = document.getElementById("scoreboard");
  if (!board) {
    container.append(el("p", "empty", "No matches played yet this season."));
    return;
  }
  const rows = FORECASTERS.map(({ key, label }) => [label, board[`${key}_rps`], board[`${key}_hit_rate`]])
    .filter(([, value]) => value !== undefined)
    .sort((a, b) => a[1] - b[1]);
  const list = el("ol", "leaderboard");
  for (const [label, value, hits] of rows) {
    const item = el("li");
    item.append(el("span", "", label), el("span", "num muted small", `${percent(hits)} right`), el("span", "num", `RPS ${value.toFixed(4)}`));
    list.append(item);
  }
  container.append(list, el("p", "muted small",
    `Over ${board.matches} matches, ranked by Ranked Probability Score (lower is better). This early in the season the order is mostly luck.`));
}

// ---------- 12 seasons of testing ----------

/** Corners, cards and shots: our average miss vs always guessing the league average (lower is better). */
function renderStatsBacktest(data) {
  const body = document.getElementById("stats-body");
  let matches = 0;
  for (const s of Object.values(data.stats)) {
    matches = Math.max(matches, s.matches);
    const better = s.mae_model < s.mae_baseline;
    const tr = el("tr");
    tr.append(
      el("td", "team", s.label),
      el("td", better ? "pts" : "", s.mae_model.toFixed(2)),
      el("td", better ? "" : "pts", s.mae_baseline.toFixed(2)),
      el("td", "", `${percent(s.hit_rate_model)} (over ${s.line})`),
    );
    body.append(tr);
  }
  document.getElementById("stats-note").textContent =
    `Test seasons ${data.seasons.replace("-", " to ")}, about ${matches.toLocaleString("en-GB")} matches per stat. ` +
    "Bold = the more accurate of the two. Cards depend a lot on the referee, which our model doesn't know.";
}

function renderHitRates(backtest) {
  const labels = { ...backtest.forecasters, base_rates: "Always home" };
  const keys = Object.keys(labels);
  const head = document.getElementById("hits-head");
  head.append(el("th", "team", "Season"));
  for (const key of keys) head.append(el("th", "", labels[key]));
  const body = document.getElementById("hits-body");
  for (const row of [...backtest.seasons, backtest.overall]) {
    const isTotal = row === backtest.overall;
    const highest = Math.max(...keys.map((k) => row.hit_rate[k]));
    const tr = el("tr", isTotal ? "total" : "");
    tr.append(el("td", "team", isTotal ? "All seasons" : row.season));
    for (const key of keys) tr.append(el("td", row.hit_rate[key] === highest ? "pts" : "", `${(row.hit_rate[key] * 100).toFixed(1)}%`));
    body.append(tr);
  }
}

function renderBacktest(backtest) {
  const { overall, forecasters } = backtest;
  const keys = Object.keys(forecasters);
  const models = keys.filter((k) => k !== "base_rates" && k !== "pinnacle");
  const best = models.reduce((a, b) => (overall[a] <= overall[b] ? a : b));
  // Share of the bookmakers' improvement over guessing that our best model achieves
  const share = (overall.base_rates - overall[best]) / (overall.base_rates - overall.pinnacle);

  const stats = document.getElementById("backtest-stats");
  for (const [value, label] of [
    [overall[best].toFixed(4), `${forecasters[best]}, our best, ${overall.season}`],
    [overall.pinnacle.toFixed(4), "Pinnacle closing odds"],
    [percent(share), `of the bookmakers' edge over guessing that our ${forecasters[best].toLowerCase()} captures`],
  ]) {
    const box = el("div", "stat");
    box.append(el("div", "stat-value", value), el("div", "stat-label", label));
    stats.append(box);
  }

  const head = document.getElementById("backtest-head");
  head.append(el("th", "team", "Season"), el("th", "hide-narrow", "Matches"));
  for (const key of keys) head.append(el("th", "", forecasters[key]));

  const body = document.getElementById("backtest-body");
  for (const row of [...backtest.seasons, overall]) {
    const isTotal = row === overall;
    const lowest = Math.min(...keys.map((k) => row[k]));
    const tr = el("tr", isTotal ? "total" : "");
    tr.append(el("td", "team", isTotal ? "All seasons" : row.season));
    tr.append(el("td", "hide-narrow", row.matches.toLocaleString("en-GB")));
    for (const key of keys) tr.append(el("td", row[key] === lowest ? "pts" : "", row[key].toFixed(4))); // bold = most accurate
    body.append(tr);
  }
}

main();
