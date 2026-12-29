/** Source-specific ordinary damage; firearms and per-success spells have their own calculations. */
export function calculateOrdinaryAttackDamage(baseDamage: number, extraSuccesses: number, armor: number, soak: number, damageModifier = 0) {
  if (![baseDamage, extraSuccesses, armor, soak].every((value) => Number.isFinite(value) && value >= 0)
    || !Number.isInteger(extraSuccesses) || !Number.isFinite(damageModifier)) throw new Error("Ordinary damage requires nonnegative authored numbers, whole extra successes, and a finite modifier.");
  const grossDamage = Math.max(0, baseDamage + extraSuccesses + damageModifier);
  return { baseDamage, extraSuccesses, armor, soak, grossDamage, netDamage: Math.max(0, grossDamage - armor - soak) };
}
