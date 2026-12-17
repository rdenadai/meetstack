import { describe, expect, it } from "vitest";
import { CrmService } from "../src/application/crm-service.js";

describe("CrmService.importContactsCsv", () => {
  it("returns an empty result for blank input", () => {
    const crm = new CrmService();
    expect(crm.importContactsCsv(" \n\r\n ", false)).toEqual({
      totalRows: 0,
      newRows: [],
      duplicates: [],
      errors: [],
      createdCount: 0,
    });
  });

  it("detects semicolon separators, CRLF line endings and English headers", () => {
    const crm = new CrmService();
    const csv = [
      "Name;E-mail;Phone;Role;Company",
      "Ana;ana@x.io;111;CTO;Acme",
    ].join("\r\n");

    const result = crm.importContactsCsv(csv, true);

    expect(result.newRows).toEqual([
      {
        row: 2,
        name: "Ana",
        email: "ana@x.io",
        phone: "111",
        roleTitle: "CTO",
        organizationName: "Acme",
      },
    ]);
  });

  it("maps headers regardless of column order", () => {
    const crm = new CrmService();
    const csv = ["empresa,email,nome", "Acme,ana@x.io,Ana"].join("\n");
    expect(crm.importContactsCsv(csv).newRows[0]).toMatchObject({
      name: "Ana",
      email: "ana@x.io",
      organizationName: "Acme",
    });
  });

  it("uses positional columns when there is no header row", () => {
    const crm = new CrmService();
    const result = crm.importContactsCsv("Ana,ana@x.io,111,CTO,Acme");
    expect(result.totalRows).toBe(1);
    expect(result.newRows[0]).toMatchObject({
      row: 1,
      name: "Ana",
      organizationName: "Acme",
    });
  });

  it("strips surrounding quotes from cells", () => {
    const crm = new CrmService();
    const result = crm.importContactsCsv('nome,email\n"Ana","ana@x.io"');
    expect(result.newRows[0]).toMatchObject({ name: "Ana", email: "ana@x.io" });
  });

  it("reports empty names, in-file duplicates and existing contacts with row numbers", () => {
    const crm = new CrmService();
    crm.createContact({ name: "Existing", email: "dup@x.io" });
    const csv = [
      "nome,email",
      ",nobody@x.io",
      "Ana,ana@x.io",
      "ANA,Ana@X.io",
      "Someone Else,DUP@x.io",
      "Bia,",
    ].join("\n");

    const result = crm.importContactsCsv(csv, false);

    expect(result.totalRows).toBe(5);
    expect(result.errors).toEqual([{ row: 2, message: "Nome vazio" }]);
    expect(result.duplicates).toEqual([
      {
        row: 4,
        name: "ANA",
        email: "Ana@X.io",
        reason: "Duplicado no próprio CSV",
      },
      {
        row: 5,
        name: "Someone Else",
        email: "DUP@x.io",
        reason: "Já existe contato (Existing)",
      },
    ]);
    expect(result.newRows.map((r) => r.row)).toEqual([3, 6]);
    expect(result.createdCount).toBe(2);
  });

  it("does not persist anything on a dry run", () => {
    const crm = new CrmService();
    const result = crm.importContactsCsv("nome,empresa\nAna,Acme", true);
    expect(result.newRows).toHaveLength(1);
    expect(result.createdCount).toBe(0);
    expect(crm.listContacts()).toHaveLength(0);
    expect(crm.listOrganizations()).toHaveLength(0);
  });

  it("links to existing organizations by normalized name and creates missing ones once per row", () => {
    const crm = new CrmService();
    const existing = crm.createOrganization({ name: "Prefeitura de Goiânia" });
    const csv = [
      "nome,organizacao",
      "Ana,prefeitura de goiania",
      "Bia,Nova Org",
      "Caio,",
    ].join("\n");

    crm.importContactsCsv(csv, false);

    const contacts = crm.listContacts();
    const orgs = crm.listOrganizations();
    expect(orgs.map((o) => o.name)).toEqual([
      "Prefeitura de Goiânia",
      "Nova Org",
    ]);
    expect(contacts.find((c) => c.name === "Ana")?.organizationId).toBe(
      existing.id,
    );
    expect(contacts.find((c) => c.name === "Bia")?.organizationId).toBe(
      orgs[1]!.id,
    );
    expect(contacts.find((c) => c.name === "Caio")?.organizationId).toBe(
      undefined,
    );
  });

  it("checks duplicates only within the target workspace", () => {
    const crm = new CrmService();
    crm.createContact({ name: "Ana", email: "ana@x.io" }, "ws-a");
    const result = crm.importContactsCsv(
      "nome,email\nAna,ana@x.io",
      false,
      "ws-b",
    );
    expect(result.createdCount).toBe(1);
    expect(crm.listContacts("ws-b")).toHaveLength(1);
  });
});

describe("CrmService.exportContactsCsv", () => {
  it("writes a header and escapes quotes, commas and newlines", () => {
    const crm = new CrmService();
    const org = crm.createOrganization({ name: "Acme, Inc." });
    crm.createContact({
      name: 'Ana "Dev"',
      email: "ana@x.io",
      roleTitle: "CTO\nCEO",
      organizationId: org.id,
    });

    expect(crm.exportContactsCsv()).toBe(
      [
        "nome,email,telefone,cargo,organizacao",
        '"Ana ""Dev""",ana@x.io,,"CTO\nCEO","Acme, Inc."',
      ].join("\n"),
    );
  });

  it("applies the search query and skips archived contacts", () => {
    const crm = new CrmService();
    crm.createContact({ name: "Ana" });
    crm.createContact({ name: "Bia" });
    const archived = crm.createContact({ name: "Ana Archived" });
    crm.archiveContact(archived.id);

    expect(crm.exportContactsCsv("default", "ana").split("\n")).toEqual([
      "nome,email,telefone,cargo,organizacao",
      "Ana,,,,",
    ]);
  });
});
