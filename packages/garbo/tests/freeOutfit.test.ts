import { Outfit } from "grimoire-kolmafia";
import { $location } from "libram";
import { expect, test, vi } from "vitest";

vi.mock("garbo-lib", () => ({ underwater: () => false }));
vi.mock("kolmafia", () => ({
  Familiar: class {},
  Item: class {},
  fileToBuffer: () => "",
  toSlot: (name: string) => name,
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
  $items: (s: TemplateStringsArray) => s[0].split(", "),
  $location: (s: TemplateStringsArray) => s[0],
  $monster: Object.assign((s: TemplateStringsArray) => s[0], { none: "none" }),
  Guzzlr: { getLocation: () => "other", turnsLeftOnQuest: () => 0 },
  MonodentOfTheSea: { waveZone: () => null },
  SourceTerminal: { have: () => false, duplicateUsesRemaining: () => 0 },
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
  toAdventure: (location: string) => ({ location, wanderTarget: null }),
  wanderer: () => ({ getEquipment: () => [] }),
}));
vi.mock("../src/outfit/bjorn", () => ({
  applyBjorn: vi.fn(),
  chooseBjorn: () => ({ familiar: "Cookbookbat", value: 0 }),
}));
vi.mock("../src/outfit/dropsgear", () => ({
  bonusGear: () => new Map(),
  toyCupidBow: () => new Map(),
}));
vi.mock("../src/potions", () => ({ effectValue: () => 0 }));
vi.mock("../src/outfit/valuation", () => ({
  adventureValues: () => ({
    monsters: new Map(),
    meatDropValue: 0,
    itemDropValue: 0,
  }),
}));
vi.mock("../src/outfit/lib", () => ({
  createOutfit: (_location: unknown, spec: object) => Outfit.from(spec),
  applyDropValues: vi.fn(),
  applyCheeseBonus: vi.fn(),
}));
vi.mock("../src/resources/chestMimic", () => ({
  mimicExperienceNeeded: () => 0,
}));
vi.mock("../src/resources/stillsuit", () => ({ stillsuitBonus: () => 0 }));
vi.mock("../src/config", () => ({ globalOptions: { ascend: false } }));
vi.mock("../src/familiar/lib", () => ({ equipRedPresentSunglasses: vi.fn() }));
vi.mock("../src/familiar/experienceFamiliars", () => ({
  experienceChargingValue: () => 0,
}));
vi.mock("../src/familiar/toyCupidBowValue", () => ({
  shouldAvoidTemporaryCupidBowSwap: () => false,
}));

import { freeFightOutfit } from "../src/outfit/free";

test("free fights require one Cold Resistance at The Icy Peak", () => {
  const outfit = freeFightOutfit($location`The Icy Peak`);
  expect(outfit.maximizeParameters()).toContain(
    "1 Cold Resistance 1 min 1 max",
  );
});

test("a ghost's higher typed Cold Resistance requirement stands alone", () => {
  const ghost = freeFightOutfit($location`The Icy Peak`, {
    modifier: { "Cold Resistance": { min: 5 } },
  });
  expect(ghost.maximizeParameters().filter((m) => /cold res/i.test(m))).toEqual(
    ["1 Cold Resistance 5 min"],
  );
});

test("free fights preserve an explicit raw Cold Resistance constraint", () => {
  const outfit = freeFightOutfit($location`The Icy Peak`, {
    modifier: ["Cold Resistance 5 min"],
  });
  expect(
    outfit.maximizeParameters().filter((m) => /cold res/i.test(m)),
  ).toEqual(["Cold Resistance 5 min"]);
});

test("freeFightOutfit leaves Cold Resistance untouched outside The Icy Peak", () => {
  const outfit = freeFightOutfit($location`Cobb's Knob Treasury`);
  expect(outfit.maximizeParameters().some((m) => /cold res/i.test(m))).toBe(
    false,
  );
});
