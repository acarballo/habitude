/**
 * Carga y validacion de la configuracion de entorno.
 *
 * Reglas:
 * - Nunca se incluyen valores de variables en los mensajes de error: las
 *   variables pueden contener secretos (contrasenas, URLs con credenciales).
 * - La validacion se agrega en un unico error legible al arrancar (fallo rapido).
 */

export type NodeEnv = 'development' | 'production' | 'test';

export type LogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';

export interface AppConfig {
  readonly nodeEnv: NodeEnv;
  readonly host: string;
  readonly port: number;
  readonly logLevel: LogLevel;
  readonly sessionCookieName: string;
  readonly databaseUrl: string;
  readonly adminEmail: string;
  /** Contrasena inicial del administrador. Opcional: el bootstrap genera una temporal si falta. */
  readonly adminPassword: string | undefined;
}

export type EnvSource = Record<string, string | undefined>;

const NODE_ENVS: readonly NodeEnv[] = ['development', 'production', 'test'];
const LOG_LEVELS: readonly LogLevel[] = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
];

const COOKIE_NAME_PATTERN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 128;

/** Formato de email compartido por configuracion y validacion de dominio. */
export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value);
}

export class EnvConfigError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Configuracion de entorno invalida:\n${issues.map((issue) => `- ${issue}`).join('\n')}`);
    this.name = 'EnvConfigError';
    this.issues = issues;
  }
}

function readValue(source: EnvSource, name: string): string | undefined {
  const raw = source[name];
  if (raw === undefined) {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function isValidDatabaseUrl(value: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  return parsed.protocol === 'mysql:' && parsed.hostname.length > 0;
}

export function loadEnvConfig(source: EnvSource = process.env): AppConfig {
  const issues: string[] = [];

  const databaseUrl = readValue(source, 'DATABASE_URL');
  if (databaseUrl === undefined) {
    issues.push(
      'DATABASE_URL es obligatoria. Ejemplo de formato: mysql://usuario:contrasena@localhost:3306/habitude',
    );
  } else if (!isValidDatabaseUrl(databaseUrl)) {
    issues.push(
      'DATABASE_URL debe ser una URL valida con esquema mysql:// (por ejemplo mysql://usuario:contrasena@localhost:3306/habitude). Las contrasenas con caracteres especiales deben ir codificadas (percent-encoding).',
    );
  }

  const rawAdminEmail = readValue(source, 'ADMIN_EMAIL');
  if (rawAdminEmail === undefined) {
    issues.push('ADMIN_EMAIL es obligatoria: email del administrador unico.');
  } else if (!isValidEmail(rawAdminEmail)) {
    issues.push('ADMIN_EMAIL no tiene un formato de email valido.');
  }
  const adminEmail = rawAdminEmail?.toLowerCase();

  const adminPassword = readValue(source, 'ADMIN_PASSWORD');
  if (adminPassword !== undefined) {
    if (adminPassword.length < PASSWORD_MIN_LENGTH) {
      issues.push(`ADMIN_PASSWORD debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`);
    } else if (adminPassword.length > PASSWORD_MAX_LENGTH) {
      issues.push(`ADMIN_PASSWORD no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`);
    }
  }

  const rawPort = readValue(source, 'PORT');
  let port = 3000;
  if (rawPort !== undefined) {
    const parsedPort = Number(rawPort);
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      issues.push('PORT debe ser un numero entero entre 1 y 65535.');
    } else {
      port = parsedPort;
    }
  }

  const host = readValue(source, 'HOST') ?? '0.0.0.0';
  if (/\s/.test(host)) {
    issues.push('HOST no debe contener espacios.');
  }

  const sessionCookieName = readValue(source, 'SESSION_COOKIE_NAME') ?? 'session';
  if (!COOKIE_NAME_PATTERN.test(sessionCookieName)) {
    issues.push('SESSION_COOKIE_NAME no es un nombre de cookie valido.');
  }

  const rawLogLevel = readValue(source, 'LOG_LEVEL') ?? 'info';
  if (!LOG_LEVELS.includes(rawLogLevel as LogLevel)) {
    issues.push(`LOG_LEVEL debe ser uno de: ${LOG_LEVELS.join(', ')}.`);
  }
  const logLevel = rawLogLevel as LogLevel;

  const rawNodeEnv = readValue(source, 'NODE_ENV') ?? 'development';
  if (!NODE_ENVS.includes(rawNodeEnv as NodeEnv)) {
    issues.push(`NODE_ENV debe ser uno de: ${NODE_ENVS.join(', ')}.`);
  }
  const nodeEnv = rawNodeEnv as NodeEnv;

  if (issues.length > 0 || databaseUrl === undefined || adminEmail === undefined) {
    throw new EnvConfigError(issues);
  }

  return {
    nodeEnv,
    host,
    port,
    logLevel,
    sessionCookieName,
    databaseUrl,
    adminEmail,
    adminPassword,
  };
}

export interface DatabaseTarget {
  readonly host: string;
  readonly port: number;
  readonly database: string;
}

/**
 * Describe el destino de la base de datos sin credenciales, para logs y
 * mensajes de operacion. Nunca devuelve usuario ni contrasena.
 */
export function describeDatabaseTarget(databaseUrl: string): DatabaseTarget {
  const parsed = new URL(databaseUrl);
  return {
    host: parsed.hostname,
    port: parsed.port.length > 0 ? Number(parsed.port) : 3306,
    database: parsed.pathname.replace(/^\//, ''),
  };
}
