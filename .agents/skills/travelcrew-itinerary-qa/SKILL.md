---
name: travelcrew-itinerary-qa
description: Test TripReady itinerary creation and editing, including dates, trip duration, traveler inputs, generated results, and saved-trip behavior.
---

# TripReady itinerary QA

Inspect the current implementation and target environment before testing. Use the local app by default unless the user requests a preview or live site. Preserve existing trips and use an isolated browser origin or clearly identified disposable test data where possible. Respect the user's request to show the browser or provide a walkthrough.

Check the requested flow end to end with representative destinations, dates, travelers, and budget. Include a trip exceeding seven calendar days when relevant, and compare inclusive requested dates, generated day count, day dates, and departure details. Check input validation, reopening the wizard, navigation, and saved-trip behavior when affected. Exercise both AI and starter-trip paths when relevant and feasible.

Distinguish generated suggestions from confirmed bookings, prices, weather, and actual reservations. Avoid sending sensitive data or incurring external service costs without appropriate authorization. If keys or services are unavailable, verify the error path and state clearly which success path could not be tested. Report exact inputs, observed results, concrete defects, and limitations. Do not assume a previous duration limit remains current without checking.
