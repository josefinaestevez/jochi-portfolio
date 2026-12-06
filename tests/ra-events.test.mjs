// Tests for .github/scripts/ra-events.mjs. fetch is faked and the output goes
// to a temp dir, so nothing touches the network or assets/data/events.json.
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { main, sanitizeEvents } from "../.github/scripts/ra-events.mjs";

function raEvent(id, date, extra = {}) {
  return {
    id,
    date: `${date}T00:00:00.000`,
    title: `Event ${id}`,
    contentUrl: `/events/${id}`,
    venue: { name: "Club", area: { name: "Barcelona", country: { name: "Spain" } } },
    ...extra,
  };
}

function respond(body, { status = 200 } = {}) {
  return mock.method(
    globalThis,
    "fetch",
    async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })
  );
}

const artist = (upcoming, past) => ({ data: { artist: { upcoming, past } } });

let dir;
let output;
let summaryFile;
let logs;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ra-events-"));
  output = join(dir, "events.json");
  summaryFile = join(dir, "summary.md");
  process.env.GITHUB_STEP_SUMMARY = summaryFile;
  logs = [];
  mock.method(console, "log", (line) => logs.push(line));
});

afterEach(() => {
  mock.restoreAll();
  delete process.env.GITHUB_STEP_SUMMARY;
  rmSync(dir, { recursive: true, force: true });
});

const written = () => JSON.parse(readFileSync(output, "utf8")).events;
const summary = () => (existsSync(summaryFile) ? readFileSync(summaryFile, "utf8") : "");
const OLD = `${JSON.stringify({
  events: [
    { id: "1", date: "2020-01-01" },
    { id: "2", date: "2020-01-02" },
  ],
})}\n`;

describe("sanitizeEvents", () => {
  test("keeps only the expected fields", () => {
    const extra = {
      secret: "x",
      venue: { name: " Club\n  Room ", address: "Street 1", area: { name: "BCN", country: { name: "ES" } } },
    };
    const { events } = sanitizeEvents({ upcoming: [raEvent("10", "2026-06-12", extra)], past: [] });
    assert.deepEqual(events, [
      {
        id: "10",
        date: "2026-06-12",
        title: "Event 10",
        venue: "Club Room",
        city: "BCN",
        country: "ES",
        url: "https://ra.co/events/10",
      },
    ]);
  });

  test("accepts numeric ids and caps long text by code point", () => {
    const { events } = sanitizeEvents({ upcoming: [raEvent(7, "2026-06-12", { title: "🎧".repeat(300) })], past: [] });
    assert.equal(events[0].id, "7");
    assert.equal(Array.from(events[0].title).length, 200);
    assert.equal(events[0].title, "🎧".repeat(200));
  });

  test("keeps only https ra.co URLs", () => {
    const urls = {
      1: "/events/1",
      2: "https://ra.co/events/2",
      3: "http://ra.co/events/3",
      4: "https://evil.example/events/4",
      5: "javascript:alert(1)",
      6: "//evil.example/x",
      7: "https://ra.co.evil.example/x",
      8: 42,
    };
    const upcoming = Object.entries(urls).map(([id, contentUrl]) => raEvent(id, "2026-06-12", { contentUrl }));
    const { events } = sanitizeEvents({ upcoming, past: [] });
    const byId = Object.fromEntries(events.map((ev) => [ev.id, ev.url]));
    assert.deepEqual(byId, {
      1: "https://ra.co/events/1",
      2: "https://ra.co/events/2",
      3: undefined,
      4: undefined,
      5: undefined,
      6: undefined,
      7: undefined,
      8: undefined,
    });
    for (const ev of events) if (!ev.url) assert.ok(!("url" in ev));
  });

  test("drops events without a valid id or date", () => {
    const upcoming = [
      raEvent("1", "2026-06-12"),
      raEvent(undefined, "2026-06-12"),
      raEvent("", "2026-06-12"),
      raEvent("abc", "2026-06-12"),
      raEvent("2", "2026-02-30"),
      raEvent("3", "2026-13-01"),
      { ...raEvent("4", "2026-06-12"), date: "June 12" },
      { ...raEvent("5", "2026-06-12"), date: null },
      null,
      "nope",
    ];
    const { events, rawCount } = sanitizeEvents({ upcoming, past: [] });
    assert.deepEqual(
      events.map((ev) => ev.id),
      ["1"]
    );
    assert.equal(rawCount, 10);
  });

  test("drops duplicates and sorts newest first, then by id", () => {
    const { events } = sanitizeEvents({
      upcoming: [raEvent("3", "2026-07-01"), raEvent("2", "2026-06-01"), raEvent("1", "2026-06-01")],
      past: [raEvent("3", "2026-07-01"), raEvent("4", "2025-01-01")],
    });
    assert.deepEqual(
      events.map((ev) => ev.id),
      ["3", "1", "2", "4"]
    );
  });

  test("needs both lists, or one when the data is partial", () => {
    assert.throws(() => sanitizeEvents(null), /artist data/);
    assert.throws(() => sanitizeEvents({ upcoming: [] }), /both event lists/);
    assert.throws(() => sanitizeEvents({}, { partial: true }), /any event list/);
    assert.equal(sanitizeEvents({ past: [raEvent("1", "2026-01-01")] }, { partial: true }).events.length, 1);
  });
});

describe("main", () => {
  test("writes the sanitized events and sends the query", async () => {
    const fetch = respond(artist([raEvent("2", "2026-06-12")], [raEvent("1", "2025-01-01")]));
    assert.equal(await main({ output }), 0);
    assert.deepEqual(
      written().map((ev) => ev.id),
      ["2", "1"]
    );
    assert.match(readFileSync(output, "utf8"), /\n$/);
    const [url, init] = fetch.mock.calls[0].arguments;
    assert.equal(url, "https://ra.co/graphql");
    assert.equal(init.method, "POST");
    assert.ok(init.signal instanceof AbortSignal, "the request has a timeout signal");
    assert.equal(JSON.parse(init.body).variables.slug, "jochi");
    assert.match(summary(), /Wrote 2 event\(s\)/);
  });

  const failures = {
    "a network error": () =>
      mock.method(globalThis, "fetch", async () => {
        throw new TypeError("fetch failed");
      }),
    "a timeout": () =>
      mock.method(globalThis, "fetch", async () => {
        throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
      }),
    "an HTTP error": () => respond("Bad gateway", { status: 502 }),
    "a response that is not JSON": () => respond("<html>"),
    "no artist": () => respond({ data: { artist: null } }),
    "a missing list": () => respond({ data: { artist: { upcoming: [raEvent("1", "2026-06-12")] } } }),
    "GraphQL errors and no lists": () => respond({ errors: [{ message: "boom" }], data: null }),
    "events that all fail validation": () => respond(artist([{ id: "x" }], [{ date: "soon" }])),
  };

  for (const [name, setup] of Object.entries(failures)) {
    test(`fails and keeps the file on ${name}`, async () => {
      writeFileSync(output, OLD);
      setup();
      assert.equal(await main({ output }), 1);
      assert.equal(readFileSync(output, "utf8"), OLD);
      assert.ok(
        logs.some((line) => line.startsWith("::error::")),
        "an error annotation is printed"
      );
      assert.match(summary(), /\*\*error\*\*/);
    });
  }

  test("reports which error happened", async () => {
    mock.method(globalThis, "fetch", async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    });
    await main({ output });
    assert.match(logs.join("\n"), /Request to RA failed: TimeoutError/);
    assert.ok(!existsSync(output));
  });

  test("keeps the file with a warning when RA returns no events", async () => {
    writeFileSync(output, OLD);
    respond(artist([], []));
    assert.equal(await main({ output }), 0);
    assert.equal(readFileSync(output, "utf8"), OLD);
    assert.ok(logs.some((line) => line.startsWith("::warning::Resident Advisor returned no events.")));
  });

  test("fails and keeps the file when partial data has fewer events than the file", async () => {
    writeFileSync(output, OLD);
    respond({
      errors: [{ message: "one event broke" }],
      data: { artist: { upcoming: [raEvent("9", "2026-06-12")], past: null } },
    });
    assert.equal(await main({ output }), 1);
    assert.equal(readFileSync(output, "utf8"), OLD);
    assert.match(logs.join("\n"), /Only 1 usable event\(s\) came back \(the file has 2\)/);
  });

  test("writes partial data with a warning when it has at least as many events", async () => {
    writeFileSync(output, OLD);
    respond({
      errors: [{ message: "one event broke" }],
      data: { artist: { upcoming: [raEvent("9", "2026-06-12"), raEvent("8", "2026-06-11")], past: null } },
    });
    assert.equal(await main({ output }), 0);
    assert.deepEqual(
      written().map((ev) => ev.id),
      ["9", "8"]
    );
    assert.ok(logs.some((line) => line.startsWith("::warning::RA returned GraphQL errors: one event broke")));
  });

  test("escapes RA error text in annotations and the step summary", async () => {
    const message =
      "bad 100%\r\n::error::injected [link](https://evil.example) <b>`x`</b> # *_|!\\ see https://bare.example, www.evil.example or admin@evil.example";
    respond({ errors: [{ message }], data: null });
    assert.equal(await main({ output }), 1);

    const annotation = logs.find((line) => line.startsWith("::error::"));
    assert.ok(annotation);
    assert.ok(!/[\r\n]/.test(annotation), "the annotation stays on one line");
    assert.match(annotation, /bad 100%25%0D%0A::error::injected/);

    const text = summary();
    assert.equal(text.split("\n").filter(Boolean).length, 1, "the summary gets a single line");
    const body = text.replace(/^- \*\*error\*\*: /, "").replace(/&#\d+;/g, "");
    assert.ok(!/[[\]()<>`*_|#!\\:.@]/.test(body), "no Markdown or HTML characters left");
    assert.match(text, /&#91;link&#93;&#40;https&#58;\/\/evil&#46;example&#41;/);
    assert.ok(!/https:\/\/|www\.|@/.test(text), "bare URLs, www. domains and emails are not autolinked");
  });
});
