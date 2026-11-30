import { randomBytes } from 'node:crypto';
import { argon2id, hash, verify, type HashOptions } from 'argon2';

/** Parametros recomendados en el diseno (ADR-0003 / OWASP). */
export const PASSWORD_HASH_OPTIONS: HashOptions = {
  type: argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(passwordHash: string, password: string): Promise<boolean>;
}

/**
 * argon2id (node-argon2). `verify` devuelve `false` ante un hash corrupto o
 * invalido en lugar de propagar la excepcion.
 */
export const argon2PasswordHasher: PasswordHasher = {
  hash: (password: string) => hash(password, PASSWORD_HASH_OPTIONS),
  verify: async (passwordHash: string, password: string): Promise<boolean> => {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  },
};

/**
 * Contrasena temporal para el administrador o para un restablecimiento.
 * 96 bits aleatorios en base64url (16 caracteres): supera el minimo de 6.
 */
export function generateTemporaryPassword(): string {
  return randomBytes(12).toString('base64url');
}
