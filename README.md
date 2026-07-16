# Backend — Sistema preventivo de mantenimiento vehicular

API REST para gestionar usuarios, vehículos, servicios de mantenimiento, notificaciones push (Expo) y analytics de mantenimiento preventivo.

Todas las rutas de la API están bajo el prefijo `/api`.

## Stack tecnológico

| Tecnología | Uso |
|---|---|
| **Node.js** (ESM) | Runtime (`"type": "module"`) |
| **TypeScript** | Tipado estático; `tsx` en desarrollo, `tsc` en build |
| **Express 5** | Servidor HTTP y routing |
| **Prisma 7** + **@prisma/adapter-mariadb** | ORM y acceso a MySQL/MariaDB |
| **Zod** | Validación de request bodies/params |
| **jsonwebtoken** | Access y refresh tokens JWT |
| **argon2** | Hash de contraseñas |
| **express-rate-limit** | Límite de intentos en signup/login |
| **cors** | CORS para clientes (web/móvil) |
| **dotenv** | Carga de variables de entorno |
| **expo-server-sdk** | Envío de notificaciones push |
| **PM2** | Proceso en producción (`ecosystem.config.cjs`) |
| **pnpm** 11.3.0 | Gestor de paquetes |

## Requisitos previos

- **Node.js** LTS (recomendado)
- **pnpm** 11.3.0 — el proyecto declara `packageManager` en `package.json`:

  ```bash
  corepack enable
  corepack prepare pnpm@11.3.0 --activate
  ```

- **MySQL** o **MariaDB** accesible (URL de conexión en `.env`)
- **PM2** (opcional, solo para producción):

  ```bash
  npm install -g pm2
  ```

- Token de **Expo** (opcional): solo si vas a enviar push notifications reales

## Configuración de entorno

Copia el ejemplo y completa los valores:

```bash
cp .env.example .env
```

| Variable | Requerida | Descripción |
|---|---|---|
| `DATABASE_URL` | Sí | Conexión MySQL, p. ej. `mysql://user:password@localhost:3306/mydb` |
| `JWT_ACCESS_SECRET` | Sí | Secreto largo y aleatorio para access tokens |
| `JWT_REFRESH_SECRET` | Sí | Secreto distinto para refresh tokens |
| `JWT_ACCESS_TTL` | No | TTL del access token (default: `15m`) |
| `JWT_REFRESH_TTL` | No | TTL del refresh token (default: `30d`) |
| `PORT` | No | Puerto del servidor (default: `3000`) |
| `NODE_ENV` | No | `development` o `production` |
| `OFFLINE_GRACE_HOURS` | No | Horas de gracia offline (default: `720`) |
| `EXPO_ACCESS_TOKEN` | No | Token de [Expo](https://expo.dev/settings/access-tokens). Omítelo si no lo usas; no dejes el valor vacío |

Sin `DATABASE_URL`, `JWT_ACCESS_SECRET` o `JWT_REFRESH_SECRET` la aplicación no arranca.

## Instalación y ejecución

### Desarrollo

```bash
pnpm install
pnpm exec prisma migrate deploy   # aplica migraciones existentes
# o, en local mientras desarrollas el schema:
# pnpm exec prisma migrate dev

pnpm dev
```

`pnpm dev` usa `tsx watch` sobre `src/index.ts`. El servidor queda en `http://localhost:3000` (o el `PORT` configurado).

Comprueba que todo responde:

```bash
curl http://localhost:3000/api/health
```

Respuesta esperada con DB conectada:

```json
{ "status": "ok", "timestamp": "...", "database": "connected" }
```

### Build y arranque (sin PM2)

```bash
pnpm build    # prisma generate + tsc → dist/
pnpm start    # node dist/index.js
```

### Producción con PM2

Despliegue completo (install, build, migraciones y PM2):

```bash
pnpm prod:deploy
```

Scripts útiles:

| Script | Acción |
|---|---|
| `pnpm pm2:start` | Arranca con env de desarrollo |
| `pnpm pm2:start:prod` | Arranca con env de producción |
| `pnpm pm2:stop` | Detiene `backend-api` |
| `pnpm pm2:restart` | Reinicia |
| `pnpm pm2:reload` | Reload sin downtime |
| `pnpm pm2:delete` | Elimina el proceso PM2 |
| `pnpm pm2:logs` | Logs en vivo |

Los logs de PM2 se escriben en `logs/pm2-out.log` y `logs/pm2-error.log`.

## Base de datos (Prisma)

- Schema: [`prisma/schema.prisma`](prisma/schema.prisma)
- Migraciones: [`prisma/migrations/`](prisma/migrations/)
- Cliente generado: `src/generated/prisma` (ignorado en git; se regenera con `prisma generate`)
- Config Prisma: [`prisma.config.ts`](prisma.config.ts) (lee `DATABASE_URL` vía dotenv)

`postinstall` y `pnpm build` ejecutan `prisma generate` automáticamente.

Modelos principales: `User`, `Vehicle`, `MaintenanceService`, `RefreshToken`, preferencias de notificación, push tokens y entregas de notificaciones.

## Estructura del proyecto

```
├── prisma/                 # Schema y migraciones
├── src/
│   ├── index.ts            # Arranque del servidor + worker de notificaciones
│   ├── app.ts              # Express: CORS, JSON, montaje /api
│   ├── jobs/
│   │   └── notification-worker.ts   # Ciclo cada 15 minutos
│   ├── lib/                # env, prisma, jwt, password, helpers
│   ├── middlewares/        # Auth (JWT)
│   ├── modules/
│   │   ├── auth/
│   │   ├── vehicles/
│   │   ├── maintenance-services/
│   │   ├── notifications/
│   │   └── analytics/
│   ├── routes/             # Router API + health
│   └── types/
├── ecosystem.config.cjs    # Configuración PM2 (app: backend-api)
├── package.json
└── tsconfig.json
```

Al iniciar, además del HTTP, se lanza un **worker de notificaciones** que corre un ciclo al arrancar y luego cada 15 minutos.

## Módulos de la API

| Prefijo | Descripción |
|---|---|
| `GET /api/health` | Salud del servicio y conexión a la base de datos |
| `/api/auth` | `POST` signup, login, refresh, logout · `GET` me |
| `/api/vehicles` | CRUD de vehículos del usuario autenticado |
| `/api/maintenance-services` | CRUD de servicios + `GET .../summary/:vehicleId` |
| `/api/notifications` | Registro/baja de push tokens y endpoint de prueba |
| `/api/users/.../notification-preferences` | Preferencias de recordatorios del usuario |
| `/api/analytics/maintenance` | Analytics de mantenimiento |

La autenticación usa JWT: el access token en las rutas protegidas y el refresh token para renovar sesión. Signup y login tienen rate limiting.

## Scripts npm/pnpm

| Script | Descripción |
|---|---|
| `pnpm dev` | Desarrollo con recarga (`tsx watch`) |
| `pnpm build` | Genera Prisma Client y compila TypeScript |
| `pnpm start` | Ejecuta el build en `dist/` |
| `pnpm prod:deploy` | Install congelado + build + migrate deploy + PM2 prod |
| `pnpm pm2:*` | Gestión del proceso PM2 (ver tabla anterior) |

## Notas

- No subas el archivo `.env` al repositorio (está en `.gitignore`).
- Para push notifications reales configura `EXPO_ACCESS_TOKEN`; sin él el resto de la API funciona con normalidad.
- El timezone por defecto de preferencias de notificación es `America/Mexico_City`.
