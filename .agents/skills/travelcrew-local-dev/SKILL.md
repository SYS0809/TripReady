---
name: travelcrew-local-dev
description: Implement and verify local changes to the TripReady application, including browser walkthroughs and screenshots when requested.
---

# TripReady local development

Inspect the current branch, working tree, applicable repository instructions, and relevant app code before changing anything. Preserve unrelated changes and the untracked reference file public/trip-planner.html.

Implement the requested changes and run checks appropriate to the change. The project uses Bun and a lockfile. If the project-local Bun binary is available, the following commands are useful:

- `./node_modules/.bin/bun run server.ts` starts the local app on port 3000.
- `./node_modules/.bin/bun --bun run lint` checks TypeScript.
- `./node_modules/.bin/bun --bun run build` builds the app.
- `./node_modules/.bin/bun test src/utils/tripLogic.test.ts` runs existing trip-logic tests.

Check the relevant flows in the local browser, including mobile layout when the change affects responsive UI. Preserve existing local trip data. Capture screenshots when useful or requested. For a guided walkthrough, make the browser visible and pause the cursor for three seconds over new features if the user requests that pacing. Explain what is implemented and any limitations.

The local Groq, Cloudflare Workers AI, and Google Maps credentials may be unset. Never disclose credentials. Report any functionality that cannot be verified. The starter-trip flow currently contains example data; check current implementation before characterizing it.

Get explicit user approval before committing, pushing, merging, or changing production. A request to create a PR on a feature branch authorizes the commits and pushes needed for that PR, but does not authorize merging or deployment to production.
