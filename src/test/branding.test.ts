import { describe, expect, it } from "vitest";
import { brandColors, FIORENZZA_COLORS } from "../lib/branding";

describe("Identidade Fiorenzza", () => {
  it("usa a identidade enviada em lugar da paleta inicial", () => {
    expect(brandColors({ ivory: "#FAF7F2", beige: "#D8C8B5", gold: "#B89A5E", black: "#221F20", white: "#FFFFFF" })).toEqual(FIORENZZA_COLORS);
  });
  it("mantém cores personalizadas pelo proprietário", () => {
    const custom = { ...FIORENZZA_COLORS, ivory: "#FFF9F5" };
    expect(brandColors(custom)).toEqual(custom);
  });
});