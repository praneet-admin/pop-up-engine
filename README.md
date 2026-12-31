# Pop-Up Engine

A local, single-user demo that helps small businesses turn spare capacity into
joint pop-up offers: for example, a café's quiet back room plus a baker who
needs somewhere to teach.

**Live demo:** https://praneet-admin.github.io/pop-up-engine/ (static, runs in your browser; nothing is sent anywhere)

**In one sentence:** Pop-Up Engine pairs a venue's quiet hours with a local
maker who needs a room, checks five plain rules, and estimates what each side
would earn.

**Everything here is fictional and local.** The businesses, the town of
Larkfield and every figure are made up. There are no accounts, bookings,
payments, messages or servers. Matches and money figures are estimates from
simple rules, not quotes, and they never promise that a pop-up will happen.

## Launch

No install, build step, API key or internet connection is needed. It is plain
HTML, CSS and JavaScript.

- **Easiest:** open `index.html` in a current browser (Chrome, Edge, Firefox
  or Safari). On Mac, double-click it in Finder. On Windows, double-click it in
  File Explorer.
- **If your browser restricts local files**, serve the folder and open the
  address it prints:

  ```
  python3 -m http.server 8000
  ```

  On Windows use `py -m http.server 8000`. Then visit
  `http://localhost:8000`.

The scripts are classic `<script>` files (no modules, no `fetch`), so the app is
designed to work from `file://` too.

## Using it

The app opens on **Story**, a scroll-driven walkthrough of one worked example:
a camera move down a miniature street, from the empty café to the bakery and
back inside for the class. The story always uses the original demo café, demo
bakery and demo proposal, so editing or deleting those records in your data
does not change it. Only your Assumptions (fill rate, road factor, currency
and so on) change its figures, and its last chapter counts the matches in your
own data. The pictures are fixed renders of that demo pair, with the shop names
painted on the signs.

- Scroll, or use the numbered chapter buttons, to move through six chapters:
  empty hours, the maker, the match, the pop-up, the split, and your turn.
- **Skip to matches** sits on the cover and, while the story animates, next to the chapter buttons. The section tabs stay in the top bar throughout, so the tools are always one click away.
- The *match* chapter shows a pass/fail summary of the five rules. **Why**
  expands the reasoning, with a link to compare every pair in Matches. Each
  chapter keeps to a headline and a few figures; the details sit behind
  expandable sections.

The other tabs:

| Tab | What it does |
|---|---|
| **Matches** | Every venue × activity pair, recalculated from current data. Filter by workable, near miss (one rule fails) or unworkable. Each card explains every rule and, for misses, what fails. |
| **Venues & activities** | Add, edit and delete opportunities. Forms validate on save and list what to fix. |
| **Proposals** | Draft a proposal from a workable match, adjust day, start time, attendees, ticket price, venue share and notes, and track a status: Draft, Reviewing terms, Ready to discuss, Agreed in principle, or Shelved. |
| **How it works** | The rules and the assumptions behind the estimate. |

**Assumptions** (top bar) sets the currency, expected fill rate, road factor,
travel cost and how venue hire is rounded (15, 30 or 60-minute blocks). **Demo data** restores the demo or starts empty.

### The rules

A pair is *workable* when all five pass, a *near miss* when exactly one fails,
and *unworkable* otherwise.

1. **Shared day:** the venue and the activity are both available on at least one weekday.
2. **Time overlap:** the overlapping window is long enough for setup, the session and pack-down.
3. **Capacity:** the venue holds at least the activity's minimum group, and the plan uses the smaller of the venue capacity and the activity maximum.
4. **Facilities:** the venue has every facility the activity needs.
5. **Travel distance:** the estimated road distance (straight line between district centres × road factor, default 1.3) is within the activity's travel limit.

A money check is shown alongside the rules. It warns when expected attendance is
below the minimum group, or when the estimate shows a loss.

### The estimate and its limits

- **Income:** expected attendees (planned places × fill rate, default 70%) × ticket price.
- **Costs:** venue hire (hourly rate, billed in 30-minute blocks by default, adjustable in Assumptions, plus any flat fee), the host fee, round-trip travel (default £0.45/km) and materials per person.
- **Left to share:** income minus costs, split by the venue share you set.

The estimate leaves out tax, card or platform fees, insurance, staff time,
marketing and no-shows. Distances use fictional district centres, not real
roads. Treat every figure as a starting point for a conversation.

Money is stored in whole minor units (pence or cents) and shown in one currency.
Changing the currency relabels the amounts; it does not convert them.

### When source data changes

A saved proposal keeps its terms even if the venue or activity changes later.
It is never shown as currently feasible when it no longer fits:

The same check decides the proposal card, the edit form and the tests: all five
pair rules must pass, and the saved day, start time and expected people must fit.

- **Needs review:** the terms no longer fit the current data. The card lists
  what changed and hides the estimate until everything fits again.
  - If a proposal term is the problem (the hours moved, capacity dropped below
    the expected people, or the activity's minimum group rose above them, which
    also shows a **Too few people** badge), the edit form opens with those
    fields highlighted and no estimate until they fit.
  - If a pair rule fails (for example the venue lost a needed facility or the
    travel distance is now over the limit), the form cannot fix it. It shows
    the saved terms read-only, with no estimate, and lets you change only the
    title, status and notes. Fix the venue or activity, then reopen it.
- **Source removed:** the venue or activity was deleted. The draft is kept with
  its last saved terms, and you can still change its status and notes.

## Data and storage

- Data is saved in this browser's `localStorage` under the key `popup-engine:v1`. Nothing leaves the browser.
- It belongs to this browser and this page address. Another browser, another computer, or a private window does not see it. Opening the file from a different folder location or a different local server address may also start fresh.
- Clearing site data in the browser deletes it.
- Two open tabs of the app stay in step.
- If saved data cannot be read, the app restores the demo, keeps the unreadable copy under `popup-engine:v1:unreadable-backup`, and shows a notice.
- If the browser blocks storage, the app still runs, but changes last only until you reload, and a notice says so.

## Resetting

- **Demo data → Restore demo data** brings back the fictional examples (8 opportunities, 1 proposal) and replaces your current data.
- **Demo data → Start empty** clears everything so you can enter your own fictional data.
- To wipe it completely, clear this site's data in the browser settings, or run `localStorage.removeItem('popup-engine:v1')` in the browser console.

## Accessibility and motion

- Keyboard: skip link, arrow keys, Home and End on the section tabs, visible focus, and dialogs that close with Esc and return focus.
- If the system asks for reduced motion, or the window is shorter than 480px, the story shows one still frame per chapter with the same text and figures, with no scroll-linked animation.
- On narrow screens the story uses a portrait render; chapter cards sit below the scene, and the rule details collapse behind a button.
- The scene is decorative and hidden from screen readers; every fact in it is also in the chapter text.

## Tests

Two dependency-free test files run with Node, with nothing to install:

```
node tests/rules.test.js
node tests/store.test.js
```

`rules.test.js` (36 tests) covers the matching rules, estimates, seed pairs and
saved-proposal feasibility after facility, distance, capacity and minimum-group
changes or a deleted source. `store.test.js` (8 tests) runs the real storage
code against an in-memory stand-in for `localStorage`: activity create, edit
and delete, reload persistence, settings, and restoring the demo. The browser UI
itself is checked by hand; there is no automated browser test.

## Structure

```
index.html        page shell, tabs and panels
css/styles.css    design tokens, components and story styles
js/rules.js       pure rules, estimates and validation (no DOM)
js/seed.js        fictional demo data
js/store.js       the only code that touches localStorage
js/story.js       scroll story: frame playback on a canvas, callouts, chapters
assets/story/     rendered frames (desktop 16:9, portrait 9:16) and their
                  callout positions (frames.js)
tools/blender/    scene.py, which builds and renders the story scene
js/app.js         rendering, forms, dialogs and routing
tests/            node tests for rules.js and store.js
```

### Growing it

- `rules.js` has no DOM access and can move to a server or a shared package unchanged.
- `store.js` is the only storage boundary. Swapping it for an API client leaves the UI untouched.
- Stored data carries a version (`v1`) and passes through a `migrate()` step.
- The story scene is built entirely by `tools/blender/scene.py` (no downloaded models or textures). To change it, edit the script and re-render; see below.

### Re-rendering the story

Needs Blender (tested with 5.1, EEVEE). From this folder:

```
Blender -b --factory-startup -P tools/blender/scene.py -- --all --framing desktop  --samples 48 --out assets/story/desktop
Blender -b --factory-startup -P tools/blender/scene.py -- --all --framing portrait --samples 48 --out assets/story/portrait
```

Each run writes 121 WebP frames (24 per chapter) and `frames.js`, the
on-screen position of each callout anchor in every frame. Add
`--anchors-only` to refresh `frames.js` without rendering. On an Apple M5 a
framing took about 15 to 20 minutes at these settings.

The frames play on a 2D canvas, not WebGL, because browsers refuse WebGL
textures from `file://` pages and this app must work by opening `index.html`.
The positions are a `.js` file rather than JSON for the same reason.

## Status and limits

- Built and checked in Chromium on macOS at desktop and phone widths (360–420 px), including a headless Chrome launch from `file://` and with reduced motion forced on. It is designed for Windows browsers but has not been tested on Windows.
- It is a single-user demo. There is no sync, sharing, authentication or real-world data.
- The story artwork is original: a stylised 3D miniature modelled in code and rendered in Blender. It is not photographic, and it shows only the demo pair.
- The story frames add about 12 MB to the folder (6.7 MB desktop, 4.8 MB portrait, WebP). Frames load progressively (chapter frames first); on a slow disk or network the scene can briefly show the nearest loaded frame.

## Brand

The mark is a shop awning: the café's half in teal (`#1F6F6B`) and the bakery's
half in brick (`#C4532F`), over an open cream door (`#F4E3C3`) where the pop-up
happens. Files are in `assets/brand/` (mark, app icon, lockup); the header and
favicon use the same shapes inline. The app's working palette (indigo for
venues, amber for activities, green for fits) is unchanged.

## Design notes

The design pass used the **Impeccable** design skill installed at
`~/.claude/skills/impeccable`, running its detector from the local binary. Its
audit led to these fixes:

- contrast on secondary text and the "fit" green
- removed decorative glows and side-stripe borders
- flattened nested cards
- fixed a skipped heading level and line lengths

The story scene was later rebuilt as a Blender render, replacing the
hand-built SVG the detector had flagged as reading like clip art.
