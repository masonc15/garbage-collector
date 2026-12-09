import {
  eat,
  lastMonster,
  myHp,
  myMaxhp,
  myMaxmp,
  myMp,
  mySoulsauce,
  restoreHp,
  restoreMp,
  soulsauceCost,
  useSkill,
} from "kolmafia";
import { $effect, $item, $monster, $skill, get, have, uneffect } from "libram";
import { checkCombatSafety } from "./combatSafety";
import { globalOptions } from "./config";
import { FarmingStrategy } from "./farmingStrategy";
import {
  burnLibrams,
  howManySausagesCouldIEat,
  isStrongScaler,
  sober,
} from "./lib";

export function safeRestoreMpTarget(): number {
  //  If our max MP is close to 200, we could be restoring every turn even if we don't need to, avoid that case.
  if (Math.abs(myMaxmp() - 200) < 40) {
    return Math.min(myMaxmp(), 100);
  }
  return Math.min(myMaxmp(), 200);
}

/** Purple Candle starts a second combat before postCombatActions can heal. */
export function preparePurpleCandleFight(): void {
  if (
    !have($skill`Blow the Purple Candle!`) ||
    have($effect`Everything Looks Purple`)
  ) {
    return;
  }
  topUpCopyTargetHp("a Purple Candle chain");
}

/** Top up HP before copy-target fights that can chain or scale dangerously. */
export function prepareCopyTargetFight(): void {
  if (
    have($skill`Blow the Purple Candle!`) &&
    !have($effect`Everything Looks Purple`)
  ) {
    topUpCopyTargetHp("a Purple Candle chain");
    return;
  }
  if (isStrongScaler(globalOptions.target)) {
    topUpCopyTargetHp(`scaling target ${globalOptions.target}`);
  }
}

function topUpCopyTargetHp(reason: string): void {
  checkCombatSafety();
  const target = Math.min(
    Math.ceil(myMaxhp() * 0.9),
    get("garbo_restoreHpTarget", 2000),
  );
  if (myHp() >= target) return;
  restoreHp(target);
  if (myHp() < target) {
    throw new Error(`Cannot prepare for ${reason}: ${myHp()}/${target} HP.`);
  }
}

export function safeRestore(removeBeatenUp = false): void {
  checkCombatSafety(removeBeatenUp);
  if (removeBeatenUp && have($effect`Beaten Up`)) uneffect($effect`Beaten Up`);
  checkCombatSafety();
  if (
    lastMonster() ===
      $monster`Sssshhsssblllrrggghsssssggggrrgglsssshhssslblgl` &&
    have($effect`Beaten Up`)
  ) {
    uneffect($effect`Beaten Up`);
  }

  const lowPercentageHealth = FarmingStrategy.isUnderwater()
    ? !sober()
      ? 0.9
      : 0.6
    : 0.5;

  if (
    myHp() <
    Math.min(
      myMaxhp() * lowPercentageHealth,
      get("garbo_restoreHpTarget", 2000),
    )
  ) {
    restoreHp(Math.min(myMaxhp() * 0.9, get("garbo_restoreHpTarget", 2000)));
  }
  const mpTarget = safeRestoreMpTarget();
  const shouldRestoreMp = () => myMp() < mpTarget;

  if (shouldRestoreMp() && howManySausagesCouldIEat() > 0) {
    eat($item`magical sausage`);
  }

  const soulFoodCasts = Math.floor(
    mySoulsauce() / soulsauceCost($skill`Soul Food`),
  );
  if (shouldRestoreMp() && soulFoodCasts > 0) {
    useSkill(soulFoodCasts, $skill`Soul Food`);
  }

  if (shouldRestoreMp()) restoreMp(mpTarget);

  burnLibrams(mpTarget * 2); // Leave a mp buffer when burning
}
