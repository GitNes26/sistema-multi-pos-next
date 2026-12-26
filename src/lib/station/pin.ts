/** Reglas puras de la estación compartida (usadas por servidor, pantallas y pruebas). */

export const PIN_LENGTH = 4;
export const PIN_PATTERN = /^\d{4}$/;
export const PIN_MAX_ATTEMPTS = 5;
export const PIN_LOCK_MS = 5 * 60_000;
/** Cuánto se recuerda a quien se identificó, contado desde su última acción. */
export const OPERATOR_TTL_MS = 30_000;

/**
 * Códigos de nómina a probar para lo que se tecleó: tal cual (EMP-0007) o solo
 * el número (7 → EMP-0007), que es lo cómodo en un teclado numérico.
 */
export function employeeCodeCandidates(input: string): string[] {
  const code = input.trim().toUpperCase();
  if (!code) return [];
  if (!/^\d{1,6}$/.test(code)) return [code];
  // Hay códigos EMP-7, EMP-502 o EMP-0007: se prueban los anchos usados.
  return [...new Set([code, `EMP-${code}`, `EMP-${code.padStart(3, "0")}`, `EMP-${code.padStart(4, "0")}`])];
}

/** Lo que pueden los dos a la vez: la cuenta del equipo compartido y quien firma. */
export function narrowAccess<P extends string>(
  station: { role: string; permissions: P[] },
  operator: { role: string; permissions: P[] },
  isFull: (role: string) => boolean
): { role: string; permissions: P[] } {
  if (isFull(station.role)) return operator;
  if (isFull(operator.role)) return station;
  return { role: operator.role, permissions: operator.permissions.filter((p) => station.permissions.includes(p)) };
}
