import { beforeEach, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  lost: false,
  beaten: false,
  monster: "garbage tourist",
  underwater: false,
  familiar: "Leprechaun",
  drunkenness: 0,
  candle: false,
  purple: false,
  strongScaler: false,
  hp: 1,
}));

vi.mock("kolmafia", () => ({
  eat: vi.fn(),
  inebrietyLimit: () => 15 + Number(state.familiar === "Stooper"),
  myFamiliar: () => state.familiar,
  Monster: { all: () => [] },
  isDarkMode: () => false,
  lastMonster: () => state.monster,
  myHp: () => state.hp,
  myInebriety: () => state.drunkenness,
  myMaxhp: () => 1000,
  myMaxmp: () => 500,
  myMp: () => 0,
  mySoulsauce: () => 0,
  restoreHp: vi.fn(),
  restoreMp: vi.fn(),
  soulsauceCost: () => 5,
  useSkill: vi.fn(),
}));
vi.mock("libram", () => ({
  PropertiesManager: class {},
  $items: (s: TemplateStringsArray) => s[0].split(", "),
  $location: (s: TemplateStringsArray) => s[0],
  $familiar: (s: TemplateStringsArray) => s[0],
  $effect: (s: TemplateStringsArray) => s[0],
  $item: (s: TemplateStringsArray) => s[0],
  $monster: (s: TemplateStringsArray) => s[0],
  $skill: (s: TemplateStringsArray) => s[0],
  get: (key: string, fallback?: unknown) =>
    key === "_lastCombatLost" ? state.lost : fallback,
  have: (name: string) =>
    name === "Blow the Purple Candle!"
      ? state.candle
      : name === "Everything Looks Purple"
        ? state.purple
        : state.beaten,
  set: (_key: string, value: string) => {
    state.lost = value === "true";
  },
  uneffect: vi.fn(() => {
    state.beaten = false;
  }),
}));
vi.mock("../src/acquire", () => ({}));
vi.mock("../src/config", () => ({
  globalOptions: { target: "Witchess Bishop" },
}));
vi.mock("../src/garboValue", () => ({}));
vi.mock("grimoire-kolmafia", () => ({}));
vi.mock("../src/farmingStrategy", () => ({
  FarmingStrategy: { isUnderwater: () => state.underwater },
}));
vi.mock("../src/lib", async (original) => ({
  ...(await original<typeof import("../src/lib")>()),
  burnLibrams: vi.fn(),
  howManySausagesCouldIEat: () => 1,
  isStrongScaler: () => state.strongScaler,
}));

import { eat, restoreHp, restoreMp, useSkill } from "kolmafia";
import { uneffect } from "libram";
import { burnLibrams } from "../src/lib";
import {
  prepareCopyTargetFight,
  preparePurpleCandleFight,
  safeRestore,
} from "../src/restore";

beforeEach(() => {
  Object.assign(state, {
    lost: false,
    beaten: false,
    monster: "garbage tourist",
    underwater: false,
    familiar: "Leprechaun",
    drunkenness: 0,
    candle: false,
    purple: false,
    strongScaler: false,
    hp: 1,
  });
  vi.clearAllMocks();
});

test.each(["lost", "beaten"] as const)(
  "%s blocks all recovery spending in the relocated module",
  (condition) => {
    state[condition] = true;
    expect(() => safeRestore()).toThrow(
      condition === "lost" ? /lost your most recent combat/ : /beaten up/,
    );
    for (const action of [
      eat,
      restoreHp,
      restoreMp,
      useSkill,
      uneffect,
      burnLibrams,
    ]) {
      expect(action).not.toHaveBeenCalled();
    }
    if (condition === "lost") expect(state.lost).toBe(false);
  },
);

test("a healthy character still restores HP and MP", () => {
  safeRestore();
  expect(restoreHp).toHaveBeenCalledWith(900);
  expect(restoreMp).toHaveBeenCalledWith(200);
  expect(uneffect).not.toHaveBeenCalled();
});

test("the intentional sea loss is cured before recovery", () => {
  state.monster = "Sssshhsssblllrrggghsssssggggrrgglsssshhssslblgl";
  state.lost = true;
  state.beaten = true;
  safeRestore();
  expect(uneffect).toHaveBeenCalledWith("Beaten Up");
  expect(state.lost).toBe(true);
  expect(state.beaten).toBe(false);
  expect(restoreHp).toHaveBeenCalledWith(900);
  expect(vi.mocked(uneffect).mock.invocationCallOrder[0]).toBeLessThan(
    vi.mocked(restoreHp).mock.invocationCallOrder[0],
  );
});

test("explicit cleanup may cure beaten up but never ignores a loss", () => {
  state.beaten = true;
  state.lost = true;
  expect(() => safeRestore(true)).toThrow(/lost your most recent combat/);
  expect(uneffect).not.toHaveBeenCalled();
  state.lost = false;
  safeRestore(true);
  expect(uneffect).toHaveBeenCalledWith("Beaten Up");
  expect(state.beaten).toBe(false);
});

test("underwater recovery accounts for losing Stooper's extra capacity", () => {
  Object.assign(state, {
    underwater: true,
    familiar: "Stooper",
    hp: 750,
    drunkenness: 15,
  });
  safeRestore();
  expect(restoreHp).not.toHaveBeenCalled();

  state.drunkenness = 16;
  safeRestore();
  expect(restoreHp).toHaveBeenCalledWith(900);

  vi.mocked(restoreHp).mockClear();
  state.familiar = "Leprechaun";
  safeRestore();
  expect(restoreHp).toHaveBeenCalledWith(900);
});

test("a copy fight tops up HP above the ordinary land threshold before chaining", () => {
  Object.assign(state, { hp: 550, candle: true });
  vi.mocked(restoreHp).mockImplementationOnce((target) => {
    state.hp = target;
    return true;
  });
  preparePurpleCandleFight();
  expect(state.hp).toBe(900);
  preparePurpleCandleFight();
  expect(restoreHp).toHaveBeenCalledTimes(1);
});

test("partial recovery stops the chain, but a spent candle needs no top-up", () => {
  Object.assign(state, { hp: 550, candle: true });
  expect(preparePurpleCandleFight).toThrow(/550\/900 HP/);
  state.purple = true;
  preparePurpleCandleFight();
  expect(restoreHp).toHaveBeenCalledTimes(1);
});

test("strong scaling copy targets top up HP even without Purple Candle", () => {
  Object.assign(state, { hp: 550, strongScaler: true });
  vi.mocked(restoreHp).mockImplementationOnce((target) => {
    state.hp = target;
    return true;
  });
  prepareCopyTargetFight();
  expect(state.hp).toBe(900);
  expect(restoreHp).toHaveBeenCalledWith(900);

  vi.mocked(restoreHp).mockClear();
  state.strongScaler = false;
  state.hp = 550;
  prepareCopyTargetFight();
  expect(restoreHp).not.toHaveBeenCalled();
});

test("partial recovery stops a strong scaling copy-target fight", () => {
  Object.assign(state, { hp: 550, strongScaler: true });
  expect(prepareCopyTargetFight).toThrow(
    /scaling target Witchess Bishop: 550\/900 HP/,
  );
});
