// Pure helpers for the RA events list: no DOM, so the page (events-view.js)
// and the unit tests (tests/events.test.mjs) import the same code.
//
// Events come from a static file that a scheduled GitHub Actions workflow
// updates once a day from Resident Advisor (.github/workflows/events.yml).
// Each event has id, date (YYYY-MM-DD), title, venue, city, country and an
// optional ra.co url. Whether an event is upcoming or past is worked out here
// from today's date, since the file can be up to a day old.
const EVENT_DATE = /^\d{4}-\d{2}-\d{2}$/;

const RA_ORIGIN = "https://ra.co";
export const RA_PROFILE = `${RA_ORIGIN}/dj/jochi`;

// Keeps only entries with a string id and a YYYY-MM-DD date.
export function validEvents(events) {
  return events.filter(
    (ev) =>
      ev &&
      typeof ev === "object" &&
      typeof ev.id === "string" &&
      typeof ev.date === "string" &&
      EVENT_DATE.test(ev.date)
  );
}

// Dates are calendar days, so they are shown as is, not shifted to the visitor's time zone.
export function fmtDate(str) {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// RA dates are zone-less venue-local dates. An event counts as past only once its
// calendar day has ended in every time zone (UTC-12), so it never flips early.
const LATEST_UTC_OFFSET_MS = 12 * 60 * 60 * 1000;

export function todayInEventZone(now = new Date()) {
  return new Date(now.getTime() - LATEST_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

export function isPastEvent(ev, today = todayInEventZone()) {
  return ev.date < today;
}

// How many past events the page lists; the rest are on the RA profile.
export const PAST_LIMIT = 6;

// Upcoming events, soonest first; past events, newest first, at most
// pastLimit of them; and how many past events were left out.
export function splitEvents(events, today = todayInEventZone(), pastLimit = PAST_LIMIT) {
  const upcoming = events.filter((ev) => !isPastEvent(ev, today)).sort((a, b) => a.date.localeCompare(b.date));
  const past = events.filter((ev) => isPastEvent(ev, today)).sort((a, b) => b.date.localeCompare(a.date));
  const shown = past.slice(0, Math.max(0, pastLimit));
  return { upcoming, past: shown, hiddenPast: past.length - shown.length };
}

// Only link to event pages on ra.co; anything else falls back to the profile.
export function eventUrl(value) {
  if (typeof value !== "string" || !value) return RA_PROFILE;
  try {
    const url = new URL(value);
    return url.origin === RA_ORIGIN ? url.href : RA_PROFILE;
  } catch {
    return RA_PROFILE;
  }
}

function text(value) {
  return typeof value === "string" ? value : "";
}

// schema.org MusicEvent data for the upcoming events, so search engines can list
// the gigs. performerId is the @id of the artist in index.html's JSON-LD.
// The list's "upcoming" keeps an event for up to a day after it ends (UTC-12),
// so only events on or after today's UTC date are kept here: RA's venues are in
// Europe, so a past gig is never announced as scheduled. Events without a city
// or country are left out (an address is required), as is the url when the
// event has no ra.co page of its own. Returns null when nothing is left.
export function upcomingEventsJsonLd(upcoming, performerId, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const graph = upcoming
    .filter((ev) => ev.date >= today && (text(ev.city) || text(ev.country)))
    .map((ev) => {
      const address = { "@type": "PostalAddress" };
      if (text(ev.city)) address.addressLocality = ev.city;
      if (text(ev.country)) address.addressCountry = ev.country;
      const venue = text(ev.venue) || text(ev.city) || text(ev.country);
      const event = {
        "@type": "MusicEvent",
        name: text(ev.title) || venue,
        startDate: ev.date,
        eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
        eventStatus: "https://schema.org/EventScheduled",
        location: { "@type": "Place", name: venue, address },
        performer: { "@id": performerId },
      };
      const url = eventUrl(ev.url);
      if (url !== RA_PROFILE) event.url = url;
      return event;
    });
  return graph.length ? { "@context": "https://schema.org", "@graph": graph } : null;
}
