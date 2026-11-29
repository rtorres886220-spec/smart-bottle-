# PLAN: Smart Bottle as a multi-page website

This is a plan; nothing in it is built yet. Written 2026-11-29. Locks: none loaded (there is no DECISIONS.md or DESIGN_SPEC.md).

## 0. The weak point

The product has almost no facts that sell yet.
- `cad/SmartBottle.scad:13-24` says the model is concept-stage and "NOT a production design".
- It has no battery or wiring.
- It holds about 585 mL, against a 24 oz spec.
- Every reading on the cap screen is demo data (SITE_PROMPT §1, §7).

So the copy can state today:
- what the bottle is built from;
- what each part is designed to do.

It cannot state, as fact:
- what it measures, or how accurately;
- battery life, capacity, price or ship date.

Copy that states any of those as fact is FAKE.

Every line of copy below traces to a row in `FACTS.md`. When real facts arrive, the lines get stronger without a redesign.

Pages also don't produce buyers. The waitlist form is still a demo: `VITE_FORM_ENDPOINT` is empty (see `site/README.md`), so it sends nothing. Connecting the form and sending traffic to the site is the revenue step (§11). The pages are only the vehicle.

## 1. What changes, what stays

- **Breaks SITE_PROMPT §2, "Rules it breaks" 1–4,** on every page except `/explore/`:
  - no page;
  - no buttons;
  - scrolling doesn't scroll;
  - no paragraphs.

  What depends on these rules moves to `/explore/` only: the §16 "no scroll" test, the DOM mirror as the only text, and the 300-word budget.
- **Keeps SITE_PROMPT §2, "Rules it keeps" 1–6,** on every page.
- **Keeps the honesty rules from §1 and §7** on every page:
  - no capacity figure;
  - DEMO DATA wherever numbers appear;
  - none of "measures", "diagnoses", "clinically" or accuracy figures.
- **Keeps every current feature.** Today's app moves, unchanged, to `/explore/`. That covers the dial, the grip and sweat holds, pour, the 21-part exploded view, the inside dive, the waitlist, power off, sound, help, the clarity layer and the deep links.

## 2. Sitemap

The nav on every page: How it works · Inside · Explore 3D · **Join the waitlist**.

The footer on every page: Privacy, and the line "Concept product. Screen readings are demo data."

| Page | URL | Its one job | Content | 3D |
|---|---|---|---|---|
| Home | `/` | Say what it is in 5 s, then ask for the email | H1, 1 line, 4 fact rows, 2 buttons | A hero bottle: it idles with the cap screen live, and drag turns it |
| How it works | `/how-it-works/` | Show the 4 things it is designed to do | 4 sections: Grip, Sweat, Liquid, Screen | One sticky bottle. Each section switches it to that chapter as it scrolls into view: the strips glow, the pad glows, the base reads a pour, the screen lights |
| Inside | `/inside/` | Show that it is engineered | The exploded view with 21 labelled parts, then a spec table | Today's C4 exploded view with callouts. Click a part to inspect it |
| Explore | `/explore/` | Let people play with it | Today's app | The full app |
| Waitlist | `/waitlist/` | Convert | The form, then 3 one-line Q&As (what you get, when, price) | None |
| Privacy | `/privacy/` | Meet the minimum for collecting email | Plain text | None |
| 404 | `404.html` | Get people back | Empty bottle, "Nothing here.", a link home | A still render |

Old deep links such as `/#grip` and `/#/anatomy/18` redirect to `/explore/#…`, so links already shared keep working.

## 3. Copy rules (test-enforced)

1. **Length.**
   - H1: 6 words or fewer.
   - Body: 50 words or fewer per page, and 250 words or fewer for the whole site.
   - Not counted: nav, footer, form labels and spec-table values.
   - A test counts the words from the built HTML.
2. **One line, one fact.** Each line names a part and what it does, plus a number where one exists.
3. **Every line is traced.** Each line carries a `data-fact="F05"` attribute whose id is in `FACTS.md`. A test fails on any line without one.
4. **Banned words:** smart, revolutionary, seamless, cutting-edge, next-gen, effortless, ultimate, measures, diagnoses, clinically, accurate. Any capacity figure is banned too.
5. **CONCEPT facts are phrased as design, not as results.** Write "A thumb pad for sweat sodium.", never "Measures your sodium."
6. **Style:** sentence case; numbers as digits with units ("79 mm"); no exclamation marks.

## 4. FACTS.md: draft rows (finished in phase 0)

| id | Fact | Source | Tag |
|---|---|---|---|
| F01 | 21 parts | `SmartBottle.scad` PART_COUNT = 21; the GLB has 21 named parts | DESIGN |
| F02 | Octagonal shell, 79 mm across | `SmartBottle.scad:121` | DESIGN |
| F03 | Lid 62 mm across | `SmartBottle.scad:196` | DESIGN |
| F04 | Height about 257 mm without the dock | GLB bounding box is 267.9 mm with the dock (rough script, assumes no node rotation) | UNPROVEN: re-measure from the SCAD |
| F05 | Two electrode strips on the body, for grip | part 6 | CONCEPT |
| F06 | Thumb pad with 5 contacts, for sweat sodium | part 7, `SmartBottle.scad:604` | CONCEPT |
| F07 | Spectrometer in the base, to identify the liquid | part 4 | CONCEPT |
| F08 | AMOLED screen in the cap, under cover glass | parts 18, 19 | CONCEPT |
| F09 | Wireless charging dock | parts 1, 3 | CONCEPT. Say "Qi2" only once it is certified |
| F10 | Twist ring on the cap, 8 positions | part 21, octagon facets | DESIGN |
| F11 | Flip latch on the lid | part 15 | DESIGN |
| F12 | Silicone bumper on the base | part 2 | DESIGN |
| F13 | 4 sensor parts: strips, pad, spectrometer, optical lens | parts 4, 6, 7, 12 | DESIGN (the parts exist); the functions are CONCEPT |
| none | Capacity | SITE_PROMPT §17.4 is still open | BLOCKED: owner decision |
| none | Name, price, ship date, battery life | no source | BLOCKED: owner decision |

## 5. Draft copy: Home (46 words, every line traced)

> **4 sensors. 1 bottle.** [F13]
> A concept bottle built to read your grip, your sweat and what you pour. [F05–F07]
> **Grip.** Two electrode strips on the body. [F05]
> **Sweat.** A 5-contact thumb pad for sodium. [F06]
> **Liquid.** A spectrometer in the base. [F07]
> **Screen.** AMOLED in the cap, under cover glass. [F08]
> [Join the waitlist] [Explore in 3D]

## 6. Build

- **Pages.**
  - Vite multi-page build: `build.rollupOptions.input` lists the 6 HTML entries.
  - All text is static HTML, readable with JS off. No framework.
  - The nav and footer come from one source, a small `transformIndexHtml` partial plugin (`<!-- @nav -->`).
- **Shared code in `src/site/`:**
  - `site.css`: ring cyan `#00E5FF` from `pipeline/config.py`, plus Inter;
  - `nav.ts`: the phone menu only;
  - `form.ts`: one waitlist form, used on `/waitlist/` and inline on Home.
- **Viewer in `src/viewer/`.** Split today's `main.ts` boot into `mountBottle(host, mode)`, with four modes:
  - `hero`: the lo model, an idle turn and the live cap screen. Drag orbits the bottle, and that is all: wheel and touch scroll pass through to the page. It pauses offscreen (IntersectionObserver) and in hidden tabs.
  - `story`: a sticky canvas. Sections drive `machine.go(C1 | C2 | C3 | S1)`, and the holds and pours play by themselves with no input. With reduced motion, each section shows a still.
  - `exploded`: the C4 overview, the 21 callouts from `ui.ts`, and previous / next part. The wheel scrolls the page.
  - `full`: today's app, unchanged, at `/explore/`.
- **Scroll rule.** Only `/explore/` captures the wheel. Today the wheel turns the dial; on a long page that would trap the scroll.
- **Load order.**
  - Text and a still render paint first.
  - The model loads after `load`, and only on pages with a canvas.
  - Every page uses the same model URL, so the browser fetches it once.
- **SEO.**
  - Each page gets a title, a description, a canonical URL and an OG image from `renders/`.
  - Add `sitemap.xml` and `robots.txt`.
- **Form.**
  - `VITE_FORM_ENDPOINT` points at the owner's provider.
  - Add a honeypot field, and one optional question: "Main sport".
  - Until the endpoint is set, the form stays a labelled demo that sends nothing, as today.
- **Analytics.** Cookieless (the owner chooses the service). Events: CTA click, form submit, Explore opened.
- **Artifact preview.**
  - Phase 1 tests whether links from one page to another work in the claude.ai artifact host: UNPROVEN. That host serves supporting HTML files without its skeleton, and only a plain `#name` hash reaches the page.
  - Fallback: the artifact build stitches the pages into one scrolling document, with `#how`, `#inside`, `#explore` and `#waitlist` anchors.

## 7. Budgets (targets; report measured values with the command used)

- **Text pages:** 50 KB gzip or less of HTML, CSS and JS before any 3D. This is my target, not a benchmark.
- **3D pages:**
  - The model loads after first paint.
  - The hero uses the lo tier: 1.31 MB with meshopt (`site/README.md`).
  - The artifact build ships without meshopt, at 3.69 MB.
- **Phone at 390×844:**
  - no horizontal scroll;
  - tap targets 44 px or larger;
  - body text 16 px or larger.
- **Frame rates:** SwiftShader frame rates are not performance evidence. Real-device speed stays unproven until it is measured on hardware.

## 8. Tests

New `tests/pages.js`. Run it on every page, at 1440×900 and at 390×844:
- HTTP 200 and 0 console errors;
- no horizontal scroll, the nav links resolve, exactly one H1;
- the word budget and the banned words;
- every visible line has a `data-fact` id that is in `FACTS.md`;
- the footer concept line is present;
- the text is readable with JS off;
- axe reports 0 serious or critical issues;
- transfer bytes are recorded;
- the wheel scrolls the page (every page except `/explore/`).

On `/explore/`, `tests/site.js` keeps today's 88 checks, re-pointed at the new URL. It also gets the clarity checks still open:
- the 21 callouts don't overlap and are all on screen;
- clicking a callout focuses its part;
- a chapter chip opens its chapter in one press;
- help opens and closes;
- the hold button works;
- Back works;
- the dock is clear of the projection.

Screenshots of every page are inspected before any phase is called done.

## 9. Phases (stop and show screenshots after each)

| Phase | Delivers | Done when |
|---|---|---|
| 0 Facts | `FACTS.md` with a source for every row; owner answers to §10 | Every row is tagged |
| 1 Pages | 6 static pages, nav, copy, renders as images, form, privacy, 404 and SEO. Today's app moves to `/explore/` | The §8 page checks pass, and the screenshots are inspected |
| 2 3D | The viewer split; the hero, story and exploded modes; the phone layout fixes on `/explore/` | All §8 checks pass, including the 88 + clarity checks on `/explore/` |
| 3 Launch | Deployed to a static host; form and analytics live; artifact preview republished; STATUS ledger | One real test signup arrives end to end |

## 10. Owner inputs (blocking)

1. **Is there a working prototype, or is this a concept demand test?** The answer changes every CONCEPT line.
2. **Product name and capacity** (SITE_PROMPT §17.3, §17.4).
3. **Accounts:** a form provider, a static host (Netlify, Vercel or GitHub Pages) and an analytics service.
4. **Price or deposit**, if any, and a launch window.

## 11. Demand test (after phase 3)

- **Niche:** long-course triathletes. Sweat sodium is the one feature no plain bottle has, and sodium loss matters most in races that last for hours.
- **Offer:** a free waitlist, plus the "Main sport" question. Take deposits only once a price exists.
- **Channel:** one paid ad set on one platform, pointing at `/`.
  - Budget: $200 or 300 landing visits, whichever comes first.
  - Pass: 5% or more of visits sign up. Keep going.
  - Fail: under 2%. Change the headline or the offer before spending more.
  - These thresholds are my picks, not benchmarks.

## 12. The strongest case that this fails

- **Copy versus claims.** Copy honest enough to pass §7 may read too soft to sell. Copy that sells may claim a sensor that does not work yet. Only real prototype data fixes this.
- **No traffic.** Pages without traffic produce nothing, and the build can eat the time the demand test needs.
- **Losing what made it memorable.** A conventional layout drops the thing people would remember. The hedge is the hero bottle on Home and the whole app at `/explore/`.
