import { addDays, send, toISO } from "./api.js";
import { drawYear, format, isToday, make, mondayOf, plural, today } from "./ui.js";

const $ = (id) => document.getElementById(id);
const DAILY = 7;

let habits = [];
let openId = null; // the habit whose year is showing
let shown = today; // any day in the month (or week) on screen

const unit = (goal) => (goal === DAILY ? "day" : "week");
const goalText = (goal) => (goal === DAILY ? "every day" : `${plural(goal, "day")} a week`);

function goalSelect(goal) {
  const select = make("select");
  select.name = "goal";
  select.setAttribute("aria-label", "Goal");
  for (let n = DAILY; n >= 1; n--) select.add(new Option(goalText(n), n, false, n === goal));
  return select;
}

/* A page is one month, split into weeks. On a phone it's one week. */

const phone = matchMedia("(max-width: 640px)");

function step(direction) {
  return phone.matches
    ? addDays(shown, 7 * direction)
    : new Date(shown.getFullYear(), shown.getMonth() + direction, 1);
}

// The Monday of every week on the page. Weeks are always 7 days, so the first
// and last can include a few days from the months on either side.
function weeksShown() {
  if (phone.matches) return [mondayOf(shown)];
  const last = new Date(shown.getFullYear(), shown.getMonth() + 1, 0);
  const mondays = [];
  let monday = mondayOf(new Date(shown.getFullYear(), shown.getMonth(), 1));
  while (monday <= last) {
    mondays.push(monday);
    monday = addDays(monday, 7);
  }
  return mondays;
}

const weekDays = (monday) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

function drawTitle() {
  const month = (day) => format(day, { month: "long" });
  $("title").textContent = format(shown, { month: "long", year: "numeric" });
  $("earlier").textContent = phone.matches ? "Week before" : month(step(-1));
  $("later").textContent = phone.matches ? "Week after" : month(step(1));
  $("later").hidden = addDays(weeksShown().at(-1), 6) >= today;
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
  const thisWeek = toISO(monday) === toISO(mondayOf(today));
  const date = (day) => format(day, { month: "short", day: "numeric" });

  const head = make("tr");
  const label = make("th", "label", thisWeek ? "This week" : `${date(days[0])} to ${date(days[6])}`);
  label.scope = "col";
  head.append(label);
  for (const day of days) {
    const th = make("th", "date");
    th.scope = "col";
    th.classList.toggle("today", isToday(day));
    th.classList.toggle("outside", !phone.matches && day.getMonth() !== shown.getMonth());
    th.append(make("span", "", format(day, { weekday: "short" })), String(day.getDate()));
    head.append(th);
  }
  head.append(make("td", "count"));

  const thead = make("thead");
  const body = make("tbody");
  thead.append(head);
  body.append(...habits.map((habit) => drawHabit(habit, monday)));
  const table = make("table", "week");
  table.append(thead, body);
  return table;
}

function drawHabit(habit, monday) {
  const done = new Set(habit.days);
  const met = metGoal(habit, done, monday);
  const row = make("tr", `c${habit.color}`);

  const name = make("th", "name", habit.name);
  name.scope = "row";
  row.append(name);

  for (const day of weekDays(monday)) {
    const isDone = done.has(toISO(day));
    const cell = make("td", "day");
    cell.classList.toggle("done", isDone);
    cell.classList.toggle("met", met);
    cell.classList.toggle("today", isToday(day));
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

  const total = countDone(done, monday);
  const count = total >= habit.goal ? "done" : monday <= today ? `${total} of ${habit.goal}` : "";
  row.append(make("td", "count", count));
  return row;
}

/* The list of habits, with streaks and a line to add a new one. */

function drawList() {
  const head = make("tr");
  for (const [className, text] of [["label", "Habits"], ["goal", "Goal"], ["number streak", "Streak"], ["number best", "Best"]]) {
    const th = make("th", className, text);
    th.scope = "col";
    head.append(th);
  }
  const thead = make("thead");
  thead.append(head);

  const body = make("tbody");
  for (const habit of habits) {
    const row = make("tr", `habit c${habit.color}`);
    const name = make("th", "name");
    name.scope = "row";
    const open = make("button", "open", habit.name);
    open.dataset.key = `open ${habit.id}`;
    open.setAttribute("aria-expanded", openId === habit.id);
    open.onclick = () => {
      openId = openId === habit.id ? null : habit.id;
      draw();
    };
    name.append(open);
    row.append(
      name,
      make("td", "goal", goalText(habit.goal)),
      make("td", "number streak", plural(habit.streak, unit(habit.goal))),
      make("td", "number", habit.best_streak),
    );
    body.append(row);
    if (habit.id === openId) body.append(drawDetails(habit));
  }
  body.append(drawAdd());

  const table = make("table", "list");
  table.append(thead, body);
  return table;
}

/* The row that opens under a habit: its year, and a form to change it. */

function drawHabitYear(habit) {
  const done = new Set(habit.days);
  return drawYear(`${habit.name} over the last 52 weeks`, (day) =>
    done.has(toISO(day)) ? "done" : metGoal(habit, done, mondayOf(day)) ? "met" : "");
}

function recordText({ goal, reached, total, days }) {
  if (!days.length) return "Nothing filled in yet.";
  const [y, m, d] = days[0].split("-").map(Number);
  const since = format(new Date(y, m - 1, d), { month: "long", day: "numeric", year: "numeric" });
  if (!total) return `Started ${since}.`;
  return goal === DAILY
    ? `Done on ${reached} of ${plural(total, "day")} since ${since}.`
    : `Reached the goal in ${reached} of ${plural(total, "week")} since ${since}.`;
}

function drawDetails(habit) {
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
    attempt(async () => {
      const goal = Number(form.elements.goal.value);
      replaceHabit(await send("PATCH", `/habits/${habit.id}`, { name: name.value, goal }));
    });
  };

  const cell = make("td");
  cell.colSpan = 4;
  cell.append(drawHabitYear(habit), make("p", "record", recordText(habit)), form);
  const row = make("tr", `details c${habit.color}`);
  row.append(cell);
  return row;
}

/* New habits are typed into the next empty line of the list. */

function drawAdd() {
  const name = make("input");
  name.name = "name";
  name.maxLength = 40;
  name.required = true;
  name.placeholder = habits.length ? "Add a habit" : "Write your first habit here";
  name.setAttribute("aria-label", "New habit");
  const select = goalSelect(DAILY);
  const button = make("button", "", "Add");
  // The fields sit inside the table but belong to the form above it.
  for (const field of [name, select, button]) field.setAttribute("form", "add");

  const cell = make("td");
  cell.colSpan = 4;
  const line = make("div");
  line.append(name, select, button);
  cell.append(line);
  const row = make("tr", "add");
  row.append(cell);
  return row;
}

function draw() {
  const focused = document.activeElement?.dataset?.key; // keep keyboard users in place
  drawTitle();
  const weeks = habits.length ? weeksShown().map(drawWeek) : [];
  $("chart").replaceChildren(...weeks, drawList());
  if (focused) document.querySelector(`[data-key="${focused}"]`)?.focus();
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
    document.querySelector(`[data-key="${habit.id} ${day}"]`)?.focus();
  });
  button.disabled = false;
}

function deleteHabit(habit) {
  if (!confirm(`Delete "${habit.name}" and every day you filled in? This can't be undone.`)) return;
  attempt(async () => {
    await send("DELETE", `/habits/${habit.id}`);
    habits = habits.filter((h) => h.id !== habit.id);
    draw();
  });
}

$("add").onsubmit = (event) => {
  event.preventDefault();
  const { name, goal } = event.target.elements;
  attempt(async () => {
    habits.push(await send("POST", "/habits", { name: name.value, goal: Number(goal.value) }));
    draw();
    $("add").elements.name.focus(); // ready for the next one
  });
};

$("earlier").onclick = () => {
  shown = step(-1);
  draw();
};
$("later").onclick = () => {
  shown = step(1);
  draw();
};
$("logout").onclick = async () => {
  await send("POST", "/logout").catch(() => {});
  location.href = "/";
};
phone.addEventListener("change", draw);

// Left open overnight, the page would still think it's yesterday.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !isToday(new Date())) location.reload();
});

attempt(async () => {
  habits = await send("GET", "/habits");
  draw();
});
