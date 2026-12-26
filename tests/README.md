# Browser checks

The site itself has no build step. These checks are optional and only for reviewing changes.

```bash
cd tests && npm ci && npx playwright install chromium && npm test
```

`run.js` serves the repository on a local port, then runs every part in parallel and validates the HTML.

- `site.js`: layout from 320 to 1920px, links, tournament details, menu, keyboard, motion, no-JavaScript and axe.
- `demos.js`: the four playable demos, including wrong answers, scoring, replay, keyboard, narrow screens, axe, and privacy.
- `fold.js`: cover screens from 280px, hero sizing, book and tabletop hinges (simulated in Chromium, with a sweep of sizes and hinge positions), and rotating or folding in the middle of a demo.

Calls to outside services are blocked or answered locally, so nothing reaches PostHog, Cloudflare or any other site.
Run one part with, for example, `npm test -- demos:survey`.
