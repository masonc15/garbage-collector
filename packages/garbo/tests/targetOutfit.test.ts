import { expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  targetingMeat: false,
  target: {
    attributes: "FREE Scale: 7 Cap: 600 Floor: 25 Init: -10000 P: dude",
  },
}));

vi.mock("grimoire-kolmafia", () => ({
  Outfit: {
    from: () => ({
      modifier: [] as string[],
      avoid: [] as unknown[],
      familiar: undefined as unknown,
      equip: vi.fn(),
      equipFirst: vi.fn(),
      haveEquipped: () => false,
      canEquip: () => false,
      afterDress: vi.fn(),
      beforeDress: vi.fn(),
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
  Monster: class {},
  booleanModifier: () => false,
  cliExecute: vi.fn(),
  meatDrop: () => 0,
  setLocation: vi.fn(),
}));
vi.mock("libram", () => ({
  $effect: (s: TemplateStringsArray) => s[0],
  $familiar: (s: TemplateStringsArray) => s[0],
  $item: (s: TemplateStringsArray) => s[0],
  $items: (s: TemplateStringsArray) => s[0].split(", "),
  $location: Object.assign((s: TemplateStringsArray) => s[0], { none: "none" }),
  $monster: (s: TemplateStringsArray) => s[0],
  Environment: { Underwater: "underwater" },
  Guzzlr: { getLocation: () => "other", turnsLeftOnQuest: () => 0 },
  getActiveEffects: () => [],
  have: () => true,
}));
vi.mock("../src/familiar/freeFightFamiliar", () => ({
  freeFightFamiliar: () => "Grey Goose",
}));
vi.mock("../src/familiar/lib", () => ({ tuneSnapper: vi.fn() }));
vi.mock("../src/familiar/meatFamiliar", () => ({
  meatFamiliar: () => "Leprechaun",
  underwaterMeatFamiliar: () => "Leprechaun",
}));
vi.mock("../src/outfit/bjorn", () => ({
  chooseBjorn: () => ({ familiar: "Leprechaun", value: 0 }),
}));
vi.mock("../src/outfit/dropsgear", () => ({
  bonusGear: () => new Map(),
  toyCupidBow: () => new Map(),
}));
vi.mock("../src/outfit/lib", () => ({
  BonusEquipMode: { FREE: "FREE", MEAT_TARGET: "MEAT_TARGET" },
  applyCheeseBonus: vi.fn(),
  bestBjornalike: () => null,
  cleaverCheck: vi.fn(),
  familiarSlotNeededForBreathing: () => false,
  modeValueOfMeat: () => 10,
  useUPCsIfNeeded: vi.fn(),
  validateGarbageFoldable: vi.fn(),
  waterBreathingEquipment: [],
}));
vi.mock("../src/lib", () => ({
  songboomMeat: () => 0,
  targetingMeat: () => state.targetingMeat,
}));
vi.mock("../src/config", () => ({
  globalOptions: {
    get target() {
      return state.target;
    },
  },
}));
vi.mock("../src/combat", () => ({ shouldRedigitize: () => false }));
vi.mock("../src/resources/sealclub", () => ({ nextWeekReady: () => false }));
vi.mock("../src/garboWanderer", () => ({
  toAdventure: () => ({ location: "The Dire Warren", target: null }),
}));

import { meatTargetOutfit } from "../src/outfit/target";

test("FREE non-meat copy targets enable tiebreaker instead of keeping broken MP gear", () => {
  state.targetingMeat = false;
  const outfit = meatTargetOutfit({}, "The Dire Warren" as never);
  expect(outfit.modifier).toContain("tie");
  expect(outfit.modifier).not.toContain("-tie");
});

test("meat copy targets still maximize Meat Drop with -tie", () => {
  state.targetingMeat = true;
  const outfit = meatTargetOutfit({}, "The Dire Warren" as never);
  expect(outfit.modifier).toContain("10 Meat Drop");
  expect(outfit.modifier).toContain("-tie");
});
