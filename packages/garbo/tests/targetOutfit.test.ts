import { $location } from "libram";
import { expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  targetingMeat: false,
  target: {
    attributes: "FREE Scale: 7 Cap: 600 Floor: 25 Init: -10000 P: dude",
  },
}));

vi.mock("garbo-lib", () => ({ underwater: () => false }));
vi.mock("grimoire-kolmafia", () => ({
  Outfit: {
    from: (spec?: { modifier?: string[] }) => ({
      modifier: [...(spec?.modifier ?? [])],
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
  availableAmount: () => 0,
  booleanModifier: () => false,
  cliExecute: vi.fn(),
  meatDrop: () => 0,
  setLocation: vi.fn(),
}));
vi.mock("libram", () => ({
  $effect: (s: TemplateStringsArray) => s[0],
  $familiar: (s: TemplateStringsArray) => s[0],
  $item: (s: TemplateStringsArray) => s[0],
  $slots: (s: TemplateStringsArray) => s[0].split(", "),
  getFoldGroup: () => [],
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
vi.mock("../src/familiar/lib", () => ({
  equipRedPresentSunglasses: vi.fn(),
  tuneSnapper: vi.fn(),
}));
vi.mock("../src/familiar/meatFamiliar", () => ({
  meatFamiliar: () => "Leprechaun",
  underwaterMeatFamiliar: () => "Leprechaun",
}));
vi.mock("../src/outfit/bjorn", () => ({
  applyBjorn: vi.fn(),
  chooseBjorn: () => ({ familiar: "Leprechaun", value: 0 }),
}));
vi.mock("../src/outfit/dropsgear", () => ({
  bonusGearSets: { meatTarget: [] },
  bonusGear: () => new Map(),
  toyCupidBow: () => new Map(),
}));
vi.mock("../src/acquire", () => ({}));
vi.mock("../src/stash", () => ({}));
vi.mock("../src/turns", () => ({}));
vi.mock("../src/familiar/familiarHelpers", () => ({}));
vi.mock("../src/outfit/valuation", () => ({
  adventureValues: () => ({
    monsters: new Map([[state.target, 1]]),
    meatDropValue: state.targetingMeat ? 10 : 0,
    itemDropValue: 0,
  }),
}));
vi.mock("../src/outfit/lib", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/outfit/lib")>()),
  applyCheeseBonus: vi.fn(),
  useUPCsIfNeeded: vi.fn(),
}));
vi.mock("../src/lib", () => ({ sober: () => true }));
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
  toAdventure: (location: string) => ({ location, target: null }),
}));

import { meatTargetOutfit } from "../src/outfit/target";

test("FREE non-meat copy targets enable tiebreaker instead of keeping broken MP gear", () => {
  state.targetingMeat = false;
  const outfit = meatTargetOutfit($location`The Dire Warren`);
  expect(outfit.modifier).toContain("tie");
  expect(outfit.modifier).not.toContain("-tie");
  expect(outfit.modifier).not.toContain("Cold Resistance 1 min 1 max");
});

test("meat copy targets still maximize Meat Drop with -tie", () => {
  state.targetingMeat = true;
  const outfit = meatTargetOutfit($location`The Dire Warren`);
  expect(outfit.modifier).toContain("10 Meat Drop");
  expect(outfit.modifier).toContain("-tie");
});

test("The Icy Peak adds a minimum Cold Resistance requirement unless already specified", () => {
  state.targetingMeat = false;
  const outfit = meatTargetOutfit($location`The Icy Peak`);
  expect(outfit.modifier).toContain("Cold Resistance 1 min 1 max");

  const withExisting = meatTargetOutfit($location`The Icy Peak`, {
    modifier: ["Cold Resistance 5 min"],
  });
  expect(withExisting.modifier).toContain("Cold Resistance 5 min");
  expect(withExisting.modifier).not.toContain("Cold Resistance 1 min 1 max");
});
