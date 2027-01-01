import { Outfit } from "grimoire-kolmafia";
import { $location } from "libram";
import { expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  targetingMeat: false,
  target: {
    attributes: "FREE Scale: 7 Cap: 600 Floor: 25 Init: -10000 P: dude",
  },
}));

vi.mock("garbo-lib", () => ({ underwater: () => false }));
vi.mock("kolmafia", () => ({
  Familiar: class {},
  Item: class {},
  fileToBuffer: () => "",
  toSlot: (name: string) => name,
  availableAmount: () => 0,
  booleanModifier: () => false,
  cliExecute: vi.fn(),
  meatDrop: () => 0,
  setLocation: vi.fn(),
}));
vi.mock("libram", () => ({
  Requirement: class {},
  booleanModifiers: [],
  get: (key: string) => (key === "logPreferenceChangeFilter" ? "" : 0),
  $slot: (s: TemplateStringsArray) => s[0],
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

import { applyDropValues } from "../src/outfit/lib";
import { meatTargetOutfit } from "../src/outfit/target";

test("FREE non-meat copy targets enable tiebreaker instead of keeping broken MP gear", () => {
  state.targetingMeat = false;
  const outfit = meatTargetOutfit($location`The Dire Warren`);
  expect(outfit.modifier).toContain("tie");
  expect(outfit.modifier).not.toContain("-tie");
  expect(outfit.maximizeParameters().some((m) => /cold res/i.test(m))).toBe(
    false,
  );
});

test("meat copy targets still maximize Meat Drop with -tie", () => {
  state.targetingMeat = true;
  const outfit = meatTargetOutfit($location`The Dire Warren`);
  expect(outfit.maximizeParameters()).toContain("10 Meat Drop");
  expect(outfit.modifier).toContain("-tie");
});

test("a copy target at The Icy Peak needs one Cold Resistance", () => {
  state.targetingMeat = false;
  const outfit = meatTargetOutfit($location`The Icy Peak`);
  expect(outfit.maximizeParameters()).toContain(
    "1 Cold Resistance 1 min 1 max",
  );
});

test("a copy target preserves typed Cold Resistance and explicit drop weights", () => {
  state.targetingMeat = true;
  const outfit = meatTargetOutfit($location`The Icy Peak`, {
    modifier: {
      "Cold Resistance": { min: 5 },
      "Meat Drop": 0,
      "Item Drop": { weight: 12, max: 100 },
    },
  });
  expect(
    outfit
      .maximizeParameters()
      .filter((m) => /cold res|meat drop|item drop/i.test(m)),
  ).toEqual(["1 Cold Resistance 5 min", "0 Meat Drop", "12 Item Drop 100 max"]);
});

test("raw copy target requirements do not compete with default objectives", () => {
  state.targetingMeat = true;
  const outfit = meatTargetOutfit($location`The Icy Peak`, {
    modifier: ["Cold Resistance 5 min", "20 Meat Drop", "100 Item Drop"],
  });
  expect(
    outfit
      .maximizeParameters()
      .filter((m) => /cold res|meat drop|item drop/i.test(m)),
  ).toEqual(["Cold Resistance 5 min", "20 Meat Drop", "100 Item Drop"]);
});

test("drop objectives scale with win chance and keep the item cap", () => {
  const outfit = new Outfit();
  applyDropValues(
    outfit,
    { monsters: new Map(), meatDropValue: 8, itemDropValue: 6 },
    { winWeight: 0.5, maximumItemDrop: 150 },
  );
  expect(outfit.maximizeParameters()).toEqual(
    expect.arrayContaining(["4 Meat Drop", "3 Item Drop 150 max", "-tie"]),
  );
});
