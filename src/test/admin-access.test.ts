import { describe, expect, it } from "vitest";
import { staffAccess } from "@/lib/admin";

describe("acesso da equipe", () => {
  it("não libera administrador inativo", () => {
    const access = staffAccess({ role: "admin", is_active: false, permissions: ["publish"] });
    expect(access.isAdmin).toBe(false);
    expect(access.can("publish")).toBe(false);
  });
  it("libera todas as permissões para administrador ativo", () => {
    const access = staffAccess({ role: "admin", is_active: true, permissions: [] });
    expect(access.isAdmin).toBe(true);
    expect(access.can("publish")).toBe(true);
    expect(access.can("catalog")).toBe(true);
    expect(access.can("marketing")).toBe(true);
  });
  it("operador não se torna administrador e recebe apenas permissões concedidas", () => {
    const access = staffAccess({ role: "operator", is_active: true, permissions: ["catalog"] });
    expect(access.isAdmin).toBe(false);
    expect(access.can("catalog")).toBe(true);
    expect(access.can("publish")).toBe(false);
    expect(access.can("marketing")).toBe(false);
  });
});