# Retention mini-pass (31 Dec 2026)

Do/don't applied in this increment — no streaks, no nagging, no fake
engagement claims. Sources are practitioner/standards guidance, not
measured results for this app.

## Applied

1. **Undo for reversible actions, confirm only for irreversible ones.**
   Trashing/archiving now shows an Undo button in the toast (6.5s);
   delete-forever keeps its explicit confirm. Nielsen's user-control-and-
   freedom heuristic: users choose functions by mistake and need a marked
   emergency exit; undo beats confirmation dialogs for reversible actions
   (NN/g confirmation-dialog guidance, summarised at
   https://e-idos.com/blog/confirm-undo-or-warn).
2. **Kill the blank canvas.** The empty-notes state keeps one primary
   action and adds one-tap starter prompts ("Today I learned…", "Idea: ",
   "Remember to…") that prefill quick capture instead of a tutorial.
   Note-app retention writing identifies the blank-canvas first screen
   and retrieval failure (not finding a saved note) as early churn points
   (https://lifecyclearchitect.com/guides/churn-reduction-for-note-taking-apps/).
   Search zero-results already offers clear-search recovery.
3. **User control over ambient motion.** Persisted Pause-particles toggle
   + auto-pause on hidden tab. WCAG 2.2.2 (Pause, Stop, Hide): moving
   content that starts automatically, lasts >5s and sits beside other
   content needs a pause/stop/hide mechanism
   (https://w3c.github.io/wcag/understanding/pause-stop-hide.html).
   `prefers-reduced-motion` was already honoured.

## Deliberately not done

- No streaks/badges/notifications: no evidence they fit a private local
  notebook, and they would need tracking this app does not do.
- No onboarding tour/modal: quick capture + seed notes + empty-state
  starters carry first use with less friction.
- No silent data behaviour: storage corruption/full-storage and import
  duplicates are reported in plain language (trust is the retention
  feature for a notebook).
