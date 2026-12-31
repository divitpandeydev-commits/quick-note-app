# Note templates + export guarantee (applied 31 Dec 2026, Squad C)

Pattern adopted from Capacities (templates + daily note + export anytime;
see `COMPETITOR-TEARDOWN.md`). Usable today: paste into quick capture.
Future template UI must insert exactly this text, nothing hidden.

## Templates

Daily log:
```
# <date>
## Done
-
## Learned
-
## Tomorrow
-
```

Meeting:
```
# Meeting — <topic> — <date>
Attendees:
Decisions:
-
Actions:
- [ ] <who>: <what> by <when>
```

Study / recall (pairs with RETENTION-NOTES practice testing):
```
# <topic>
## Recall first (write before re-reading)
## Key points
## Questions I got wrong
```

Project:
```
# Project — <name>
Goal:
Next action:
Links:
Log:
```

## Export guarantee (rule for all future changes)

- Notes export at any time, no account/paywall, in an open format
  (JSON today; Markdown export must keep titles/tags/`[[links]]` verbatim).
- Import of a previous export restores notes without silent duplicates or
  loss; anything excluded from export (e.g. custom backgrounds) is stated
  in the UI at export time, not discovered later.
- A format/schema change ships with a migration + a round-trip test
  (export → wipe → import → same note count/titles) before release.
