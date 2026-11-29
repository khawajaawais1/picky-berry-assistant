# ADR 0009 – No iOS push for the demo

* **Status:** proposed · **Date:** 2026-11-29 · **Deciders:** Remon (team to confirm) · **Feature(s):** 6.7

## Context
Reasoning alerts are deployed on Render and send through Firebase Cloud Messaging. Android
credentials are uploaded and the tap opens the zone. iOS needs an Apple developer account, an
APNs key and a signed build, none of which the team has for the pilot.

## Decision
Push alerts are delivered on Android only for the 17 Dec demo. iOS users read alerts in the
in-app inbox (`GET /api/v1/alerts`).

## Consequences
The alert content and rules are the same on both platforms, so no backend change is needed
later. iOS push needs the APNs key, an EAS iOS build and a device test.
