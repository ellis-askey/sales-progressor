# How the app *feels* to use — a plain-English review

**Where to see it:** open **`/dev/interaction-audit`** in the app (it only works in the development build, never in the live product).
**Status:** the review is done and the page is built. **Nothing in the real app has been changed.** Ticking "Approved" on the page just adds an item to a shortlist for later — it doesn't build anything.
**Date:** 2026-11-27.

This is a look at the *small moments* of using Sales Progressor — pressing a button, saving a form, opening a panel, ticking something off a list. The app already looks polished; this is about whether it **feels** as considered and premium as it looks when you actually click around. It builds on the design system we already have — it is not a redesign, and it doesn't change how anything works, only how it responds to you.

For every point below, the page shows you **how it works today** next to a **suggested version you can actually click**, side by side, so you can feel the difference instead of taking my word for it.

---

## Your decisions (2026-11-27)

You reviewed these and approved **12 of the 14**. Two are declined because we already have something you're happy with:
- **Not approved — "the background steps back when a panel opens"** (focus staging). You prefer it as it is.
- **Not approved — "checkbox tick"**. Our existing checkbox is already perfect, so no change.

One approval came with a refinement:
- **"Bigger tap area on small icon buttons" — approved, set to our canonical treatment:** an invisible circle that fades in a soft faded circle when you hover (our standard `agent-icon-btn`). The suggested version on the page now shows exactly that.

The other eleven are approved as shown. The review page opens with these decisions already set (you can change any by clicking). And to be clear: these are **small adaptations of things we already have** — about two-thirds just make an existing canonical piece consistent; the few that are genuinely new (the self-confirming Save button, the little press effect, the smooth icon-swap, the named set of speeds) are built entirely from pieces we already own, with no new software and no new look. Approving here is a shortlist only — nothing is built in the live app without your go-ahead.

---

## What I looked at and how

I went through the real code rather than guessing: the app's existing animation settings, its shared building blocks (buttons, switches, tick marks, pop-ups), and the places where similar things are done in inconsistent ways. Where several screens share the same underlying problem, I've noted it once as a "fix once, helps everywhere" item rather than listing it ten times.

I didn't invent any numbers — every speed mentioned is either a real setting already in the app or the one I'm proposing. I also couldn't click through the live app in a real browser from here, so the "it won't cost anything to run" judgements are reasoned from how the code works, not measured on a stopwatch.

---

## The good news first: a lot is already in place

The app already has a tidy set of animation speeds, two well-defined "signature" movements (the way panels spring open, and the way page content gently blurs and rises in as it loads), and nice building blocks like the tick mark that draws itself on and the smooth toggle switch. Several things I'd recommend are really about making an *existing* good pattern **consistent**, not inventing anything new.

**The gaps I found, in plain terms:**
- Speeds were each chosen by hand, so they vary, and nothing ties "how fast" to "how often you do it".
- Buttons don't give any little "push" when you press them.
- A few icons change with a hard jump instead of a smooth change.
- Reducing motion for people who ask their device for it isn't respected everywhere.
- Success is often a message that pops up *near* a button rather than something you see happen *on* it.

---

## The 14 things worth looking at

Each one is on the page with a before/after you can click. "Matters most" = high priority. "How often" = how often you'd hit it in a working day. "Shared" = fixing it once helps the whole app.

| # | In plain terms | Matters | Shared? | How often |
|---|---|---|---|---|
| 1 | When you save, the **button itself** confirms it (shows a tick), instead of a message popping up nearby | High | Yes | a lot |
| 2 | Buttons give a tiny **press** when you click them, so a click feels like it landed | Medium | Yes | constantly |
| 3 | The little open/close **arrows** turn smoothly instead of flipping | Low | Yes | a lot |
| 4 | **Copy link** turns its icon into a tick and briefly goes green | Medium | Yes | sometimes |
| 5 | The show/hide **password eye** changes smoothly | Low | Yes | sometimes |
| 6 | Cards that **expand grow smoothly** instead of making the page jump | Medium | Yes | a lot |
| 7 | **Removing** something from a list fades it out gently instead of snapping | Medium | Yes | a lot |
| 8 | When a panel opens, the **background steps back** so you focus on the task | Medium | Yes | sometimes |
| 9 | On/off **switches flip instantly** and quietly undo themselves if a save fails | High | one screen | a lot |
| 10 | Small **icon buttons get a bigger tap area** (the icon stays small) | Medium | Yes | a lot |
| 11 | **Everyday actions animate less**; only rare, important moments get the flourish | High | Yes | constantly |
| 12 | Any plain **checkboxes** get the same satisfying quick tick as the rest | Low | Yes | a lot |
| 13 | One **named set of four speeds** so motion is consistent and nobody guesses | Medium | Yes | rarely (setup) |
| 14 | **Reduce-motion** is respected everywhere, for people who ask for it | Medium | Yes | rarely |

**Two principles I chose *not* to force:** adding "drag and resistance" gestures (like pulling a drawer with your finger) and "cutting down choices on busy screens". The first risks getting in the way of normal scrolling on a computer, and the parts where it genuinely helps are already done. The second is really a per-screen tidy-up decision for you, not a small animation change — so I've flagged it rather than padded the list with a weak example. I'd rather give you 14 real ones than 16 with two make-weights.

---

## Fix-once vs one-screen

- **Twelve** of these are shared building-block changes — fix the button, the switch, the arrow once and every screen that uses them improves. The biggest wins there are **#1 (save confirmation)**, **#2 (press) + #10 (tap areas) + #11/#13 (speed)** across the whole app, and **#14 (reduce motion)**.
- **Two** are specific to one area (the settings switches), which already has the ideal version in one place — it just needs rolling out to its siblings.

---

## What I'd suggest adding to the shared toolkit

I've built working versions of these inside the dev page so you can try them. If approved, they'd become small, reusable pieces the whole app draws on:
- A **Save button that confirms on itself** (shows "Saving…", then a tick, then settles — and only shows the tick once it's genuinely saved).
- A **tiny press effect** for buttons and rows.
- A **smooth icon change** (copy→tick, the eye, the arrows).
- A **smooth expand/collapse**.
- A single **"reduce motion" switch** everything obeys.
- A **named set of four speeds** tied to how often you do a thing.

Importantly: these are all built with the lightweight tools already in the app. **No new software, no extra cost, nothing that would slow the app down or run the servers harder.**

---

## Does it cost anything, and does it work for everyone?

- **Cost:** nothing meaningful. These are visual touches that happen in your browser. They add **no extra requests, no database work, no server load** — whether we have today's number of users, ten times as many, or a hundred times as many, the cost is the same.
- **Works for everyone:** every suggestion respects the "reduce motion" setting, the bigger tap targets help on phones and for anyone with less precise movement, and nothing makes text harder to read or lowers contrast. A couple of the changes should also "speak" the result aloud for screen-reader users — noted on each card.

---

## Safety: what the dev page can and can't do

The review page only shows **genuine, pure display pieces** from the app (like the real button and the real tick) with made-up example text. It does **not** load anything that could save data, send a message, charge a card, change a sale, or talk to the servers — so clicking around is completely safe. It's also wrapped in the same safety guard as the component library, which blocks any such request in the browser as a second line of defence.

**Nothing in the live product has been changed.** No real button, screen, setting, speed, or server was touched. Everything I made lives only in the development area (`app/dev/interaction-audit/`) plus this document.

---

## What I made (all new, none of it live)

- The review page itself and its layout.
- A small toolkit of the proposed new effects (so you can try them).
- The before/after comparison frame with its controls (reset, replay, trigger loading/success/failure, change screen size, turn on reduced motion, and a clearly-labelled *pretend* slow-connection setting).
- The list of the 14 findings with their before/after demos.
- This report.

---

## Honest limits

- I reviewed from the code and the demos, not by clicking through the live app in a browser, so the "won't cost anything" claims are reasoned, not stopwatch-measured.
- Where the "today" version is a *habit* across many screens (like a message popping up instead of the button confirming), the page shows a faithful copy of that habit rather than one single piece of the app — labelled as such on the card.
- This targets the highest-value moments and a good spread of workflows; it isn't a line-by-line pass over every one of the app's hundreds of pieces. A few richer areas (dragging to reorder a chain, the map, the chase timeline) are candidates for a follow-up if you want them.
- Your Approved/Rejected choices on the page are saved in that browser only, not shared.

**Next step:** open `/dev/interaction-audit`, play with the before/after on each card, and mark the ones you like as Approved. That shortlist is what we'd build from — and nothing gets built in the real app without you saying so.
