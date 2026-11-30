import type { FastifyPluginAsync } from 'fastify';

/**
 * GET /health — liveness del servicio (contrato OpenAPI: solo `status`).
 * No comprueba la base de datos ni expone datos de configuracion.
 */
export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/health',
    {
      schema: {
        response: {
          200: {
            type: 'object',
            required: ['status'],
            properties: {
              status: { type: 'string' },
            },
          },
        },
      },
    },
    async () => ({ status: 'ok' }),
  );
};
