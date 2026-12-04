export const STAMINA_CAP = 30;
export const STAMINA_BATTLE_COST = 5;
export const STAMINA_RECOVERY_MS = 10 * 60 * 1000;
export const STAMINA_SHORTAGE = `体力不足，需要 ${STAMINA_BATTLE_COST} 点体力`;

export function validStamina(p) {
  return Number.isSafeInteger(p?.stamina) && p.stamina >= 0
    && Number.isSafeInteger(p.staminaUpdatedAt) && p.staminaUpdatedAt >= 0;
}

export function staminaState(p, now = Date.now()) {
  if (!validStamina(p)) return { amount: STAMINA_CAP, updatedAt: now, remainingMs: 0 };
  const { stamina, staminaUpdatedAt } = p;
  if (stamina >= STAMINA_CAP) return { amount: stamina, updatedAt: Math.max(now, staminaUpdatedAt), remainingMs: 0 };
  const elapsed = Math.max(0, now - staminaUpdatedAt);
  const recovered = Math.floor(elapsed / STAMINA_RECOVERY_MS);
  const amount = Math.min(STAMINA_CAP, stamina + recovered);
  if (amount === STAMINA_CAP) return { amount, updatedAt: now, remainingMs: 0 };
  const updatedAt = staminaUpdatedAt + recovered * STAMINA_RECOVERY_MS;
  return { amount, updatedAt, remainingMs: updatedAt + STAMINA_RECOVERY_MS - now };
}

export function spendBattleStamina(p, now = Date.now()) {
  const current = staminaState(p, now);
  if (current.amount < STAMINA_BATTLE_COST) return STAMINA_SHORTAGE;
  p.stamina = current.amount - STAMINA_BATTLE_COST;
  p.staminaUpdatedAt = current.updatedAt;
}

export function useStaminaMaterial(p, now = Date.now()) {
  const current = staminaState(p, now);
  const stock = p.shop.materials.stamina;
  if (!Number.isSafeInteger(stock) || stock <= 0) return '体力补给不足';
  if (current.amount === Number.MAX_SAFE_INTEGER) return '当前体力已达存储上限';
  p.shop.materials.stamina = stock - 1;
  p.stamina = current.amount + 1;
  p.staminaUpdatedAt = p.stamina >= STAMINA_CAP ? Math.max(now, current.updatedAt) : current.updatedAt;
}
