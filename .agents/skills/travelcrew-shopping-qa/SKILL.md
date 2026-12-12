---
name: travelcrew-shopping-qa
description: Verify TripReady's per-traveler closet, retailer search, shopping, packing, and capsule wardrobe flows.
---

# TripReady wardrobe and shopping QA

Inspect the current implementation and use the local app by default. Preserve existing trip data. Prefer an isolated browser origin or disposable test trip, and restore any temporary choices made in a user's trip.

Test the requested journey from daily outfit pieces through in-closet and need-to-buy choices, correctly labeled retailer search links, shopping, acquisition, packing, and the capsule. Verify choices remain separate for travelers, persist after reload, update progress consistently, and can be changed or removed. Where relevant, test repeated pieces across days, AI outfit changes, older saved trips without wardrobe state, and mobile layout.

Check that retailer names match their link destinations and describe whether links lead to searches or actual products. Do not imply that prices, stock, orders, affiliate attribution, or purchases are live or confirmed unless verified by an actual integration. Do not place orders or disclose user data without explicit authorization. Report observed behavior, failures, and unverified external retailer behavior.
