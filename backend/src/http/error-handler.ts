import type { FastifyError, FastifyInstance, FastifyReply } from 'fastify';
import {
  DUE_DATE_INVALID_MESSAGE,
  TITLE_NOT_TEXT_MESSAGE,
  TITLE_REQUIRED_MESSAGE,
  WEIGHT_RANGE_MESSAGE,
} from '../tasks/validation.js';
import { TODAY_DATE_INVALID_MESSAGE } from '../today/validation.js';
import { AppError, type FieldError } from './errors.js';

interface ValidationIssue {
  readonly instancePath?: string;
  readonly keyword?: string;
  readonly message?: string;
  readonly params?: Record<string, unknown>;
}

/**
 * Mensajes claros para los campos con restricciones de negocio (D-04). Ajv solo
 * aporta el limite (`minimum`/`maximum`) y su mensaje generico ("El valor no es
 * valido.") no indica el rango exigido por CL-03/FE-08. Se reutilizan los
 * mensajes de la validacion de dominio para que ambos caminos coincidan.
 */
function messageForTaskField(issue: ValidationIssue, field: string): string | undefined {
  switch (field) {
    case 'weight':
      return issue.keyword === 'minimum' || issue.keyword === 'maximum' || issue.keyword === 'type'
        ? WEIGHT_RANGE_MESSAGE
        : undefined;
    case 'dueDate':
      return issue.keyword === 'format' || issue.keyword === 'type'
        ? DUE_DATE_INVALID_MESSAGE
        : undefined;
    case 'date':
      // Parametro `date` de `GET /today` (S-17).
      return issue.keyword === 'format' || issue.keyword === 'type'
        ? TODAY_DATE_INVALID_MESSAGE
        : undefined;
    case 'title':
      if (issue.keyword === 'required') {
        return TITLE_REQUIRED_MESSAGE;
      }
      return issue.keyword === 'type' ? TITLE_NOT_TEXT_MESSAGE : undefined;
    default:
      return undefined;
  }
}

function messageForIssue(issue: ValidationIssue, field: string): string {
  const taskFieldMessage = messageForTaskField(issue, field);
  if (taskFieldMessage !== undefined) {
    return taskFieldMessage;
  }

  switch (issue.keyword) {
    case 'required':
      return 'Es obligatorio.';
    case 'minLength': {
      const limit = issue.params?.['limit'];
      return typeof limit === 'number'
        ? `Debe tener al menos ${limit} caracteres.`
        : 'Es demasiado corto.';
    }
    case 'maxLength': {
      const limit = issue.params?.['limit'];
      return typeof limit === 'number'
        ? `No puede superar ${limit} caracteres.`
        : 'Es demasiado largo.';
    }
    case 'format':
      return 'El formato no es valido.';
    case 'additionalProperties':
      return 'El campo no esta permitido.';
    case 'type':
      return 'El valor no es valido.';
    default:
      return 'El valor no es valido.';
  }
}

function fieldErrorsFrom(error: FastifyError): FieldError[] {
  const issues = (error.validation ?? []) as ValidationIssue[];
  return issues.map((issue) => {
    const fromPath = issue.instancePath?.replace(/^\//, '').split('/')[0];
    const missing = typeof issue.params?.['missingProperty'] === 'string'
      ? (issue.params['missingProperty'] as string)
      : undefined;
    // Las propiedades no declaradas se reportan con el nombre del campo extra
    // (p. ej. `isAdmin` en el registro), no como `body`.
    const additional = issue.keyword === 'additionalProperties' &&
      typeof issue.params?.['additionalProperty'] === 'string'
      ? (issue.params['additionalProperty'] as string)
      : undefined;
    const field = additional ?? (fromPath !== undefined && fromPath.length > 0 ? fromPath : missing ?? 'body');
    return {
      field,
      message: messageForIssue(issue, field),
    };
  });
}

function genericMessageFor(statusCode: number): string {
  switch (statusCode) {
    case 400:
      return 'Solicitud invalida.';
    case 404:
      return 'Recurso no encontrado.';
    case 413:
      return 'Solicitud demasiado grande.';
    case 415:
      return 'Tipo de contenido no soportado.';
    default:
      return 'Solicitud invalida.';
  }
}

function genericCodeFor(statusCode: number): string {
  switch (statusCode) {
    case 404:
      return 'NOT_FOUND';
    case 413:
      return 'PAYLOAD_TOO_LARGE';
    case 415:
      return 'UNSUPPORTED_MEDIA_TYPE';
    default:
      return 'BAD_REQUEST';
  }
}

function send(reply: FastifyReply, statusCode: number, body: unknown): FastifyReply {
  return reply.code(statusCode).type('application/json').send(body);
}

/**
 * Envoltorio uniforme de errores segun el contrato:
 * `{ code, message, fieldErrors? }`.
 *
 * Los errores inesperados se registran con pino sin incluir el cuerpo de la
 * peticion (podria contener contrasenas).
 */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) => {
    send(reply, 404, { code: 'NOT_FOUND', message: 'Recurso no encontrado.' });
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      return send(reply, error.statusCode, error.toBody());
    }

    if (error.validation !== undefined) {
      return send(reply, 400, {
        code: 'VALIDATION_ERROR',
        message: 'Datos invalidos.',
        fieldErrors: fieldErrorsFrom(error),
      });
    }

    const statusCode = error.statusCode ?? 500;
    if (statusCode >= 400 && statusCode < 500) {
      return send(reply, statusCode, {
        code: genericCodeFor(statusCode),
        message: genericMessageFor(statusCode),
      });
    }

    request.log.error({ err: error }, 'Error no controlado');
    return send(reply, 500, {
      code: 'INTERNAL_ERROR',
      message: 'Error interno del servidor.',
    });
  });
}
