/**
 * Reparte un total entre varias personas. Con pesos (lo que pidió cada quien) es
 * proporcional; sin ellos, partes iguales. Los centavos sobrantes van a la última
 * persona, así la suma siempre es exactamente el total.
 */
export function splitShares(total: number, parts: number | number[]): number[] {
  const weights = Array.isArray(parts) ? parts : Array.from({ length: Math.max(0, Math.floor(parts)) }, () => 1);
  const sum = weights.reduce((s, w) => s + w, 0);
  if (!weights.length || sum <= 0) return [];
  const cents = Math.round(total * 100);
  let used = 0;
  return weights.map((w, i) => {
    const share = i === weights.length - 1 ? cents - used : Math.floor((cents * w) / sum);
    used += share;
    return share / 100;
  });
}
