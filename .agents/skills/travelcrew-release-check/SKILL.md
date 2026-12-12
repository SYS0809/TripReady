---
name: travelcrew-release-check
description: Check an explicitly approved TripReady merge and follow its GitHub-to-Vercel production deployment through live verification.
---

# TripReady release check

Use when the user asks to verify a release or explicitly approves a merge. Inspect the current PR target, head SHA, review status, unresolved threads, mergeability, and relevant checks. Clearly report failures or missing evidence. Respect branch protection and do not claim that an author self-review is an independent approval.

The user's explicit approval is required before merging or changing production. Approval to create a PR or preview does not authorize a merge. If the PR is already merged, verify its actual merge commit instead of repeating the action. When merging is authorized, use the provider's expected-head protection and inspect the result.

Monitor the Vercel deployment for the exact merge commit through success or failure, and verify that the production domain is assigned to that deployment. Check the requested user-facing behavior on the live site without creating or deleting real user data unnecessarily. Report the PR, commit, deployment status, live URL, checks performed, and any unverified behavior. A successful build alone does not establish that the live flow works.
