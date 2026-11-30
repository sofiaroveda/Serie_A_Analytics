// Upsets page: the Surprise Index. Every result is rated by how unlikely our prediction made it
// before kick-off ("1 in 10" = we gave what happened a 10% chance), then ranked.
import { loadData, formatDate, percent, el, probs, enableTooltips, showError } from "./common.js";
import { RESULT_TO_OUTCOME, chanceText, matchHeader, matchUrl } from "./match.js";
import { teamLink } from "./stocks.js";

const MAIN = "dc"; // our prediction = the goals model
const UPSET_BELOW = 0.25; // a result we gave less than a 1-in-4 chance counts as an upset
const TOP_N = 10;

/** The chance our prediction gave to what actually happened. */
function chanceOfResult(match) {
  return probs(match, MAIN)[RESULT_TO_OUTCOME[match.result]];
}

/** The Surprise Index of a result: 0.104 -> "1 in 9.6", 0.05 -> "1 in 20" (one decimal below 10). */
export function oneIn(p) {
  const n = 1 / p;
  return `1 in ${n < 10 ? n.toFixed(1).replace(/\.0$/, "") : Math.round(n)}`;
}

/**
 * Which team got more than we expected from an upset: the winner, or for a draw the
 * team we rated less likely to win (the draw was the good news for them).
 */
function beneficiary(match) {
  if (match.result === "H") return match.home_team;
  if (match.result === "A") return match.away_team;
  const p = probs(match, MAIN);
  return p.home < p.away ? match.home_team : match.away_team;
}

function sentence(match) {
  const text = chanceText(match, RESULT_TO_OUTCOME[match.result], chanceOfResult(match));
  return text[0].toUpperCase() + text.slice(1);
}

// ---------- Headline cards ----------

function renderHeadlines(rated, upsets) {
  const cards = [];
  const [top] = rated;
  cards.push(["⚡", "Biggest upset", `${top.home_team} ${top.home_goals}–${top.away_goals} ${top.away_team}`,
    `${oneIn(chanceOfResult(top))}. ${sentence(top)}.`]);
  cards.push(["🎲", "Upsets so far", `${upsets.length} of ${rated.length} results`,
    "Results we gave less than a 1-in-4 chance."]);

  // Matchdays with (almost) all games played: the wildest and calmest by average chance of what happened
  const byMatchday = new Map();
  for (const m of rated) byMatchday.set(m.matchday, [...(byMatchday.get(m.matchday) ?? []), chanceOfResult(m)]);
  const days = [...byMatchday].filter(([, ps]) => ps.length >= 8)
    .map(([md, ps]) => ({ md, avg: ps.reduce((a, b) => a + b, 0) / ps.length }));
  if (days.length >= 2) {
    const wild = days.reduce((a, b) => (b.avg < a.avg ? b : a));
    const calm = days.reduce((a, b) => (b.avg > a.avg ? b : a));
    cards.push(["🌪️", "Wildest matchday", `Matchday ${wild.md}`,
      `On average we gave what happened only a ${percent(wild.avg)} chance.`]);
    cards.push(["🧘", "Most predictable", `Matchday ${calm.md}`,
      `On average we gave what happened a ${percent(calm.avg)} chance.`]);
  }

  const grid = document.getElementById("headlines");
  for (const [icon, kicker, headline, detail] of cards) {
    const card = el("article", "point");
    const iconEl = el("span", "point-icon", icon);
    iconEl.setAttribute("aria-hidden", "true");
    card.append(iconEl, el("div", "point-kicker", kicker), el("div", "point-headline", headline), el("div", "point-detail", detail));
    grid.append(card);
  }
}

// ---------- The ranking ----------

function renderRanking(rated) {
  const list = document.getElementById("ranking");
  rated.slice(0, TOP_N).forEach((match, i) => {
    const link = el("a", "match-link");
    link.href = matchUrl(match);
    const card = el("article", "match upset");
    const top = el("div", "upset-top");
    top.append(el("span", "upset-rank", `#${i + 1}`), el("span", "muted small", `Matchday ${match.matchday} · ${formatDate(match.date)}`));
    const index = el("span", "upset-index", oneIn(chanceOfResult(match)));
    index.title = "Surprise Index: how unlikely we thought this result was before kick-off";
    top.append(index);
    card.append(top, matchHeader(match), el("p", "upset-text", `${sentence(match)}.`));
    link.append(card);
    list.append(link);
  });
}

// ---------- By team ----------

function renderTeams(rated, upsets) {
  const teams = new Map();
  const row = (team) => {
    if (!teams.has(team)) teams.set(team, { team, caused: 0, suffered: 0, chances: [] });
    return teams.get(team);
  };
  for (const m of rated) {
    row(m.home_team).chances.push(chanceOfResult(m));
    row(m.away_team).chances.push(chanceOfResult(m));
  }
  for (const m of upsets) {
    const winner = beneficiary(m);
    row(winner).caused++;
    row(winner === m.home_team ? m.away_team : m.home_team).suffered++;
  }
  const average = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const sorted = [...teams.values()].sort((a, b) =>
    b.caused - a.caused || a.suffered - b.suffered || average(a.chances) - average(b.chances));

  const body = document.getElementById("team-body");
  for (const t of sorted) {
    const tr = el("tr");
    const name = el("td", "team");
    name.append(teamLink(t.team));
    tr.append(name, el("td", "pts", String(t.caused)), el("td", "", String(t.suffered)), el("td", "", percent(average(t.chances))));
    body.append(tr);
  }
}

// ---------- Honesty check: do upsets happen as often as our chances say? ----------

function renderCheck(rated) {
  // Every outcome (home win, draw, away win) of every played match that we gave under 25%
  let outcomes = 0, expected = 0, happened = 0;
  for (const m of rated) {
    const p = probs(m, MAIN);
    for (const [outcome, chance] of Object.entries(p)) {
      if (chance >= UPSET_BELOW) continue;
      outcomes++;
      expected += chance;
      if (RESULT_TO_OUTCOME[m.result] === outcome) happened++;
    }
  }
  const box = document.getElementById("check");
  if (!outcomes) return;
  const exp = Math.round(expected);
  const verdict = Math.abs(happened - expected) <= 2 * Math.sqrt(expected)
    ? "That's within normal luck, so our long shots look about right."
    : happened < expected
      ? "Fewer than expected: so far our long shots have been a bit too generous to the underdogs. It's early in the season, so this may even out."
      : "More than expected: so far the underdogs have done better than we thought. It's early in the season, so this may even out.";
  box.append(
    el("h2", "", "Are upsets a sign the model is wrong?"),
    el("p", "", "Not by themselves. If we give something a 1-in-10 chance, it should happen about once every ten times, so a good model still sees upsets. The real test is whether they happen as often as our chances say."),
    el("p", "", `This season we rated ${outcomes} possible results below a 1-in-4 chance. If our chances are right, about ${exp} of them should have happened. ${happened} did. ${verdict}`),
  );
}

async function main() {
  enableTooltips();
  try {
    const [summary, matches] = await Promise.all([loadData("summary"), loadData("matches")]);
    document.getElementById("updated").textContent = `Updated ${formatDate(summary.generated_at.slice(0, 10))}.`;
    const rated = matches
      .filter((m) => m.status === "played" && probs(m, MAIN))
      .sort((a, b) => chanceOfResult(a) - chanceOfResult(b));
    if (!rated.length) {
      document.querySelector("main").replaceChildren(el("p", "muted", "No results yet this season."));
      return;
    }
    const upsets = rated.filter((m) => chanceOfResult(m) < UPSET_BELOW);
    renderHeadlines(rated, upsets);
    renderRanking(rated);
    renderTeams(rated, upsets);
    renderCheck(rated);
  } catch (error) {
    showError(document.querySelector("main"), error);
  }
}

main();
