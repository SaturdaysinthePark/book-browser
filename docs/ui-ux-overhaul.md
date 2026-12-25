# BookJumpr — UI / UX / motion overhaul (Oct 2026)

This pass started with an audit of the live site in headless Chromium (Playwright): desktop
1440×900, tablet 834×1112, iPhone 13 and Pixel 7, with and without CPU throttling and with
`prefers-reduced-motion`. Below are the findings, what changed and how it was verified, and
the references and prompt patterns behind the decisions.

## Audit findings (before)

| Area | Finding |
| --- | --- |
| Home | Wheel and swipe did nothing (`scrollY` stayed 0). The page was a fixed `100dvh` screen with no input handlers. |
| Home, mobile | The hero card covered about 65% of the screen, leaving roughly two rows of the wall visible. |
| Home wall | Ink bands on an ink background read as stripes, not covers. Overlapping covers clipped titles ("ROBINSON CRUS"). Genre colour appeared only on hover, so never on touch. |
| Shuffle | Mid-animation, covers lost their outline against the background; the effect looked chaotic. |
| Covers | Four hard-coded size tiers with pixel font sizes; a heavy frame at small sizes; flat paper; black bands everywhere except the book-page hero. |
| Neighbourhood | Pills overlapped (e.g. Egyptian Nights / Italo Calvino / Confessions). Labels were cut at 20 characters. SVG lines scaled while pills didn't, so the two drifted apart at 640–1100px. The graph was static, and "+N more" did nothing. |
| Book page | 4,900 of 7,278 mentions carry a quote or context note in the DB, but none were shipped. The mobile page was about 11.8k px tall at 3×. |
| Network | 20 fps idle on desktop, about 8 fps on mobile emulation, about 1 fps panning at 4× throttle (600–1100 ms long tasks). Root cause: ~10k DOM size reads and array allocations per frame. |
| Motion | No page transitions. The SMIL logo and hero arc ignored reduced motion. |

## What changed

1. **Covers** (`P.coverHTML`, `.cv` CSS): one Penguin tri-band component sized entirely in container units (`cqi`), so it renders cleanly at every size.
   - Band colour is a `color-mix` driven by a registered `--lit` property (0 = ink, 1 = genre colour), so it can transition smoothly.
   - Titles use Gill Sans (Apple devices) with Cabin as the fallback, plus `text-wrap: balance`.
   - Paper detail: spine shading, a sheen that follows the pointer, and a 3D tilt on fine pointers.
   - The same HTML string is used by React pages and by the home engine.
2. **Home** (`home.js`): the wall now scrolls, drags and loops while the search box stays put.
   - Smoothing, release inertia, a slow ambient drift, and covers recycled in a ring buffer.
   - The hero compacts to a slim search bar once you start scrolling.
   - Colour spotlight: covers light up near the cursor, or sweep into colour as they cross the centre of the screen while you scroll on touch.
   - Shuffle reseeds the wall and flings it.
   - A doodled graph-paper backdrop sits on two parallax layers (grid 0.3×, doodles 0.6×).
   - Three variants share the engine: A endless shelf (default), B infinite canvas (neighbour arcs on hover), C shelf rows.
3. **Route transitions**: same-document View Transitions. A clicked cover morphs into the book-page hero.
4. **Book page**:
   - The neighbourhood is a full-width fan: mentioned-by on the left, mentions on the right, mutual mentions as two-way edges. On narrow screens it becomes a tree. Labels are measured so they never overlap; edges draw in, and "+N more" expands.
   - Mention cards show the quote or context from the lazily loaded `bookjumpr-notes.js`.
   - On mobile the cover sits beside the title.
   - A "Your jumps" trail of recently visited books, and a `#/network/<book>` deep link.
5. **Network**: per-frame cost cut about 10×.
   - The canvas size is cached; every node is projected once per frame into typed arrays.
   - Edges are bucketed by weight so stroke style is set once per bucket; picking does a cheap reject before measuring distance.
   - DPR is capped at 2, and purely ambient motion redraws at about 30 fps.
6. **Polish**:
   - Search suggestions show mini covers and support arrow-key navigation.
   - The sticky header hides while scrolling down.
   - Under reduced motion, SMIL animations jump to their end frame and freeze.

## Measurements (headless Chromium, software GPU, so treat as relative)

| | Before | After |
| --- | --- | --- |
| Network draw time, desktop (p50) | 16 ms | 1.4 ms |
| Long tasks during network pan, desktop | 26 | 3 |
| Network draw time, mobile at 4× throttle | 76 ms | 12 ms |
| Home engine JS per frame (p95) | — | under 3 ms |
| Neighbourhood label overlaps (Crime and Punishment, collapsed and expanded) | several | 0 |
| Console errors / horizontal scroll (12 routes × desktop, tablet, mobile, reduced motion) | — | none |

## References

- Codrops tutorials:
  - [Infinite Parallax Grid](https://tympanus.net/codrops/2025/06/11/building-an-infinite-parallax-grid-with-gsap-and-seamless-tiling/) (2025)
  - [Infinite Canvas](https://tympanus.net/codrops/2026/01/07/infinite-canvas-building-a-seamless-pan-anywhere-image-space/) (2026)
  - [Infinite Scroll Gallery with Flip transitions](https://tympanus.net/codrops/2026/07/30/building-an-infinite-gsap-scroll-gallery-with-parallax-and-flip-transitions/) (2026)
- [The Pudding — 5,000 book covers](https://pudding.cool/2019/07/book-covers/).
- [scrolltide.co](https://www.scrolltide.co/): scroll-driven "cinematic" templates built on Lenis and GSAP ScrollTrigger. Its pages (and the referenced X posts) are blocked from the build container, so it was studied through search results only.

## Prompt patterns worth reusing

- **One bold moment.** "Use non-user-triggered motion sparingly… a single orchestrated moment lands better than scattered effects; spend your boldness in one place." (Anthropic, frontend-design skill). Here, that moment is the wall.
- **Animation rules.** "UI animations should stay under 300ms · exit animations ~20% faster than entrance · elements that animate together share easing and duration · don't animate what users see 100+ times a day." (Emil Kowalski / Vercel, web-animation-design).
- **Infinite wall spec.** "Toroidal wrap-around grid of cover tiles. Render only the viewport plus one ring, recycle DOM nodes, position with translate3d. Pointer-capture drag; velocity from the last ~100ms; friction ~0.94/frame, dt-normalised; wheel adds velocity; touch-action:none; reduced motion = no inertia or auto-drift."
- **Glowing network graph.** "Force layout in a worker (Barnes-Hut), additive blending so dense clusters self-brighten, node size by degree, Louvain communities for colour." Communities already exist in `analysis/communities.json` and are a natural next step for the network view.
- **Staged prompting.** Build layout, then motion, then particles, one layer per prompt. Name the stack and constraints first (including `prefers-reduced-motion`).

## Follow-ups after first review

- **Home hide list.** `HOME_HIDE` in `app.js` lists hate propaganda, explicit erotica and dated race/eugenics texts. It keeps them off the home walls, the shelf rows and the suggestion chips. They stay in search, on book pages and in the network.
- **Network Explorer (`?net=v2`).** It takes the book page's neighbourhood fan, which reviewers found the clearest view, and makes it the whole network experience:
  - one book sits in the middle;
  - click any pill to jump, and the pill morphs into the centre while the book you came from slides into the new fan;
  - hovering a pill shows how the two books connect, with the mention quote;
  - a jump trail and a "Find a path to…" tool;
  - the entry screen offers search, quick picks, "Surprise me" and Louvain "reading neighbourhoods" (`npm run bj:regions`).
  - The constellation map stays the default; `?net=map` switches back.

- **Network Atlas (`?net=v3`).** The whole network on one canvas, grouped into Louvain neighbourhoods (`npm run bj:atlas`); click to focus a book. Testers found it beautiful but the "Around Hamlet" groupings arbitrary and the circles too strict.
- **Explorer+ (`?net=v4`).** It leans into the Explorer and borrows the map's best parts as supporting layers:
  - the fan comes alive: dashes flow along each line in the mention's direction (in toward the centre, out away from it; mutual stays still), the centre pill has a slow heartbeat, and a spark runs along the edge you just hopped;
  - genre instead of neighbourhoods: genre chips over the fan act as both a legend and a filter (both sides are filtered before layout, so big fans shrink), and the entry's "Places to start" uses the themed shelves from the home wall;
  - the panel opens with a living mini-map ("Where you are"): every book as a star in its genre colour, your hops drawn across it in ink, and the camera glides to each new neighbourhood;
  - clicking it opens a full-screen star map with zoom, pan, pinch, search, a legend, flowing in/out lines for the selected star, and "Hop here" (or double-click) to jump the fan there. Esc closes it.
  - The stars come from `npm run bj:stars` (`build-atlas.mjs --organic`): the same communities with seeded jitter and tighter gaps, and no circles or names.
  - None of the motion runs under reduced motion; the ambient loop pauses when the canvas is off screen.

- **The connected experience (`?v=next`).** After testing Explorer+, the fan became the book page and the map became the zoomed-out view of the same thing:
  - **Book page** (`#/<author>/<title>`) = the fan in the middle (flowing lines, genre chips, spark on each hop), the panel (mini-map, cover, author link, synopsis, path finder) and every mention below as compact quote cards in two columns, "Mentions" and "Mentioned by". The genre chip filters the cards too, and hovering a card lights its pill.
  - **Network page** (`#/network`) = the star map: every book in its genre continent, named in its genre colour. Click a star to see its flowing in/out lines and a card.
  - **Zoom out**: the fan's pills fly to their stars and shrink into dots while the map fades in around them. **Open →** (or double-clicking a star) runs it in reverse, so the star's neighbours fly into the new fan's pills.
  - "Places to start" and the "your hops" line are gone.
  - **Genre continents** (`npm run bj:stars`, `tools/build-stars.mjs`): each book sits in its genre's area. The 41% without a genre join the genre most of their linked books have, but still draw grey. Inside a continent, books that mention each other cluster (Louvain on that genre's subgraph), and related genres border each other.
  - Reduced motion, the back button and deep links swap with no morph.

- **`?v=next`, round 2 (after phone testing).**
  - **Book page on phones** is built for portrait:
    - a slim header (small cover, title, author link, counts) with a map thumbnail that zooms out;
    - a 2-line synopsis that expands;
    - the fan as two swipeable **cover shelves** ("Mentioned by" above, "Mentions" below), with flowing lines into the book that follow the covers as you swipe. Tapping a cover opens a sheet with the quote and "Jump →";
    - **tabs** for the two lists, so a long "Mentions" list no longer buries "Mentioned by".
  - On tablets the book panel comes first. Everywhere, the genre chips and "Find a path to…" are gone, and the floating Classic/Next pill is desktop-only (the page ends with a "Switch to the classic view" link).
  - **Map:** no title block and no big legend, just continent names and a one-line key when a book is selected.
    - Continents get a soft tint, and their names stay visible (dimmed) while a book is selected, so you keep your bearings.
    - Hubs label their 30 best-connected neighbours.
  - **Continents are now one disc each:** sub-communities are wedges of a single sunflower. Unknown-genre books sit toward the rim and are drawn lighter, and names are anchored just above the actual dots.

- **Lab variants (`?v=lab`): the map as points, popular books first.**
  - The cover views (Canon, Timeline, Fame as covers) were dropped: books should be points.
  - `tools/build-layouts.mjs` (`npm run bj:layouts` → `layouts-data.js`) lays out all 4,910 books four ways, all drawn by the same canvas renderer (`atlas.js`) as the star map:
    - **Spiral:** one sunflower spiral sorted by connections. The most connected sit at the centre and the one-off name-drops form the outer haze; guide rings mark 50+ / 20+ / 10+ / 5+ / 2+ links.
    - **Petals:** the same spiral, but each genre owns a wedge sized to it. A mixed heart of famous books sits in the centre and genres fan out as petals (names at the tips); inside a petal, books that mention each other take neighbouring angles.
    - **Wrap:** one starfield filling a surface whose edges join (left↔right and top↔bottom), so you can pan in any direction forever with each book drawn once.
      - The continents are only the starting arrangement. Every star then pushes its neighbours apart until the spacing is even (20 units), while mention links pull gently, so there are no blobs: genres become territories that blend at their borders, and the field fills the screen.
      - **Friendlier reading (round 2):**
        - Books with a single link (71%) draw as faint **dust**. It lights up near the cursor, when linked to the selected book, or once you zoom in.
        - Only ~1% of stars twinkle, gently.
        - **Cursor gravity** from the classic map: stars lean toward the mouse on a damped spring, and dust brightens as it leans in. It's off on touch, while dragging, with a selection, and under reduced motion.
        - Bolder in/out lines with direction arrows.
        - Titles keep a clear margin; genre names are bigger and fade as you zoom in; the genre tints are stronger.
      - Wrap is the lab default. Band was removed (too structured).
    - Wrap uses `atlas.js` `wrapX`/`wrapY`: each book is drawn at its copy nearest the camera, picking works across the seams, selection flies the short way round, and the view is never wider than one loop.
    - **Blend:** the 302 books with 10+ links form a sorted core; each genre's other books form a filled disc around it.
    - **Fame:** a binned chart. x = how many books it mentions, y = how many mention it, in bins 0 · 1 · 2 · 3–5 · 6–10 · 11–20 · 21–50 · 51+, with solid grid lines between them.
      - Every square is a **neighbourhood**: its books packed as one round cluster, most connected in the middle, with a tint and a count once it has 12+ books. Columns and rows are as wide as their biggest neighbourhood, and the very largest packs tighter.
      - Selecting a book **bundles** its links: 3+ links of one kind into one neighbourhood become a single thicker line to its edge with a count badge (e.g. Don Quixote → 38 into the 3,385 one-off books), while the books inside still light up.
      - Corner captions (the canon, hubs, footnotes, name-droppers) are pinned to the chart's corners.
  - Selection, card, Open → and the dot zoom-out morph work the same in every variant.
  - At overview, the 25 most connected books are labelled (10 on phones).
  - The switcher choice is remembered for the session.

- **The new site is the default.** Book pages are the fan page, the network page is the Wrap starfield (now just "Network"), and the binned Fame chart is **Influence**. Switching between Network and Influence animates every star from one layout to the other.
  - `?v=classic` keeps the classic book page and constellation; `?net=petals` brings back Petals.
  - Spiral, Blend and Stars were removed; the earlier `?net=v2|v3|v4|map` comparisons still work.
  - Stats now lists the top 30 books and the top 30 authors.

- **Map ↔ book page, dot for dot.** A book's star *is* the genre dot in its pill.
  - Opening a book flies each star to its pill's dot, then the pill grows out of it (a clip-path circle from the dot). The opened book lands in the centre and its pill grows from there; the lines then fade in.
  - Zooming out folds each pill back into its dot, which flies to its star, while the fan's lines fade out.
  - Fan lines now run right up to the pill edges, and the separate in/out endpoint dots are gone.
- **Home:** variant B (the canvas you can pan in any direction) is now the default; `?home=a` is the endless shelf.

## Vintage paperback covers (Dec 2026)

Covers are redrawn to stay close to 1930s–50s Penguin paperbacks (`P.coverHTML`, the `.cv` block in `index.html`).

- **Less on them:** no black outlines, a big oval with the year (or the hopping-book logo when there is none; BC years fit),
  a readable author, joining words on a small line of their own, and the genre mark in ink and cream. Books with no genre are yellow.
- **Three versions by width** (container queries): large (130px+), medium (subtitle dropped, surname only), small (≤56px, mark only,
  because a title always sits beside those). The phone shelves have no title beside the cover, so theirs are 72px wide.
- **Paper and wear** (`textures/`): card grain, dry-ink flecks on the bands only, and a rubbed spine edge. Each book starts the tiles at
  its own offset. Wear grows with how many books mention it: scuffs at 5, softer corners at 20, a second rubbed edge at 50.
- **The wall is ink by default:** covers stay black and light up near the cursor (or mid-screen while scrolling on touch), which makes
  the linked books stand out. `?wall=colour` shows everything in colour; nothing repaints there, so it is the faster of the two on phones.
- **Performance lesson:** the textures cost almost nothing. Clipping each cover's rounded corners (`overflow:hidden` + `border-radius`)
  was what slowed the wall, so the bands and textures carry the corner radius themselves. Don't add clipping back.
- Not redrawn yet: the share cards in `og/` and `social-preview.png` still show the old covers.

## Next steps (not done)

- Colour or cluster the network by community (`analysis/communities.json`). Consider WebGL points if real phones still struggle.
- Bring the About page's CSS mini-covers onto `P.coverHTML`.
- On B, a long press on touch could show the neighbour arcs that desktop gets on hover.

## Page not found (Dec 2026)

Any book or author address we don't have shows a torn page (`P.missingPage` in `app.js`, `.ms` in `index.html`): a search box on the
paper side, three well-known books on the dark side, and "Three others" to swap them. The edge function still answers 404 + noindex.

## Stats tabs, head to head and icons (Dec 2026)

- **Stats** (`P.statsBody`): Books, Authors and Biggest mentioners (books that mention the most others) are the heading: three large tabs, with the
  totals at the end of the row. The page's `h1` is there for screen readers and search engines only. Each has a
  row of covers for its top five (swiped sideways on phones), then one list with small covers and bars, 30 long, with "Show 50 more".
- **Head to head** (`P.comparePage`, `/compare` or `/compare/<key>/vs/<key>`): any two books, their mentions by the century of the book
  doing the mentioning, and the books that mention both. Opens on *Iliad* or *The Odyssey*. Unlisted: no links to it, and noindex.
- **Icons:** one set of `<symbol>`s at the top of `index.html` (map, stats, about, shuffle, trail), solid ink with cut-outs.

## Home: a wall of books around the words (Dec 2026)

`wall.js` (`BJDoorWall`), `.hx-d`/`.dw-*` in `index.html`; `_homeVariant()` returns `d`. The older homes stay at `?home=a|b|c|classic`.

- **The words sit on the wall.** No card: headline, a line from a real book, search. Books shrink out of the way as they near them.
- **Jumps** (`JUMPS` in `wall.js`, each checked against the database by `test-site.mjs`): a lit book's mention hops out of it to its own
  place. The next jump starts from a book that is still lit; older ones fade. Landing spots are spread out and flights keep off the words.
- **No jump while the wall moves,** while someone points at a book or types. Typing gathers the matching books on the wall.
- **Paper:** hand-drawn grid and doodles, smooth so that only the covers have texture. Cream, the same as every other page, so nothing changes colour on the way in; `?paper=` for the others.
- **Quiet by default:** the loop sleeps between jumps, and the slow breath waits for the first touch (or 12s). Reduced motion has neither.

## The book page: covers around the book (Dec 2026)

`shStage`, `shPlan`, `_shDraw`, `_shHop` in `explorer.js`; `.sh*` in `index.html`. Replaces the fan of pills (still in the older explorer) and the phone's two shelves.

- **Layout** (`shPlan`): the cover in the middle; books that mention it on the left, books it mentions on the right. Almost all books are linked in
  one direction only, so those slide over and use the whole stage. Up to three links are large covers with their titles.
- **Scaling:** covers fill as many rows and columns as fit; the rest are behind a "See all" tile, which opens that side as a wall (Oldest, A to Z).
- **Order** (`shOrder`): fiction, then nonfiction, then no genre, each by times mentioned. It isn't labelled anywhere. A shortened list keeps some nonfiction.
- **Trails:** one to each row rather than one to each book, drawn from the covers' real positions. The row of the chosen book stands out.
- **Jumping** (`_shHop`): the chosen cover hops to the middle and the old one slides to its place among the new links.
- **Phones:** the cover and summary on top and a three-across wall below, or the book between two rows to swipe when it's linked both ways. The first tap shows the line, the second jumps.
- **Lines that are notes** ("Balzac essay: named") are set in plain type: `noteIsRemark` in `app.js`.
