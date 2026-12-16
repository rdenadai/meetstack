---
id: first-event-and-roles
title: "First Event and Roles"
description: "Quick guide to your first MeetStack session and understanding the roles involved."
category: getting-started
order: 3
locale: en
slug: first-event-and-roles
keywords: ["first-event-and-roles", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/en/first-event-and-roles.md
visibility: public
---

# First Event and Roles

A short guide to your first MeetStack session and the roles involved.

## Creating Your First Session

1. Complete the initial setup wizard and sign in as administrator at `http://localhost:3000`.
2. Open the workspace and choose a tool: **Live Presentations**, **Live Raffle**, **Live Quiz**, **Word Cloud**, or **Mascot Racer**.
3. Create the activity, start a live session, and copy or display the generated 6-character session code / QR Code.
4. Open the stage on the projector and control it from the presenter remote view or host panel.
5. Share the join link or QR Code with participants; they join from their mobile browser without installing an app.

## Roles in MeetStack

### IAM System Roles

| Role          | Scope     | Typical use                                                               |
| :------------ | :-------- | :------------------------------------------------------------------------ |
| **admin**     | Global    | Platform administration, IAM/RBAC, settings, modules, audit               |
| **organizer** | Workspace | Creates and manages presentations, quizzes, raffles, word clouds, exports |
| **host**      | Session   | Operates live presentations, quizzes, raffles, and mascot races           |
| **moderator** | Session   | Moderates Q&A and word clouds, manages raffle registrations               |
| **viewer**    | Workspace | Read-only access to presentations and result exports                      |

Administrators can create **custom roles** with a subset of permissions from the Permission Registry. Role templates such as `mc`, `presenter`, `volunteer`, `moderator`, and `tech-operator` are available as starting points.

### Session Roles

- **Organizer / Host**: prepares content, starts sessions, and operates controls.
- **Presenter**: uses the **Remote Control** on mobile to navigate slides, toggle Laser/Spotlight/Blackout, open polls, moderate **Live Q&A**, and share **Links & Materials**.
- **Participant (Audience)**: joins via QR Code or shared link (`/session/:code`, `/raffle/:code`, `/interactions/session/:code`, `/racer/join`) to follow slides, react, vote, submit questions, answer quizzes, send words, or enter draws.
- **Stage**: projector view with high-contrast typography and cached slides for offline resilience.

## Event Journey

1. **Preparation**: configure modules, create content, and test the stage/remote views.
2. **Opening**: start the session and share the room code or QR Code.
3. **Conduction**: presenter advances content while participants interact in real time.
4. **Closing**: end submissions or finish the session from the control view.

## QR Code Integration

The QR Code is generated locally for active sessions and points to the configured public/LAN URL. Participants can also enter the short session code or link if local camera access is unavailable.
