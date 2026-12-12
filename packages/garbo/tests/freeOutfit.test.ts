import { expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  location: "The Icy Peak",
}));

vi.mock("garbo-lib", () => ({ underwater: () => false }));
vi.mock("grimoire-kolmafia", () => ({
  Outfit: {
    from: (spec?: { modifier?: string[] }) => ({
      modifier: [...(spec?.modifier ?? [])],
      avoid: [] as unknown[],
      familiar: undefined as unknown,
      equip: vi.fn(),
      haveEquipped: () => false,
      canEquip: () => false,
      addBonuses: vi.fn(),
      addBonus: vi.fn(),
      setBonus: vi.fn(),
      setModes: vi.fn(),
      bjornify: vi.fn(),
      enthrone: vi.fn(),
    }),
  },
}));
vi.mock("kolmafia", () => ({
  setLocation: vi.fn(),
}));
vi.mock("libram", () => ({
  $effect: (s: TemplateStringsArray) => s[0],
  $familiar: (s: TemplateStringsArray) => s[0],
  $item: (s: TemplateStringsArray) => s[0],
  $items: (s: TemplateStringsArray) => s[0].split(", "),
  $location: (s: TemplateStringsArray) => s[0],
  $monster: Object.assign((s: TemplateStringsArray) => s[0], { none: "none" }),
  Guzzlr: { getLocation: () => "other", turnsLeftOnQuest: () => 0 },
  MonodentOfTheSea: { waveZone: () => null },
  SourceTerminal: { have: () => false, duplicateUsesRemaining: () => 0 },
  get: () => 0,
  have: () => false,
  undelay: (x: unknown) => (typeof x === "function" ? x() : x),
}));
vi.mock("../src/familiar/freeFightFamiliar", () => ({
  freeFightFamiliar: () => "Cookbookbat",
}));
vi.mock("../src/lib", () => ({
  MEAT_TARGET_MULTIPLIER: () => 1,
  combatOutcomeWeight: () => 1,
}));
vi.mock("../src/garboWanderer", () => ({
  toAdventure: () => ({ location: state.location, wanderTarget: null }),
  wanderer: () => ({ getEquipment: () => [] }),
}));
vi.mock("../src/outfit/bjorn", () => ({
  chooseBjorn: () => ({ familiar: "Cookbookbat", value: 0 }),
}));
vi.mock("../src/outfit/dropsgear", () => ({
  bonusGear: () => new Map(),
  toyCupidBow: () => new Map(),
}));
vi.mock("../src/outfit/lib", () => ({
  BonusEquipMode: { DMT: "DMT", FREE: "FREE" },
  applyCheeseBonus: vi.fn(),
  cleaverCheck: vi.fn(),
  validateGarbageFoldable: vi.fn(),
}));
vi.mock("../src/resources/chestMimic", () => ({
  mimicExperienceNeeded: () => 0,
}));
vi.mock("../src/resources/stillsuit", () => ({ stillsuitBonus: () => 0 }));
vi.mock("../src/config", () => ({ globalOptions: { ascend: false } }));
vi.mock("../src/familiar/lib", () => ({ canOpenRedPresent: () => false }));
vi.mock("../src/familiar/experienceFamiliars", () => ({
  experienceChargingValue: () => 0,
}));
vi.mock("../src/familiar/toyCupidBowValue", () => ({
  shouldAvoidTemporaryCupidBowSwap: () => false,
}));

import { freeFightOutfit } from "../src/outfit/free";

test("freeFightOutfit requires 1 Cold Resistance for The Icy Peak unless already constrained", () => {
  state.location = "The Icy Peak";
  const outfit = freeFightOutfit({}, "The Icy Peak" as never);
  expect(outfit.modifier).toContain("Cold Resistance 1 min 1 max");

  const ghost = freeFightOutfit(
    { modifier: ["Cold Resistance 5 min"] },
    "The Icy Peak" as never,
  );
  expect(ghost.modifier).toContain("Cold Resistance 5 min");
  expect(ghost.modifier).not.toContain("Cold Resistance 1 min 1 max");
});

test("freeFightOutfit leaves Cold Resistance untouched outside The Icy Peak", () => {
  state.location = "Cobb's Knob Treasury";
  const outfit = freeFightOutfit({}, "Cobb's Knob Treasury" as never);
  expect(outfit.modifier).not.toContain("Cold Resistance 1 min 1 max");
});
