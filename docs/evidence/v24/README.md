# V24 catalogue and review QA screenshots

Captured locally against the isolated V24 test database. The admin and student accounts used for browser QA were disposable local fixtures.

The university directory, academic programme directory, and admin research review page were checked at 360, 390, 768, 1024, 1280, and 1440 px. At every width, document and body scroll widths matched the viewport. Axe WCAG 2.1 A/AA checks reported no violations on these routes at any tested width. The student session could browse the public directory and received HTTP 403 from the admin review API.

The public catalogue is intentionally empty: the 71 preserved handoff candidates remain unverified and unpublished. No sample institutions or programmes were created for screenshots. The admin capture shows the 71-candidate packet, manifest integrity results, and locked publication control; staging and decision controls were not activated.

## Screenshots

- `universities-mobile-390.png` — public university directory at 390 px.
- `programmes-desktop-1440.png` — academic programme directory at 1440 px.
- `research-review-mobile-390.png` — admin research review at 390 px.
- `research-review-desktop-1440.png` — admin research review at 1440 px.
