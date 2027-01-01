import { Outfit, OutfitModifiers } from "grimoire-kolmafia";
import { Location, maximize } from "kolmafia";
import { $location } from "libram";

// KoLmafia and libram take maximizer expressions directly.
export function maximizeParameters(modifiers: OutfitModifiers): string[] {
  const outfit = new Outfit();
  outfit.modifierMap = modifiers;
  return outfit.maximizeParameters();
}

export function maximizeMp(): boolean {
  return maximize(maximizeParameters({ "Maximum MP": 1 }).join(", "), false);
}

export function applyIcyPeakResistance(
  outfit: Outfit,
  location: Location,
): void {
  if (
    location === $location`The Icy Peak` &&
    !outfit.modifier.some((m) => /cold res/i.test(m))
  ) {
    outfit.modifierMap["Cold Resistance"] ??= { min: 1, max: 1 };
  }
}
