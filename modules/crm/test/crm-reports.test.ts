import { describe, expect, it } from "vitest";
import { CrmService } from "../src/application/crm-service.js";
import type { SponsorshipStage } from "../src/domain/crm-models.js";

function addSponsorship(
  crm: CrmService,
  input: {
    stage: SponsorshipStage;
    proposedAmount: number;
    confirmedAmount?: number;
    currency?: string;
    nextAction?: string;
    eventEditionId?: string;
  },
) {
  const sp = crm.createSponsorship({
    organizationId: "org-1",
    eventEditionId: input.eventEditionId ?? "ev-1",
    owner: "CEO",
    type: "financial",
    proposedAmount: input.proposedAmount,
    currency: input.currency,
    nextAction: input.nextAction,
  });
  if (input.stage !== "prospecting") {
    crm.updateSponsorshipStage(sp.id, {
      stage: input.stage,
      actor: "CEO",
      confirmedAmount: input.confirmedAmount,
    });
  }
  return sp;
}

describe("CrmService.getReports", () => {
  it("splits open, confirmed and lost totals per currency", () => {
    const crm = new CrmService();
    addSponsorship(crm, { stage: "prospecting", proposedAmount: 1000 });
    addSponsorship(crm, {
      stage: "negotiation",
      proposedAmount: 2000,
      nextAction: "Ligar",
    });
    addSponsorship(crm, {
      stage: "confirmed",
      proposedAmount: 5000,
      confirmedAmount: 4500,
    });
    addSponsorship(crm, { stage: "closed_lost", proposedAmount: 9000 });
    addSponsorship(crm, {
      stage: "confirmed",
      proposedAmount: 300,
      confirmedAmount: 300,
      currency: "USD",
    });

    const report = crm.getReports();

    expect(report).toMatchObject({
      totalOpportunities: 5,
      openOpportunities: 2,
      confirmedOpportunities: 2,
      lostOpportunities: 1,
      opportunitiesWithoutNextAction: 1,
      byStage: {
        prospecting: 1,
        negotiation: 1,
        confirmed: 2,
        closed_lost: 1,
      },
    });
    expect(report.totalsByCurrency).toEqual({
      BRL: { proposed: 8000, proposedOpen: 3000, confirmed: 4500 },
      USD: { proposed: 300, proposedOpen: 0, confirmed: 300 },
    });
  });

  it("treats a whitespace-only next action as missing", () => {
    const crm = new CrmService();
    addSponsorship(crm, {
      stage: "proposal_sent",
      proposedAmount: 1,
      nextAction: "   ",
    });
    expect(crm.getReports().opportunitiesWithoutNextAction).toBe(1);
  });

  it("scopes sponsorships, deliverables and pending activities to the edition", () => {
    const crm = new CrmService();
    const sp1 = addSponsorship(crm, { stage: "confirmed", proposedAmount: 10 });
    const sp2 = addSponsorship(crm, {
      stage: "confirmed",
      proposedAmount: 20,
      eventEditionId: "ev-2",
    });
    crm.addDeliverable(sp1.id, { description: "Logo", owner: "CEO" });
    const withDone = crm.addDeliverable(sp2.id, {
      description: "Stand",
      owner: "CEO",
    });
    crm.addDeliverable(sp2.id, { description: "Post", owner: "CEO" });
    crm.toggleDeliverable(sp2.id, withDone.deliverables[0]!.id, "completed");

    crm.createActivity({
      type: "task",
      subject: "Pending ev-1",
      owner: "CEO",
      eventEditionId: "ev-1",
    });
    crm.createActivity({
      type: "task",
      subject: "Done ev-1",
      owner: "CEO",
      eventEditionId: "ev-1",
      status: "completed",
    });
    crm.createActivity({
      type: "task",
      subject: "Pending ev-2",
      owner: "CEO",
      eventEditionId: "ev-2",
    });

    const ev1 = crm.getReports("default", "ev-1");
    expect(ev1.totalOpportunities).toBe(1);
    expect(ev1.pendingDeliverables).toBe(1);
    expect(ev1.pendingActivities).toBe(1);

    const ev2 = crm.getReports("default", "ev-2");
    expect(ev2.pendingDeliverables).toBe(1);

    const all = crm.getReports();
    expect(all.totalOpportunities).toBe(2);
    expect(all.pendingActivities).toBe(2);
  });

  it("returns an empty report for a workspace without data", () => {
    const crm = new CrmService();
    addSponsorship(crm, { stage: "confirmed", proposedAmount: 10 });
    expect(crm.getReports("other")).toEqual({
      totalOpportunities: 0,
      openOpportunities: 0,
      confirmedOpportunities: 0,
      lostOpportunities: 0,
      opportunitiesWithoutNextAction: 0,
      byStage: {},
      totalsByCurrency: {},
      pendingDeliverables: 0,
      pendingActivities: 0,
    });
  });
});
