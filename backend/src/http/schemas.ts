/**
 * JSON Schemas compartidos por las rutas de la API.
 *
 * El contrato declara un unico envoltorio de error:
 * `{ code, message, fieldErrors? }`. Se define como `const` para que Fastify lo
 * trate como un schema literal (sin inferencia excesiva de tipos).
 */
export const errorResponse = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    code: { type: 'string' },
    message: { type: 'string' },
    fieldErrors: {
      type: 'array',
      items: {
        type: 'object',
        required: ['field', 'message'],
        properties: {
          field: { type: 'string' },
          message: { type: 'string' },
        },
      },
    },
  },
} as const;
