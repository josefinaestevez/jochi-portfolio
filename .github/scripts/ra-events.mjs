// Fetches JOCHI's upcoming and past events from Resident Advisor and writes
// them to assets/data/events.json. Run by .github/workflows/events.yml.
// Needs Node.js 18+ (built-in fetch). No dependencies.
//
// RA has no public API. This queries the GraphQL endpoint the ra.co website
// uses, which is undocumented and unofficial: it can change or break without
// notice. When the request fails or the response is empty or unexpected, the
// existing file is left as it is, so the site keeps the last good list.

import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const RA_GRAPHQL_URL = 'https://ra.co/graphql';
const RA_ORIGIN = 'https://ra.co';
const RA_SLUG = 'jochi';
const LIMIT = 20;
const TIMEOUT_MS = 15000;
const MAX_TEXT = 200;
const OUTPUT = 'assets/data/events.json';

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
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const valid = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  return valid ? match[0] : null;
}

function text(value) {
  if (typeof value !== 'string') return '';
  // Collapse whitespace (including line breaks) and cap the length.
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
}

// Event pages on ra.co only, always https. Anything else is dropped and the
// site links to the RA profile instead.
function eventUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value, RA_ORIGIN);
    return url.origin === RA_ORIGIN ? url.href : null;
  } catch {
    return null;
  }
}

function sanitizeEvent(ev) {
  if (!ev || typeof ev !== 'object') return null;
  const id = typeof ev.id === 'number' ? String(ev.id) : ev.id;
  if (typeof id !== 'string' || !/^\d+$/.test(id)) return null;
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
export function sanitizeEvents(artist) {
  if (!artist || typeof artist !== 'object') throw new Error('RA response did not include artist data');
  if (!Array.isArray(artist.upcoming) || !Array.isArray(artist.past)) {
    throw new Error('RA response did not include both event lists');
  }

  const byId = new Map();
  for (const raw of [...artist.upcoming, ...artist.past]) {
    const event = sanitizeEvent(raw);
    if (event && !byId.has(event.id)) byId.set(event.id, event);
  }
  return [...byId.values()].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

async function fetchArtist() {
  let res;
  try {
    res = await fetch(RA_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { slug: RA_SLUG } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new Error(`Request to RA failed: ${err.name}`);
  }
  if (!res.ok) throw new Error(`RA returned HTTP ${res.status}`);

  const body = await res.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new Error('RA returned a response that is not JSON');

  // GraphQL can return partial data with errors. Partial data could drop
  // events that are still valid, so it is not used.
  if (Array.isArray(body.errors) && body.errors.length) {
    const messages = body.errors
      .map(e => (typeof e?.message === 'string' ? e.message : ''))
      .filter(Boolean)
      .join('; ')
      .slice(0, 300);
    throw new Error(`RA returned GraphQL errors${messages ? `: ${messages}` : ''}`);
  }
  return body.data?.artist;
}

function summary(line) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
}

// Escapes text for a workflow command so it can't end the line or start another command.
function escapeCommand(value) {
  return value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function annotate(level, message) {
  console.log(`::${level}::${escapeCommand(message)}`);
  summary(`- **${level}**: ${message}`);
}

async function main() {
  let events;
  try {
    events = sanitizeEvents(await fetchArtist());
  } catch (err) {
    annotate('error', `Could not fetch events from Resident Advisor: ${err.message}. Keeping the current ${OUTPUT}.`);
    process.exitCode = 1;
    return;
  }

  if (!events.length) {
    annotate('warning', `Resident Advisor returned no usable events. Keeping the current ${OUTPUT}.`);
    return;
  }

  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, `${JSON.stringify({ events }, null, 2)}\n`);
  summary(`- Wrote ${events.length} event(s) to \`${OUTPUT}\`.`);
  console.log(`Wrote ${events.length} event(s) to ${OUTPUT}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    annotate('error', `Unexpected failure: ${err.message}`);
    process.exitCode = 1;
  });
}
