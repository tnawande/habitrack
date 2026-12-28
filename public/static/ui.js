// Pieces used by both the chart and the Progress page.
import { addDays, toISO } from "./api.js";

export const today = new Date();
export const isToday = (day) => toISO(day) === toISO(today);
export const mondayOf = (day) => addDays(day, -((day.getDay() + 6) % 7)); // getDay() starts on Sunday

export const format = (date, options) => date.toLocaleDateString("en-CA", options);
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// make("td", "name", "Gym") gives <td class="name">Gym</td>. Text is set with
// textContent, so a habit named "<script>" is just text.
export function make(tag, className = "", text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== "") element.textContent = text;
  return element;
}

// A month's name goes above the week that contains its 1st.
export function monthLabel(monday, column) {
  const sunday = addDays(monday, 6);
  if (sunday.getDate() > 7) return null;
  const label = make("small", "", format(sunday, { month: "short" }));
  label.style.gridColumn = column;
  return label;
}

// 52 weeks of squares. classFor(day) picks how each one is coloured.
export function drawYear(description, classFor, titleFor = () => "") {
  const year = make("div", "year");
  year.setAttribute("role", "img");
  year.setAttribute("aria-label", description);
  const first = addDays(mondayOf(today), -51 * 7);
  for (let week = 0; week < 52; week++) {
    const monday = addDays(first, week * 7);
    for (let i = 0; i < 7; i++) {
      const day = addDays(monday, i);
      const square = make("span", day > today ? "future" : classFor(day));
      square.dataset.day = toISO(day);
      square.title = format(day, { weekday: "short", month: "short", day: "numeric" }) + titleFor(day);
      year.append(square);
    }
    const label = monthLabel(monday, week + 1);
    if (label) year.append(label);
  }
  return year;
}
