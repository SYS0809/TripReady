---
name: travelcrew-review-pr
description: Review TripReady changes and prepare a feature-branch pull request with relevant verification, screenshots, preview status, and a candid confidence assessment.
---

# TripReady pull request review

Inspect the working tree, existing branch, changes, and current target branch. Preserve unrelated files, including public/trip-planner.html unless the user explicitly includes it. Review the actual diff for behavior, regressions, accessibility, state handling, and supported existing data. Fix in-scope issues before publishing. Validate with relevant local checks and browser interactions, and report unresolved findings.

When authorized to create a PR, use a separate feature branch and target the requested base. Include only the requested changes and any screenshots needed for review. Avoid overwriting existing remote work. Describe the user-visible changes, old and new flow, relevant validation, screenshots, and limitations. Distinguish an author self-review from an independent approval. Give confidence grounded in the checks performed, and name missing evidence.

Check the Vercel preview and GitHub status when available. Verify the production domain remains on the intended deployment. Attach the PR to the chat if the desktop attachment tool is available. Do not merge or deploy to production without the user's explicit approval. A request for a feature-branch PR authorizes the associated branch commits and pushes only. Avoid recording credentials or secret values in the PR or screenshots.
