import { beforeEach, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  muscle: 510,
  mysticality: 460,
  moxie: 450,
  ml: 59,
  playerClass: "Pastamancer",
  target: {
    id: 1942,
    name: "Witchess Bishop",
    attributes: "FREE Scale: 7 Cap: 600 Floor: 25 Init: -10000 P: dude",
    elementalResistance: 0,
    physicalResistance: 0,
    defenseElement: "none",
    toString: (): string => "monsterid 1942",
  },
  skills: new Set<string>([
    "Entangling Noodles",
    "Curse of Weaksauce",
    "Saucegeyser",
    "Lunging Thrust-Smack",
  ]),
}));

vi.mock("kolmafia", async (original) => {
  const orig = await original<typeof import("kolmafia")>();
  return {
    ...orig,
    Monster: Object.assign(orig.Monster, { all: () => [] }),
    currentHitStat: () => "Muscle",
    equippedAmount: () => 0,
    equippedItem: () => "June cleaver",
    getMonsters: () => [],
    haveEquipped: () => false,
    haveSkill: (skill: { name?: string }) => state.skills.has(skill.name ?? ""),
    hippyStoneBroken: () => false,
    isDarkMode: () => false,
    itemType: () => "axe",
    myBuffedstat: (stat: string) =>
      stat === "Muscle"
        ? state.muscle
        : stat === "Mysticality"
          ? state.mysticality
          : state.moxie,
    myClass: () => state.playerClass,
    myFamiliar: () => "Grey Goose",
    numericModifier: (mod: string) => (mod === "Monster Level" ? state.ml : 0),
    toInt: () => 567,
  };
});

vi.mock("libram/dist/lib.js", () => ({ getTodaysHolidayWanderers: () => [] }));
vi.mock("libram/dist/property.js", () => ({ get: () => 0, set: () => {} }));
vi.mock("libram", async () => {
  const { StrictMacro } = await import("libram/dist/combat.js");
  const { Item, Skill } = await import("kolmafia");
  const makeSkill = (name: string) =>
    Object.assign(new Skill(), {
      id: name === "Lunging Thrust-Smack" ? 1005 : name.length,
      name,
      combat: true,
      toString: () => name,
    });
  const makeItem = (name: string) =>
    Object.assign(new Item(), {
      id: name.length,
      name,
      combat: true,
      toString: () => name,
    });
  return {
    PropertiesManager: class {},
    StrictMacro,
    CinchoDeMayo: { currentCinch: () => 0 },
    Counter: { get: () => 999 },
    SourceTerminal: {
      canDigitize: () => false,
      getDigitizeMonster: () => null,
      getSkills: () => [],
    },
    $class: (s: TemplateStringsArray) => s[0],
    $effect: (s: TemplateStringsArray) => s[0],
    $element: (s: TemplateStringsArray) => s[0],
    $familiar: (s: TemplateStringsArray) => s[0],
    $item: (s: TemplateStringsArray) => makeItem(s[0]),
    $items: (s: TemplateStringsArray) => s[0].split(", ").map(makeItem),
    $location: (s: TemplateStringsArray) => s[0],
    $locations: (s: TemplateStringsArray) => s[0].split(", "),
    $monster: (s: TemplateStringsArray) => s[0],
    $monsters: (s: TemplateStringsArray) => s[0].split(", "),
    $skill: (s: TemplateStringsArray) => makeSkill(s[0]),
    $slot: (s: TemplateStringsArray) => s[0],
    $stat: (s: TemplateStringsArray) => s[0],
    get: () => 0,
    have: (thing: { name?: string }) => state.skills.has(thing?.name ?? ""),
  };
});

vi.mock("../src/config", () => ({
  globalOptions: {
    get target() {
      return state.target;
    },
  },
  isQuickCombat: () => false,
}));
vi.mock("../src/acquire", () => ({}));
vi.mock("../src/familiar/lib", () => ({
  canOpenRedPresent: () => false,
  timeToMeatify: () => false,
}));
vi.mock("../src/familiar/meatFamiliar", () => ({
  meatFamiliar: () => "Leprechaun",
}));
vi.mock("../src/turns", () => ({
  estimatedGarboTurns: () => 0,
  wanderingCopytargetsRemaining: () => 0,
}));
vi.mock("../src/target/fights", () => ({ copyTargetCount: () => 0 }));
vi.mock("../src/garboValue", () => ({ garboValue: () => 0 }));
vi.mock("../src/resources/bloodCubicZirconia", () => ({
  safeRefractedCasts: () => 0,
}));
vi.mock("../src/resources/yachtzee", () => ({ maximumPinataCasts: () => 0 }));
vi.mock("../src/farmingStrategy", () => ({
  FarmingStrategy: {
    olfactMonster: () => null,
    monsters: () => [],
    stasisRounds: 0,
  },
}));
vi.mock("../src/resources/banish", () => ({}));
vi.mock("grimoire-kolmafia", () => ({}));

import { isStrongScaler } from "../src/lib";
import { Macro } from "../src/combat";

beforeEach(() => {
  state.muscle = 510;
  state.mysticality = 460;
  state.moxie = 450;
  state.ml = 59;
  state.playerClass = "Pastamancer";
  state.target = {
    id: 1942,
    name: "Witchess Bishop",
    attributes: "FREE Scale: 7 Cap: 600 Floor: 25 Init: -10000 P: dude",
    elementalResistance: 0,
    physicalResistance: 0,
    defenseElement: "none",
    toString: () => "monsterid 1942",
  };
});

test("isStrongScaler treats capped scalers as strong when Moxie is below cap + doubled ML", () => {
  const bishop = state.target as unknown as Parameters<
    typeof isStrongScaler
  >[0];
  const knight = {
    attributes: "FREE Scale: 5 Cap: 400 Floor: 20 Init: -10000 P: dude",
  } as unknown as Parameters<typeof isStrongScaler>[0];
  const kge = {
    attributes: "Atk: 100 Def: 100 HP: 150",
  } as unknown as Parameters<typeof isStrongScaler>[0];
  const mime = {
    attributes: "Scale: 10 Floor: 100",
  } as unknown as Parameters<typeof isStrongScaler>[0];

  expect(isStrongScaler(kge)).toBe(false);
  expect(isStrongScaler(bishop)).toBe(true);
  expect(isStrongScaler(knight)).toBe(true);

  // Even above cap + single ML (659), doubled Backup ML (718) still threatens.
  state.moxie = 680;
  expect(isStrongScaler(bishop)).toBe(true);

  // High-stat characters well above cap + 2*ML don't need extra deleveling.
  state.moxie = 1500;
  expect(isStrongScaler(bishop)).toBe(false);
  expect(isStrongScaler(knight)).toBe(false);
  expect(isStrongScaler(mime)).toBe(true);
});

test("delevel opens with Entangling Noodles before Curse of Weaksauce", () => {
  const macro = Macro.delevel().toString();
  const noodles = macro.indexOf("skill Entangling Noodles");
  const weaksauce = macro.indexOf("skill Curse of Weaksauce");
  expect(noodles).toBeGreaterThan(-1);
  expect(weaksauce).toBeGreaterThan(noodles);
});

test("kill skips unbuffed attack and prefers spells on a strong scaler when Inspired Chef edges Muscle past Mysticality", () => {
  const macro = Macro.kill().toString();
  expect(macro).toContain("!monsterid 1942");

  const targetBlockStart = macro.indexOf("if monsterid 1942;");
  const saucegeyser = macro.indexOf("skill Saucegeyser", targetBlockStart);
  const lts = macro.indexOf("skill 1005");
  expect(targetBlockStart).toBeGreaterThan(-1);
  expect(saucegeyser).toBeGreaterThan(targetBlockStart);
  expect(lts).toBeGreaterThan(saucegeyser);
});

test("heavily Muscle-skewed characters and Seal Clubbers keep their Muscle kill path", () => {
  state.playerClass = "Seal Clubber";
  expect(Macro.kill().toString()).not.toContain("if monsterid 1942;");

  state.playerClass = "Turtle Tamer";
  state.muscle = 900;
  state.mysticality = 300;
  expect(Macro.kill().toString()).not.toContain("if monsterid 1942;");
});

test("non-scaling targets keep the ordinary attack loop", () => {
  state.target = {
    id: 194,
    name: "Knob Goblin Embezzler",
    attributes: "Atk: 100 Def: 100 HP: 150",
    elementalResistance: 0,
    physicalResistance: 0,
    defenseElement: "none",
    toString: () => "monsterid 194",
  };
  const macro = Macro.kill().toString();
  expect(macro).not.toContain("!monsterid 194");
  expect(macro).not.toContain("if monsterid 194;");
});
