// Fetches JOCHI's upcoming and past events from Resident Advisor and writes
// them to assets/data/events.json. Run by .github/workflows/events.yml.
// Needs Node.js 18+ (built-in fetch). No dependencies.
//
// RA has no public API. This queries the GraphQL endpoint the ra.co website
// uses, which is undocumented and unofficial: it can change or break without
// notice. When the request fails or the response is empty or unexpected, the
// existing file is left as it is, so the site keeps the last good list.
// Partial data (GraphQL errors alongside at least one list) is written, with
// a warning, only if it doesn't have fewer events than the current file.

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RA_GRAPHQL_URL = "https://ra.co/graphql";
const RA_ORIGIN = "https://ra.co";
const RA_SLUG = "jochi";
const LIMIT = 20;
const TIMEOUT_MS = 15000;
const MAX_TEXT = 200;
const OUTPUT_NAME = "assets/data/events.json";
// Resolved from this file, so the script works from any working directory.
const OUTPUT = fileURLToPath(new URL(`../../${OUTPUT_NAME}`, import.meta.url));

const EVENT_FIELDS = `
  id
  title
  date
  contentUrl
  venue {
    name
    area { name country { name } }
  }
`;

const QUERY = `
  query ArtistEvents($slug: String!) {
    artist(slug: $slug) {
      upcoming: events(type: FROMDATE, limit: ${LIMIT}) { ${EVENT_FIELDS} }
      past: events(type: PREVIOUS, limit: ${LIMIT}) { ${EVENT_FIELDS} }
    }
  }
`;

// RA dates are zone-less venue-local dates ("2026-06-12T00:00:00.000").
// Only the calendar day is kept.
function eventDate(value) {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const valid = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  return valid ? match[0] : null;
}

function text(value) {
  if (typeof value !== "string") return "";
  // Collapse whitespace (including line breaks) and cap the length.
  // Cut by code points, not UTF-16 units, so an emoji is never split.
  return Array.from(value.replace(/\s+/g, " ").trim()).slice(0, MAX_TEXT).join("");
}

// Event pages on ra.co only, always https. Anything else is dropped and the
// site links to the RA profile instead.
function eventUrl(value) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value, RA_ORIGIN);
    return url.origin === RA_ORIGIN ? url.href : null;
  } catch {
    return null;
  }
}

function sanitizeEvent(ev) {
  if (!ev || typeof ev !== "object") return null;
  const id = typeof ev.id === "number" ? String(ev.id) : ev.id;
  if (typeof id !== "string" || !/^\d+$/.test(id)) return null;
  const date = eventDate(ev.date);
  if (!date) return null;

  const event = {
    id,
    date,
    title: text(ev.title),
    venue: text(ev.venue?.name),
    city: text(ev.venue?.area?.name),
    country: text(ev.venue?.area?.country?.name),
  };
  const url = eventUrl(ev.contentUrl);
  if (url) event.url = url;
  return event;
}

// Keeps only the fields the site needs, drops duplicates (an event can be in
// both lists) and sorts newest first so the file only changes when the data does.
// The upcoming/past split is done in the browser from the current date.
//
// Both lists are required unless `partial` is set (RA returned GraphQL
// errors): then one list may be missing, since an error on one event can null
// its whole list. Returns the events and how many raw entries RA sent.
export function sanitizeEvents(artist, { partial = false } = {}) {
  if (!artist || typeof artist !== "object") throw new Error("RA response did not include artist data");
  const upcoming = Array.isArray(artist.upcoming) ? artist.upcoming : null;
  const past = Array.isArray(artist.past) ? artist.past : null;
  if (partial ? !upcoming && !past : !upcoming || !past) {
    throw new Error(`RA response did not include ${partial ? "any event list" : "both event lists"}`);
  }

  const raw = [...(upcoming ?? []), ...(past ?? [])];
  const byId = new Map();
  for (const item of raw) {
    const event = sanitizeEvent(item);
    if (event && !byId.has(event.id)) byId.set(event.id, event);
  }
  const events = [...byId.values()].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return { events, rawCount: raw.length };
}

async function fetchArtist() {
  let res;
  try {
    res = await fetch(RA_GRAPHQL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: QUERY, variables: { slug: RA_SLUG } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new Error(`Request to RA failed: ${err.name}`);
  }
  if (!res.ok) throw new Error(`RA returned HTTP ${res.status}`);

  const body = await res.json().catch(() => null);
  if (!body || typeof body !== "object") throw new Error("RA returned a response that is not JSON");

  // GraphQL can return partial data with errors, e.g. when one event has a
  // field RA can't resolve. main() decides whether it is safe to use.
  const errors = Array.isArray(body.errors) ? body.errors : [];
  const messages = errors
    .map((e) => (typeof e?.message === "string" ? e.message : ""))
    .filter(Boolean)
    .join("; ")
    .slice(0, 300);
  return {
    artist: body.data?.artist,
    errors: errors.length ? `RA returned GraphQL errors${messages ? `: ${messages}` : ""}` : "",
  };
}

function summary(line) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
}

// Escapes text for a workflow command so it can't end the line or start another command.
function escapeCommand(value) {
  return value.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

// Escapes text for the Markdown step summary, so RA's error messages can't add markup or links
// (`:`, `.` and `@` too, so bare URLs, `www.` domains and emails aren't autolinked). Line
// breaks become spaces, so the message stays on its list item's line.
function escapeMarkdown(value) {
  return value.replace(/\s+/g, " ").replace(/[&<>[\]()`*_\\|#!:.@]/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function annotate(level, message) {
  console.log(`::${level}::${escapeCommand(message)}`);
  summary(`- **${level}**: ${escapeMarkdown(message)}`);
}

function currentEventCount(output) {
  try {
    const { events } = JSON.parse(readFileSync(output, "utf8"));
    return Array.isArray(events) ? events.length : 0;
  } catch {
    return 0;
  }
}

// Returns the exit code. `output` is only overridden by the tests.
export async function main({ output = OUTPUT } = {}) {
  let events;
  let rawCount;
  let errors = "";
  try {
    const result = await fetchArtist();
    errors = result.errors;
    ({ events, rawCount } = sanitizeEvents(result.artist, { partial: Boolean(errors) }));
  } catch (err) {
    const detail = errors ? `${err.message} (${errors})` : err.message;
    annotate("error", `Could not fetch events from Resident Advisor: ${detail}. Keeping the current ${OUTPUT_NAME}.`);
    return 1;
  }

  // RA sent events but none passed the checks: its data format probably
  // changed. Fail so it gets noticed instead of quietly going stale.
  if (!events.length && rawCount) {
    annotate(
      "error",
      `None of the ${rawCount} events from Resident Advisor had the expected fields (the API may have changed). Keeping the current ${OUTPUT_NAME}.`
    );
    return 1;
  }
  if (!events.length) {
    const detail = errors ? ` ${errors}.` : "";
    annotate("warning", `Resident Advisor returned no events.${detail} Keeping the current ${OUTPUT_NAME}.`);
    return 0;
  }
  if (errors) {
    // Partial data is used only if it has at least as many events as the
    // current file, so a broken response can't shrink the list. When it is
    // rejected the run fails, so a persistent error doesn't go unnoticed.
    const current = currentEventCount(output);
    if (events.length < current) {
      annotate(
        "error",
        `${errors}. Only ${events.length} usable event(s) came back (the file has ${current}). Keeping the current ${OUTPUT_NAME}.`
      );
      return 1;
    }
    annotate("warning", `${errors}. Wrote the ${events.length} usable event(s) that came back.`);
  }

  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, `${JSON.stringify({ events }, null, 2)}\n`);
  summary(`- Wrote ${events.length} event(s) to \`${OUTPUT_NAME}\`.`);
  console.log(`Wrote ${events.length} event(s) to ${OUTPUT_NAME}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (err) => {
      annotate("error", `Unexpected failure: ${err.message}`);
      process.exitCode = 1;
    }
  );
}
