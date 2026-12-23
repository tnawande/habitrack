import { send } from "./api.js";

const $ = (id) => document.getElementById(id);

// The name, written in a year of squares: 7 days tall and 52 weeks wide.
// Each letter is 5 rows, and # is a filled square.
const LETTERS = {
  H: ["#...#", "#...#", "#####", "#...#", "#...#"],
  A: [".###.", "#...#", "#####", "#...#", "#...#"],
  B: ["####.", "#...#", "####.", "#...#", "####."],
  I: ["###", ".#.", ".#.", ".#.", "###"],
  T: ["#####", "..#..", "..#..", "..#..", "..#.."],
  R: ["####.", "#...#", "####.", "#..#.", "#...#"],
  C: [".####", "#....", "#....", "#....", ".####"],
  K: ["#...#", "#..#.", "###..", "#..#.", "#...#"],
};
const COLORS = 6;

const squares = Array.from({ length: 7 * 52 }, () => document.createElement("span"));
let column = 0;
[..."HABITRACK"].forEach((letter, n) => {
  const rows = LETTERS[letter];
  rows.forEach((row, y) => [...row].forEach((mark, x) => {
    if (mark === "#") squares[(column + x) * 7 + y + 1].className = `done c${n % COLORS}`;
  }));
  column += rows[0].length + 1;
});
$("cover").append(...squares);

// Click or drag to colour squares in. Starting on a filled square erases.
let brush = null;
let strokes = 0;
const paint = (x, y) => {
  const square = document.elementFromPoint(x, y);
  if (square?.parentElement === $("cover")) square.className = brush;
};
$("cover").onpointerdown = (event) => {
  brush = event.target.className ? "" : `done c${strokes++ % COLORS}`;
  paint(event.clientX, event.clientY);
};
$("cover").onpointermove = (event) => {
  if (brush !== null) paint(event.clientX, event.clientY);
};
addEventListener("pointerup", () => (brush = null));
addEventListener("pointercancel", () => (brush = null));

$("demo").onclick = async () => {
  try {
    await send("POST", "/demo");
    location.href = "/habits";
  } catch (error) {
    $("error").textContent = error.message;
  }
};

let signingUp = false;
$("switch").onclick = () => {
  signingUp = !signingUp;
  $("account-title").textContent = signingUp ? "Make an account" : "Log in";
  $("account-submit").textContent = signingUp ? "Make account" : "Log in";
  $("switch").textContent = signingUp ? "I already have one" : "Make an account";
  $("password").autocomplete = signingUp ? "new-password" : "current-password";
  $("error").textContent = "";
};

$("account").onsubmit = async (event) => {
  event.preventDefault();
  try {
    await send("POST", signingUp ? "/signup" : "/login", {
      username: $("username").value,
      password: $("password").value,
    });
    location.href = "/habits";
  } catch (error) {
    $("error").textContent = error.message;
  }
};
