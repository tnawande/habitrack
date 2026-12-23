// Every request to the server goes through send().

export async function send(method, path, body = {}) {
  // Send the user's own date, since the server may be in another time zone.
  const options = { method };
  if (method !== "GET") {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(`/api${path}?today=${toISO(new Date())}`, options);
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  if (response.status === 401 && location.pathname !== "/") {
    location.href = "/"; // the login expired
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong on the server. Try again.");
  return data;
}

// Dates are "2026-12-23" strings in the user's time zone. toISOString() would
// give the date in UTC, which is wrong in the evening in Ontario.
export function toISO(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
}
