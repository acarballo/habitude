/**
 * Reloj inyectable. El servicio de auth nunca lee `Date.now()` directamente:
 * los tests pueden avanzar el tiempo para verificar la expiracion del bloqueo.
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};
