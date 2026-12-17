import { describe, expect, it } from "vitest";
import { CrmError, CrmService } from "../src/application/crm-service.js";
import { normalizeSearchText } from "../src/domain/crm-models.js";

function expectCrmError(fn: () => unknown, statusCode: number) {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(CrmError);
    expect((err as CrmError).statusCode).toBe(statusCode);
    return;
  }
  throw new Error("Expected CrmError to be thrown");
}

describe("normalizeSearchText", () => {
  it("strips diacritics, lowercases and trims", () => {
    expect(normalizeSearchText("  João ÁVILA Çé ")).toBe("joao avila ce");
  });
});

describe("CrmService validation", () => {
  it("rejects blank names with a 400 CrmError", () => {
    const crm = new CrmService();
    expectCrmError(
      () => crm.createEvent({ eventName: " ", edition: "2026" }),
      400,
    );
    expectCrmError(
      () => crm.createEvent({ eventName: "DevConf", edition: "" }),
      400,
    );
    expectCrmError(() => crm.createOrganization({ name: "   " }), 400);
    expectCrmError(() => crm.createContact({ name: "\t" }), 400);
  });

  it("trims input and composes the event label", () => {
    const crm = new CrmService();
    const ev = crm.createEvent({ eventName: " DevConf ", edition: " 2026 " });
    expect(ev.label).toBe("DevConf 2026");
    const org = crm.createOrganization({
      name: " Acme ",
      website: " https://acme.dev ",
    });
    expect(org).toMatchObject({ name: "Acme", website: "https://acme.dev" });
  });

  it("returns 404 for unknown records and records from other workspaces", () => {
    const crm = new CrmService();
    const org = crm.createOrganization({ name: "Acme" }, "ws-a");
    const contact = crm.createContact({ name: "Ana" }, "ws-a");
    expectCrmError(
      () => crm.updateOrganization(org.id, { name: "X" }, "ws-b"),
      404,
    );
    expectCrmError(
      () => crm.updateContact(contact.id, { name: "X" }, "ws-b"),
      404,
    );
    expectCrmError(() => crm.archiveContact("missing"), 404);
    expectCrmError(() => crm.deleteEvent("missing"), 404);
    expectCrmError(
      () =>
        crm.updateSponsorshipStage("missing", {
          stage: "confirmed",
          actor: "x",
        }),
      404,
    );
    expectCrmError(() => crm.updateActivity("missing", {}), 404);
  });
});

describe("CrmService event editions", () => {
  it("blocks deleting an edition that has sponsorships or relationships", () => {
    const crm = new CrmService();
    const withSponsor = crm.createEvent({ eventName: "A", edition: "1" });
    const withRelationship = crm.createEvent({ eventName: "B", edition: "1" });
    const empty = crm.createEvent({ eventName: "C", edition: "1" });
    const org = crm.createOrganization({ name: "Acme" });
    const contact = crm.createContact({ name: "Ana" });
    crm.createSponsorship({
      organizationId: org.id,
      eventEditionId: withSponsor.id,
      owner: "CEO",
      type: "financial",
      proposedAmount: 100,
    });
    crm.createRelationship({
      contactId: contact.id,
      eventEditionId: withRelationship.id,
      role: "speaker",
      stage: "Convidada",
      owner: "Equipe",
    });

    expectCrmError(() => crm.deleteEvent(withSponsor.id), 409);
    expectCrmError(() => crm.deleteEvent(withRelationship.id), 409);
    crm.deleteEvent(empty.id);
    expect(crm.listEvents().map((e) => e.id)).toEqual([
      withSponsor.id,
      withRelationship.id,
    ]);
  });
});

describe("CrmService organizations", () => {
  it.each(["confirmed", "closed_lost"] as const)(
    "allows archiving when every sponsorship is %s",
    (stage) => {
      const crm = new CrmService();
      const org = crm.createOrganization({ name: "Acme" });
      const sp = crm.createSponsorship({
        organizationId: org.id,
        eventEditionId: "ev-1",
        owner: "CEO",
        type: "financial",
        proposedAmount: 100,
      });
      crm.updateSponsorshipStage(sp.id, { stage, actor: "CEO" });

      expect(crm.archiveOrganization(org.id).archived).toBe(true);
      expect(crm.listOrganizations()).toHaveLength(0);
      expectCrmError(() => crm.updateOrganization(org.id, { name: "X" }), 404);
    },
  );

  it.each([
    "prospecting",
    "contact_initiated",
    "proposal_sent",
    "negotiation",
  ] as const)("blocks archiving with an open sponsorship in %s", (stage) => {
    const crm = new CrmService();
    const org = crm.createOrganization({ name: "Acme" });
    const sp = crm.createSponsorship({
      organizationId: org.id,
      eventEditionId: "ev-1",
      owner: "CEO",
      type: "in_kind",
      proposedAmount: 0,
    });
    crm.updateSponsorshipStage(sp.id, { stage, actor: "CEO" });
    expectCrmError(() => crm.archiveOrganization(org.id), 409);
  });

  it("rejects renaming an organization to a blank name", () => {
    const crm = new CrmService();
    const org = crm.createOrganization({ name: "Acme" });
    expectCrmError(() => crm.updateOrganization(org.id, { name: "  " }), 400);
    expect(crm.updateOrganization(org.id, { notes: " vip " }).notes).toBe(
      "vip",
    );
  });
});

describe("CrmService contacts", () => {
  function seed() {
    const crm = new CrmService();
    const org = crm.createOrganization({ name: "Prefeitura de Goiânia" });
    const ana = crm.createContact({
      name: "Ana Conceição",
      email: "Ana@Example.com",
      phone: "(62) 99999-1111",
      organizationId: org.id,
    });
    const bruno = crm.createContact({ name: "Bruno Lima" });
    return { crm, org, ana, bruno };
  }

  it("searches by name, email, phone and organization ignoring accents and case", () => {
    const { crm, ana } = seed();
    for (const query of ["conceicao", "ANA@example", "99999", "goiania"]) {
      expect(crm.listContacts("default", query).map((c) => c.id)).toEqual([
        ana.id,
      ]);
    }
    expect(crm.listContacts("default", "   ")).toHaveLength(2);
  });

  it("hides archived contacts from listing and duplicate detection", () => {
    const { crm, ana } = seed();
    crm.archiveContact(ana.id);
    expect(crm.listContacts().map((c) => c.name)).toEqual(["Bruno Lima"]);
    expect(crm.findDuplicateContacts({ name: "Ana Conceição" })).toHaveLength(
      0,
    );
    expectCrmError(() => crm.updateContact(ana.id, { phone: "1" }), 404);
  });

  it("detects duplicates by normalized name or case-insensitive email", () => {
    const { crm, ana, bruno } = seed();
    expect(crm.findDuplicateContacts({ name: "ana conceicao" })).toEqual([ana]);
    expect(
      crm.findDuplicateContacts({ name: "Outra", email: "ana@example.com" }),
    ).toEqual([ana]);
    expect(crm.findDuplicateContacts({ name: " BRUNO lima " })).toEqual([
      bruno,
    ]);
    expect(crm.findDuplicateContacts({ name: "Carla" })).toHaveLength(0);
  });

  it("clears the organization link when updated with an empty id", () => {
    const { crm, ana } = seed();
    expect(
      crm.updateContact(ana.id, { organizationId: "" }).organizationId,
    ).toBeUndefined();
    expectCrmError(() => crm.updateContact(ana.id, { name: " " }), 400);
  });
});

describe("CrmService relationships", () => {
  it("falls back to default stage and owner and filters by role and edition", () => {
    const crm = new CrmService();
    const rel = crm.createRelationship({
      contactId: "c1",
      eventEditionId: "ev-1",
      role: "speaker",
      stage: "  ",
      owner: "",
    });
    crm.createRelationship({
      contactId: "c1",
      eventEditionId: "ev-2",
      role: "sponsor",
      stage: "Proposta",
      owner: "CEO",
    });

    expect(rel.stage).toBe("Inicial");
    expect(rel.owner).toBe("Organização");
    expect(crm.listRelationships("default", { role: "speaker" })).toEqual([
      rel,
    ]);
    expect(
      crm.listRelationships("default", { eventEditionId: "ev-2" }),
    ).toHaveLength(1);
    expect(crm.listRelationships("other")).toHaveLength(0);
  });
});

describe("CrmService sponsorships and deliverables", () => {
  function seed() {
    const crm = new CrmService();
    const org = crm.createOrganization({ name: "Acme" });
    const sp = crm.createSponsorship({
      organizationId: org.id,
      eventEditionId: "ev-1",
      owner: "  ",
      type: "financial",
      proposedAmount: 1000,
    });
    return { crm, org, sp };
  }

  it("applies defaults and seeds the history on creation", () => {
    const { sp } = seed();
    expect(sp).toMatchObject({
      owner: "Equipe",
      currency: "BRL",
      confirmedAmount: 0,
      stage: "prospecting",
      deliverables: [],
    });
    expect(sp.history).toHaveLength(1);
    expect(sp.history[0]?.actor).toBe("Equipe");
  });

  it("records every stage change in the history", () => {
    const { crm, sp } = seed();
    crm.updateSponsorshipStage(sp.id, { stage: "negotiation", actor: "Ana" });
    const lost = crm.updateSponsorshipStage(sp.id, {
      stage: "closed_lost",
      actor: "",
      lostReason: "  sem verba  ",
    });

    expect(lost.lostReason).toBe("sem verba");
    expect(lost.history.slice(1)).toEqual([
      expect.objectContaining({
        actor: "Ana",
        message: "Etapa alterada para negotiation",
      }),
      expect.objectContaining({
        actor: "Equipe",
        message: "Etapa alterada para closed_lost",
      }),
    ]);
  });

  it("defaults deliverable owner to the sponsorship owner and tracks completion", () => {
    const { crm, sp } = seed();
    const updated = crm.addDeliverable(sp.id, {
      description: " Logo ",
      owner: "",
    });
    const deliverable = updated.deliverables[0]!;
    expect(deliverable).toMatchObject({
      description: "Logo",
      owner: "Equipe",
      status: "pending",
    });

    crm.toggleDeliverable(sp.id, deliverable.id, "in_progress");
    expect(crm.listPendingDeliverables()).toHaveLength(1);
    crm.toggleDeliverable(sp.id, deliverable.id, "completed");
    expect(crm.listPendingDeliverables()).toHaveLength(0);
    expectCrmError(
      () => crm.toggleDeliverable(sp.id, "missing", "completed"),
      404,
    );
  });

  it("excludes lost sponsorships and other editions from pending deliverables", () => {
    const { crm, org, sp } = seed();
    crm.addDeliverable(sp.id, { description: "Banner", owner: "CEO" });
    const other = crm.createSponsorship({
      organizationId: org.id,
      eventEditionId: "ev-2",
      owner: "CEO",
      type: "mixed",
      proposedAmount: 10,
    });
    crm.addDeliverable(other.id, { description: "Stand", owner: "CEO" });

    expect(
      crm
        .listPendingDeliverables("default", "ev-2")
        .map((d) => d.deliverable.description),
    ).toEqual(["Stand"]);
    crm.updateSponsorshipStage(other.id, {
      stage: "closed_lost",
      actor: "CEO",
    });
    expect(
      crm.listPendingDeliverables().map((d) => d.deliverable.description),
    ).toEqual(["Banner"]);
  });
});

describe("CrmService activities", () => {
  it("defaults tasks to pending and other activity types to logged", () => {
    const crm = new CrmService();
    expect(
      crm.createActivity({ type: "task", subject: "Ligar", owner: "A" }).status,
    ).toBe("pending");
    expect(
      crm.createActivity({ type: "call", subject: "Ligação", owner: "A" })
        .status,
    ).toBe("logged");
    expect(
      crm.createActivity({ type: "note", subject: "Nota", owner: " " }).owner,
    ).toBe("Equipe");
  });

  it("creates a follow-up task inheriting the links of the completed activity", () => {
    const crm = new CrmService();
    const act = crm.createActivity({
      type: "meeting",
      subject: "Reunião",
      owner: "Ana",
      eventEditionId: "ev-1",
      contactId: "c1",
      organizationId: "o1",
      sponsorshipId: "sp1",
    });

    const { completed, followUp } = crm.completeActivityWithFollowUp(act.id, {
      outcome: "  Fechado  ",
      nextSubject: "Enviar contrato",
      nextDueDate: "2026-12-01",
      owner: "",
    });

    expect(completed).toMatchObject({
      status: "completed",
      outcome: "Fechado",
    });
    expect(followUp).toMatchObject({
      type: "task",
      status: "pending",
      subject: "Enviar contrato",
      owner: "Ana",
      dueDate: "2026-12-01",
      eventEditionId: "ev-1",
      contactId: "c1",
      organizationId: "o1",
      sponsorshipId: "sp1",
    });
  });

  it("skips the follow-up when no next subject is given", () => {
    const crm = new CrmService();
    const act = crm.createActivity({ type: "task", subject: "X", owner: "A" });
    const res = crm.completeActivityWithFollowUp(act.id, {
      outcome: "ok",
      nextSubject: "   ",
      owner: "A",
    });
    expect(res.followUp).toBeUndefined();
    expect(crm.listActivities()).toHaveLength(1);
  });

  it("validates updates, keeps owner on blank input and clears the due date", () => {
    const crm = new CrmService();
    const act = crm.createActivity({
      type: "task",
      subject: "X",
      owner: "Ana",
      dueDate: "2026-11-30",
    });
    expectCrmError(() => crm.updateActivity(act.id, { subject: "  " }), 400);
    const updated = crm.updateActivity(act.id, {
      owner: "  ",
      dueDate: "",
      status: "canceled",
    });
    expect(updated).toMatchObject({
      owner: "Ana",
      dueDate: undefined,
      status: "canceled",
    });
  });

  it("filters activities by owner, edition and status", () => {
    const crm = new CrmService();
    crm.createActivity({
      type: "task",
      subject: "1",
      owner: "Ana",
      eventEditionId: "ev-1",
    });
    crm.createActivity({
      type: "call",
      subject: "2",
      owner: "Ana",
      eventEditionId: "ev-2",
    });
    crm.createActivity({
      type: "task",
      subject: "3",
      owner: "Bia",
      eventEditionId: "ev-1",
    });

    expect(
      crm.listActivities("default", { owner: "Ana" }).map((a) => a.subject),
    ).toEqual(["1", "2"]);
    expect(
      crm
        .listActivities("default", {
          eventEditionId: "ev-1",
          status: "pending",
        })
        .map((a) => a.subject),
    ).toEqual(["1", "3"]);
    expect(crm.listActivities("other")).toHaveLength(0);
  });
});
