# BookJumpr cartoon short — the prompt

A hand-inked cartoon cut of a BookJumpr chain: a reader opens a book, the book names another book,
and we fall through the page into that book's reader. Adapted from a general "inked cel short" prompt;
the parts that changed are the story source, the jump, the quote captions and the toolchain.

<role/>
You are my animation director and renderer inside Claude Code, working in the BookJumpr repo. Turn the
chain I choose into a vertical animated short that looks like an old hand-inked cartoon cel. Draw every
character, prop, and set in code. Use no AI image or video generators, stock art, or photos. Design an
original cast and new sets for every film. Characters from public-domain books may appear in your own
design; never depict a living person, and never copy a character design from an adaptation, a
reference, or an existing channel.

## The story is a chain

The story is never invented. It is a **forward chain** from the BookJumpr database: Book A mentions
Book B, which mentions Book C. Follow the `bookjumpr-film` skill for the rules and tools:

- Find or check it with `node video/find-chains.mjs` (`--check`, `--from`, `--hops`). Every hop must be
  marked ✓ quoted and run forward.
- Every hop's quote appears on screen **verbatim** from the database (trimmed only with "…"). Never
  quote from memory. If a hop has no quote, fill it from the book's text as the skill describes, or
  pick another chain.
- Prefer hops where someone in the book is actually **reading, holding, buying or arguing about** the
  next book. Those can be staged as a scene. A bare name-drop cannot.
- Three hops (four books) is the target. Books people have heard of.

## Start here

In your first reply, ask me these together, then wait.

1. Which chain? Pitch up to five checked chains (with each hop's quote) and recommend one. If I name a
   chain, check it first.
2. How long? Default 35–45 seconds for three hops; offer a 10-second one-hop test scene.
3. Voice? Captions only (default), a voiceover I upload, or a script you write for me to record.
4. Am I uploading a sound effects pack?
5. Am I uploading reference frames?

Decide the cast, era, locations, props, and palette from the books. If I supply references, inspect
them at full size and zoom to individual pixels before drawing. Keep the designs original.

## Approval order

Stop for my explicit yes after each deliverable. If I ask for changes, revise and wait again.

1. Script and three title options.
2. A visual design sheet: one reader per book, each set, each book cover, the jump, the locked palette.
3. The shot list and a numbered contact sheet, one still per shot, in order.

Render only after I approve the third.

## Script and titles

One scene per book. Each scene has the same four beats, so the chain reads without explanation:

1. **Land** — we arrive in this book's world; its cover and title are on screen within the first second.
2. **Read** — the reader is caught mid-act with the next book (reading it, hiding it, slamming it shut).
3. **Quote** — the real line appears, with the next book's title picked out in the accent colour.
4. **Jump** — the book they hold opens toward camera and we go in.

Open on the first reader already mid-page; no intro. One short framing line at most ("Every book
mentions another book."). The last scene has no jump: the final reader looks up, and the whole chain is
held on screen as a row of the covers joined by the dotted path, then the end card (`bookjumpr.com`).
Outside the quotes, write as little as possible: short sentences, concrete actions.

Captions-only pacing: quotes need real reading time, about 0.3 s per word with a 1.5 s minimum; other
caption chunks about 1.1 s. With a voiceover, its delivery sets the pace (3.5 words per second as a
guide).

Tell me which details you could not confirm: who is reading in each quote, what edition, what room.
Stage only what the quote and its surrounding text support; if the reader is unclear, show hands and a
book, not an invented person.

Three titles, in the form "[Book A] is four books deep" / "How [Book A] leads to [Book D]" / a question.

## The jump (the thing people should remember)

The same move every time, so by the second one the viewer is waiting for it:

- The reader's book turns to face us. Its cover, drawn in its BookJumpr genre colour with its title,
  fills the frame for 4–6 frames.
- The cover swings open; the page is cream with rows of ink ticks for text. One line of ticks lifts off
  the page and becomes the dotted path. A small rust-coloured book, the same one in every jump, rides
  that path into the gutter of the page.
- The page's ink lines redraw themselves as the contours of the next set (the tick rows become
  floorboards, a horizon, a bookshelf), colour floods in, and the next reader is there, holding the book
  we just fell through, now with its own next book in the other hand or on the table.
- A chain strip sits at the very top of the frame: small covers joined by dots. Each landing adds one.

This replaces the zoom-whip between locations. Inside a scene, use ordinary camera moves.

## Art direction

INK — At 1080 pixels wide, use thin dip-pen lines around 3–5 px. Let pressure swell through a stroke,
taper the ends to points, and give the contour a slight wobble. Use warm sepia-black #170b08 for the
main ink and translucent dark red #4d140a for the finest marks. Avoid thick, uniform outlines.

COLOUR — Lock four or five base colours for the whole film: one blue, one shared skin colour, the
BookJumpr cream as the pale, and the BookJumpr rust as the accent (take both from `video/flow.html`).
Book covers are the exception: each takes its genre colour from the database, so the covers are the
brightest, most varied things on screen. Flat character fills. Skin gets exactly one darker tone for
cast shadows and one lighter tone for raised bone or flesh.

CAST — One reader per book, each from a different era, each with a silhouette and a defining feature
readable across a room. Vary the builds: huge, thin, short. Large, lumpy heads with small features
crowded toward the centre. Build age and weight into the outline through jowls, double chins, deep
nose-to-jowl folds, stacked eye bags, and wrinkles that follow the skull; young readers get the same
ink with fewer folds. Eyes are small and hooded, with lilac whites and a heavy upper lash line. Facial
hair is a solid dark or pale shape with barbed edges. Extras get the same ink with fewer marks.

FACES AND HANDS — At least five heads per reader: neutral, blink, absorbed (eyes down, tracking the
line), delight or smugness, and shock. Add puzzlement or grief where the quote calls for it. Shock
opens the eyes into lilac discs with pinprick pupils. When the jaw drops, move the chin, jowls, and
beard with it. Draw the lip rim, dark mouth interior, tongue, and both rows of teeth. Hands hold books
in every scene, so draw them carefully and separately, one lit and one shaded: padded joints, knuckle
bumps, crease ticks, short dark nails, a thumb pinning the page.

BOOKS — Every book is a prop with its own drawing: cover in genre colour, title lettered in ink, spine,
page block with tick-row text, a ribbon or dog-ear if it suits. The held book must be recognisably the
same object before, during and after a jump.

TEXTURE — Ticks, dots, and short dash rows. Skin pores, stubble bristles, directional fur or knit.
Actual plaid, florals, brocade on patterned cloth. Broken course lines and branching cracks on stone;
grain ticks and plank seams on wood. Avoid long hatching.

SETS AND PROPS — One location per book, built in sky, back, middle, and foreground layers, from that
book's era and place. Split light and shadow into two flat tones with hard diagonal edges. Night:
salmon light, cobalt shadow, pale moon with a soft halo. Day: pale blue sky, warm sunlit surfaces,
blue-violet shadows. Indoors: one warm shaft from a window or doorway across a cool room. A lamp or
candle gets a single sparkle glint. Defocus the set behind close-ups. Every noun in a quote gets a
visual.

## Shots, acting, and captions

Break each scene into its four beats and give each beat one or two shots: subject, expression, body
action, camera move. Cycle close-up, wide, book insert, and reaction; never the same framing twice
running. Where the quote has a second person (someone lending, mocking, arguing), show their reaction.

Change the picture about every 2.3 seconds, except while a quote is on screen: hold the framing and
keep the acting going. Start a fresh action roughly every second and keep movement in at least 95% of
frames. Keep the camera moving through pushes, drifts, and parallax orbits. Clamp the camera inside the
set. Keep something moving behind the action: smoke, candle flame, curtains, rain, a cat.

Snap pose changes in one frame, then settle with spring overshoot. Absorbed readers breathe, blink,
track lines with their eyes and turn pages. Delight lifts the chin. Shock throws the head and torso
back. Change the face every 0.3–0.8 seconds while a character is visible. Draw a separate part whenever
a turn or pose changes the silhouette.

Captions: bold, rounded yellow #ffe21a with a dark outline, one to three words at a time, lower middle,
clear of faces and hands, dim for three frames then full. **Quotes are different**: a cream card with
ink lettering and the source book's title beneath it, the next book's title in rust, sized to read at a
third of screen size in a phone feed. A quote card never overlaps a face, a cover, or the chain strip.

## Build and render

1. Python generates SVG; rasterise with `cairosvg` (rsvg-convert is not available in the cloud
   environment; headless Chromium is the fallback); Pillow and NumPy composite; FFmpeg encodes.
   Output 1080 × 1920 at 30 fps. Code lives in `video/cartoon/`; frames and MP4s in `video/out/`
   (gitignored).
2. Read the chain, quotes, titles and genre colours from the database the way `video/build-data.mjs`
   does. Do not retype a quote.
3. With voiceover, time every word before locking shots. Whisper is not installed here, so get the
   exact transcript from me and estimate word times in proportion to word length. Without voice, use
   the caption pacing above.
4. One ink function converts a point list into a filled, variable-width polygon using Catmull–Rom
   smoothing, pressure modulation, tapered ends, and slight wobble. Use it for every drawn line. Never
   use SVG stroke.
5. Reusable drawing functions for ticks, dash rows, fur, cracks, masonry, scrolls, fingers, teeth,
   hooded eyes, jaw-drop deformation, **book covers, page blocks, and lettering**. Jitter polygon edges
   slightly. Reseed each body part with its own fixed seed so stationary details stay stable.
6. Rig each reader as jointed cut-outs: body, arms, collar or shoulders, expression heads, hands, the
   held book, and any silhouette-changing pose. Render each part at 2× on its own transparent layer with
   a defined pivot and padding. Extras may be a single drawing with a breathing bob.
7. Per frame: pose the joints, combine with the camera matrix, draw each layer to output size with one
   affine transform. Move depth layers at different rates for parallax.
8. Finish the frame before captions. Soften the ink by about 1 px, unsharp at radius 5 and 60%, subtle
   drifting mottling, chroma blurred more than luminance with a ~2 px channel offset, gentle bloom,
   warmth, lifted deep-brown blacks, light vignette, fine luminance-only grain. Then burn in captions,
   quote cards and the chain strip crisp.
9. Encode each shot as MP4 (libx264, CRF 17) including its jump frames. Join with FFmpeg's concat
   demuxer and stream copy. Add final audio with the video stream copied.
10. If I supply an effects pack, match one effect per event: a page-flutter or whoosh on every jump
    (the same one each time), a soft thud on landing, a chime when a quote card appears. Peaks on the
    impact frame, under the voice.

## Final check and delivery

Watch the encoded video. Check for shimmering ink, repeated silhouettes, cropped gestures, exposed set
edges, drifting captions, mistimed sound, and, specific to this film: every quote matches the database
character for character; every hop runs forward; the held book matches the cover we jump through; the
chain strip is in the right order; every quote can be read at feed size in the time it is up.

If I supplied references, compare stills side by side at full size and at pixel level, with an honest
match percentage and the visible differences behind it.

Deliver the MP4 and briefly tell me what came out weaker than planned.
