// Days are coloured in with marker strokes. Days next to each other join into
// one line, so a streak is a line and a missed day is a gap in it.
import { addDays, toISO } from "./api.js";

// A number from 0 to 1 that looks random but never changes for the same text,
// so a stroke keeps its shape every time the chart is drawn.
function wobble(text) {
  let hash = 2166136261;
  for (const letter of text) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822519);
  return ((hash ^ (hash >>> 13)) >>> 0) / 2 ** 32;
}

function svg(className, content) {
  const template = document.createElement("template");
  template.innerHTML = `<svg class="${className}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${content}</svg>`;
  return template.content.firstChild;
}

// The part of the stroke inside one day's square. Both sides of a line between
// two days ask for the height at that same line, so the pieces always meet.
export function stroke(habitId, day, before, after) {
  const at = (date, edge) => 6 * wobble(`${habitId} ${toISO(date)} ${edge}`);
  const next = addDays(day, 1);
  const top = [20 + at(day, "top"), 20 + at(next, "top")];
  const bottom = [80 - at(day, "bottom"), 80 - at(next, "bottom")];
  const middle = [18 + at(day, "over"), 82 - at(day, "under")];

  // A marker's tip is cut at an angle, so the ends of a line slant.
  const left = before ? [0, 0] : [13, 6];
  const right = after ? [100, 100] : [94, 87];
  // Where the line ends, the ink runs a little dry and leaves a thin gap.
  const edge = (y) => right[0] - ((right[0] - right[1]) * (y - top[1])) / (bottom[1] - top[1]);
  const y = 32 + 6 * at(day, "dry");
  const gap = after ? "" : `L${edge(y)},${y} L${50 + 5 * at(day, "length")},${y + 1.5} L${edge(y + 3)},${y + 3}`;

  return svg("stroke", `<path d="M${left[0]},${top[0]} Q50,${middle[0]} ${right[0]},${top[1]} ${gap}
    L${right[1]},${bottom[1]} Q50,${middle[1]} ${left[1]},${bottom[0]} Z"/>`);
}

// Pen marks: a loop around today's date, and a tick for a week that met its goal.
export const loop = () => svg("pen loop",
  '<path d="M62,9 C30,2 5,24 7,54 C9,84 38,97 64,90 C90,83 99,56 91,34 C84,15 62,6 40,12"/>');
export const tick = () => svg("pen tick", '<path d="M14,55 C24,62 32,72 38,84 C48,54 64,30 90,13"/>');
