## What & why

<!-- Short description of the change -->

## Screenshots (UI changes)

<!-- Required for new or changed screens and features: web at desktop and 390px, and the phone app.
     Web and app screenshots of the changed screens are added here automatically. Add more with
     Screens: /trips/:trip/expenses?add, /settings/ai
     App screens: /trips/:trip/members
     or by hand with `pnpm pr:screenshots <folder> --pr <number>` (see docs/design-rules.md §3).
     Write "App: no change" (or "Web: no change") outside the markers when a platform isn't touched. -->

<!-- pr-screenshots:start -->

| Screen | Web · desktop | Web · 390px | App |
| ------ | ------------- | ----------- | --- |
|        |               |             |     |

<!-- pr-screenshots:end -->

## Checklist

- [ ] Follows [`docs/design-rules.md`](../docs/design-rules.md) (tokens only, targets ≥ 44px, contrast ≥ 4.5:1, labelled inputs)
- [ ] Loading, empty and error states exist
- [ ] Works at 390px width with no horizontal page scroll
- [ ] Money formatted and signed correctly; tabular numerals
- [ ] Keyboard accessible
- [ ] Screenshots above (web desktop + 390px, and app) for new or changed screens
- [ ] `pnpm lint && pnpm typecheck && pnpm test` pass
