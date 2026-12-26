import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("permissões das configurações", () => {
  it("concede leitura à equipe autenticada junto da edição protegida pelo RLS", () => {
    const schema = readFileSync("docs/database/schema.sql", "utf8");
    expect(schema).toMatch(/grant select, update on public\.store_settings to authenticated;/i);
  });
});