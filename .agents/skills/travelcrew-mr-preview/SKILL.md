---
name: travelcrew-mr-preview
description: Prepare and verify a Vercel preview for a TripReady feature-branch pull request and share its URL with the user.
---

# TripReady MR preview

When the user requests a merge request or pull request, use this workflow alongside the PR preparation process. The user wants a Vercel preview link with every MR.

Identify the MR's repository, feature branch, and current head SHA. After the authorized branch push, use the connected Vercel tools to locate the matching project's preview deployment for that exact SHA. Wait through queued or building states and check the final status. If automatic deployment has not started, investigate the integration and use an authorized preview deployment method if available. Avoid creating duplicate deployments while an appropriate build is already running.

For a ready preview, share its URL in the MR description and response. Report if authentication is required or access could not be tested. Verify the preview serves the requested change where feasible, and distinguish a ready build from a tested user flow. If the build fails or the preview cannot be created, report the specific blocker and observed status rather than presenting an older deployment as current. If the MR head changes, verify the preview for the new head.

A request to create an MR authorizes its feature-branch commits, pushes, and associated Vercel preview. It does not authorize merging to main or deploying to production. Preserve the user's explicit approval requirement for those actions. Never expose environment variable values or other credentials.
