# Extending dispatch beyond emergency response

The current product is an **SOS rescue workflow**, not a general booking or ride-hailing platform. Its location, category membership, nearest-qualified-person query, proposal/acceptance, and mission machinery are useful building blocks for other domains, but the contracts and user-facing language still describe emergency response. Do not turn a repair job or a ride into an SOS merely to reuse the existing endpoints.

## Category symbols available now

The responder-category picker supports the original rescue/medical/fire/mountain/water/ambulance/animal symbols plus technical repair, heating-system service, mobile mechanic, specialized machinery, and passenger transport. Categories still have administrator-defined names, descriptions, members, and incident-type associations. The choice is validated by the shared schema and database check constraint; raw icon names are not accepted. Older categories retain the general symbol. The legacy account symbol is kept for existing API/data compatibility, but the dispatch suggestion icon comes from the matching category, not the account. When several categories match an incident, the first by category name and ID supplies the displayed icon.

**This is visual coverage, not a new service workflow.** In particular, choosing the taxi symbol does not add ride requests, fares, payments, or trip tracking. The `transport` symbol still means ambulance/relief transport; `ride` is a distinct passenger-transport symbol.

## What the current model can and cannot express

| Domain | Reusable infrastructure | Additional domain contract before production use |
| --- | --- | --- |
| Equipment/component repair | Qualified groups, geolocation, offers, messaging, evidence photos | Asset identity, problem report, diagnostics, parts, scheduling, work order, completion confirmation |
| Boilers/radiators | Group skills and availability | Equipment/fuel/safety information, appointment window, access instructions, technician credentials, follow-up |
| Roadside mechanic | Location, nearby specialists, routing | Vehicle details, roadside safety, towing vs repair, ETA, parts/fees, service completion |
| Specialized machinery | Categories and incident classification | Asset/site permissions, certification, inspection checklist, downtime/repair history, compliance records |
| Passenger rides | Location, map, route preview, realtime updates | Pickup **and** destination, driver/vehicle eligibility, matching and capacity, price/quote, trip states, cancellation, payment/settlement and receipts, passenger safety and privacy |

Emergency-specific behavior must remain isolated: SOS severity, incident visibility, distress alerts, dispatch authority, and rescuer/requester privacy rules should not silently become defaults for commercial services. In particular, a nearest-ten responder suggestion is not a fare or availability algorithm, and a mission proposal is not a confirmed ride booking.

## Safe expansion sequence

1. Decide which service domain ships first, who can request/fulfil it, and what an accepted job means. Define terminology, permissions, eligibility, cancellation and audit rules per domain.
2. Add a domain-aware **service request** contract alongside SOS, with only truly shared fields in common. Keep emergency request records and routes intact. Model domain-specific details (asset/vehicle, pickup/dropoff, appointment, quote) explicitly rather than packing them into a description string.
3. Separate shared dispatch primitives (matching, assignment, location, notifications) from emergency-only policy. Define a state machine and integration tests for each new request type.
4. Design payments, regulated safety, insurance/credentials, and retention/privacy rules before offering paid rides or repair services. Do not assume existing user roles or stored GPS permissions transfer to a new domain.
5. Update admin and user UI, Persian terminology, map cues, help, and notifications for the selected domain. Test web/mobile flows and database migrations with existing SOS data preserved.

This sequence deliberately does **not** claim that the icon update implements these workflows. A product decision on scope and priority is needed before building them.
