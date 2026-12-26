import { defaultLook, type Appearance } from "@table-tennis/game";

export const hairColors = {
  Midnight: "#192338",
  Chestnut: "#54312a",
  Copper: "#a74323",
  Honey: "#d8a456",
  Silver: "#bdc7dc",
  Plum: "#673761",
};

// Linear RGB multipliers preserve the fitted skin texture, shadows and freckles.
type Tone = [string, number, number, number];
export const tones: Record<Appearance["skin"], Tone> = {
  Umber: ["#7b4836", 0.48, 0.38, 0.38],
  Bronze: ["#ae7252", 1, 1, 1],
  Sand: ["#d69967", 1.65, 1.73, 1.48],
  Peach: ["#edb08b", 2.06, 2.07, 2.27],
  Porcelain: ["#ffd3b7", 2.37, 2.92, 3.28],
};

export const irises = {
  Brown: "#804527",
  Hazel: "#ba8130",
  Green: "#3d9d79",
  Blue: "#488ed3",
  Slate: "#9daec6",
};

export const kits = {
  Lagoon: { Midnight: "#122e4e", Team: "#00ada7", Sea: "#006a7b", Coral: "#ff6036" },
  Flame: { Midnight: "#341d39", Team: "#dc422c", Sea: "#a72d32", Coral: "#ffb349" },
  Ocean: { Midnight: "#111e4c", Team: "#246ed9", Sea: "#19479e", Coral: "#73e2ff" },
  Orchid: { Midnight: "#2b1c48", Team: "#8b53cd", Sea: "#5c309b", Coral: "#ff90bc" },
  Pine: { Midnight: "#0f3338", Team: "#219361", Sea: "#116a59", Coral: "#d8f265" },
  Ice: { Midnight: "#d2e3fa", Team: "#4b678d", Sea: "#2a426b", Coral: "#2560be" },
};

export const paddles = {
  Classic: { rubber: 0xf22939, mark: 0xb41a2e, grip: 0x182940, inlay: 0x21c8b3 },
  Cobalt: { rubber: 0x2679e4, mark: 0x94ddff, grip: 0x10274e, inlay: 0x58caff },
  Jade: { rubber: 0x079980, mark: 0x89ffce, grip: 0x173a3e, inlay: 0xffd572 },
  Violet: { rubber: 0x9655e7, mark: 0xffc4ee, grip: 0x30174c, inlay: 0xff87c0 },
};

const berry: Appearance = {
  body: "Female",
  hair: "Buns",
  shade: "Plum",
  skin: "Sand",
  eyes: "Green",
  kit: "Orchid",
  paddle: "Violet",
};
export const doublesLooks: Record<"mate" | "left" | "right", Appearance> = {
  mate: { ...berry, kit: "Ocean", paddle: "Cobalt" },
  left: { ...defaultLook, kit: "Flame", eyes: "Hazel" },
  right: { ...berry, kit: "Flame", hair: "Bob", shade: "Copper", skin: "Peach", paddle: "Classic" },
};

export function rivalLook(player?: Appearance): Appearance {
  if (!player)
    return defaultLook;
  const rival = player.body === "Male" ? berry : defaultLook;
  const kit = player.kit === rival.kit ? "Flame" : rival.kit;
  return { ...rival, kit, paddle: player.paddle === rival.paddle ? "Cobalt" : rival.paddle };
}
