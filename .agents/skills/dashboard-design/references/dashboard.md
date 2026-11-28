# Dashboard Anatomy

Designing a dashboard isn't hard. **Orchestrating** one is. There is a large gap
between UI that looks good in a screenshot and UI that still works once you start
using it.

---

## The sidebar

Sidebars are relatively hard to screw up, which makes them a good place to start.
Think of it as **the spine of the product** — it holds what is persistent and
globally relevant.

Top to bottom:

1. **Profile management.** Better here than a logo. A profile picture makes it
   instantly identifiable, and a chevron signals it's clickable. (Search and profile
   can also live in a top bar instead — pick one, don't do both.)
2. **Navigation links.** Each is a **recognizable icon + a short title**. The icon
   matters more than it looks: it's what makes a collapsible sidebar work, and it's
   what a notification count or "new" chip attaches to.
3. **Grouping.** Navigation is about reducing cognitive load — group links by what's
   relevant to each other.
4. **Nesting.** As the list grows, nest into dropdowns rather than letting it run.
5. **Active state.** Non-negotiable. A rectangle indicator, a background fill, or a
   left rule — but something.
6. **Rarely-used items go to the bottom.** Settings and help center are not
   competing with your primary destinations.
7. **Optional: a feature highlight** — search, integrations, an upsell.
8. **Optional: notifications** in the leftover space. Dub and Linear both do this.

### The vibe-coded sidebar

Watch for: **stats that don't belong in navigation.** If you're on the Teams page,
the number of clicks and links doesn't matter to you — you'd visit the dashboard for
that. Strip it, align left, tighten the spacing.

Also watch for **gradient circles with a letter in them** standing in for an
account. Replace with a real account card, and tuck secondary links into a popover
on click rather than listing them all.

---

## The main area

**What you put here reflects what is most important to the user.** Project status
for a project tool. Investments for a financial tool. This is a product decision
before it's a design decision.

Three things distinguish a dashboard from a landing page:

1. **Everything is smaller.** Compare the stat tiles you'd use on a landing page to
   the ones on a dashboard — many more, smaller font sizes, with much less spacing
   between steps in the scale.
2. **Grids are followed strictly**, because you're using most or all of the screen.
3. **Density is the point.** You're deliberately fitting more in.

A **two-column, two-row grid** covers most dashboard homepages: a primary object
list at the top, a few important metrics below.

### The top bar

Generally reserved for **page-level actions or simple navigation** — a filter
dropdown and the primary create button. Keep it to what's genuinely important on
this page.

---

## Data drives the form

The single biggest tell of someone who has never built a dashboard: the UI isn't
shaped by the data in it.

| Data characteristic | Correct form |
|---|---|
| Fixed set of possible values (status, department) | **Chips**, not plain text |
| Numeric | **Right-aligned**, so digits align by place value |
| Long free text | **Truncated**, to give other columns room |
| Inactive / deactivated records | **Shaded-out rows** |
| Has a time dimension | **A timeline, or a chart** — not a time-sorted table |
| Identity (who did what) | **An avatar** — the eye matches a face far faster than it reads a name |
| Urgency | **A colored icon in the chip** — drawing the eye because the action is urgent |

A time-sorted table *works*. You could use it. But if the data is fundamentally
time-delineated, arranging it as a timeline is far easier to follow — and that form
can be tucked into a side panel or given a second column beside the table.

**Color on a dashboard should come from the data itself**, not be sprinkled in to
look nice. Once you're thinking that way, rolling data up into a summary chart is an
obvious next step rather than decoration.

---

## The four components

Once you have these, you can build virtually any dashboard page.

### 1. Lists and tables

The most common by far — the object list, the detail list, even the sidebar.

**Making a good list** is mostly about separation, and there are exactly three ways:
- **Space**
- **Lines / dividers**
- **Color**

Pick one. Giving each row its own border creates visual separation; stacking them
into a plain list creates less clutter. Both are valid — but a list layout also
makes it much easier to add a good empty state, which is worth weighting.

**Making a good table** is about *functionality* — displaying the data is only half
the job. **Search, filter and sort are what transform a table into an interactive
tool.** Without them you've shipped a printout.

Add a **micro-interaction for bulk work**: selecting multiple rows reveals a
contextual bulk-actions button that wasn't there before.

### 2. Cards

Most dashboards are largely cards — charts, toasts, summary tiles.

- **Keep margins well spaced** so content isn't tightly packed
- Choose **either** a border **or** a background color to define them. A common
  approach: outlines on dark mode, background fills on light mode
- **Never nest a card in a card** — padding on padding cramps everything

### 3. User inputs

Modals, settings pages, filters. If you're lucky you'll end up with tables
containing forms inside cards — which is fine, as long as the nesting is
functional rather than decorative.

### 4. Tabs

Excellent for adding pages **without cluttering the sidebar**. Notion uses them to
give different views of closely related tables without leaving the page context.

Tabs also scale gracefully: as the product grows and you need documents,
integrations, or AI features, you add a tab rather than restructuring navigation.

A complex settings surface is usually: **mostly lists, some user inputs, some cards,
all inside a modal.**

---

## Charts

Charts are where dashboards most often go wrong, and always in the same direction:
**overdesigned**.

**Do:**
- Start with the boring correct chart — a line graph for a trend, a bar chart for
  comparison
- **Add gridlines and axis numbers.** Everyone forgets these and they are what make
  a chart readable
- Add a **brief summary** of the value and a **date/range selector**
- Use **identifying marks** — a favicon or avatar beside each bar makes series
  instantly identifiable
- Let the user **switch the metric** on the same chart rather than building three

**Don't:**
- Invent chart types nobody can read
- Use **rounded bar tops** — it becomes impossible to tell where the bar actually
  ends
- Ship **without a vertical axis**
- Show **16 bars for 7 days of the week**. The bar count must match the period.
- Use a single neutral (lifeless) or a single brand ramp (indistinguishable)

**A simple, less "aesthetic" chart that conveys information beats a beautiful one
that can't be read.** That tradeoff is not close.

For categorical color, use **OKLCH**: fix lightness and chroma, increment hue by
25–30 per series. See `color.md`.

### Chart interaction

This is where dashboards can be a little more creative:
- On hover, show the value **and** a delta badge
- On hover of one bar, **dim all the others**

---

## Containers: popover vs modal vs page

Most of a dashboard's functionality is not in what you've laid out — it's in what
opens. Choosing wrong is a structural error.

### Popover
**When:** the context is simple — display settings, a filter, a share control.
**Properties:** non-blocking. The user can click away with no consequence.

### Modal
**When:** the context is more complex but directly related to what's on screen —
creating a record that will appear in the list behind it.
**Properties:** blocking. The user must confirm or cancel before doing anything
else. **Because they can't see the page while the change is being made, follow with
a toast** confirming it landed.

Use a modal instead of a sparse flyout when you have enough fields to justify the
space. Collapse advanced options by default.

### New page
**When:** the context is permanent or very large — opening an existing record's
detail view.
**Properties:** requires a **back button or breadcrumb**. Non-negotiable.

### Toasts
The notification system of the dashboard. Use for anything the user should know
about without taking over the screen. **Warning and error toasts are the ones that
get skipped** — design them at the same time as success.

---

## Progressive disclosure

Beyond the usual size/color hierarchy, there's a second kind based on **what you
show and what you hide**.

### The spectrum of explicitness

| Explicitness | Treatment | Use for |
|---|---|---|
| Highest | Global, always-visible button with a label | Primary actions |
| High | Persistent icon button | Frequent secondary actions |
| Medium | Revealed on hover, with a tooltip | Occasional actions |
| Low | Inside an overflow / triple-dot menu | Rare actions |
| Lowest | Keyboard shortcut only | Power users |

Worked example — a share control:
- It isn't frequently accessed and isn't important enough to be permanently
  ingrained in the side of the table → **popover**, so the user isn't ripped to
  another page
- Inside the popover, the **primary action is the search field** → immediately
  visible at the top
- **Removing a user** isn't a main action → the remove button appears **on hover**,
  with a tooltip

You could be more explicit (always show it) or even more so (show a full text
label). The choice is a deliberate position on the spectrum, driven by available
space and importance.

### Onboarding is progressive disclosure over time

A new user should not land on a fully-loaded dashboard wondering where to start.

**Works:** one tooltip pointing at the most important action → once done, a second
appears, or a small checklist in the corner → sequence continues.

**Fails:** explaining the whole product in a modal with six bullet points the
second they log in. Instantly forgotten the moment it's dismissed.

You're not hiding functionality. You're sequencing it so the user is never
overwhelmed.

---

## Invisible UI

**UI is as much about what you can't see as what you can.**

However well a dense table works, additional functionality in a design that tight
has to come from parts of the UI that aren't immediately visible. Lay out
everything visible, then lay out everything hidden — and it is **not a small
amount**. You need all of it for the table to actually function.

Commonly missing from generated dashboards:

- **Tooltips.** Assume the user won't understand all your icons, and that they'll
  want detail on ambiguous labels. Beginner dashboards are missing these almost
  universally.
- **Copy affordances** — a copy chip appearing over a cell on hover
- **Comment indicators** — a small triangle in the corner of a cell
- **Row hover actions**
- **Bulk action bars** that appear on selection
- **Announcement moments** — a newly launched feature
- **Onboarding popovers**

This applies just as much to small items as to drawers and modals. Seeing it this
way makes clear that **new features often don't need a dedicated page** — they need
to be thought through more carefully in the space you already have.

---

## Optimistic UI

Everyone wants a snappy dashboard. Optimistic updates are most of how you get there.

When you delete an email in Gmail it disappears instantly — the app is *optimistic*
the server request will succeed. No awkward pause staring at a row that hasn't gone
away yet.

Apply to deletes, toggles, reorders, renames, marking read. Roll back visibly and
explain if the request actually fails.

---

## Pricing and billing pages

A recurring surface that generated products get wrong in specific ways.

- **Cut a plan.** Five tiers is not ideal. Three or four is.
- **Make the ordering make sense.** A "Standard" that costs less than "Hobby"
  because of an unlabeled discount is confusing until the user reverse-engineers it.
- **Show the actual discount** the user is receiving. This is important and
  routinely omitted.
- **Show what the next plan adds** that the current one doesn't — this is the
  standard pattern for a reason.
- **Shrink the plan name** — nobody cares. **Enlarge the price** — everyone does.
- Rename tiers honestly. If a tier's limits imply a sales conversation, call it
  Enterprise.
- Include billing email and payment method.

Use **tabs** here so usage, billing and invoices can grow independently.
