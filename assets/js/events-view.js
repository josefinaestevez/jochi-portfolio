// The date, upcoming/past split, past-event cap and link rules live in events.js (see there). It is
// imported on demand, so if it fails to load only the events list shows its
// error state; the rest of the page keeps working.
async function fetchEvents() {
  const res = await fetch("assets/data/events.json");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { events } = await res.json();
  if (!Array.isArray(events)) throw new Error("Unexpected events file");
  return events;
}

function textOf(value) {
  return typeof value === "string" ? value : "";
}

function span(className, text) {
  const el = document.createElement("span");
  el.className = className;
  el.textContent = text;
  return el;
}

// Shown, but left out of the accessible name.
function decoration(className, text) {
  const el = span(className, text);
  el.setAttribute("aria-hidden", "true");
  return el;
}

function eventRow(ev, today, { eventUrl, fmtDate, isPastEvent }) {
  const venue = textOf(ev.venue);
  const loc = [textOf(ev.city), textOf(ev.country)].filter(Boolean).join(", ");

  const row = document.createElement("a");
  row.className = "event-row";
  row.classList.toggle("is-past", isPastEvent(ev, today));
  row.href = eventUrl(ev.url);
  row.target = "_blank";
  row.rel = "noopener";

  row.append(
    span("event-date", fmtDate(ev.date)),
    decoration("event-sep", "/"),
    span("event-name", textOf(ev.title) || venue || "—")
  );
  if (venue) row.append(decoration("event-sep", "/"), span("event-venue", venue));
  if (loc) row.append(decoration("event-sep", "/"), span("event-location", loc));
  row.append(decoration("event-arrow", "↗"), span("visually-hidden", "(opens Resident Advisor in a new tab)"));
  return row;
}

function eventsHeading(text) {
  const heading = document.createElement("h3");
  heading.className = "events-heading mono-label";
  heading.textContent = text;
  return heading;
}

function eventsGroup(rows) {
  const group = document.createElement("ul");
  group.className = "events-group";
  // Safari drops the list role from lists without markers.
  group.setAttribute("role", "list");
  group.append(
    ...rows.map((row) => {
      const item = document.createElement("li");
      item.append(row);
      return item;
    })
  );
  return group;
}

// Shown under "Upcoming" when nothing is booked yet. It is part of the list,
// like the rows, not a list state: #events-status stays for loading, empty and error.
function noUpcomingLine() {
  const line = document.createElement("p");
  line.className = "events-none";
  const link = document.createElement("a");
  link.href = "#contact";
  link.textContent = "booking open";
  line.append("No upcoming dates — ", link);
  return line;
}

// #events-status is a live region that stays in place, so screen readers
// announce the loading, empty and error messages when its text changes.
// The Resident Advisor link right after #events-list is the way forward.
function setEventsStatus(status, message) {
  status.textContent = message;
  status.hidden = !message;
}

// Removes everything a previous render added, keeping the live region.
function clearEventList(list, status) {
  [...list.children].forEach((el) => {
    if (el !== status) el.remove();
  });
}

// When older events are left out, the RA link below the list says where they are.
function setRaLinkText(raLink, morePast) {
  raLink.textContent = morePast ? "More past events on Resident Advisor →" : "Full profile on Resident Advisor →";
}

function renderEventList({ upcoming, past, hiddenPast }, toRow, list, status, raLink) {
  clearEventList(list, status);
  setRaLinkText(raLink, hiddenPast > 0);
  if (!upcoming.length && !past.length && !hiddenPast) {
    setEventsStatus(status, "No events to show right now. See the full list on Resident Advisor below.");
    return;
  }
  setEventsStatus(status, "");
  list.append(eventsHeading("Upcoming"), upcoming.length ? eventsGroup(upcoming.map(toRow)) : noUpcomingLine());
  if (past.length) list.append(eventsHeading("Past"), eventsGroup(past.map(toRow)));
}

function renderError(list, status, raLink) {
  clearEventList(list, status);
  setRaLinkText(raLink, false);
  setEventsStatus(status, "Couldn't load events. See them on Resident Advisor below.");
}

// Puts the upcoming events in the page's structured data (a JSON data block,
// never executed, so the CSP doesn't apply). The artist's @id is built from the
// canonical link, so it matches the JSON-LD in index.html. A failure here only
// loses the structured data, never the list that is already on the page.
function setEventsJsonLd(upcoming, { upcomingEventsJsonLd }) {
  try {
    document.getElementById("events-jsonld")?.remove();
    const canonical = document.querySelector('link[rel="canonical"]');
    const data = canonical && upcomingEventsJsonLd(upcoming, `${canonical.href}#artist`);
    if (!data) return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = "events-jsonld";
    script.textContent = JSON.stringify(data);
    document.head.append(script);
  } catch (err) {
    console.warn("Events structured data failed:", err.message);
  }
}

// Resolves once the list (or its error message) is on the page.
export async function initEvents() {
  const list = document.getElementById("events-list");
  const status = document.getElementById("events-status");
  const raLink = document.querySelector("#events .text-link");
  try {
    const [helpers, data] = await Promise.all([import("./events.js"), fetchEvents()]);
    // One "today" for both the split and the past style, so they always agree.
    const today = helpers.todayInEventZone();
    const split = helpers.splitEvents(helpers.validEvents(data), today);
    renderEventList(split, (ev) => eventRow(ev, today, helpers), list, status, raLink);
    setEventsJsonLd(split.upcoming, helpers);
  } catch (err) {
    console.warn("Events failed to load:", err.message);
    renderError(list, status, raLink);
  }
}
