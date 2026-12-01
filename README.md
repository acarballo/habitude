# Habitude

Gestor personal y multiusuario de tareas para un círculo pequeño (familia, pareja, amigos). Uso en red local, pensado para móvil.

Funcionalidad actual (F-001):

- Registro y login con email y contraseña.
- Tareas puntuales con título, fecha límite opcional y peso de 1 a 5.
- Vista **Hoy**: vencidas primero, después las de hoy, con un máximo de 8 tareas. Si hay más, aparece el aviso "Hay más tareas para hoy".
- Lista de todas las pendientes, con "ver más".
- Bloqueo temporal de cuenta tras 5 intentos fallidos (15 minutos).
- Cambio de contraseña, que cierra las sesiones abiertas en otros dispositivos.
- Administrador único: desbloquea cuentas y restablece contraseñas con una contraseña temporal.

Stack: TypeScript en todo el proyecto. Backend con Node.js, Fastify 5, Prisma 6 y MySQL/MariaDB. Frontend con Angular 22. Contraseñas con argon2id.

La documentación de producto, arquitectura y decisiones está en `docs/`. El contrato de la API está en `docs/api/openapi.yaml`.

## Requisitos

- Node.js 24 o superior.
- MySQL 5.7 u 8 para desarrollo, o MariaDB 11.4 (la meta de producción).
- npm (viene con Node).

## Puesta en marcha

1. Instala las dependencias desde la raíz:

   ```bash
   npm install
   ```

2. Crea la base de datos `habitude` y un usuario dedicado en tu servidor MySQL o MariaDB (no uses root para la aplicación). Por ejemplo:

   ```sql
   CREATE DATABASE habitude CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'habitude_app'@'%' IDENTIFIED BY 'CONTRASENA_LARGA';
   GRANT ALL PRIVILEGES ON habitude.* TO 'habitude_app'@'%';
   ```

3. Crea tu archivo de configuración a partir de la plantilla:

   ```bash
   cp .env.example .env
   ```

   Edita `.env` y pon la contraseña real en `DATABASE_URL`. Define también `ADMIN_EMAIL`. `ADMIN_PASSWORD` es opcional (ver más abajo). El archivo `.env` no se versiona.

4. Aplica las migraciones de la base de datos:

   ```bash
   npm run db:migrate
   ```

5. Comprueba la conexión:

   ```bash
   npm run db:check
   ```

## Ejecución en desarrollo

Necesitas dos terminales, en la raíz del proyecto:

- **API** (puerto 3010):

  ```bash
  npm run dev
  ```

  Al arrancar por primera vez crea el administrador a partir de `ADMIN_EMAIL`. Si `ADMIN_PASSWORD` está vacía, la contraseña temporal aparece **una sola vez** en esta consola. Apúntala.

- **Interfaz web** (puerto 4200, con proxy hacia la API):

  ```bash
  npm run dev:frontend
  ```

Abre `http://localhost:4200` en el navegador (o en el móvil de la misma red, usando la IP del equipo y el puerto 4200).

## Scripts principales

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Arranca la API en desarrollo. |
| `npm run dev:frontend` | Arranca la interfaz Angular en desarrollo. |
| `npm run build` | Compila backend y frontend. |
| `npm test` | Ejecuta las pruebas de backend y frontend. |
| `npm run lint` | Linter de ambos paquetes. |
| `npm run typecheck` | Comprobación de tipos de ambos paquetes. |
| `npm run db:migrate` | Aplica las migraciones pendientes. |
| `npm run db:check` | Comprueba la conexión con la base de datos. |

## Prueba de la administración paso a paso

Esta prueba comprueba el desbloqueo de cuentas y el restablecimiento de contraseñas. Hace falta la cuenta de administrador, cuya contraseña conoces tú porque la definiste en `.env` o te la mostró la consola en el primer arranque.

**Preparación**

1. Arranca la API (`npm run dev`) y la interfaz (`npm run dev:frontend`).
2. En el navegador, abre `http://localhost:4200`.

**Paso 1: crear un usuario de prueba**

1. Pulsa "Crear una cuenta".
2. Usa un email de prueba, por ejemplo `prueba1@test.local`, y una contraseña de al menos 6 caracteres.
3. Cierra la sesión. Desde el menú, o borrando las cookies del sitio.

**Paso 2: bloquear el usuario de prueba**

1. En la pantalla de login, usa `prueba1@test.local` con una contraseña incorrecta cinco veces.
2. Al quinto intento aparece "Cuenta bloqueada temporalmente". No indica cuánto falta.

**Paso 3: iniciar sesión como administrador**

1. Inicia sesión con el email de `ADMIN_EMAIL` y su contraseña.
2. El administrador no tiene acceso a tareas. Solo verá la sección **Cuentas** y las opciones de contraseña y cierre de sesión.

**Paso 4: desbloquear la cuenta**

1. Entra en **Cuentas**.
2. Localiza `prueba1@test.local`, que aparecerá como bloqueada.
3. Pulsa **Desbloquear**. La cuenta vuelve a estar disponible.
4. Comprueba que `prueba1@test.local` ya puede iniciar sesión con su contraseña correcta.

**Paso 5: restablecer la contraseña**

1. Como administrador, en **Cuentas**, pulsa **Restablecer contraseña** en `prueba1@test.local`.
2. Aparece una contraseña temporal. **Anótala ahora**: se muestra una sola vez y no se guarda en ningún sitio.
3. Cierra la sesión del administrador.

**Paso 6: comprobar la contraseña temporal**

1. Inicia sesión como `prueba1@test.local` con la contraseña temporal.
2. La aplicación obliga a cambiarla. Mientras no lo hagas, no se muestran tareas.
3. Introduce una nueva contraseña (6 caracteres como mínimo). Al confirmar, accedes a Hoy.
4. Comprueba que la contraseña temporal ya no funciona.

**Paso 7: comprobar que las sesiones se cierran**

1. Inicia sesión como `prueba1@test.local` en dos navegadores distintos (o uno normal y uno de incógnito).
2. Cambia la contraseña desde uno de ellos.
3. En el otro, al pulsar cualquier acción, la sesión debe haber caducado y pedirá iniciar sesión de nuevo.

Si algún paso no coincide con lo descrito, anota el paso y lo que ves y repórtalo en `docs/features/F-001-tareas-y-vista-hoy/revision-qa.md`.

## Seguridad

- La aplicación está pensada para la red local. **No la expongas a internet** sin HTTPS, cabeceras de seguridad y límite de peticiones (pendientes en el Slice 8).
- Ningún secreto se versiona. `.env` está en `.gitignore`. `.env.example` solo tiene valores de ejemplo.
- Las contraseñas se guardan con argon2id. Las sesiones son tokens opacos guardados en la base de datos como hash.

## Estado y decisiones

- Estado de la funcionalidad y de las pruebas: `docs/features/F-001-tareas-y-vista-hoy/`.
- Decisiones de arquitectura: `docs/arquitectura/adr/`.
- Visión y backlog: `docs/producto/`.
- Equipo de agentes y forma de trabajo: `AGENTS.md`.
