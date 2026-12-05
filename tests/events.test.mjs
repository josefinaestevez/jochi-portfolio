// Tests for the event helpers the page uses (assets/js/events.js).
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  RA_PROFILE, eventUrl, fmtDate, isPastEvent, orderEvents, todayInEventZone, validEvents,
} from '../assets/js/events.js';

const ev = (id, date) => ({ id, date });
const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

describe('past/upcoming split', () => {
  // An event on 12 June becomes past only once 12 June has ended everywhere
  // (UTC-12), i.e. at 2026-06-13T12:00Z.
  const event = ev('1', '2026-06-12');

  test('the day is upcoming until it has ended in UTC-12', () => {
    assert.equal(isPastEvent(event, todayInEventZone(new Date('2026-06-12T00:00:00Z'))), false);
    assert.equal(isPastEvent(event, todayInEventZone(new Date('2026-06-13T11:59:59Z'))), false);
    assert.equal(isPastEvent(event, todayInEventZone(new Date('2026-06-13T12:00:00Z'))), true);
  });

  test('the day before is past and the day after is upcoming', () => {
    const today = todayInEventZone(new Date('2026-06-12T15:00:00Z'));
    assert.equal(today, '2026-06-12');
    assert.equal(isPastEvent(ev('0', '2026-06-11'), today), true);
    assert.equal(isPastEvent(ev('2', '2026-06-13'), today), false);
  });

  // A visitor's clock, read in their own time zone (UTC offset in minutes in June).
  // Just after midnight on the next day is still before 12:00 UTC on 13 June in
  // every zone, so the event is still upcoming: using the visitor's local date
  // or the UTC date instead would mark it past (west of UTC, late on 12 June
  // is already 13 June in UTC).
  const zones = {
    'Pacific/Pago_Pago': 660, 'Pacific/Honolulu': 600, 'America/Los_Angeles': 420,
    UTC: 0, 'Europe/Madrid': -120, 'Pacific/Kiritimati': -840,
  };
  for (const [tz, offset] of Object.entries(zones)) {
    test(`no off-by-one for a visitor in ${tz}`, () => {
      process.env.TZ = tz;
      const local = (d, h, min = 0) => new Date(2026, 5, d, h, min);
      assert.equal(local(12, 12).getTimezoneOffset(), offset, 'TZ took effect');
      assert.equal(isPastEvent(event, todayInEventZone(local(12, 23, 59))), false);
      assert.equal(isPastEvent(event, todayInEventZone(local(13, 0, 30))), false);
      assert.equal(isPastEvent(event, todayInEventZone(local(14, 12))), true);
    });
  }

  test('uses the current time by default', () => {
    assert.equal(isPastEvent(ev('1', '2000-01-01')), true);
    assert.equal(isPastEvent(ev('1', '2999-01-01')), false);
  });
});

describe('fmtDate', () => {
  for (const tz of ['America/Los_Angeles', 'UTC', 'Pacific/Kiritimati']) {
    test(`shows the calendar day as is in ${tz}`, () => {
      process.env.TZ = tz;
      // ICU versions differ on the comma after the weekday.
      assert.match(fmtDate('2026-06-12'), /^Fri,? 12 Jun 2026$/);
      assert.match(fmtDate('2027-01-01'), /^Fri,? 1 Jan 2027$/);
    });
  }
});

describe('orderEvents', () => {
  test('upcoming soonest first, then past newest first', () => {
    const today = '2026-06-12';
    const events = [
      ev('a', '2026-01-01'), ev('b', '2026-07-01'), ev('c', '2026-06-12'),
      ev('d', '2026-06-11'), ev('e', '2026-12-31'), ev('f', '2025-05-05'),
    ];
    assert.deepEqual(orderEvents(events, today).map(e => e.id), ['c', 'b', 'e', 'd', 'a', 'f']);
  });

  test('handles empty and one-sided lists and does not mutate the input', () => {
    assert.deepEqual(orderEvents([], '2026-06-12'), []);
    const events = [ev('a', '2020-01-01'), ev('b', '2021-01-01')];
    assert.deepEqual(orderEvents(events, '2026-06-12').map(e => e.id), ['b', 'a']);
    assert.deepEqual(events.map(e => e.id), ['a', 'b']);
  });
});

describe('validEvents', () => {
  test('keeps only events with a string id and a YYYY-MM-DD date', () => {
    const events = [
      ev('1', '2026-06-12'),
      ev(1, '2026-06-12'),
      ev('2', '2026-06-12T00:00:00'),
      ev('3', null),
      { date: '2026-06-12' },
      null,
      'x',
    ];
    assert.deepEqual(validEvents(events).map(e => e.id), ['1']);
  });
});

describe('eventUrl', () => {
  test('keeps https ra.co links', () => {
    assert.equal(eventUrl('https://ra.co/events/123'), 'https://ra.co/events/123');
  });

  test('falls back to the RA profile for anything else', () => {
    assert.equal(RA_PROFILE, 'https://ra.co/dj/jochi');
    for (const value of [
      undefined, null, '', 42, 'not a url', '/events/1', 'http://ra.co/events/1',
      'https://evil.example/events/1', 'https://ra.co.evil.example/', 'javascript:alert(1)',
    ]) {
      assert.equal(eventUrl(value), RA_PROFILE, String(value));
    }
  });
});
