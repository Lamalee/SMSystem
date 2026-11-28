# Color

Color is the hardest part of UI. Get it wrong and the product reads as cheap and
confusing no matter how good the layout is.

**Never accept a model's first palette.** Generated palettes trend bright,
saturated, and mutually hostile. Build the system deliberately, in four layers.

---

## Why 60-30-10 isn't enough

The classic rule — 60% dominant neutral, 30% secondary, 10% accent — is a fine
starting heuristic and it does stop people from rage-quitting. But product design
routinely breaks it: Vercel is roughly 90% black, 8% white, and 2% red that is
often not even on screen.

The rule's real value is diagnostic. If you have five accent colors competing on
one screen, you have failed it badly and that's worth knowing. Once you're past
that, use the four-layer system instead.

---

## Layer 1 — Neutral foundation

This is 90% of the work and where almost all the quality lives.

### What you actually need

A product UI needs more neutrals than people expect:

- **4 background layers**
- **1–2 stroke/border values**
- **~3 text variants**

That's before hover states and interactivity, and before charts.

### Backgrounds

Real products sit close to white: Linear ~99%, Notion 100%, Vercel ~98%. There is
variance, but nothing says you can't use pure white.

**Almost never use a bright color as a background.** Backgrounds are supposed to
stay in the background. Start neutral, put the light/white surface in the
foreground.

**Add a hint of hue to your neutrals** to avoid dead gray — take the brand color
and tint the gray with it. Headspace tints backgrounds with their orange to add a
splash of color without overpowering anything.

### The frame

The persistent chrome (sidebar, tab bar, app frame) is a slightly darker anchor.
Because it's a large element it needs very little — Mercury adds about **2% blue**
to their sidebar. On light mode especially, subtle is enough.

Light mode is flexible about which way the layers run:
- Darker background, lighter/white cards (Vercel)
- Light background, slightly darker cards (Notion)
- Monochromatic stepped layers (Supabase)

Darker cards are often the same value as the frame. Lighter cards can be pure
white — which is a good argument for *not* making your background pure white.

### Borders

A card on a similar background looks washed out. A subtle drop shadow barely helps.
The instinct is to reach for a thin black border — **don't**.

Use roughly **85% white** (i.e. a light gray) to define the edge without
overpowering it.

Sometimes the right answer is to remove the background entirely and let a single
border do the grouping. Adding another background layer is often just clutter.

### Buttons

**The more important a button is, the darker it is.** That spans the whole range
from ghost buttons up to a black button with white text. Most multi-purpose
buttons land around **90–95% white**.

### Text

Getting comfortable with gray instead of black is what separates mediocre from
professional.

| Role | Value |
|---|---|
| Important headings | ~11% white (near-black, but not black) |
| Body text | 15–20% white |
| Subtext / metadata | 30–40% white |

Pure black and pure white aren't *bad* — they're colors, use them. But there is
usually a better option, and the choice is really about hierarchy. Secondary
metadata under a filename does not deserve the same weight as the filename.

---

## Layer 2 — Functional accent

Some products stay fully neutral (Vercel). Most want an identity: Linear is
blue-purple, Supabase is bright green.

**Never think of your brand color as a single color. Think of it as a ramp** from
lightest to darkest — typically 50 → 950.

| Use | Step (light mode) | Step (dark mode) |
|---|---|---|
| Primary | 500 or 600 | 300 or 400 |
| Hover | 700 | 400 or 500 |
| Link | 400 or 500 | — |
| Pressed/active | one step darker than base | one step darker |
| Disabled | desaturate the color | desaturate |

Generate the ramp with a tool (uicolors.app, OKLCH) rather than eyeballing steps —
you need it again for dark mode anyway.

### When brand colors fight you

Brand guidelines often hand you one color and nothing else. Don't just play with
opacity — that reads bland.

- **Rotate slightly on the color wheel** for analogous companions (purple → a blue
  and a pink-ish tone)
- **Go across the wheel** for a complement (purple → bright yellow)

Both stay coherent because analogous and complementary relationships are what the
eye already reads as harmonious.

**If the brand color fails contrast checks** — say an orange with white text — you
have two legitimate moves: darken it until it passes, or use its complement, which
often passes outright. Plenty of major brands do exactly this: Mailchimp pairs its
yellow with a complementary turquoise; Airbnb pairs bright pink with a much deeper
pink.

**Don't be afraid to adapt brand colors to accommodate good design.** Accessibility
is not a place to be precious about the brand book.

---

## Layer 3 — Semantic communication

Color carries meaning, and meaning *outranks* your system. This is the layer where
you deliberately break the palette you just built.

| Color | Meaning |
|---|---|
| Red | Danger, destructive, error |
| Green | Success |
| Yellow / amber | Warning |
| Blue | Trust, information |

**Destructive actions are red. Always.** Even if your brand color is purple and a
purple delete button is undeniably more on-brand — purple draws attention to the
button without communicating what it does. A confirmation dialog with a brand-purple
"Delete" simply would not fly from a usability standpoint. This is why red and green
live in almost every brand's palette even when they aren't brand colors.

Notifications are more flexible — a badge can take the brand color.

Vercel proves the point in reverse: brand colors of black and white, and you can
still tell instantly which builds succeeded, failed, or are in progress.

### Use color for purpose, not decoration

- **Icons need no color.** Their job is to be a recognizable symbol. Reserve color
  for status — the active tab, the failed item.
- Let the color find you: an announcement bar to grab attention, a focus ring on an
  input, a green "new" chip. These are earned uses.
- If you can't say what a color *means* on a given element, remove it.

### Charts

- A single-neutral chart is lifeless; a chart made from one brand ramp is
  indistinguishable at a glance. You need a full spectrum.
- But bright green looks far more neon than bright blue at the same nominal
  lightness — perceptual brightness isn't uniform in RGB/HSL.
- **Use OKLCH.** It's built on human color perception, so you get consistent
  perceived brightness across hues.

**Recipe:** go to oklch.com, fix lightness and chroma, then **increment hue by
25–30** for each series. Grab those values. Done — a perceptually even categorical
palette.

---

## Layer 4 — Theming

To retheme an entire design to a different hue, don't guess at every neutral.

For each neutral, plug the hex into OKLCH and:

1. **Drop lightness by 0.03**
2. **Increase chroma by 0.02**
3. **Set the hue** to your target

This lands on the money every time and works even better on dark mode than light.

---

## Dark mode

**Dark mode is not inverted light mode.** Inverting every color produces something
not awful but definitely not right.

### The distance rule

Dark values look more similar to each other than light values do — they need more
separation to read as distinct.

**Double the distance.** If your light-mode neutrals sit about **2% apart**, your
dark-mode neutrals want **4–6% apart**. Stretching the palette by that rule alone
produces a surprisingly reasonable design.

### Elevation

Light mode is flexible about layer direction. **Dark mode is not: surfaces always
get lighter as they elevate.** There are no shadows to create depth for you, so a
raised card must be lighter than its background — or use a border instead, which
is often the cleaner answer for things like a search field.

### The rest of the adjustments

- **Dim the text.** Light grays are easier on the eyes than white. Because eye
  strain is the whole point of dark mode, you can be *more* aggressive lowering
  gray brightness than in light mode — reserve pure white for only the most
  important elements (logo, headline metric).
- **Brighten the borders.** Light-mode border values disappear on dark.
- **Lower the border contrast if it's harsh.** A light border on a dark card is
  often too much contrast, not too little — check both directions.
- **Desaturate brand and accent colors.** A chip that's fine on light will be
  eye-searing on dark. Dim saturation *and* brightness, then flip the text
  brightness to preserve hierarchy.
- **You have room to be interesting.** Deep purples, reds and greens all work as
  dark-mode neutrals — you are not restricted to navy and gray.

**Build the palette with dark mode's goals in mind from the start** rather than
deriving it from light mode at the end.

---

## Neutral balance

The same idea as whitespace, applied to color: things need room to *not* be
colored.

Diagnostic questions:

- Is every card a different color? Reduce to one.
- Does the accent dominate the page for an element that isn't important? Lighten it
  and switch the text to dark.
- Are icons colored for decoration? Strip the color.
- Is a color there "for the sake of using color"? Remove it.

Reducing the palette creates clarity. That is the entire move.

---

## Element states via color alone

You can express most states with color and nothing else:

| State | Treatment |
|---|---|
| Hover | Slightly lighter/brighter than base |
| Active / pressed | Slightly darker than base |
| Disabled | Desaturate — light gray background, white text reads as disabled with no other cue |
| Focus | Accent-colored ring |
| Error | Red border + message |

Hover and press are the two you will use constantly — hover lighter, press darker.
That pairing alone makes a control feel physical.

**On touch there is no hover**, so responsive layouts need the press state to carry
the weight on small screens. A slightly darker gray on press makes it feel like
you're pressing *into* something; skipping it makes taps feel dead.

---

## Contrast checking

Run WCAG contrast checks on real pairs, not vibes. Cards that "burn a hole in your
eye" usually fail outright, which means you can't reasonably ship them regardless
of taste. Fix by lightening the surface and darkening the text, not by nudging the
accent.
