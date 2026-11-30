import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { cookiePairFrom, seedUser } from './support/in-memory.js';
import {
  createTaskTestFixture,
  type TaskTestFixture,
} from './support/in-memory-tasks.js';

const USER_PASSWORD = 'secreto-123';
const TODAY = '2026-11-12';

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

interface TodayBody {
  date: string;
  tasks: TaskBody[];
  hasMore: boolean;
}

describe('vista Hoy: regla y contrato de GET /today', () => {
  let fixture: TaskTestFixture;
  let cookie: string;

  beforeEach(async () => {
    fixture = createTaskTestFixture(`${TODAY}T10:00:00.000Z`);
    seedUser(fixture.users, { email: 'ana@example.local', password: USER_PASSWORD });
    cookie = await login('ana@example.local');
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

  function createOk(
    payload: Record<string, unknown>,
    session: string = cookie,
  ): Promise<TaskBody> {
    return fixture.app
      .inject({ method: 'POST', url: '/api/tasks', headers: { cookie: session }, payload })
      .then((response) => {
        assert.equal(response.statusCode, 201);
        return response.json<TaskBody>();
      });
  }

  function getToday(query: string, session: string = cookie) {
    return fixture.app.inject({
      method: 'GET',
      url: `/api/today?${query}`,
      headers: { cookie: session },
    });
  }

  async function getTodayOk(date = TODAY, session: string = cookie): Promise<TodayBody> {
    const response = await getToday(`date=${date}`, session);
    assert.equal(response.statusCode, 200);
    return response.json<TodayBody>();
  }

  it('devuelve una vista vacia sin tareas vencidas ni de hoy (FA-01)', async () => {
    const view = await getTodayOk();

    assert.equal(view.date, TODAY);
    assert.deepEqual(view.tasks, []);
    assert.equal(view.hasMore, false);
  });

  it('incluye vencidas y de hoy y excluye sin fecha y futuras (CA-05)', async () => {
    const overdue = await createOk({ title: 'Vencida', dueDate: '2026-01-01', weight: 3 });
    const today = await createOk({ title: 'Hoy', dueDate: TODAY, weight: 3 });
    await createOk({ title: 'Sin fecha', weight: 5 });
    await createOk({ title: 'Futura', dueDate: '2026-12-01', weight: 5 });

    const view = await getTodayOk();

    assert.deepEqual(
      view.tasks.map((task) => task.id),
      [overdue.id, today.id],
    );
    assert.equal(view.hasMore, false);
  });

  it('excluye las tareas completadas aunque esten vencidas o sean de hoy (CL-07)', async () => {
    const completed = await createOk({ title: 'Hecha', dueDate: '2026-01-01', weight: 5 });
    const pending = await createOk({ title: 'Pendiente', dueDate: TODAY, weight: 3 });
    const complete = await fixture.app.inject({
      method: 'POST',
      url: `/api/tasks/${completed.id}/complete`,
      headers: { cookie },
    });
    assert.equal(complete.statusCode, 200);

    const view = await getTodayOk();

    assert.deepEqual(
      view.tasks.map((task) => task.id),
      [pending.id],
    );
  });

  it('ordena primero las vencidas y despues las de hoy; peso descendente en cada grupo (FP-08)', async () => {
    const overdueLow = await createOk({ title: 'Vencida 1', dueDate: '2026-01-01', weight: 1 });
    const overdueHigh = await createOk({ title: 'Vencida 5', dueDate: '2026-02-01', weight: 5 });
    const todayHigh = await createOk({ title: 'Hoy 4', dueDate: TODAY, weight: 4 });
    const todayLow = await createOk({ title: 'Hoy 2', dueDate: TODAY, weight: 2 });

    const view = await getTodayOk();

    assert.deepEqual(
      view.tasks.map((task) => task.id),
      [overdueHigh.id, overdueLow.id, todayHigh.id, todayLow.id],
    );
  });

  it('muestra como maximo 8: las de mayor peso, con aviso si hay mas (CA-06, CA-07)', async () => {
    // Pesos 5,5,4,4,4,3,3,3,2,1 repartidos entre vencidas y de hoy.
    await createOk({ title: 'Vencida 5', dueDate: '2026-01-05', weight: 5 });
    await createOk({ title: 'Vencida 4', dueDate: '2026-01-04', weight: 4 });
    await createOk({ title: 'Vencida 3', dueDate: '2026-01-03', weight: 3 });
    await createOk({ title: 'Vencida 2', dueDate: '2026-01-02', weight: 2 });
    const overdueLow = await createOk({ title: 'Vencida 1', dueDate: '2026-01-01', weight: 1 });
    await createOk({ title: 'Hoy 5', dueDate: TODAY, weight: 5 });
    await createOk({ title: 'Hoy 4a', dueDate: TODAY, weight: 4 });
    await createOk({ title: 'Hoy 4b', dueDate: TODAY, weight: 4 });
    await createOk({ title: 'Hoy 3a', dueDate: TODAY, weight: 3 });
    await createOk({ title: 'Hoy 3b', dueDate: TODAY, weight: 3 });

    const view = await getTodayOk();

    assert.equal(view.tasks.length, 8);
    assert.equal(view.hasMore, true);
    assert.deepEqual(
      view.tasks.map((task) => task.weight),
      [5, 4, 3, 5, 4, 4, 3, 3],
    );
    const ids = view.tasks.map((task) => task.id);
    assert.ok(!ids.includes(overdueLow.id), 'la de peso 1 queda fuera');
    assert.ok(
      !view.tasks.some((task) => task.title === 'Vencida 2'),
      'la de peso 2 queda fuera',
    );
    // Las vencidas seleccionadas van antes que cualquiera de hoy.
    const lastOverdueIndex = view.tasks.findLastIndex((task) => task.dueDate !== TODAY);
    const firstTodayIndex = view.tasks.findIndex((task) => task.dueDate === TODAY);
    assert.ok(lastOverdueIndex < firstTodayIndex);
  });

  it('con exactamente 8 no avisa de que hay mas (S-04)', async () => {
    for (let index = 0; index < 8; index += 1) {
      await createOk({ title: `Tarea ${index}`, dueDate: TODAY, weight: 3 });
    }

    const view = await getTodayOk();

    assert.equal(view.tasks.length, 8);
    assert.equal(view.hasMore, false);
  });

  it('desempata por fecha limite y despues por creacion (S-02, CL-15)', async () => {
    // Mismo peso y grupo: la fecha limite mas antigua primero.
    const later = await createOk({ title: 'Vencida reciente', dueDate: '2026-06-01', weight: 3 });
    const earlier = await createOk({ title: 'Vencida antigua', dueDate: '2026-01-01', weight: 3 });

    // Mismo peso y misma fecha: la creada antes primero.
    fixture.clock.advance(60_000);
    const createdFirst = await createOk({ title: 'Creada antes', dueDate: '2026-02-01', weight: 4 });
    fixture.clock.advance(60_000);
    const createdSecond = await createOk({ title: 'Creada despues', dueDate: '2026-02-01', weight: 4 });

    const view = await getTodayOk();

    assert.deepEqual(
      view.tasks.map((task) => task.id),
      [createdFirst.id, createdSecond.id, earlier.id, later.id],
    );
  });

  it('aisla las tareas por usuario (CA-09)', async () => {
    seedUser(fixture.users, { email: 'bea@example.local', password: USER_PASSWORD });
    const beaCookie = await login('bea@example.local');

    const anaTask = await createOk({ title: 'De Ana', dueDate: TODAY, weight: 3 });
    const beaTask = await createOk(
      { title: 'De Bea', dueDate: TODAY, weight: 3 },
      beaCookie,
    );

    const anaView = await getTodayOk();
    const beaView = await getTodayOk(TODAY, beaCookie);

    assert.deepEqual(
      anaView.tasks.map((task) => task.id),
      [anaTask.id],
    );
    assert.deepEqual(
      beaView.tasks.map((task) => task.id),
      [beaTask.id],
    );
  });

  it('valida que date sea obligatorio (400)', async () => {
    const response = await getToday('');

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().code, 'VALIDATION_ERROR');
    assert.deepEqual(
      response.json().fieldErrors.map((item: { field: string }) => item.field),
      ['date'],
    );
  });

  it('rechaza fechas con formato o calendario invalidos (400)', async () => {
    for (const date of ['20-11-2026', '2026-13-01', '2026-02-30', 'no-es-fecha']) {
      const response = await getToday(`date=${date}`);
      assert.equal(response.statusCode, 400, `date ${date} debe rechazarse`);
      assert.equal(response.json().code, 'VALIDATION_ERROR');
      assert.deepEqual(response.json().fieldErrors, [
        { field: 'date', message: 'La fecha no es valida.' },
      ]);
    }
  });

  it('la validacion de calendario del servicio rechaza fechas inexistentes (defensa en dominio)', async () => {
    const ana = await fixture.users.findByEmail('ana@example.local');
    assert.ok(ana !== null);

    await assert.rejects(
      () => fixture.today.get(ana.id, '2026-02-30'),
      (error: { statusCode?: number; code?: string; fieldErrors?: unknown }) => {
        assert.equal(error.statusCode, 400);
        assert.equal(error.code, 'VALIDATION_ERROR');
        assert.deepEqual(error.fieldErrors, [
          { field: 'date', message: 'La fecha no es valida.' },
        ]);
        return true;
      },
    );
  });

  it('rechaza parametros de query no declarados (400)', async () => {    const response = await getToday(`date=${TODAY}&limit=5`);

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().code, 'VALIDATION_ERROR');
    assert.deepEqual(
      response.json().fieldErrors.map((item: { field: string }) => item.field),
      ['limit'],
    );
  });

  it('exige sesion valida (401)', async () => {
    const response = await fixture.app.inject({
      method: 'GET',
      url: `/api/today?date=${TODAY}`,
    });

    assert.equal(response.statusCode, 401);
    assert.equal(response.json().code, 'UNAUTHENTICATED');
  });

  it('rechaza con 403 si hay contrasena temporal pendiente (FP-13)', async () => {
    seedUser(fixture.users, {
      email: 'temporal@example.local',
      password: 'temporal-123',
      mustChangePassword: true,
    });
    const temporalCookie = await loginWith('temporal@example.local', 'temporal-123');

    const response = await getToday(`date=${TODAY}`, temporalCookie);

    assert.equal(response.statusCode, 403);
    assert.equal(response.json().code, 'PASSWORD_CHANGE_REQUIRED');
  });

  it('el administrador recibe 403 TASK_ACCESS_FORBIDDEN', async () => {
    seedUser(fixture.users, {
      email: 'admin@example.local',
      password: USER_PASSWORD,
      isAdmin: true,
    });
    const adminCookie = await login('admin@example.local');

    const response = await getToday(`date=${TODAY}`, adminCookie);

    assert.equal(response.statusCode, 403);
    assert.equal(response.json().code, 'TASK_ACCESS_FORBIDDEN');
  });

  async function loginWith(email: string, password: string): Promise<string> {
    const response = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password },
    });
    assert.equal(response.statusCode, 200);
    return cookiePairFrom(response, fixture.cookieName);
  }
});
