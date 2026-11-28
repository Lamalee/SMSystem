# Dashboard & Web App Audit Checklist

Run this against an existing page or flow. Work top to bottom — structural failures
make cosmetic ones irrelevant.

**If you can render or screenshot the page, do it, and look at it.** Balance,
whitespace and unity cannot be evaluated from source code.

Report findings as: *principle violated → what you see → the specific fix.*

---

## 0. Instant tells (30-second pass)

Any of these present? Fix before anything else.

- [ ] **Emoji used as interface icons**
- [ ] **The same KPI row repeated** on more than one page
- [ ] **Gradient circles with a letter** standing in for avatars
- [ ] **Cards that display something but do nothing**
- [ ] **Every card a different color**
- [ ] **Icons mismatched** in fill, stroke width, or corner style
- [ ] **A multi-hue gradient** (blue→green) anywhere
- [ ] **Harsh default drop shadows** — high opacity, low blur, black
- [ ] **Multiple corner radii** on comparable components
- [ ] **Charts with no axis or gridlines**, rounded bar tops, or a bar count that
      doesn't match the period
- [ ] **A sparse flyout** with a few fields floating in a lot of space
- [ ] **Default line-height on large headings**
- [ ] **Stats in the sidebar** that are irrelevant to navigation

---

## 1. Purpose and intent

- [ ] Can you state in **one sentence** what this page is for?
- [ ] Does the main area contain **what matters most to this user**?
- [ ] Does the page do **one thing well**, or does it look like a drawer emptied
      onto the screen?
- [ ] Was the **flow planned** — do you know how the user got here and what they
      need next?
- [ ] Are there dead ends — states with no way forward or back?

---

## 2. Sidebar and navigation

- [ ] Does every nav link have a **recognizable icon + short title**?
- [ ] Are links **grouped by relevance**?
- [ ] Is there a real **active state** indicator?
- [ ] Are **settings and help pushed to the bottom**?
- [ ] Are long link lists **nested into dropdowns**?
- [ ] Is profile management identifiable (avatar + affordance)?
- [ ] Is there anything in the sidebar that **isn't navigation** and doesn't belong?

---

## 3. Data drives the form

- [ ] Are **enum values rendered as chips** rather than plain text?
- [ ] Are **numbers right-aligned**?
- [ ] Is **long text truncated** rather than wrapping or pushing the layout?
- [ ] Are **inactive rows shaded out**?
- [ ] Is any **time-series data trapped in a time-sorted table** that should be a
      timeline or chart?
- [ ] Are **avatars** used where identity matters?
- [ ] Does every color on the page **come from the data** rather than decoration?

---

## 4. The four components

**Lists / tables**
- [ ] Is separation done by **one** method — space, dividers, *or* color?
- [ ] Does the table have **search, filter or sort**?
- [ ] Is there a **bulk action** path for multi-row work?
- [ ] Is there an **empty state**?

**Cards**
- [ ] Are margins spaced so content isn't tightly packed?
- [ ] Is it **either** a border **or** a background — not a fussy combination?
- [ ] Any **nested cards**? Remove the inner container.

**Inputs**
- [ ] Focus, error-with-message, disabled all present?

**Tabs**
- [ ] Are tabs being used to avoid **cluttering the sidebar** where appropriate?

---

## 5. Charts

- [ ] **Gridlines and axis numbers** present?
- [ ] Is there a **summary value** and a **range selector**?
- [ ] Are bars/series **identifiable** (favicon, avatar, label)?
- [ ] Are bar tops **flat**, so the value is readable?
- [ ] Does the **number of bars match the period**?
- [ ] Is the categorical palette **perceptually even** (OKLCH, hue +25–30)?
- [ ] Is the chart **readable before it is beautiful**?
- [ ] Is there hover interaction — value, delta, dimming siblings?

---

## 6. Containers

- [ ] Is each overlay the **right type**?
  - Simple + non-blocking → **popover**
  - Complex + related + blocking → **modal**
  - Permanent or large → **new page**
- [ ] Do modals that close on success produce a **toast**?
- [ ] Do detail pages have a **back button or breadcrumb**?
- [ ] Are advanced options **collapsed by default** in creation modals?

---

## 7. Hierarchy and contrast

- [ ] Is there a **single obvious focal point** per region?
- [ ] Are there **clear tiers**?
- [ ] Do primary and secondary actions look **meaningfully different**?
- [ ] Is metadata visibly **smaller and dimmer** than primary content?
- [ ] Is the type scale **compressed** appropriately for density (rarely >24px)?

---

## 8. Alignment, proximity, balance, space

- [ ] Do elements share **edges and axes**? Is the grid actually followed?
- [ ] Are related items **grouped tightly**, unrelated items **separated**?
- [ ] Is grouping done with **whitespace** before containers?
- [ ] Is the layout **balanced**, or dominated by one dense block?
- [ ] Does it **breathe**, or is every pixel working?

---

## 9. Color

- [ ] Is the background **neutral** and staying in the background?
- [ ] More than one or two **accent colors competing**?
- [ ] Do **icons carry color for decoration** rather than status? Strip it.
- [ ] Is text using **grays** — headings ~11%, body 15–20%, subtext 30–40% white?
- [ ] Are borders **light gray (~85% white)** rather than black?
- [ ] Is button darkness **proportional to importance**?
- [ ] Does every colored element have a **meaning you can state**?
- [ ] Do key pairs **pass WCAG contrast**?
- [ ] Are **destructive actions red**, regardless of brand palette?

### Dark mode
- [ ] Built deliberately, or an **inversion** of light mode?
- [ ] Neutral steps **4–6% apart** (double the light-mode distance)?
- [ ] Do **elevated surfaces get lighter**?
- [ ] Text **dimmed** to light gray, pure white reserved for the most important?
- [ ] Borders **brightened** relative to light mode?
- [ ] Brand/accent colors **desaturated**?

---

## 10. States

- [ ] Every button: **default, hover, active, disabled** — plus **loading** where it
      hits the network?
- [ ] Inputs: **focus** and **error with a message**?
- [ ] Is there a **first-run empty state** pointing at the primary action?
- [ ] Is there a **no-results empty state** with imagery, acknowledgment,
      suggestions, and an exit?
- [ ] Are **errors and warnings** designed, not just success?
- [ ] Does every click produce a response **immediately**?
- [ ] Could this action be **optimistic** instead of showing a spinner?

---

## 11. Invisible UI

The UI you can't immediately see is not a small amount, and the visible part
doesn't work without it.

- [ ] Are there **tooltips** on icons and ambiguous labels?
- [ ] Are there **hover actions** on rows and cells?
- [ ] Is there a **copy affordance** where users will want to copy values?
- [ ] Are secondary actions placed correctly on the **spectrum of explicitness**?
- [ ] Is there an **onboarding sequence** — tooltips or a checklist over time —
      rather than a six-bullet modal?
- [ ] Are **announcement / new-feature** moments accounted for?

---

## 12. Design system consistency

- [ ] **One** font family?
- [ ] **One** icon library at one stroke weight?
- [ ] **One** corner radius scale?
- [ ] **One** spacing scale (4pt multiples)?
- [ ] Do the same buttons, spacing and type styles appear across wildly different
      contexts?
- [ ] Are two components doing the same job **styled differently**? (Back vs Skip,
      two search fields.)
- [ ] Are colors defined as **tokens/variables** rather than literals?

---

## 13. The eight principles — final visual pass

Look at the screenshot. Grade each. Anything below "good" gets a specific fix.

| Principle | Question |
|---|---|
| **Contrast** | Is there one clear focal point? |
| **Hierarchy** | Does the eye move in the intended order? |
| **Alignment** | Do things share edges and axes? |
| **Proximity** | Does grouping reflect actual relationships? |
| **Repetition** | One type system, one icon system, one radius, one spacing scale? |
| **Balance** | Is visual weight distributed, or lopsided? |
| **Whitespace** | Does it breathe? |
| **Unity** | Does every decision reinforce the same idea? |

**Unity is the tell.** If the page reads as a template with content poured in rather
than something intended, one of the other seven is failing — find which.

---

## Output format

For each finding:

```
[Principle] — [What you observe]
Fix: [Specific, actionable change]
```

Example:

```
Hierarchy — The Amount column is left-aligned as plain text, so digits don't line
up by place value and the eye can't compare rows. Status is also free text where
there are only four possible values.
Fix: Right-align Amount and tabular-figure the font. Render Status as chips with
semantic colors (green paid, amber pending, red failed, gray draft).
```

Prioritize: structural (purpose, navigation, data-form fit, container choice)
before cosmetic (color, shadows, radii). A beautifully colored page with the wrong
information architecture is still the wrong page.
