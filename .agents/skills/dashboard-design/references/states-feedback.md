# States & Feedback

Most designers design the **happy path** — the perfect screen with perfect content.
Real apps have to handle every state a user actually experiences. This is the
difference between a mockup and a product, and it is the single most common gap in
generated UI.

---

## The core rule

**When a user does anything, there should be a response.**

No exceptions. If a tap produces no visible change for even a fraction of a second,
the user assumes the tap didn't register — and taps again.

---

## Element states

### Buttons

Every button needs at minimum:

| State | Treatment |
|---|---|
| **Default** | Base |
| **Hover** | Slightly lighter/brighter than base |
| **Active / pressed** | Slightly darker than base — feels like pressing *into* something |
| **Disabled** | Desaturated; light gray surface with white text reads as disabled without any other cue |
| **Loading** | Spinner, and the button stays disabled while it spins |

Four states is the minimum: default, hover, active, disabled. Add loading whenever
the action hits the network.

**Hover exists only where a pointer does.** On touch — which includes your
responsive breakpoints — the press state carries all the weight, so skipping it
makes the app feel dead on mobile.

### Inputs

Even more critical than buttons:

- **Focus** — a visible ring when the user taps in
- **Error** — red border **and a message explaining what's wrong**. A red border
  alone tells the user they failed without telling them how to succeed
- **Warning** — for optional or soft issues
- **Disabled / read-only**

### Everything else

Loading spinners when data is fetching. Success messages when an action completes.
Micro-animations on scroll and swipe. Every interaction gets a response.

---

## Empty states

There are **two distinct kinds** and they need different designs. Shipping one and
not the other is a common miss.

### First-run empty state

The user has just signed up. Nothing exists yet.

**Do:**
- Go **full screen** to simplify
- **Draw attention to the primary action** — usually the create/+ button
- Add **one popover** explaining how it actually works
- Give a clear, single next step

**Don't:**
- Fill the screen with cards inviting the user to add events *and* tasks *and*
  notes. That's three decisions where there should be one.
- Leave a blank screen and hope.

Good references: Dub's dashboard greets you with an animation, a message, and a
clear next step rather than a blank canvas.

### No-results empty state

The user searched and nothing matched. Different problem, different design.

**Do:**
- Use **imagery** — not just a line of instruction text
- **Acknowledge explicitly** that there are no results matching the existing
  keywords. Name the query.
- Offer **suggestions**, in case of a typo
- Provide an **action to exit** the empty state (clear the search, reset filters)

---

## Loading states

The user should never be guessing whether something worked.

- **Immediate acknowledgment.** Gray the button out or show a spinner the instant
  it's tapped — even if the next screen arrives in 200ms. Without it, the tap looks
  ignored.
- **Skeletons over spinners** for content that has a known shape.
- **Progress for anything long.** If it will take more than a couple of seconds,
  say what's happening.
- **Status feedback for background work.** When you deploy on Vercel you're not
  left guessing — you get build status immediately. Match that.

---

## Success, error, and toasts

**Toasts are the notification system of your app.** Use one any time you want to
make the user aware of something without taking over the screen, or prompt them to
act.

Rules:

- **A modal that closes on success needs a toast**, because the user can't see the
  page while the change is being made and needs confirmation it landed.
- **Errors and warnings get missed constantly.** Design them at the same time as
  the success path, not after a bug report.
- Errors should say what happened *and* what to do about it.

---

## Micro-interactions as confirmation

Feedback tells the user the system received the input. A micro-interaction tells
them **what it did**.

The canonical example: a copy button with press states still leaves you unsure
anything was copied. A small "Copied" chip sliding up confirms it.

A second: clicking save fills the icon in — good — *and* puts a badge on the saved
section in the sidebar, so the user knows where the thing went. That second half is
what most implementations skip.

A third, dashboard-specific: selecting multiple rows reveals a **contextual bulk
actions button** that wasn't there before. The interface responds to what the user
is doing rather than showing every possible action at all times.

---

## Progressive disclosure

Show the user what they need, reveal more as it becomes relevant. You aren't hiding
functionality — you're **sequencing** it.

### The spectrum of explicitness

Every action sits somewhere on a scale from always-visible to fully hidden:

| Explicitness | Treatment | Use for |
|---|---|---|
| Highest | Global, always-visible button with a label | Primary actions |
| High | Persistent icon button | Frequent secondary actions |
| Medium | Revealed on hover/long-press, with a tooltip | Occasional actions |
| Low | Inside an overflow menu | Rare actions |
| Lowest | Revealed on hover only, or by keyboard shortcut | Fast repeat actions for experienced users |

Place each action deliberately. A share control that isn't frequently accessed
doesn't get permanent real estate in the side of a table — it goes in a popover so
the user isn't ripped to an entirely different page. Inside that popover, the
primary action (the search field) is immediately visible at the top, while a
secondary action like removing a user appears **on hover, with a tooltip**.

You could be more explicit — always showing the remove icon, or showing it with a
full text label. The choice is a deliberate position on the spectrum, driven by how
tight the space is and how important the action is.

---

## Onboarding is progressive disclosure over time

When a user lands on your app the first time, they should not be staring at a
fully-loaded interface wondering where to start.

**The pattern that works:**
1. A single tooltip pointing at the most important action
2. Once they've done it, a second one appears — or a small checklist in a corner
3. Sequence continues as they go

**The pattern that fails:** explaining the entire product in a modal with six
bullet points the second they log in. It's instantly forgotten the moment it's
dismissed.

---

## Build for flow, not for screens

Think in **screens and sequences**, not sections. When constructing a flow, ask at
every step: *how did the user get here, and what do they need next?*

Notion's team-space creation is the reference: settings → team spaces → new team
space → name it. Notion could have closed everything at that point. Instead it
immediately prompts "add team members" **with the option to skip** — because what
is a team space without members?

That's not one design decision. It's three tiny ones chained together, and product
design is largely about making those transitions feel inevitable.

Applied: to email an applicant, the user taps the action → is prompted to pick a
template → is asked whether to add other recipients before sending. Each step
anticipates the next need.

**Always plan the flow before designing screens.** Sketching boxes on paper is
enough to catch the major gaps. The things you miss without it:

- A selection screen with preset options but **no search** for anything not listed
- **No skip button** for users the question doesn't apply to
- Missing navigation links
- Missing hidden states
- Missing dynamic interactions

Users feel every one of those instantly.

---

## Optimistic UI

For actions that almost always succeed, update the interface **immediately** and
reconcile with the server afterwards.

When you delete an email in Gmail it disappears instantly — the app is optimistic
the request will succeed. You don't get an awkward pause staring at a row that
hasn't gone away yet.

Apply to: deletes, toggles, reorders, likes, marking read. Roll back visibly and
explain if the request actually fails.

This is a large part of what "snappy" means to users, and it costs almost nothing.
