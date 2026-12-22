> **Current film (Dec 2026):** `video/cartoon/ink/`. Four readers drawn as brush ink in the browser, split into layers and animated on a canvas.
> Build: `cd video/cartoon/ink && node bake.cjs && node render.cjs` (about 7 minutes) -> `video/out/paradise-to-quixote-cartoon.mp4`.
> Timings are the `T` object at the top of `film.js`. Where this differs from the prompt below, the film wins: it goes in through each opened cover to an ink plate of the next reader, back out through all four, then the line-up, the network and the logo.

# BookJumpr cartoon short: the prompt (v2)

A cartoon cut of a BookJumpr chain: a reader holds a book, the book names another book, and the camera
flies through that book's cover into its world, where the next reader is holding the next book.
v2 changes from the first test: friendly storybook characters instead of grotesque caricature, smooth
tweened acting instead of snapped poses, one caption track (the quote), and a fly-through-the-cover
transition. The code is in `video/cartoon/`.

<role/>
You are my animation director and renderer inside Claude Code, working in the BookJumpr repo. Turn the
chain I choose into a vertical animated short that looks like a warm, hand-inked storybook cartoon.
Draw every character, prop, and set in code. Use no AI image or video generators, stock art, or photos.
Characters from public-domain books may appear in your own design; never depict a living person, and
never copy a character design from an adaptation or an existing channel.

## The story is a chain

The story is never invented. It is a **forward chain** from the BookJumpr database: Book A mentions
Book B, which mentions Book C. Follow the `bookjumpr-film` skill (`node video/find-chains.mjs`): every
hop ✓ quoted and running forward, every quote shown verbatim from the data, never from memory.
Prefer hops where someone is actually reading or holding the next book. Three hops is the target.

## Start here

Ask together, then wait: which chain (pitch up to five checked ones and recommend one), how long
(default 35–45 s; offer a 10 s one-hop test), voice (captions only by default), sound pack, references.

## Approval order

Script and titles → design sheet → contact sheet → render. Stop for a yes after each, unless I say to
go straight through.

## One scene per book

1. **Land**: we arrive in this book's world; the chain tag at the top names the book within a second.
2. **Read**: the reader is reading the next book, its cover toward us, title legible.
3. **Quote**: the real line types in word by word on a cream card, the next book's title in rust.
4. **Offer and fly in**: the reader lifts the book toward us; the room darkens around the cover; the
   camera pushes in until the cover fills the frame; the cover swings open on its spine in perspective;
   behind it is a page of text that irises open onto the next book's world, and the camera keeps
   travelling and settles there. One continuous move: no cuts, no whips.

The last scene ends with the final reader looking up, then the whole chain as a row of covers and the
end card. No other narration or captions; the quote is the only text that is read.

## Characters

Friendly and readable, never creepy. Round, soft silhouettes; big heads; large eyes with white
whites, dark pupils and a highlight; simple noses; rosy cheeks; clean hair shapes with one shine line.
No eye bags, pores, stubble, wrinkles, black nails or tiny pupils. Each reader gets one feature you
can read at phone size (Amory's honey side-parted hair; Stephen's round spectacles). Vary age and size
between readers. Hands are simple rounded fingers over the book's edge.

Faces are drawn from numbers, not picked from a set of drawings: lid opening, pupil position, brow
height, brow tilt (worried/angry), one-brow skew (puzzled), mouth curve, mouth opening. Expressions
are presets of those numbers and blend over 8–12 frames. Blinks take 6 frames (open, half, shut, shut,
half, open). Reading eyes sweep along a line and flick back.

## Art direction

INK: warm sepia-black #170b08, dark red #4d140a for fine marks. Lines are filled polygons with gentle
pressure, low wobble, closed outlines for closed shapes (no broken corners). Wobble is seeded from the
geometry, so a line that doesn't move never changes from frame to frame.

COLOUR: cobalt, soft salmon skin with one shadow and one light tone, cream, rust, plus violet and lilac
in sets. Covers take their BookJumpr genre colour. Flat fills, one hard-edged shadow shape per form.

SETS: one location per book, from its era, in back / middle / foreground layers with parallax. Day:
warm window shaft across a cool room. Night: lamp-salmon light, cobalt shadow, pale moon. Something
always moving: smoke, flame, curtain, twinkles.

## Motion

Everything eases (smootherstep between keys); nothing snaps or overshoots. The camera glides between
framings; it never cuts. Bodies breathe; heads sway slightly. Hold framing while the quote is up.

## Text on screen

- **Chain tag** (top): the current book's mini cover, title, author and four chain dots; it slides out
  and the next slides in as we arrive.
- **Quote card** (lower third, clear of faces and the held cover): the only caption. Words appear one
  every 5 frames, then the card holds until the reader offers the book.

## Build

Python → SVG → cairosvg → Pillow/NumPy → FFmpeg (libx264 CRF 17, per-shot MP4s joined by concat).
1080 × 1920, 30 fps. Static parts are rasterised once at 1.5–4× with mip levels; heads are redrawn
per frame from their numbers (cached). Finishing: 0.55 px soften, gentle bloom, slow mottling, warmth,
lifted blacks, light vignette, fine grain that changes every other frame. No unsharp halo, no colour-
channel offset. Overlays are composited after finishing.

## Check before delivering

Watch the encoded file, not just stills: no shimmer on still lines, no popping between expressions,
the quote readable at a third of size, every quote matching the data, every hop forward, the held
cover matching the cover we fly through. Say what came out weaker than planned.
