// Browser smoke tests for the site, served under /jochi-portfolio/ by server.mjs.
// See "Browser smoke tests" in the README.
import { test as base, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// ===== FIXTURES =====
// Every test runs at a fixed date with stubbed events, no third-party requests
// leave the machine, and the test fails if the page logged a console error,
// threw, or got an error response for one of the site's own files.

// RA dates are compared in UTC-12 (see events.js): 18:00 UTC on 15 June is
// "2026-06-15" there, far from a day boundary.
const NOW = new Date("2026-06-15T18:00:00Z");

const event = (id, date, title, extra = {}) => ({
  id: String(id),
  date,
  title,
  venue: "Bridge 48",
  city: "Barcelona",
  country: "Spain",
  url: `https://ra.co/events/${id}`,
  ...extra,
});

// Out of order on purpose; the page sorts them. Today counts as upcoming.
// Eight past events: the page shows the six most recent.
const EVENTS = [
  event(1, "2026-07-04", "Summer Opening Night"),
  event(2, "2026-06-15", "Tonight at Bridge"),
  event(3, "2026-06-20", "Solstice Warm-up", { url: "https://example.com/not-ra" }),
  event(4, "2026-06-14", "Last Night Session"),
  event(5, "2026-05-30", "May Closing"),
  event(6, "2026-05-02", "Early May"),
  event(7, "2026-04-18", "April Groove"),
  event(8, "2026-03-21", "Spring Equinox"),
  event(9, "2026-02-14", "Valentine Minimal"),
  event(10, "2026-01-10", "January Deep"),
  event(11, "2025-12-31", "New Year Eve"),
];

// Third parties are stubbed, so nothing they would log can make the tests
// flaky. Allow-list: console messages logged by documents or scripts from
// these hosts (the stubbed SoundCloud player iframe). Anything
// from the site itself still fails the test.
const THIRD_PARTY_HOSTS = ["w.soundcloud.com"];

async function stubThirdParties(page, external) {
  await page.route(
    (url) => !["127.0.0.1", "localhost"].includes(url.hostname),
    (route) => {
      const { hostname } = new URL(route.request().url());
      if (hostname === "w.soundcloud.com") {
        return route.fulfill({ contentType: "text/html", body: "<!DOCTYPE html><title>Player</title><p>Player</p>" });
      }
      external.push(route.request().url());
      return route.abort();
    }
  );
}

const test = base.extend({
  // A problem the test expects (a regex), e.g. the error state's failed request.
  expectedProblem: [null, { option: true }],

  // The body served as events.json (an object: arrays in test.use() mean
  // something else), or null to leave the route to the test.
  eventsFile: [{ events: EVENTS }, { option: true }],

  page: async ({ page, expectedProblem, eventsFile }, use) => {
    const problems = [];
    const external = [];
    // Chromium logs a console error when the page itself is served with a 404,
    // as the 404 tests do on purpose. They check that status themselves.
    const notFoundPages = new Set();
    page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const from = msg.location().url;
      if (URL.canParse(from) && THIRD_PARTY_HOSTS.includes(new URL(from).hostname)) return;
      if (notFoundPages.has(from) && msg.text().startsWith("Failed to load resource")) return;
      problems.push(`console.error: ${msg.text()} (${from})`);
    });
    // The site's own files. Documents are left out: the 404 test opens one on purpose.
    page.on("response", (res) => {
      const url = new URL(res.url());
      if (res.status() === 404 && res.request().isNavigationRequest() && res.frame() === page.mainFrame()) {
        notFoundPages.add(res.url());
      } else if (url.hostname === "127.0.0.1" && res.status() >= 400) {
        problems.push(`HTTP ${res.status()}: ${url.pathname}`);
      }
    });
    // ERR_ABORTED is the browser cancelling a load on purpose (a lightbox photo
    // replaced before it finished, a navigation away); a missing file is a 404 above.
    page.on("requestfailed", (req) => {
      if (req.failure()?.errorText === "net::ERR_ABORTED") return;
      if (new URL(req.url()).hostname === "127.0.0.1")
        problems.push(`failed: ${req.url()} ${req.failure()?.errorText}`);
    });

    // Time starts at NOW and runs at the normal pace, so the swipe timing
    // checks in main.js (Date.now() differences) still work.
    await page.clock.install({ time: NOW });
    await stubThirdParties(page, external);
    if (eventsFile) {
      await page.route("**/assets/data/events.json", (route) => route.fulfill({ json: eventsFile }));
    }

    await use(page);

    const unexpected = problems.filter((p) => !expectedProblem?.test(p));
    expect(unexpected, "console errors, page errors or failed site requests").toEqual([]);
    expect(external, "requests to unknown third parties").toEqual([]);
  },
});

const MOBILE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true };

// The page is ready when the mixes and the events list are in (the mixes are in the HTML).
async function openHome(page, path = "") {
  const res = await page.goto(path);
  expect(res.status()).toBe(200);
  await expect(page.locator(".mix-row")).toHaveCount(5);
  await expect(page.locator("#events-list .events-heading").first()).toBeVisible();
  return res;
}

// What the player's iframe is showing. The page navigates the frame itself,
// so its src attribute says nothing.
async function playerUrl(page) {
  const frame = await (await page.locator("#mix-player-iframe").elementHandle()).contentFrame();
  return frame.url();
}

async function scrollToBottom(page) {
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
}

// ===== LOAD =====
test("home loads with all its files and no errors", async ({ page }) => {
  await openHome(page);
  await expect(page.locator("#events-status")).toBeHidden();
  await expect(page.locator("#footer-year")).toHaveText("2026");
  // Bring every lazy image into view so its request is made (and checked by the fixture).
  for (const id of ["about", "music", "events", "gallery", "contact"]) {
    await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
  }
  await scrollToBottom(page);
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.images]
          .filter((img) => !img.complete || img.naturalWidth === 0)
          .map((img) => img.currentSrc || img.src)
      )
    )
    .toEqual([]);
  const zip = await page.locator("a[download]").getAttribute("href");
  expect((await page.request.head(zip)).status()).toBe(200);
});

// ===== EVENTS =====
for (const [name, use] of [
  ["desktop", {}],
  ["mobile", MOBILE],
]) {
  test.describe(`events (${name})`, () => {
    test.use(use);

    test("render under Upcoming and Past with visible titles", async ({ page }) => {
      await openHome(page);
      const list = page.locator("#events-list");
      await expect(list.locator(".events-heading")).toHaveText(["Upcoming", "Past"]);

      const upcoming = list.locator(".event-row:not(.is-past)");
      await expect(upcoming.locator(".event-name")).toHaveText([
        "Tonight at Bridge",
        "Solstice Warm-up",
        "Summer Opening Night",
      ]);
      // Only ra.co links are kept.
      await expect(upcoming.nth(1)).toHaveAttribute("href", "https://ra.co/dj/jochi");
      await expect(upcoming.nth(2)).toHaveAttribute("href", "https://ra.co/events/1");

      // One list per section; the separators and arrow are not read out.
      await expect(list.getByRole("list")).toHaveCount(2);
      await expect(upcoming.first()).toHaveAccessibleName(/\(opens Resident Advisor in a new tab\)$/);
      await expect(upcoming.first()).not.toHaveAccessibleName(/\/|↗/);

      const past = list.locator(".event-row.is-past");
      await expect(past).toHaveCount(6);
      await expect(past.first().locator(".event-name")).toHaveText("Last Night Session");
      await expect(page.locator("#events .text-link")).toHaveText(/More past events on Resident Advisor/);

      // B1 in the QA report: titles squeezed to zero width on mobile.
      for (const title of await list.locator(".event-name").all()) {
        await expect(title).toBeVisible();
        expect((await title.boundingBox()).width).toBeGreaterThan(80);
      }
    });
  });
}

test.describe("structured data", () => {
  const ARTIST = "https://josefinaestevez.github.io/jochi-portfolio/#artist";

  test("describes the artist and the upcoming events", async ({ page }) => {
    await openHome(page);
    const artist = JSON.parse(await page.locator('head script[type="application/ld+json"]').first().textContent());
    expect(artist["@graph"].find((node) => node["@type"] === "MusicGroup")["@id"]).toBe(ARTIST);

    const events = JSON.parse(await page.locator("#events-jsonld").textContent());
    expect(events["@graph"].map((ev) => ev.name)).toEqual([
      "Tonight at Bridge",
      "Solstice Warm-up",
      "Summer Opening Night",
    ]);
    for (const ev of events["@graph"]) {
      expect(ev["@type"]).toBe("MusicEvent");
      expect(ev.performer).toEqual({ "@id": ARTIST });
    }
    // Only ra.co event pages are linked.
    expect(events["@graph"].map((ev) => ev.url)).toEqual([
      "https://ra.co/events/2",
      undefined,
      "https://ra.co/events/1",
    ]);
  });
});

test.describe("events with nothing upcoming", () => {
  test.use({ eventsFile: { events: EVENTS.filter((ev) => ev.date < "2026-06-15") } });

  test("say booking is open", async ({ page }) => {
    await openHome(page);
    await expect(page.locator(".events-none")).toHaveText("No upcoming dates — booking open");
    await expect(page.locator(".events-none a")).toHaveAttribute("href", "#contact");
    await expect(page.locator("#events-list .events-heading")).toHaveText(["Upcoming", "Past"]);
    await expect(page.locator("#events-jsonld")).toHaveCount(0);
  });
});

test.describe("events that fail to load", () => {
  test.use({
    eventsFile: null,
    // The fixture's own response check, and Chromium's console error for it.
    expectedProblem:
      /^(HTTP 500: \/jochi-portfolio\/assets\/data\/events\.json|console\.error: Failed to load resource: the server responded with a status of 500 .*\/assets\/data\/events\.json\))$/,
  });

  test("point to Resident Advisor", async ({ page }) => {
    await page.route("**/assets/data/events.json", (route) => route.fulfill({ status: 500 }));
    await page.goto("");
    await expect(page.locator("#events-status")).toHaveText(/Couldn't load events/);
    await expect(page.locator("#events .text-link")).toHaveAttribute("href", "https://ra.co/dj/jochi");
  });
});

test.describe("an events module that fails to load", () => {
  test.use({
    expectedProblem: /^(failed: .*events-view\.js .*|console\.error: Failed to load resource: .*events-view\.js\))$/,
  });

  test("says so", async ({ page }) => {
    await page.route("**/assets/js/events-view.js", (route) => route.abort("failed"));
    await page.goto("");
    await expect(page.locator("#events-status")).toHaveText(/Couldn't load events/);
  });
});

test.describe("long event names", () => {
  test.use({
    eventsFile: {
      events: [
        {
          id: "long",
          date: "2099-01-01",
          title: "Studio Stereo x Bridge48 pres. IVAN POSEIDON (until 5am)",
          venue: "La Terrrazza at Poble Espanyol de Montjuïc",
          city: "L'Hospitalet de Llobregat",
          country: "Spain",
        },
      ],
    },
  });

  test("are shown in full, without sideways scrolling", async ({ page }) => {
    await openHome(page);
    const name = page.locator(".event-name");
    for (const width of [375, 812, 1024, 1101, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await name.evaluate((el) => el.clientWidth), `title width at ${width}px`).toBeGreaterThan(150);
      expect(await name.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
});

test("the open player does not cover the phone menu", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openHome(page);
  await page.locator(".mix-row").first().click();
  await expect(page.locator("#mix-player")).toBeInViewport({ ratio: 1 });
  await page.locator(".nav-toggle").click();
  const onTop = await page.locator('#nav-links a[href="#contact"]').evaluate((link) => {
    // Hit testing skips inert elements, so lift that to see what is painted on top.
    document.getElementById("mix-player").inert = false;
    const box = link.getBoundingClientRect();
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === link;
  });
  expect(onTop).toBe(true);
});

// ===== DEEP LINKS =====
// B2 in the QA report: the browser scrolls to the #fragment before the events
// list renders, and the rows then push the target down. The events response is
// held back until the page has landed on the target, then the test checks that
// the target is still where it was.
for (const hash of ["contact", "gallery"]) {
  test(`deep link to #${hash} stays on target after the events load`, async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await page.route("**/assets/data/events.json", async (route) => {
      await gate;
      await route.fulfill({ json: { events: EVENTS } });
    });

    await page.goto(`#${hash}`);
    // How far the page is from the target's scroll position: the target at
    // the top, or the end of the page if it is too close to the end for that.
    const offTarget = () =>
      page.locator(`#${hash}`).evaluate((el) => {
        const root = document.documentElement;
        const target = Math.min(el.getBoundingClientRect().top + window.scrollY, root.scrollHeight - root.clientHeight);
        return Math.round(window.scrollY - target);
      });
    // Landed near the target with the list still loading (later layout
    // shifts, such as fonts, can move it a little).
    await expect(page.locator("#events-status")).toHaveText(/Loading events/);
    await expect.poll(offTarget).toBeLessThan(100);
    await expect.poll(offTarget).toBeGreaterThan(-100);

    release();
    await expect(page.locator(".event-row")).toHaveCount(9);
    await expect.poll(offTarget).toBeLessThan(5);
    await expect.poll(offTarget).toBeGreaterThan(-5);
  });
}

// ===== LIGHTBOX =====
test("lightbox: keyboard open, arrows, modal focus, Escape and focus return", async ({ page }) => {
  await openHome(page);
  const lightbox = page.locator("#lightbox");
  const counter = page.locator("#lightbox-counter");
  const first = page.locator(".gallery-item").first();

  await first.focus();
  await page.keyboard.press("Enter");
  await expect(lightbox).toBeVisible();
  await expect(page.locator(".lightbox-close")).toBeFocused();
  await expect(counter).toHaveText("Photo 1 of 6");
  const bodyOverflow = () => page.evaluate(() => getComputedStyle(document.body).overflowY);
  expect(await bodyOverflow()).toBe("hidden");
  await expect(page.locator("#lightbox-img")).toHaveAttribute("src", "assets/images/1-full.webp");

  await page.keyboard.press("ArrowRight");
  await expect(counter).toHaveText("Photo 2 of 6");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(counter).toHaveText("Photo 6 of 6");

  // The dialog is modal: the page behind it can't take focus. (Tab may still
  // reach the browser's own toolbar, which leaves the body focused here.)
  for (let n = 0; n < 5; n++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !document.activeElement.closest("nav, main, footer"))).toBe(true);
  }

  await page.keyboard.press("Escape");
  await expect(lightbox).toBeHidden();
  await expect(first).toBeFocused();
  expect(await bodyOverflow()).not.toBe("hidden");

  // The close button and the area around the photo close it too.
  await first.click();
  await page.locator(".lightbox-close").click();
  await expect(lightbox).toBeHidden();
  await first.click();
  await lightbox.click({ position: { x: 5, y: 300 } });
  await expect(lightbox).toBeHidden();
});

test.describe("mobile", () => {
  test.use(MOBILE);

  test("lightbox: swipe changes photo", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "touch input through CDP");
    await openHome(page);
    await page.locator(".gallery-item").first().tap();
    const counter = page.locator("#lightbox-counter");
    await expect(counter).toHaveText("Photo 1 of 6");

    // Real touch input (not synthetic DOM events), so the passive listeners
    // see what a phone would send.
    const cdp = await page.context().newCDPSession(page);
    const swipe = async (fromX, toX, y = 400, toY = y) => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: fromX, y }] });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: (fromX + toX) / 2, y: (y + toY) / 2 }],
      });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: toX, y: toY }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };

    await swipe(300, 80);
    await expect(counter).toHaveText("Photo 2 of 6");
    await swipe(80, 300);
    await swipe(80, 300);
    await expect(counter).toHaveText("Photo 6 of 6");
    // Mostly vertical: ignored.
    await swipe(200, 140, 200, 600);
    await expect(counter).toHaveText("Photo 6 of 6");
    await expect(page.locator("#lightbox")).toBeVisible();
  });

  test("skip link: first Tab stop, moves focus past the nav", async ({ page }) => {
    await openHome(page);
    const skip = page.locator(".skip-link");

    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();

    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
  });

  test("menu: opens, closes with Escape, a link, and on resize", async ({ page }) => {
    await openHome(page);
    const toggle = page.locator(".nav-toggle");
    const links = page.locator("#nav-links");
    const bodyOverflow = () => page.evaluate(() => document.body.style.overflow);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(links.locator('a[href="#contact"]')).toBeVisible();
    expect(await bodyOverflow()).toBe("hidden");
    // Nothing behind the menu can take focus.
    for (const behind of [".skip-link", "main", "footer", "#mix-player"]) {
      await expect(page.locator(behind)).toHaveJSProperty("inert", true);
    }

    await page.keyboard.press("Escape");
    await expect(page.locator("main")).toHaveJSProperty("inert", false);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(links).not.toHaveClass(/open/);
    await expect(toggle).toBeFocused();
    expect(await bodyOverflow()).toBe("");

    await toggle.click();
    await links.locator('a[href="#contact"]').click();
    await expect(links).not.toHaveClass(/open/);
    await expect(page).toHaveURL(/#contact$/);
    expect(await bodyOverflow()).toBe("");

    // B5 in the QA report: widening the window with the menu open left the page scroll-locked.
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(links).not.toHaveClass(/open/);
    expect(await bodyOverflow()).toBe("");
  });
});

// ===== MIXES AND PLAYER =====
for (const [name, use] of [
  ["desktop", {}],
  ["mobile", MOBILE],
]) {
  test.describe(`player (${name})`, () => {
    test.use(use);

    test("mix card opens the player, which leaves the footer visible and returns focus", async ({ page }) => {
      await openHome(page);
      const card = page.locator(".mix-row").first();
      const player = page.locator("#mix-player");
      await expect(card).toHaveAccessibleName("Play Moonrise Sessions Vol. 4");

      await card.click();
      await expect(player).toHaveClass(/active/);
      await expect(page.locator("#mix-player-title")).toHaveText("Moonrise Sessions Vol. 4");
      await expect(page.locator("#mix-player-meta")).toHaveText("Jan '27 · 1h03");
      await expect.poll(() => playerUrl(page)).toMatch(/^https:\/\/w\.soundcloud\.com\/player\/.*tracks\/2468673249/);
      // Let the slide-in finish so the player's box is final.
      await player.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));

      // B3 in the QA report: the player covered the end of the page.
      await scrollToBottom(page);
      await expect
        .poll(async () => {
          const footer = await page.locator("footer").boundingBox();
          const bar = await player.boundingBox();
          return footer.y + footer.height - bar.y;
        })
        .toBeLessThanOrEqual(1);

      await page.locator("#mix-player-close").focus();
      await page.keyboard.press("Enter");
      await expect(player).not.toHaveClass(/active/);
      await expect(card).toBeFocused();
      await expect.poll(() => playerUrl(page)).toBe("about:blank");
    });
  });
}

// Issue #99: crawlers that don't run JavaScript still see the mixes.
test.describe("mixes without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("are in the HTML with their names and details", async ({ page }) => {
    await page.goto("./");
    const cards = page.locator("#mixes-list .mix-row");
    await expect(cards).toHaveCount(5);
    await expect(cards.first()).toHaveAccessibleName("Play Moonrise Sessions Vol. 4");
    await expect(cards.first()).toHaveAccessibleDescription("Jan '27 · 1h03");
    await expect(cards.nth(3)).toHaveAccessibleName("Play Moonrise Sessions Vol. 2");
    await expect(cards.nth(3)).toHaveAccessibleDescription("1h");
    // Nothing would happen on click, so they don't offer it.
    for (const card of await cards.all()) await expect(card).toBeDisabled();
  });
});

// Navigating the iframe used to add history entries, so Back reloaded an
// earlier mix in the closed player instead of leaving the page.
test("playing mixes adds no history, so Back leaves the page", async ({ page }) => {
  await page.goto("missing-first-page");
  await openHome(page);
  const length = () => page.evaluate(() => history.length);
  const before = await length();
  const cards = page.locator(".mix-row");

  for (const [index, trackId] of ["2468673249", "2381227773", "2245589858"].entries()) {
    await cards.nth(index).click();
    await expect.poll(() => playerUrl(page)).toContain(`tracks/${trackId}`);
  }
  // The frame has no src attribute, so autoplay is delegated to SoundCloud by name.
  const frame = await (await page.locator("#mix-player-iframe").elementHandle()).contentFrame();
  await expect(page.locator("#mix-player-iframe")).toHaveAttribute("allow", "autoplay https://w.soundcloud.com");
  // document.featurePolicy only exists in Chromium.
  expect(await frame.evaluate(() => document.featurePolicy?.allowsFeature("autoplay") ?? true)).toBe(true);

  await page.locator("#mix-player-close").click();
  await expect.poll(() => playerUrl(page)).toBe("about:blank");
  expect(await length()).toBe(before);

  await page.goBack();
  await expect(page).toHaveURL(/missing-first-page$/);
});

test("coming back to the page does not reload the last mix", async ({ page }) => {
  await page.goto("./");
  await page.locator(".mix-row").first().click();
  await expect.poll(() => playerUrl(page)).toContain("tracks/");

  await page.goto("./elsewhere");
  await page.goBack({ waitUntil: "networkidle" });
  await expect.poll(() => playerUrl(page)).toBe("about:blank");
});

// ===== LAYOUT =====
for (const width of [375, 768, 1280]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openHome(page);
    await expect(page.locator(".event-row")).toHaveCount(9);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBe(0);
  });
}

// ===== PUBLISHED FILES =====
test("the Search Console ownership file is published unchanged", async ({ request }) => {
  const res = await request.get("google61820f80819df595.html");
  expect(res.status()).toBe(200);
  expect(await res.text()).toBe("google-site-verification: google61820f80819df595.html");
});

// ===== 404 =====
test("404 page at a nested unknown path links home", async ({ page }) => {
  const res = await page.goto("some/missing/page");
  expect(res.status()).toBe(404);
  await expect(page).toHaveTitle("Page not found — JOCHI");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  // Styled and with its logo: both resolve through <base href="/jochi-portfolio/">.
  await expect(page.locator(".not-found-logo-img")).toHaveJSProperty("complete", true);
  expect(await page.locator(".not-found-logo-img").evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  expect(await page.locator(".btn").evaluate((el) => getComputedStyle(el).display)).not.toBe("inline");

  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page).toHaveURL(/\/jochi-portfolio\/$/);
  await expect(page.locator(".mix-row")).toHaveCount(5);
});

// ===== ACCESSIBILITY =====
for (const [name, use] of [
  ["375px", MOBILE],
  ["1280px", {}],
]) {
  test.describe(`axe at ${name}`, () => {
    test.use(use);

    test("home has no violations", async ({ page }) => {
      await openHome(page);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
    });

    test("404 page has no violations", async ({ page }) => {
      await page.goto("missing");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
    });
  });
}
