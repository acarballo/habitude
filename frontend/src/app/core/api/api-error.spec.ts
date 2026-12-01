import { HttpErrorResponse } from '@angular/common/http';
import { fieldErrorMap, isApiErrorBody, toApiError } from './api-error';

describe('toApiError', () => {
  it('maps a network failure to a clear message', () => {
    const apiError = toApiError(new HttpErrorResponse({ status: 0 }));
    expect(apiError.code).toBe('NETWORK_ERROR');
    expect(apiError.message).toContain('conexion');
  });

  it('keeps the contract error body', () => {
    const apiError = toApiError(
      new HttpErrorResponse({
        status: 409,
        error: { code: 'EMAIL_ALREADY_REGISTERED', message: 'Ya existe una cuenta con este email.' },
      }),
    );
    expect(apiError.code).toBe('EMAIL_ALREADY_REGISTERED');
    expect(apiError.message).toBe('Ya existe una cuenta con este email.');
  });

  it('falls back to a generic message for a non-contract body', () => {
    const apiError = toApiError(
      new HttpErrorResponse({ status: 500, error: 'boom' }),
    );
    expect(apiError.code).toBe('HTTP_500');
    expect(apiError.message).toBe('No se pudo completar la operacion. Intentalo de nuevo.');
  });

  it('maps unknown errors', () => {
    const apiError = toApiError(new Error('boom'));
    expect(apiError.code).toBe('UNKNOWN_ERROR');
  });
});

describe('fieldErrorMap', () => {
  it('indexes messages by field', () => {
    const map = fieldErrorMap({
      code: 'VALIDATION_ERROR',
      message: 'Datos invalidos.',
      fieldErrors: [
        { field: 'title', message: 'El titulo es obligatorio.' },
        { field: 'weight', message: 'El peso debe ser un numero entero entre 1 y 5.' },
      ],
    });
    expect(map['title']).toBe('El titulo es obligatorio.');
    expect(map['weight']).toContain('1 y 5');
  });
});

describe('isApiErrorBody', () => {
  it('accepts the contract shape', () => {
    expect(isApiErrorBody({ code: 'X', message: 'm' })).toBe(true);
  });

  it('rejects values without code/message', () => {
    expect(isApiErrorBody({ message: 'm' })).toBe(false);
    expect(isApiErrorBody(null)).toBe(false);
    expect(isApiErrorBody('text')).toBe(false);
  });
});
