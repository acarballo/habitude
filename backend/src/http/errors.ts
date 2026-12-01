/**
 * Errores de aplicacion con la forma que define el contrato OpenAPI:
 * `{ code, message, fieldErrors? }`.
 *
 * Los mensajes son los del contrato: genericos en el acceso (nunca revelan si
 * el email existe) y sin tiempos exactos en el bloqueo.
 */

export interface FieldError {
  readonly field: string;
  readonly message: string;
}

export interface ErrorBody {
  readonly code: string;
  readonly message: string;
  readonly fieldErrors?: readonly FieldError[];
}

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly fieldErrors: readonly FieldError[] | undefined;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    fieldErrors?: readonly FieldError[],
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }

  toBody(): ErrorBody {
    return this.fieldErrors === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, fieldErrors: this.fieldErrors };
  }
}

export const errors = {
  validation(fieldErrors: readonly FieldError[]): AppError {
    return new AppError(400, 'VALIDATION_ERROR', 'Datos invalidos.', fieldErrors);
  },
  invalidCredentials(): AppError {
    return new AppError(401, 'INVALID_CREDENTIALS', 'Email o contrasena incorrectos.');
  },
  /** Contrasena actual incorrecta al cambiarla (400, FE-12). */
  currentPasswordIncorrect(): AppError {
    return new AppError(400, 'CURRENT_PASSWORD_INCORRECT', 'La contrasena actual es incorrecta.');
  },
  unauthenticated(): AppError {
    return new AppError(401, 'UNAUTHENTICATED', 'Sesion no valida.');
  },
  passwordChangeRequired(): AppError {
    return new AppError(
      403,
      'PASSWORD_CHANGE_REQUIRED',
      'Debes cambiar la contrasena temporal antes de continuar.',
    );
  },
  emailAlreadyRegistered(): AppError {
    return new AppError(409, 'EMAIL_ALREADY_REGISTERED', 'Ya existe una cuenta con este email.');
  },
  accountLocked(): AppError {
    // Sin tiempo restante (S-22).
    return new AppError(423, 'ACCOUNT_LOCKED', 'Cuenta bloqueada temporalmente.');
  },
  /** 404 indistinguible entre tarea ajena e inexistente (CA-09, CL-09). */
  taskNotFound(): AppError {
    return new AppError(404, 'TASK_NOT_FOUND', 'La tarea no existe o ya no esta disponible.');
  },
  /** Una tarea completada no se puede editar en F-001 (S-27, P-14). */
  taskCompleted(): AppError {
    return new AppError(400, 'TASK_COMPLETED', 'La tarea ya esta completada y no se puede editar.');
  },
  /** El administrador no accede a tareas (CA-09, FE-15, P-08). */
  taskAccessForbiddenForAdmin(): AppError {
    return new AppError(403, 'TASK_ACCESS_FORBIDDEN', 'El administrador no tiene acceso a las tareas.');
  },
  /** Un usuario normal intenta usar `/admin/*` (FE-16). */
  adminAccessRequired(): AppError {
    return new AppError(403, 'ADMIN_ACCESS_REQUIRED', 'Se requiere una cuenta de administrador.');
  },
  /** Cuenta inexistente en una operacion de administracion (FE-17, CL-29). */
  accountNotFound(): AppError {
    return new AppError(404, 'ACCOUNT_NOT_FOUND', 'La cuenta no existe.');
  },
} as const;
