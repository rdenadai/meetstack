---
id: crm-guide
title: "Event CRM — From Prospecting to Deliverable Fulfillment"
description: "Centralize contacts, organizations, sponsorships, and deliverables per edition (Beta — disabled by default in v0.2.0)."
category: event-management
order: 1
locale: en
slug: crm-guide
keywords: ["crm-guide", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: beta
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/en/crm-guide.md
visibility: public
---

# Event CRM — From Prospecting to Deliverable Fulfillment

> [!NOTE]
> Beta — disabled by default in v0.2.0; enable via Module Manager / Feature Flags.

MeetStack's **Event CRM** centralizes contacts, organizations, per-edition relationships, sponsorship pipelines, and team follow-up agendas.

## Recommended per-edition workflow

1. **Select the event edition at the top** (or keep _All editions_ for a consolidated view).
2. **Create or import contacts and organizations**:
   - Use **Contacts → Import CSV** to preview new rows and avoid duplicates by name or email.
   - Open any contact or organization drawer to edit details, review the timeline, or trigger next steps.
3. **Link roles in Relationships**:
   - The same contact can act simultaneously as a speaker, sponsor, or partner in an event edition.
4. **Drive sponsorships to confirmation**:
   - Record the proposed amount in the negotiation currency and move deals across **List** or **Board** views.
   - Once confirmed, track **Pending deliverables** with owner and due date.
   - When closing as lost, record the reason so historical totals remain accurate without inflating open or confirmed revenue.
5. **Manage follow-ups in Activities**:
   - Distinguish **Schedule activity** (creates a pending task) from **Log completed interaction** (records history).
   - Filter by _My activities_, _Overdue_, _Today_, and _Upcoming_, and complete tasks with the next follow-up already scheduled.

## Relationships with other modules

Domain modules remain isolated from each other. CRM records links explicitly per event edition through relationships (`speaker`, `sponsor`, `partner`, and other roles), activities, sponsorships, and deliverables. Contacts can be created manually or imported from CSV; there is no automatic data capture from live modules.

## Available Reports

The CRM reports endpoint (`GET /api/crm/reports`) summarizes:

- Sponsorship pipeline by stage and currency (proposed, open, confirmed, lost)
- Opportunities without a next action
- Pending deliverables and pending activities per edition

## Enabling the CRM

The Event CRM is Beta and disabled by default. Enable it through the administration UI:

**Admin Center → Module Manager / Feature Flags → enable `crm`**

After enabling, the CRM appears for users with the `crm.manage` permission.
