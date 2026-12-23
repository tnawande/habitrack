import { addDays, send, toISO } from "./api.js";
import { drawYear, format, make, mondayOf, monthLabel, plural, today } from "./ui.js";

const $ = (id) => document.getElementById(id);
const WEEKS = 40;

// Rounds down, so 99.6% doesn't show as 100%.
const percent = ({ done, planned }) => `${Math.floor((100 * done) / planned)}%`;

function fillTable(table, headings, rows) {
  const head = make("thead");
  const line = make("tr");
  headings.forEach((heading, i) => {
    const th = make("th", i ? "number" : "", heading);
    th.scope = "col";
    line.append(th);
  });
  head.append(line);
  const body = make("tbody");
  body.append(...rows);
  table.replaceChildren(head, body);
}

function rateRow(name, rate, className = "") {
  const row = make("tr", className);
  const title = make("th", "name", name);
  title.scope = "row";
  row.append(
    title,
    make("td", "number", rate ? `${rate.done} of ${rate.planned}` : ""),
    make("td", "number", rate ? percent(rate) : "none yet"),
  );
  return row;
}

function drawRates({ weeks, months }) {
  const week = (monday) => weeks.find((w) => w.week === toISO(monday));
  const month = (first) => months.find((m) => m.month === toISO(first).slice(0, 7));
  const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const monthName = (first) => format(first, { month: "long" });
  fillTable($("rates"), ["", "Days", "Rate"], [
    rateRow("This week so far", week(mondayOf(today))),
    rateRow("Last week", week(addDays(mondayOf(today), -7))),
    rateRow(monthName(thisMonth), month(thisMonth)),
    rateRow(monthName(lastMonth), month(lastMonth)),
  ]);
}

function drawHabits({ habits }) {
  fillTable($("habits"), ["", "Days", "Rate"],
    habits.map((habit) => rateRow(habit.name, habit, `swatch c${habit.color}`)));
}

// Every habit gets as many rows as its goal, so a full column means every goal
// was reached and gaps show which habit slipped.
function drawWeeks({ habits, habit_weeks }) {
  const done = new Map(habit_weeks.map((r) => [`${r.habit_id} ${r.week}`, r.done]));
  const byId = [...habits].sort((a, b) => a.id - b.id);
  const rows = byId.reduce((sum, habit) => sum + habit.goal, 0);

  const chart = make("div", "stack");
  chart.setAttribute("role", "img");
  chart.setAttribute("aria-label", `Days done toward each goal over the last ${WEEKS} weeks`);
  chart.style.setProperty("--rows", rows);
  chart.style.setProperty("--weeks", WEEKS);
  for (let i = 0; i < WEEKS; i++) {
    const monday = addDays(mondayOf(today), -7 * (WEEKS - 1 - i));
    let row = 2; // month names are in row 1
    for (const habit of byId) {
      const count = done.get(`${habit.id} ${toISO(monday)}`) ?? 0;
      for (let n = habit.goal; n >= 1; n--) {
        const square = make("span", n <= count ? `done c${habit.color}` : "");
        square.classList.toggle("left", i === 0);
        square.classList.toggle("top", row === 2);
        square.style.gridArea = `${row++} / ${i + 1}`;
        square.title = `${habit.name}, week of ${format(monday, { month: "short", day: "numeric" })}: ${count} of ${habit.goal}`;
        chart.append(square);
      }
    }
    const label = monthLabel(monday, i + 1);
    if (label) chart.append(label);
  }
  $("weeks").replaceChildren(chart);
}

// Four shades, compared with the busiest day of the year.
function drawHeatmap({ days }) {
  const most = Math.max(...Object.values(days));
  const count = (day) => days[toISO(day)] ?? 0;
  $("year").replaceChildren(drawYear(
    "Habits done each day over the last 52 weeks",
    (day) => (count(day) ? `s${Math.ceil((4 * count(day)) / most)}` : ""),
    (day) => `: ${plural(count(day), "habit")}`,
  ));
}

try {
  const data = await send("GET", "/progress");
  const started = data.weeks.length > 0;
  $("empty").hidden = started;
  $("progress").hidden = !started;
  if (started) {
    drawRates(data);
    drawHabits(data);
    drawWeeks(data);
    drawHeatmap(data);
  }
} catch (error) {
  $("error").textContent = error.message;
}
