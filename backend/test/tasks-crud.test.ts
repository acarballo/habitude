import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { cookiePairFrom, seedUser } from './support/in-memory.js';
import {
  createTaskTestFixture,
  type TaskTestFixture,
} from './support/in-memory-tasks.js';

const USER_PASSWORD = 'secreto-123';

interface TaskBody {
  id: string;
  title: string;
  dueDate: string | null;
  weight: number;
  completedAt: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

describe('tareas: CRUD, completado y privacidad', () => {
  let fixture: TaskTestFixture;
  let cookie: string;
  let otherCookie: string;

  beforeEach(async () => {
    fixture = createTaskTestFixture();
    seedUser(fixture.users, { email: 'ana@example.local', password: USER_PASSWORD });
    seedUser(fixture.users, { email: 'bea@example.local', password: USER_PASSWORD });
    cookie = await login('ana@example.local');
    otherCookie = await login('bea@example.local');
  });

  afterEach(async () => {
    await fixture.app.close();
  });

  async function login(email: string): Promise<string> {
    const response = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password: USER_PASSWORD },
    });
    assert.equal(response.statusCode, 200);
    return cookiePairFrom(response, fixture.cookieName);
  }

  function createTask(payload: Record<string, unknown>, session = cookie) {
    return fixture.app.inject({
      method: 'POST',
      url: '/api/tasks',
      headers: { cookie: session },
      payload,
    });
  }

  function createOk(payload: Record<string, unknown>, session = cookie): Promise<TaskBody> {
    return createTask(payload, session).then((response) => {
      assert.equal(response.statusCode, 201);
      return response.json<TaskBody>();
    });
  }

  it('crea una tarea sin peso: peso 3 por defecto y pendiente', async () => {
    const task = await createOk({ title: 'Pagar seguro' });

    assert.equal(task.title, 'Pagar seguro');
    assert.equal(task.weight, 3);
    assert.equal(task.dueDate, null);
    assert.equal(task.completedAt, null);
    assert.equal(task.version, 1);
    assert.match(task.id, /^[0-9a-f-]{36}$/);
    assert.ok(!Number.isNaN(Date.parse(task.createdAt)));
  });

  it('crea una tarea con fecha limite y peso, recortando los espacios del titulo', async () => {
    const task = await createOk({
      title: '  Renovar el DNI  ',
      dueDate: '2026-11-20',
      weight: 5,
    });

    assert.equal(task.title, 'Renovar el DNI');
    assert.equal(task.dueDate, '2026-11-20');
    assert.equal(task.weight, 5);
  });

  it('rechaza un titulo vacio o solo espacios (400, campo title)', async () => {
    for (const title of ['', '   ']) {
      const response = await createTask({ title });
      assert.equal(response.statusCode, 400);
      assert.equal(response.json().code, 'VALIDATION_ERROR');
      assert.deepEqual(
        response.json().fieldErrors.map((item: { field: string }) => item.field),
        ['title'],
      );
    }
    assert.equal(fixture.taskRepository.snapshot().length, 0);
  });

  it('rechaza un titulo de 121 caracteres y acepta el de 120 (P-06, CA-15)', async () => {
    const tooLong = await createTask({ title: 'a'.repeat(121) });
    assert.equal(tooLong.statusCode, 400);
    assert.deepEqual(
      tooLong.json().fieldErrors.map((item: { field: string }) => item.field),
      ['title'],
    );

    const exact = await createOk({ title: 'b'.repeat(120) });
    assert.equal(exact.title.length, 120);
  });

  it('cuenta el titulo tras recortar espacios laterales (S-23)', async () => {
    const padded = `  ${'c'.repeat(120)}  `;
    const task = await createOk({ title: padded });
    assert.equal(task.title.length, 120);
  });

  it('rechaza pesos fuera de 1 a 5 o no enteros (CL-03)', async () => {
    for (const weight of [0, 6, -1, 3.5]) {
      const response = await createTask({ title: 'Tarea', weight });
      assert.equal(response.statusCode, 400, `peso ${weight} debe rechazarse`);
      assert.deepEqual(
        response.json().fieldErrors.map((item: { field: string }) => item.field),
        ['weight'],
      );
    }
  });

  it('el rechazo del peso indica el rango 1 a 5 en el campo weight (D-04, FE-08)', async () => {
    const expected = [
      { field: 'weight', message: 'El peso debe ser un numero entero entre 1 y 5.' },
    ];

    for (const weight of [0, 6, -1, 3.5, 'alto']) {
      const response = await createTask({ title: 'Tarea', weight });
      assert.equal(response.statusCode, 400, `peso ${String(weight)} debe rechazarse`);
      assert.equal(response.json().code, 'VALIDATION_ERROR');
      assert.deepEqual(response.json().fieldErrors, expected);
    }

    const task = await createOk({ title: 'Tarea' });
    const patch = await fixture.app.inject({
      method: 'PATCH',
      url: `/api/tasks/${task.id}`,
      headers: { cookie },
      payload: { weight: 0 },
    });
    assert.equal(patch.statusCode, 400);
    assert.equal(patch.json().code, 'VALIDATION_ERROR');
    assert.deepEqual(patch.json().fieldErrors, expected);
    assert.equal(fixture.taskRepository.find(task.id)?.weight, 3);
  });

  it('rechaza una fecha limite con formato invalido', async () => {
    const response = await createTask({ title: 'Tarea', dueDate: '20-11-2026' });
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.json().fieldErrors, [
      { field: 'dueDate', message: 'La fecha limite no es valida.' },
    ]);
  });

  it('el rechazo de la fecha limite indica el campo y que no es valida (D-04)', async () => {
    for (const dueDate of ['2026-02-30', 5]) {
      const response = await createTask({ title: 'Tarea', dueDate });
      assert.equal(response.statusCode, 400, `fecha ${String(dueDate)} debe rechazarse`);
      assert.equal(response.json().code, 'VALIDATION_ERROR');
      assert.deepEqual(response.json().fieldErrors, [
        { field: 'dueDate', message: 'La fecha limite no es valida.' },
      ]);
    }

    const task = await createOk({ title: 'Tarea' });
    const patch = await fixture.app.inject({
      method: 'PATCH',
      url: `/api/tasks/${task.id}`,
      headers: { cookie },
      payload: { dueDate: '2026-02-30' },
    });
    assert.equal(patch.statusCode, 400);
    assert.deepEqual(patch.json().fieldErrors, [
      { field: 'dueDate', message: 'La fecha limite no es valida.' },
    ]);
    assert.equal(fixture.taskRepository.find(task.id)?.dueDate, null);
  });

  it('el rechazo del titulo indica el campo con un mensaje claro (D-04, FE-06)', async () => {
    const missing = await createTask({ weight: 5 });
    assert.equal(missing.statusCode, 400);
    assert.deepEqual(missing.json().fieldErrors, [
      { field: 'title', message: 'El titulo es obligatorio.' },
    ]);

    const notText = await createTask({ title: { texto: 'no soy un titulo' } });
    assert.equal(notText.statusCode, 400);
    assert.deepEqual(notText.json().fieldErrors, [
      { field: 'title', message: 'El titulo debe ser un texto de 1 a 120 caracteres.' },
    ]);
  });

  it('rechaza campos extra en el cuerpo con 400 (decision 2026-11-14)', async () => {
    const response = await createTask({
      title: 'Tarea',
      completedAt: '2026-11-12T10:00:00.000Z',
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().code, 'VALIDATION_ERROR');
    assert.deepEqual(
      response.json().fieldErrors.map((item: { field: string }) => item.field),
      ['completedAt'],
    );
    assert.equal(fixture.taskRepository.snapshot().length, 0);
  });

  it('lista solo las pendientes propias con fecha ascendente y sin fecha al final (P-16)', async () => {
    await createOk({ title: 'Sin fecha' });
    await createOk({ title: 'Vence el 20', dueDate: '2026-11-20' });
    await createOk({ title: 'Vence el 10', dueDate: '2026-11-10' });
    await createOk({ title: 'Vence el 15', dueDate: '2026-11-15' });
    await createOk({ title: 'De otra persona' }, otherCookie);

    const response = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks',
      headers: { cookie },
    });

    assert.equal(response.statusCode, 200);
    const body = response.json<{ items: TaskBody[]; nextCursor: string | null }>();
    assert.deepEqual(
      body.items.map((item) => item.title),
      ['Vence el 10', 'Vence el 15', 'Vence el 20', 'Sin fecha'],
    );
    assert.equal(body.nextCursor, null);
  });

  it('pagina con cursor opaco y devuelve nextCursor', async () => {
    await createOk({ title: 'A', dueDate: '2026-11-10' });
    await createOk({ title: 'B', dueDate: '2026-11-11' });
    await createOk({ title: 'C', dueDate: '2026-11-12' });

    const first = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks?limit=2',
      headers: { cookie },
    });
    assert.equal(first.statusCode, 200);
    const firstPage = first.json<{ items: TaskBody[]; nextCursor: string | null }>();
    assert.deepEqual(
      firstPage.items.map((item) => item.title),
      ['A', 'B'],
    );
    assert.notEqual(firstPage.nextCursor, null);

    const second = await fixture.app.inject({
      method: 'GET',
      url: `/api/tasks?limit=2&cursor=${firstPage.nextCursor ?? ''}`,
      headers: { cookie },
    });
    assert.equal(second.statusCode, 200);
    const secondPage = second.json<{ items: TaskBody[]; nextCursor: string | null }>();
    assert.deepEqual(
      secondPage.items.map((item) => item.title),
      ['C'],
    );
    assert.equal(secondPage.nextCursor, null);
  });

  it('ordena por peso descendente con sort=weight', async () => {
    await createOk({ title: 'Peso 1', weight: 1 });
    await createOk({ title: 'Peso 5', weight: 5 });
    await createOk({ title: 'Peso 3' });

    const response = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks?sort=weight',
      headers: { cookie },
    });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(
      response.json<{ items: TaskBody[] }>().items.map((item) => item.title),
      ['Peso 5', 'Peso 3', 'Peso 1'],
    );
  });

  it('rechaza un cursor manipulado con 400', async () => {
    const response = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks?cursor=no-es-un-cursor',
      headers: { cookie },
    });
    assert.equal(response.statusCode, 400);
    assert.deepEqual(
      response.json().fieldErrors.map((item: { field: string }) => item.field),
      ['cursor'],
    );
  });

  it('obtiene una tarea propia y responde 404 si es ajena o no existe (CA-09)', async () => {
    const task = await createOk({ title: 'Mia' });

    const own = await fixture.app.inject({
      method: 'GET',
      url: `/api/tasks/${task.id}`,
      headers: { cookie },
    });
    assert.equal(own.statusCode, 200);
    assert.equal(own.json().title, 'Mia');

    const foreign = await fixture.app.inject({
      method: 'GET',
      url: `/api/tasks/${task.id}`,
      headers: { cookie: otherCookie },
    });
    assert.equal(foreign.statusCode, 404);
    assert.equal(foreign.json().code, 'TASK_NOT_FOUND');
    assert.equal(foreign.json().message, 'La tarea no existe o ya no esta disponible.');

    const unknown = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks/00000000-0000-4000-8000-000000000000',
      headers: { cookie },
    });
    assert.equal(unknown.statusCode, 404);
    assert.equal(unknown.json().code, 'TASK_NOT_FOUND');
  });

  it('edita una tarea pendiente, incrementa version y aplica la ultima escritura (CA-16)', async () => {
    const task = await createOk({ title: 'Original', dueDate: '2026-11-20', weight: 2 });

    const first = await fixture.app.inject({
      method: 'PATCH',
      url: `/api/tasks/${task.id}`,
      headers: { cookie },
      payload: { title: 'Editada por A', weight: 4 },
    });
    assert.equal(first.statusCode, 200);
    const afterFirst = first.json<TaskBody>();
    assert.equal(afterFirst.title, 'Editada por A');
    assert.equal(afterFirst.weight, 4);
    assert.equal(afterFirst.version, 2);

    const second = await fixture.app.inject({
      method: 'PATCH',
      url: `/api/tasks/${task.id}`,
      headers: { cookie },
      payload: { title: 'Editada por B (ultima)' },
    });
    assert.equal(second.statusCode, 200);
    const afterSecond = second.json<TaskBody>();
    assert.equal(afterSecond.title, 'Editada por B (ultima)');
    assert.equal(afterSecond.weight, 4);
    assert.equal(afterSecond.version, 3);
    assert.equal(
      fixture.taskRepository.find(task.id)?.title,
      'Editada por B (ultima)',
    );
  });

  it('permite limpiar la fecha limite con dueDate null', async () => {
    const task = await createOk({ title: 'Con fecha', dueDate: '2026-11-20' });

    const response = await fixture.app.inject({
      method: 'PATCH',
      url: `/api/tasks/${task.id}`,
      headers: { cookie },
      payload: { dueDate: null },
    });

    assert.equal(response.statusCode, 200);
    assert.equal(response.json().dueDate, null);
  });

  it('rechaza un PATCH sin campos y con campos extra', async () => {
    const task = await createOk({ title: 'Tarea' });

    const empty = await fixture.app.inject({
      method: 'PATCH',
      url: `/api/tasks/${task.id}`,
      headers: { cookie },
      payload: {},
    });
    assert.equal(empty.statusCode, 400);

    const extra = await fixture.app.inject({
      method: 'PATCH',
      url: `/api/tasks/${task.id}`,
      headers: { cookie },
      payload: { title: 'Nueva', version: 9 },
    });
    assert.equal(extra.statusCode, 400);
    assert.deepEqual(
      extra.json().fieldErrors.map((item: { field: string }) => item.field),
      ['version'],
    );
  });

  it('editar una tarea ajena responde 404 y no la modifica (CA-09)', async () => {
    const task = await createOk({ title: 'De Ana' });

    const response = await fixture.app.inject({
      method: 'PATCH',
      url: `/api/tasks/${task.id}`,
      headers: { cookie: otherCookie },
      payload: { title: 'Secuestrada' },
    });

    assert.equal(response.statusCode, 404);
    assert.equal(fixture.taskRepository.find(task.id)?.title, 'De Ana');
  });

  it('completar guarda la fecha y hora de cierre e incrementa version (P-17)', async () => {
    const task = await createOk({ title: 'Comprar pan' });
    fixture.clock.advance(60_000);
    const expected = fixture.clock.now().toISOString();

    const response = await fixture.app.inject({
      method: 'POST',
      url: `/api/tasks/${task.id}/complete`,
      headers: { cookie },
    });

    assert.equal(response.statusCode, 200);
    const completed = response.json<TaskBody>();
    assert.equal(completed.completedAt, expected);
    assert.equal(completed.version, 2);

    const pending = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks',
      headers: { cookie },
    });
    assert.equal(pending.json<{ items: TaskBody[] }>().items.length, 0);
  });

  it('completar dos veces es idempotente: conserva completedAt y version (S-06)', async () => {
    const task = await createOk({ title: 'Comprar pan' });

    const first = await fixture.app.inject({
      method: 'POST',
      url: `/api/tasks/${task.id}/complete`,
      headers: { cookie },
    });
    const firstBody = first.json<TaskBody>();

    fixture.clock.advance(60_000);
    const second = await fixture.app.inject({
      method: 'POST',
      url: `/api/tasks/${task.id}/complete`,
      headers: { cookie },
    });

    assert.equal(second.statusCode, 200);
    const secondBody = second.json<TaskBody>();
    assert.equal(secondBody.completedAt, firstBody.completedAt);
    assert.equal(secondBody.version, firstBody.version);
  });

  it('editar una tarea completada responde 400 TASK_COMPLETED (S-27, P-14)', async () => {
    const task = await createOk({ title: 'Completada' });
    await fixture.app.inject({
      method: 'POST',
      url: `/api/tasks/${task.id}/complete`,
      headers: { cookie },
    });

    const response = await fixture.app.inject({
      method: 'PATCH',
      url: `/api/tasks/${task.id}`,
      headers: { cookie },
      payload: { title: 'Intento de edicion' },
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().code, 'TASK_COMPLETED');
    assert.equal(fixture.taskRepository.find(task.id)?.title, 'Completada');
  });

  it('completar una tarea ajena o inexistente responde 404 (CA-09)', async () => {
    const task = await createOk({ title: 'De Ana' });

    const foreign = await fixture.app.inject({
      method: 'POST',
      url: `/api/tasks/${task.id}/complete`,
      headers: { cookie: otherCookie },
    });
    assert.equal(foreign.statusCode, 404);
    assert.equal(fixture.taskRepository.find(task.id)?.completedAt, null);

    const unknown = await fixture.app.inject({
      method: 'POST',
      url: '/api/tasks/00000000-0000-4000-8000-000000000000/complete',
      headers: { cookie },
    });
    assert.equal(unknown.statusCode, 404);
  });

  it('borra una tarea propia y responde 404 si ya no existe (S-06)', async () => {
    const task = await createOk({ title: 'Efimera' });

    const first = await fixture.app.inject({
      method: 'DELETE',
      url: `/api/tasks/${task.id}`,
      headers: { cookie },
    });
    assert.equal(first.statusCode, 204);
    assert.equal(first.body, '');
    assert.equal(fixture.taskRepository.find(task.id), undefined);

    const second = await fixture.app.inject({
      method: 'DELETE',
      url: `/api/tasks/${task.id}`,
      headers: { cookie },
    });
    assert.equal(second.statusCode, 404);
    assert.equal(second.json().code, 'TASK_NOT_FOUND');
  });

  it('no permite borrar una tarea ajena (CA-09)', async () => {
    const task = await createOk({ title: 'De Ana' });

    const response = await fixture.app.inject({
      method: 'DELETE',
      url: `/api/tasks/${task.id}`,
      headers: { cookie: otherCookie },
    });

    assert.equal(response.statusCode, 404);
    assert.notEqual(fixture.taskRepository.find(task.id), undefined);
  });

  it('rechaza las operaciones de tareas sin sesion (401)', async () => {
    const response = await fixture.app.inject({ method: 'GET', url: '/api/tasks' });
    assert.equal(response.statusCode, 401);
    assert.equal(response.json().code, 'UNAUTHENTICATED');
  });
});

describe('tareas: guardas de acceso', () => {
  let fixture: TaskTestFixture;

  beforeEach(() => {
    fixture = createTaskTestFixture();
  });

  afterEach(async () => {
    await fixture.app.close();
  });

  async function login(email: string, password: string): Promise<string> {
    const response = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password },
    });
    assert.equal(response.statusCode, 200);
    return cookiePairFrom(response, fixture.cookieName);
  }

  it('responde 403 con contrasena temporal pendiente (FP-13)', async () => {
    seedUser(fixture.users, {
      email: 'temporal@example.local',
      password: 'temporal-123',
      mustChangePassword: true,
    });
    const cookie = await login('temporal@example.local', 'temporal-123');

    const list = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks',
      headers: { cookie },
    });
    assert.equal(list.statusCode, 403);
    assert.equal(list.json().code, 'PASSWORD_CHANGE_REQUIRED');

    const create = await fixture.app.inject({
      method: 'POST',
      url: '/api/tasks',
      headers: { cookie },
      payload: { title: 'No permitida' },
    });
    assert.equal(create.statusCode, 403);
    assert.equal(create.json().code, 'PASSWORD_CHANGE_REQUIRED');
    assert.equal(fixture.taskRepository.snapshot().length, 0);
  });

  it('el administrador no accede a tareas (403, CA-09)', async () => {
    seedUser(fixture.users, {
      email: 'admin@example.local',
      password: USER_PASSWORD,
      isAdmin: true,
    });
    const cookie = await login('admin@example.local', USER_PASSWORD);

    const response = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks',
      headers: { cookie },
    });

    assert.equal(response.statusCode, 403);
    assert.equal(response.json().code, 'TASK_ACCESS_FORBIDDEN');
  });
});
