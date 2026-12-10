// Tests for the event helpers the page uses (assets/js/events.js).
import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  PAST_LIMIT,
  RA_PROFILE,
  eventUrl,
  fmtDate,
  isPastEvent,
  splitEvents,
  todayInEventZone,
  upcomingEventsJsonLd,
  validEvents,
} from "../assets/js/events.js";

const ev = (id, date) => ({ id, date });
const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

describe("past/upcoming split", () => {
  // An event on 12 June becomes past only once 12 June has ended everywhere
  // (UTC-12), i.e. at 2026-06-13T12:00Z.
  const event = ev("1", "2026-06-12");

  test("the day is upcoming until it has ended in UTC-12", () => {
    assert.equal(isPastEvent(event, todayInEventZone(new Date("2026-06-12T00:00:00Z"))), false);
    assert.equal(isPastEvent(event, todayInEventZone(new Date("2026-06-13T11:59:59Z"))), false);
    assert.equal(isPastEvent(event, todayInEventZone(new Date("2026-06-13T12:00:00Z"))), true);
  });

  test("the day before is past and the day after is upcoming", () => {
    const today = todayInEventZone(new Date("2026-06-12T15:00:00Z"));
    assert.equal(today, "2026-06-12");
    assert.equal(isPastEvent(ev("0", "2026-06-11"), today), true);
    assert.equal(isPastEvent(ev("2", "2026-06-13"), today), false);
  });

  // A visitor's clock, read in their own time zone (UTC offset in minutes in June).
  // Just after midnight on the next day is still before 12:00 UTC on 13 June in
  // every zone, so the event is still upcoming: using the visitor's local date
  // or the UTC date instead would mark it past (west of UTC, late on 12 June
  // is already 13 June in UTC).
  const zones = {
    "Pacific/Pago_Pago": 660,
    "Pacific/Honolulu": 600,
    "America/Los_Angeles": 420,
    UTC: 0,
    "Europe/Madrid": -120,
    "Pacific/Kiritimati": -840,
  };
  for (const [tz, offset] of Object.entries(zones)) {
    test(`no off-by-one for a visitor in ${tz}`, () => {
      process.env.TZ = tz;
      const local = (d, h, min = 0) => new Date(2026, 5, d, h, min);
      assert.equal(local(12, 12).getTimezoneOffset(), offset, "TZ took effect");
      assert.equal(isPastEvent(event, todayInEventZone(local(12, 23, 59))), false);
      assert.equal(isPastEvent(event, todayInEventZone(local(13, 0, 30))), false);
      assert.equal(isPastEvent(event, todayInEventZone(local(14, 12))), true);
    });
  }

  test("uses the current time by default", () => {
    assert.equal(isPastEvent(ev("1", "2000-01-01")), true);
    assert.equal(isPastEvent(ev("1", "2999-01-01")), false);
  });
});

describe("fmtDate", () => {
  for (const tz of ["America/Los_Angeles", "UTC", "Pacific/Kiritimati"]) {
    test(`shows the calendar day as is in ${tz}`, () => {
      process.env.TZ = tz;
      // ICU versions differ on the comma after the weekday.
      assert.match(fmtDate("2026-06-12"), /^Fri,? 12 Jun 2026$/);
      assert.match(fmtDate("2027-01-01"), /^Fri,? 1 Jan 2027$/);
    });
  }
});

describe("splitEvents", () => {
  const ids = (list) => list.map((e) => e.id);
  const today = "2026-06-12";

  test("upcoming soonest first, past newest first", () => {
    const events = [
      ev("a", "2026-01-01"),
      ev("b", "2026-07-01"),
      ev("c", "2026-06-12"),
      ev("d", "2026-06-11"),
      ev("e", "2026-12-31"),
      ev("f", "2025-05-05"),
    ];
    const { upcoming, past, hiddenPast } = splitEvents(events, today);
    assert.deepEqual(ids(upcoming), ["c", "b", "e"]);
    assert.deepEqual(ids(past), ["d", "a", "f"]);
    assert.equal(hiddenPast, 0);
  });

  test("keeps only the newest past events, up to the limit", () => {
    const past = Array.from({ length: 9 }, (_, i) => ev(`p${i}`, `2026-01-0${i + 1}`));
    const events = [...past, ev("u", "2026-08-01")];
    assert.equal(PAST_LIMIT, 6);
    const split = splitEvents(events, today);
    assert.deepEqual(ids(split.upcoming), ["u"]);
    assert.deepEqual(ids(split.past), ["p8", "p7", "p6", "p5", "p4", "p3"]);
    assert.equal(split.hiddenPast, 3);

    const two = splitEvents(events, today, 2);
    assert.deepEqual(ids(two.past), ["p8", "p7"]);
    assert.equal(two.hiddenPast, 7);
    assert.equal(splitEvents(events, today, 0).hiddenPast, 9);
    assert.equal(splitEvents(events, today, -1).past.length, 0);
  });

  test("never caps upcoming events", () => {
    const events = Array.from({ length: 9 }, (_, i) => ev(`u${i}`, `2026-07-0${i + 1}`));
    const split = splitEvents(events, today);
    assert.equal(split.upcoming.length, 9);
    assert.deepEqual(split.past, []);
    assert.equal(split.hiddenPast, 0);
  });

  test("exactly the limit leaves nothing out", () => {
    const events = Array.from({ length: 6 }, (_, i) => ev(`p${i}`, `2026-01-0${i + 1}`));
    const split = splitEvents(events, today);
    assert.equal(split.past.length, 6);
    assert.equal(split.hiddenPast, 0);
  });

  test("handles an empty list and does not mutate the input", () => {
    assert.deepEqual(splitEvents([], today), { upcoming: [], past: [], hiddenPast: 0 });
    const events = [ev("a", "2020-01-01"), ev("b", "2021-01-01"), ev("c", "2027-01-01")];
    assert.deepEqual(ids(splitEvents(events, today).past), ["b", "a"]);
    assert.deepEqual(ids(events), ["a", "b", "c"]);
  });

  test("uses the same day boundary as isPastEvent", () => {
    const event = ev("x", "2026-06-12");
    for (const [iso, isPast] of [
      ["2026-06-13T11:59:59Z", false],
      ["2026-06-13T12:00:00Z", true],
    ]) {
      const day = todayInEventZone(new Date(iso));
      assert.equal(isPastEvent(event, day), isPast, iso);
      const { upcoming, past } = splitEvents([event], day);
      assert.deepEqual(ids(isPast ? past : upcoming), ["x"], iso);
      assert.deepEqual(ids(isPast ? upcoming : past), [], iso);
    }
  });
});

describe("validEvents", () => {
  test("keeps only events with a string id and a YYYY-MM-DD date", () => {
    const events = [
      ev("1", "2026-06-12"),
      ev(1, "2026-06-12"),
      ev("2", "2026-06-12T00:00:00"),
      ev("3", null),
      { date: "2026-06-12" },
      null,
      "x",
    ];
    assert.deepEqual(
      validEvents(events).map((e) => e.id),
      ["1"]
    );
  });
});

describe("eventUrl", () => {
  test("keeps https ra.co links", () => {
    assert.equal(eventUrl("https://ra.co/events/123"), "https://ra.co/events/123");
  });

  test("falls back to the RA profile for anything else", () => {
    assert.equal(RA_PROFILE, "https://ra.co/dj/jochi");
    for (const value of [
      undefined,
      null,
      "",
      42,
      "not a url",
      "/events/1",
      "http://ra.co/events/1",
      "https://evil.example/events/1",
      "https://ra.co.evil.example/",
      "javascript:alert(1)",
    ]) {
      assert.equal(eventUrl(value), RA_PROFILE, String(value));
    }
  });
});

describe("upcoming events JSON-LD", () => {
  const ARTIST = "https://example.com/#artist";
  const NOW = new Date("2026-06-15T10:00:00Z");
  const gig = (id, date, extra = {}) => ({
    id,
    date,
    title: `Night ${id}`,
    venue: "Bridge 48",
    city: "Barcelona",
    country: "Spain",
    url: `https://ra.co/events/${id}`,
    ...extra,
  });

  test("is null when nothing is upcoming", () => {
    assert.equal(upcomingEventsJsonLd([], ARTIST, NOW), null);
  });

  test("describes each event as a MusicEvent performed by the artist", () => {
    const data = upcomingEventsJsonLd([gig("1", "2026-06-20")], ARTIST, NOW);
    assert.equal(data["@context"], "https://schema.org");
    assert.deepEqual(data["@graph"], [
      {
        "@type": "MusicEvent",
        name: "Night 1",
        startDate: "2026-06-20",
        eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
        eventStatus: "https://schema.org/EventScheduled",
        location: {
          "@type": "Place",
          name: "Bridge 48",
          address: { "@type": "PostalAddress", addressLocality: "Barcelona", addressCountry: "Spain" },
        },
        performer: { "@id": ARTIST },
        url: "https://ra.co/events/1",
      },
    ]);
  });

  test("leaves out events whose UTC day has passed, even if the list still shows them", () => {
    const data = upcomingEventsJsonLd([gig("1", "2026-06-14"), gig("2", "2026-06-15")], ARTIST, NOW);
    assert.deepEqual(
      data["@graph"].map((ev) => ev.startDate),
      ["2026-06-15"]
    );
    assert.equal(upcomingEventsJsonLd([gig("1", "2026-06-14")], ARTIST, NOW), null);
  });

  test("leaves out events without a city or country", () => {
    const data = upcomingEventsJsonLd(
      [gig("1", "2026-06-20", { city: "", country: undefined }), gig("2", "2026-06-21", { venue: "", city: "" })],
      ARTIST,
      NOW
    );
    assert.equal(data["@graph"].length, 1);
    assert.deepEqual(data["@graph"][0].location, {
      "@type": "Place",
      name: "Spain",
      address: { "@type": "PostalAddress", addressCountry: "Spain" },
    });
  });

  test("has no url when the event has no ra.co page", () => {
    const [event] = upcomingEventsJsonLd([gig("1", "2026-06-20", { url: "https://evil.example/x" })], ARTIST, NOW)[
      "@graph"
    ];
    assert.equal("url" in event, false);
  });
});
