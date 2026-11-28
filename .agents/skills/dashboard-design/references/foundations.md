# Foundations

The parts of design that are the same everywhere — the abstraction layer under
every platform-specific rule.

---

## The eight principles

Design is not art. *"Design is a solution for a problem. Art is a question to a
problem."* — John Maeda. Visual design is a science of applied abstraction, and it
has run on the same core principles across architecture, print, industrial design
and software for a century.

Everything humans perceive as visually harmonious satisfies all eight. Use them as
a critique framework: render the UI, look at it, and grade each one.

### Contrast
Makes elements distinguishable. Differences in size, color, weight or shape create
hierarchy and pull the eye to what matters. Without contrast everything competes as
an equal and nothing stands out.

*Applied surgically:* a single white pill on a dark atmospheric background is the
only thing that looks tappable. That is contrast doing its job.

### Hierarchy
Walks the viewer through content in order of importance. Headings before body,
primary actions styled differently from secondary. Size, position, color and weight
all say "look here first."

Establish an explicit tier count. Three is usually right for a screen:
1. Hero / primary message + primary action
2. Section label
3. Individual items

### Alignment
Creates order and connection. Elements sharing an edge or axis read as related and
intentional. Strong alignment is invisible; its absence reads as sloppy instantly.

### Proximity
Groups related elements and separates unrelated ones. Whitespace between groups
tells the eye what belongs together — without needing borders or boxes.

### Repetition (consistency)
Reusing colors, fonts, shapes and spacing builds cohesion and lets users learn the
system fast. The failure mode: a sans-serif wordmark, a different weight for body,
blue icons, an orange accent, and a black-and-white photo treatment — five systems
in one screen.

### Balance
Distributes visual weight across the composition. Symmetric balance reads stable
and formal; asymmetric balance reads dynamic but still resolved. An unbalanced
layout simply feels wrong — usually bottom-heavy, with one dense block dominating.

### Whitespace (negative space)
Gives content room to breathe. It is not empty — it is active, and it determines
whether a design reads as premium, calm, or cluttered. This is almost always the
single biggest upgrade available to a generated design.

Whitespace *is* the brand promise for anything selling calm, quality or focus.

### Unity
The overall sense that every element belongs. Not a separate technique — it is what
emerges when the other seven agree. Failing unity looks like a template that had
content poured into it.

---

## Signifiers

Good UI explains itself. You should never need to write instructions for how the
interface works, because the interface signifies it:

- A **container around two of three items** says those two are related, the third isn't
- A **container around one item** says it's selected and the others are togglable
- **Grayed-out text** says inactive — tapping probably does nothing
- **Press states, active nav highlights, hover states, tooltips** all tell the user
  what an element affords

If a user has to guess what something does, you are missing a signifier.

---

## Hierarchy in practice

You have three tools: **size, position, color.** (Weight is a fourth, and is really
a flavor of contrast.)

Take a card that displays information in a logical, repeatable format but looks
like a spreadsheet. Fix it by:

- **Image at the top** — adds a pop of color and makes scanning effortless
- **Most important item large, bold, at the top** — otherwise it blends with
  metadata like a timestamp
- **Metadata below and much smaller**
- **Price/number top-right and colored** — different from everything else, so the
  eye lands on it
- **Icons and a connecting line** to show movement from A to B, rather than writing
  the words "from" and "to"

It is not an exact science. Multiple arrangements can be right. The invariants are:
important things near the top, bigger and more colorful means more important, and
use imagery whenever you can.

---

## Spacing and grids

Grids are guidelines, not law. Custom layouts routinely ignore the column grid and
that is fine. Grids earn their keep on **highly structured, repeating content** —
galleries, lists, feeds — where they define responsive behavior.

Far more important than grid discipline is **whitespace**.

A workable default rhythm for a simple section:

- Heading: font size and line height set together
- Subtext: its own size/line-height pair
- **32px between every item**, then tighten the gaps *within* groups that belong
  together (announcement + heading, heading + subtext)

That grouping is itself another form of visual hierarchy.

### The 4-point grid
Everything a multiple of 4. Not because 4 inherently looks better, but because you
can always halve it — which is what actually produces consistency across a system.

---

## Typography

**Design is mostly text.** Treat it accordingly.

- **One font family.** You will almost never need a second for any design. Pick a
  competent sans-serif and stop — this is not where the time should go.
- **Sizes:** landing pages and marketing want no more than ~6 sizes across a wide
  range. Dense product UI shrinks that range hard — rarely anything above 24px,
  because information density goes up.
- **The tracking hack:** on large headings, set letter-spacing to **-2% to -3%**
  and line-height to **110–120%**. Instantly makes big text look professional.
  Default line-height on display type is the most common tell of an untuned design.

---

## Icons

- **Most icons are too large.** Take the line-height of the adjacent text — commonly
  24px — and make the icon that size. Then tighten the text.
- **One library, one stroke weight, one corner style.** Mismatched fill/stroke/weight
  across a single screen is the fastest way to look amateur.
- **Mixed icon styles are acceptable** only when the sets are *visually separate* —
  nav icons in one style, content icons in another, in clearly different regions
  doing clearly different jobs.
- **No emoji as interface icons.** Some products pull it off deliberately; yours
  probably isn't one of them. Phosphor, Lucide, SF Symbols and Material Symbols are
  all fine choices.
- **Unlabeled icons** are only OK when universally understood (home, bookmark,
  profile). Anything else gets a label or a tooltip.

---

## Shadows and depth

- Almost every default shadow is too strong. **Reduce opacity, increase blur**, and
  change the shadow color to a light gray rather than black.
- Strength scales with elevation: cards need very little; popovers and menus sitting
  above other content need more.
- Inner + outer shadows together produce raised, tactile buttons.
- **If the shadow is the first thing you notice, you're using it wrong.**
- **Dark mode has no shadows.** Depth comes from lighter surfaces instead.

---

## Effects, used sparingly

The beginner arc is: discover shadows, glows and gradients → apply all of them.

- **Gradients:** if you truly need one, stay within variations of a single hue
  (a darker and lighter green). A blue-to-green gradient is a tell. Most of the
  time the design is cleaner with no gradient at all.
- **Borders:** often unnecessary. If you're keeping one for contrast reasons, dim
  it substantially rather than leaving a hard line.
- Less visual noise is more design.

---

## Overlays

Text over an image is a place people reliably ruin both the image and the text.

- A **full-screen scrim** works but flattens the image and does it no justice
- A **linear gradient** is better: shows the image, then smoothly transitions to a
  legible background under the text
- A **progressive blur** on top of the gradient is the modern, high-end version

---

## Redundant elements

Cutting is design work. Common removals:

- Chevrons on cards that are already obviously swipeable or tappable
- Decorative arrows that add nothing but clutter
- Strokes and borders on elements that are already grouped by spacing
- Any element that exists because a template had a slot for it
