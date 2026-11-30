import { createHash, randomBytes, randomUUID } from 'node:crypto';

/** UUID v4 para identificadores de usuario (CHAR(36)). */
export function newUserId(): string {
  return randomUUID();
}

/**
 * Token de sesion opaco de 256 bits (base64url). Solo este valor se entrega al
 * cliente; en la base de datos se guarda su SHA-256.
 */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
