// Display names can change. Keep the order append-only for saved v1 profiles.
export const styles = {
  body: ["Male", "Female"],
  hair: ["Parted", "Crop", "Bob", "Buns"],
  shade: ["Midnight", "Chestnut", "Copper", "Honey", "Silver", "Plum"],
  skin: ["Umber", "Bronze", "Sand", "Peach", "Porcelain"],
  eyes: ["Brown", "Hazel", "Green", "Blue", "Slate"],
  kit: ["Lagoon", "Flame", "Ocean", "Orchid", "Pine", "Ice"],
  paddle: ["Classic", "Cobalt", "Jade", "Violet"],
} as const;

export type Appearance = { [K in keyof typeof styles]: typeof styles[K][number]; };

export const defaultLook: Readonly<Appearance> = {
  body: "Male",
  hair: "Parted",
  shade: "Midnight",
  skin: "Bronze",
  eyes: "Brown",
  kit: "Lagoon",
  paddle: "Classic",
};

const fields = Object.keys(styles) as (keyof Appearance)[];

// Fits the original profile column and travels only on the social channel.
// No appearance data enters a game tick, snapshot or state comparison.
export function encodeLook(look: Appearance): string {
  return (
    "v1-" +
    fields
      .map((key) => {
        const choices: readonly string[] = styles[key];
        return choices.indexOf(look[key]);
      })
      .join("")
  );
}

export function decodeLook(code: unknown): Appearance | undefined {
  if (typeof code !== "string" || !/^v1-[0-9]{7}$/.test(code))
    return;
  const look = { ...defaultLook };
  for (const [index, field] of fields.entries()) {
    const value = styles[field][Number(code.charAt(index + 3))];
    if (!value)
      return;
    Object.assign(look, { [field]: value });
  }
  return look;
}
