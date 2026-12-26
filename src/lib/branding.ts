import type { StoreColors } from "./types";

export const FIORENZZA_COLORS: StoreColors = {
  ivory: "#FFF3EB",
  beige: "#E9B49C",
  gold: "#E8CD76",
  black: "#422A24",
  white: "#FFFDFC",
};

const LEGACY_COLORS: StoreColors = {
  ivory: "#FAF7F2", beige: "#D8C8B5", gold: "#B89A5E", black: "#221F20", white: "#FFFFFF",
};

/** Atualiza a paleta inicial, mas preserva uma aparência personalizada pelo proprietário. */
export function brandColors(colors: StoreColors): StoreColors {
  const keys = Object.keys(LEGACY_COLORS) as (keyof StoreColors)[];
  return keys.every((key) => colors?.[key]?.toUpperCase() === LEGACY_COLORS[key])
    ? { ...FIORENZZA_COLORS }
    : { ...FIORENZZA_COLORS, ...colors };
}