import { FarmTurnQuest } from "./farmTurn";
import { DailyExtrasQuest } from "./dailyExtras";
import { NonBarfTurnQuest } from "./nonBarfTurn";
import { TurnGenQuest } from "./turnGen";
import { WandererQuest } from "./wanderer";
import { Quest } from "grimoire-kolmafia";
import { FarmingTask, runGarboFarmQuests, runGarboQuests } from "../engine";
import { PostQuest } from "../post";
import { PostBuffExtensionQuest } from "../buffExtension";
import { canContinue } from "./lib";
import { trackMarginalMpa } from "../../session";

export const FarmQuests = (): Quest<FarmingTask>[] => [
  TurnGenQuest,
  DailyExtrasQuest,
  WandererQuest,
  NonBarfTurnQuest,
  FarmTurnQuest(),
];

export function runFarm(prepare: () => void): void {
  if (!canContinue()) {
    // Mining, postcombat actions and turn generators can still pay out here.
    runGarboQuests([PostBuffExtensionQuest]);
    runGarboFarmQuests([
      PostQuest(canContinue),
      { ...TurnGenQuest, completed: canContinue },
      { ...DailyExtrasQuest, completed: canContinue },
    ]);
    if (!canContinue()) return;
  }

  prepare();
  trackMarginalMpa();
  runGarboFarmQuests([PostQuest(), ...FarmQuests()]);
  trackMarginalMpa();
}
