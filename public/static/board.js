import { addDays, send, toISO } from "./api.js";
import { loop, stroke, tick } from "./marker.js";
import { drawYear, format, isToday, make, mondayOf, plural, today } from "./ui.js";

const $ = (id) => document.getElementById(id);
const DAILY = 7;

let habits = [];
let shown = today; // any day in the week or month on screen
let view = savedView();

// The chart opens in whichever view was used last.
function savedView() {
  try {
    const saved = localStorage.getItem("view");
    return ["week", "month", "year"].includes(saved) ? saved : "week";
  } catch {
    return "week"; // storage can be blocked
  }
}

const unit = (goal) => (goal === DAILY ? "day" : "week");
const goalText = (goal) => (goal === DAILY ? "every day" : `${plural(goal, "day")} a week`);

function goalSelect(goal) {
  const select = make("select");
  select.name = "goal";
  select.setAttribute("aria-label", "Goal");
  for (let n = DAILY; n >= 1; n--) select.add(new Option(goalText(n), n, false, n === goal));
  return select;
}

const weekDays = (monday) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));
const weeksBetween = (a, b) => Math.round((mondayOf(b) - mondayOf(a)) / (7 * 24 * 60 * 60 * 1000));

function parseDay(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/* The heading and its buttons, which move by a week or a month. */

function rangeText(monday) {
  const sunday = addDays(monday, 6);
  const date = (day) => format(day, { month: "short", day: "numeric" });
  const sameMonth = monday.getMonth() === sunday.getMonth();
  return `${date(monday)} to ${sameMonth ? sunday.getDate() : date(sunday)}`;
}

function drawTitle() {
  const isYear = view === "year";
  const start = view === "week" ? mondayOf(shown) : new Date(shown.getFullYear(), shown.getMonth(), 1);
  const now = view === "week" ? mondayOf(today) : new Date(today.getFullYear(), today.getMonth(), 1);

  $("title").textContent = isYear ? "Last 52 weeks"
    : view === "week" ? rangeText(start)
    : format(shown, { month: "long", year: "numeric" });
  $("earlier").hidden = $("later").hidden = isYear;
  $("earlier").setAttribute("aria-label", `Previous ${view}`);
  $("later").setAttribute("aria-label", `Next ${view}`);
  $("earlier").disabled = start <= firstMonday();
  $("later").disabled = start >= now;
  $("now").hidden = isYear || start >= now;
  $("now").textContent = `Back to this ${view}`;
  for (const button of document.querySelectorAll("[data-view]")) {
    button.setAttribute("aria-pressed", button.dataset.view === view);
  }
}

function move(direction) {
  if (view === "week") return scrollToWeek(target + direction);
  if (view === "year") return;
  const next = new Date(shown.getFullYear(), shown.getMonth() + direction, 1);
  const end = new Date(next.getFullYear(), next.getMonth() + 1, 0);
  if (next > today || end < firstMonday()) return;
  shown = next;
  draw();
}

function setView(next, day = shown) {
  view = next;
  shown = day > today ? today : day;
  strip = null; // built again, at the right week
  try {
    localStorage.setItem("view", view);
  } catch { /* it just won't be remembered */ }
  draw();
}

/* Week view: a strip of weeks, one per screen, that the browser scrolls and
   snaps. Every week has a place in the strip, but only the ones near the
   middle are drawn, so two years of weeks stay light. */

let strip = null;
let target = 0; // the week the strip is at, or on its way to
let width = 0; // of the strip, when it was last lined up
let settle; // timer for when scrolling has stopped

// Two years back, or further if there are older check-ins.
function firstMonday() {
  const oldest = habits.flatMap((habit) => habit.days.slice(0, 1)).sort()[0];
  const twoYears = addDays(mondayOf(today), -103 * 7);
  const first = oldest ? mondayOf(parseDay(oldest)) : twoYears;
  return first < twoYears ? first : twoYears;
}

function drawStrip() {
  const first = firstMonday();
  const total = weeksBetween(first, today) + 1;
  clearTimeout(settle);
  strip = make("div", "strip");
  for (let i = 0; i < total; i++) {
    const panel = make("div", "panel");
    panel.onclick = () => i !== target && scrollToWeek(i); // a neighbour peeking in at the edge
    strip.append(panel);
  }
  strip.onscroll = () => {
    // Changing the window's size also scrolls the strip, but nobody swiped.
    if (!strip || strip.clientWidth !== width) return;
    const index = Math.round(strip.scrollLeft / panelStep());
    const monday = addDays(first, index * 7);
    if (toISO(monday) !== toISO(mondayOf(shown))) {
      shown = monday;
      drawTitle();
      fillStrip();
    }
    clearTimeout(settle);
    settle = setTimeout(() => (target = index), 120);
  };
  target = Math.max(0, weeksBetween(first, shown));
  shown = addDays(first, target * 7);
  // Runs once it's on the page, then whenever the window changes size.
  new ResizeObserver(() => {
    if (!strip) return;
    width = strip.clientWidth;
    clearTimeout(settle);
    strip.scrollTo({ left: target * panelStep(), behavior: "instant" });
  }).observe(strip);
}

const panelStep = () => strip.children[1].offsetLeft - strip.children[0].offsetLeft;

function fillStrip(redraw = false) {
  const first = firstMonday();
  const middle = weeksBetween(first, shown);
  [...strip.children].forEach((panel, i) => {
    const near = Math.abs(i - middle) <= 2;
    if (!near) panel.replaceChildren();
    else if (redraw || !panel.firstChild) panel.replaceChildren(drawWeek(addDays(first, i * 7)));
    if (near) panel.firstChild.inert = i !== middle; // Tab stays in the week on screen
  });
}

function scrollToWeek(index) {
  target = Math.min(Math.max(index, 0), strip.children.length - 1);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  strip.scrollTo({ left: target * panelStep(), behavior: still ? "instant" : "smooth" });
}

function weekName(monday) {
  const ago = weeksBetween(monday, today);
  return ago === 0 ? "This week" : ago === 1 ? "Last week" : `${ago} weeks ago`;
}

function countDone(done, monday) {
  return weekDays(monday).filter((day) => done.has(toISO(day))).length;
}

// Everyday habits show a gap for each missed day, so only weekly goals shade.
function metGoal(habit, done, monday) {
  return habit.goal !== DAILY && countDone(done, monday) >= habit.goal;
}

function drawWeek(monday) {
  const days = weekDays(monday);
  return drawChart("week", weekName(monday), days, { weekday: "short" }, (habit, done) => {
    const total = countDone(done, monday);
    const cell = make("td", "count", total < habit.goal ? `${total}/${habit.goal}` : "");
    if (total >= habit.goal) cell.append(tick(), make("span", "hidden", "Goal reached"));
    return cell;
  });
}

/* Month view: the whole month on one chart. */

function drawMonth() {
  const last = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
  const days = Array.from({ length: last }, (_, i) => new Date(shown.getFullYear(), shown.getMonth(), i + 1));
  const table = drawChart("month", "Habits", days, { weekday: "narrow" }, (_habit, done) =>
    make("td", "count", plural(days.filter((day) => done.has(toISO(day))).length, "day")));
  const scroller = make("div", "scroller"); // on a phone the month is wider than the screen
  scroller.append(table);
  return scroller;
}

/* Year view: every habit's last 52 weeks. */

function drawYears() {
  const years = make("div", "years");
  for (const habit of habits) {
    const section = make("section", `c${habit.color}`);
    const head = make("div", "head");
    const name = make("h2");
    name.append(openButton(habit));
    head.append(name, make("span", "", goalText(habit.goal)), make("span", "number", streakText(habit)));
    section.append(head, drawHabitYear(habit));
    years.append(section);
  }
  years.onclick = (event) => {
    const { day } = event.target.dataset;
    if (day && parseDay(day) <= today) setView("week", parseDay(day));
  };
  return years;
}

const streakText = (habit) =>
  habit.streak ? `${plural(habit.streak, unit(habit.goal))} in a row` : "no streak";

function openButton(habit) {
  const open = make("button", "open", habit.name);
  open.dataset.key = `open ${habit.id}`;
  open.setAttribute("aria-haspopup", "dialog");
  open.onclick = () => openHabit(habit);
  return open;
}

/* A chart has a row per habit and a column per day. drawCount makes the cell
   at the end of a row. */

function drawChart(className, title, days, weekday, drawCount) {
  const head = make("tr");
  const label = make("th", "label", title);
  label.scope = "col";
  head.append(label);
  for (const day of days) {
    const th = make("th", "date");
    th.scope = "col";
    th.classList.toggle("today", isToday(day));
    th.classList.toggle("monday", day.getDay() === 1);
    th.append(make("span", "", format(day, weekday)), make("b", "", day.getDate()));
    if (isToday(day)) th.lastChild.append(loop());
    head.append(th);
  }
  const streak = make("th", "streak", "Streak");
  streak.scope = "col";
  head.append(make("td", "count"), streak);

  const thead = make("thead");
  const body = make("tbody");
  thead.append(head);
  body.append(...habits.map((habit) => drawHabit(habit, days, drawCount)));
  const table = make("table", className);
  table.append(thead, body);
  return table;
}

function drawHabit(habit, days, drawCount) {
  const done = new Set(habit.days);
  const row = make("tr", `c${habit.color}`);

  const name = make("th", "name");
  name.scope = "row";
  // A phone has no room for the streak column, so it goes under the name there.
  name.append(openButton(habit), make("small", "goal", goalText(habit.goal)), make("small", "streak", streakText(habit)));
  row.append(name);

  for (const day of days) {
    const isDone = done.has(toISO(day));
    const cell = make("td", "day");
    cell.classList.toggle("done", isDone);
    cell.classList.toggle("met", metGoal(habit, done, mondayOf(day)));
    cell.classList.toggle("monday", day.getDay() === 1);
    if (isDone) {
      cell.append(stroke(habit.id, day, done.has(toISO(addDays(day, -1))), done.has(toISO(addDays(day, 1)))));
    }
    if (day <= today) {
      const button = make("button");
      button.dataset.key = `${habit.id} ${toISO(day)}`;
      button.setAttribute("aria-pressed", isDone);
      button.setAttribute("aria-label",
        `${habit.name}, ${format(day, { weekday: "long", month: "long", day: "numeric" })}`);
      button.onclick = () => toggleDay(habit, toISO(day), isDone, button);
      cell.append(button);
    }
    row.append(cell);
  }
  const streak = make("td", "streak", habit.streak ? plural(habit.streak, unit(habit.goal)) : "");
  if (habit.best_streak > habit.streak) streak.append(make("small", "", `best ${habit.best_streak}`));
  row.append(drawCount(habit, done), streak);
  return row;
}

/* Clicking a habit's name opens its year, and a form to change it. */

function drawHabitYear(habit) {
  const done = new Set(habit.days);
  return drawYear(`${habit.name} over the last 52 weeks`, (day) =>
    done.has(toISO(day)) ? "done" : metGoal(habit, done, mondayOf(day)) ? "met" : "");
}

function recordText({ goal, reached, total, days }) {
  if (!days.length) return "Nothing filled in yet.";
  const since = format(parseDay(days[0]), { month: "long", day: "numeric", year: "numeric" });
  if (!total) return `Started ${since}.`;
  return goal === DAILY
    ? `Done on ${reached} of ${plural(total, "day")} since ${since}.`
    : `Reached the goal in ${reached} of ${plural(total, "week")} since ${since}.`;
}

function openHabit(habit) {
  const form = make("form", "edit");
  const name = make("input");
  name.name = "name";
  name.value = habit.name;
  name.maxLength = 40;
  name.required = true;
  name.setAttribute("aria-label", "Name");
  const remove = make("button", "link remove", "Delete habit");
  remove.type = "button";
  remove.onclick = () => deleteHabit(habit);
  form.append(name, goalSelect(habit.goal), make("button", "", "Save"), remove);
  form.onsubmit = (event) => {
    event.preventDefault();
    const goal = Number(form.elements.goal.value);
    closeAfter(async () =>
      replaceHabit(await send("PATCH", `/habits/${habit.id}`, { name: name.value, goal })));
  };

  const close = make("button", "link", "Close");
  close.onclick = () => $("habit").close();
  const head = make("div", "head");
  head.append(make("h2", "", habit.name), close);
  const best = habit.best_streak ? ` Best streak: ${plural(habit.best_streak, unit(habit.goal))}.` : "";
  const error = make("p", "error");
  error.setAttribute("role", "alert");

  $("habit").className = `c${habit.color}`;
  $("habit").replaceChildren(head, drawHabitYear(habit), make("p", "record", recordText(habit) + best), form, error);
  $("habit").showModal();
}

// Closes the habit if the change worked. If not, says why and leaves it open.
async function closeAfter(action) {
  try {
    await action();
    $("habit").close();
  } catch (error) {
    $("habit").querySelector(".error").textContent = error.message;
  }
}

function draw() {
  const focused = document.activeElement?.dataset?.key; // keep keyboard users in place
  if (!habits.length) {
    strip = null;
    $("chart").replaceChildren();
  } else if (view === "week") {
    if (!strip) {
      drawStrip();
      $("chart").replaceChildren(strip);
    }
    fillStrip(true);
  } else {
    const left = $("chart").querySelector(".scroller")?.scrollLeft;
    $("chart").replaceChildren(view === "month" ? drawMonth() : drawYears());
    const scroller = $("chart").querySelector(".scroller");
    if (scroller) {
      const now = scroller.querySelector("th.today");
      scroller.scrollLeft = left ?? (now ? now.offsetLeft - scroller.clientWidth / 2 : 0);
    }
  }
  drawTitle();
  $("controls").hidden = !habits.length;
  $("add").elements.name.placeholder = habits.length ? "Add a habit" : "Write your first habit here";
  // Only needed until the first square is filled in.
  $("hint").hidden = !habits.length || habits.some((habit) => habit.days.length);
  if (focused) document.querySelector(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
}

/* Changes */

async function attempt(action) {
  try {
    await action();
    $("error").textContent = "";
  } catch (error) {
    $("error").textContent = error.message;
  }
}

function replaceHabit(updated) {
  habits = habits.map((h) => (h.id === updated.id ? updated : h));
  draw();
}

async function toggleDay(habit, day, wasDone, button) {
  button.disabled = true; // so a double click sends one request
  await attempt(async () => {
    replaceHabit(await send(wasDone ? "DELETE" : "PUT", `/habits/${habit.id}/days/${day}`));
    const redrawn = document.querySelector(`[data-key="${habit.id} ${day}"]`);
    redrawn?.focus({ preventScroll: true });
    if (!wasDone) redrawn?.parentElement.classList.add("fresh"); // draws the stroke in
  });
  button.disabled = false;
}

function deleteHabit(habit) {
  if (!confirm(`Delete "${habit.name}" and every day you filled in? This can't be undone.`)) return;
  closeAfter(async () => {
    await send("DELETE", `/habits/${habit.id}`);
    habits = habits.filter((h) => h.id !== habit.id);
    draw();
  });
}

$("add").elements.name.after(goalSelect(DAILY));
$("add").onsubmit = (event) => {
  event.preventDefault();
  const { name, goal } = event.target.elements;
  attempt(async () => {
    habits.push(await send("POST", "/habits", { name: name.value, goal: Number(goal.value) }));
    draw();
    $("add").reset();
    $("add").elements.name.focus(); // ready for the next one
  });
};

$("earlier").onclick = () => move(-1);
$("later").onclick = () => move(1);
$("now").onclick = () => {
  if (view === "week") return scrollToWeek(strip.children.length - 1);
  shown = today;
  draw();
};
for (const button of document.querySelectorAll("[data-view]")) {
  button.onclick = () => setView(button.dataset.view);
}
document.addEventListener("keydown", (event) => {
  if (!habits.length || $("habit").open || event.target.closest("input, select") || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  move(event.key === "ArrowLeft" ? -1 : 1);
});
$("logout").onclick = async () => {
  await send("POST", "/logout").catch(() => {});
  location.href = "/";
};

// Left open overnight, the page would still think it's yesterday.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !isToday(new Date())) location.reload();
});

attempt(async () => {
  habits = await send("GET", "/habits");
  draw();
});
