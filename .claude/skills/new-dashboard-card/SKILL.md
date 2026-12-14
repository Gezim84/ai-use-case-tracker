---
name: new-dashboard-card
description: Add or verify a required dashboard metric for the AI Use-Case Tracker.
---

1. Identify the unit and eligible rows from the assignment. Weekly hours count only In use cases.
2. Add a pure calculation in src/metrics.js. Keep filters on the Review screen independent of Dashboard totals.
3. Render the result with a visible name and unit in the manager dashboard. Include a sensible zero or empty state.
4. Check a fixture containing at least one In use record and one other status with nonzero hours. Check the empty list as well.
