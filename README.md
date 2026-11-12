# LEAD at ULima – Plataforma interna de la directiva

Calendarios multi-área, eventos, tareas, solicitudes y aprobaciones, comunicados, notificaciones,
reportes y seguimiento (bitácora). Funciona en celular y computadora.

## Stack

- **Next.js 15** (App Router, Server Actions) + TypeScript
- **Neon** (PostgreSQL) + **Drizzle ORM**
- **Auth.js v5**: inicio de sesión con Google y/o Microsoft
- Tailwind CSS 4 · lucide-react
- Deploy en **Vercel**

## Cómo funciona el acceso

Nadie se registra solo. El administrador agrega el **correo** de cada integrante en
*Administración → Usuarios* y le asigna sus roles. Esa persona entra con su cuenta de Google o
Microsoft de ese mismo correo. Si el correo no está registrado (o la cuenta está desactivada), no entra.

También puede entrar con **correo + contraseña** (útil en laptops prestadas, sin iniciar sesión en Google):

- La persona crea su contraseña desde *Iniciar sesión → "¿Primera vez con contraseña?"*: le llega un enlace por
  correo (sirve una vez y vence en 60 minutos). El admin también puede enviárselo desde su ficha de usuario.
- Las contraseñas se guardan con bcrypt; nadie puede verlas. Mínimo 8 caracteres y no puede ser una muy común.
- 5 intentos fallidos seguidos bloquean ese correo por 15 minutos.
- La casilla "dispositivo prestado" cierra la sesión sola en 8 horas.
- Si alguien cambia una contraseña que ya tenía, se cierran todas sus sesiones abiertas.
- Requiere que el envío de correos esté configurado. Se desactiva con `AUTH_PASSWORD="false"`.

### Correos cifrados

Los correos de los usuarios se guardan cifrados (AES-256-GCM) con la clave `EMAIL_KEY`, más una huella (HMAC)
para encontrarlos al iniciar sesión. Ver `src/lib/auth/email-crypto.ts`.

- `EMAIL_KEY` debe ser **la misma** en `.env.local` y en Vercel. **Guárdala en un lugar seguro**: si se pierde,
  los correos cifrados no se pueden recuperar (habría que volver a registrarlos).
- Sin `EMAIL_KEY` la app sigue funcionando con correos sin cifrar y lo avisa en *Administración → Usuarios*.
- Para cifrar los correos que ya existen: `npm run emails:cifrar` (mantiene el original), revisar que todos
  puedan entrar, y luego `npm run emails:borrar-texto` (borra el original tras comprobar cada uno).
  Ambos aceptan `--prueba` para ver qué harían sin cambiar nada (`npm run emails:cifrar -- --prueba`).

El primer administrador se define con `ADMIN_EMAILS` en `.env.local`.

### Roles

| Rol               | Alcance                | Permisos por defecto |
|-------------------|------------------------|----------------------|
| `admin`           | Toda la organización   | Todo |
| `presidencia`     | Toda la organización   | Ver todo, editar todos los calendarios y tareas, aprobar, comunicados, reportes |
| `vicepresidencia` | Toda la organización   | Igual que Presidencia |
| `lider`           | Un área                | Crear/editar eventos y tareas de su área, comunicados, reportes, seguimiento |
| `sublider`        | Un área                | Crear/editar eventos y tareas de su área |
| `miembro`         | Un área                | Ver, trabajar en sus tareas, comentar, enviar solicitudes |

Una persona puede tener varios roles (ej. Líder de Marketing + Miembro de Academia).
Cada usuario puede tener **permisos personalizados** que suman o quitan permisos al rol.

### Calendarios

- **Vista general**: junta automáticamente los eventos de todas las áreas (cada una con su color).
- **Uno por área**: se crea solo al crear el área.
- **Privados** (Presidencia, Vicepresidencia, Reuniones internas…): solo los ven las personas o roles
  con acceso (*Administración → Calendarios*), con nivel Ver / Editar / Administrar.
- Cada evento puede ser público, solo para las áreas involucradas o privado.

## Puesta en marcha

```bash
cd lead-ulima
npm install
cp .env.example .env.local     # completa DATABASE_URL, AUTH_SECRET, ADMIN_EMAILS…
npx auth secret                # genera AUTH_SECRET
npm run db:push                # crea / actualiza las tablas en Neon
npm run db:seed                # áreas, calendarios y primer admin
npm run dev
```

Abre http://localhost:3000. Con `AUTH_DEV_LOGIN="true"` (solo en desarrollo) puedes entrar
escribiendo un correo registrado, sin configurar Google.

### Google (recomendado)

1. https://console.cloud.google.com → APIs y servicios → Credenciales → *Crear ID de cliente OAuth* (aplicación web).
2. URI de redirección autorizada: `http://localhost:3000/api/auth/callback/google` y
   `https://TU-DOMINIO/api/auth/callback/google`.
3. Copia el ID y el secreto a `AUTH_GOOGLE_ID` y `AUTH_GOOGLE_SECRET`.

### Microsoft (opcional)

Para correos institucionales de Microsoft 365: registra una app en Microsoft Entra ID, con la redirección
`/api/auth/callback/microsoft-entra-id`, y completa las variables `AUTH_MICROSOFT_ENTRA_ID_*`.

### Vercel

Configura las mismas variables de entorno (sin `AUTH_DEV_LOGIN`). `vercel.json` programa
`/api/cron/reminders` una vez al día; define `CRON_SECRET`. Las alertas también se generan cada vez que
alguien abre la app.

## Módulos

| Ruta | Qué hace |
|------|----------|
| `/` | Dashboard personal: tareas, por vencer, vencidas, próximos eventos, actividad de su área, comunicados, solicitudes por atender |
| `/calendario` | Mes / semana / día, filtros por calendario, vista general |
| `/calendario/eventos/[id]` | Detalle: horario, ubicación, áreas, responsables, participantes, recordatorios, asistencia, archivos |
| `/tareas` | Mis tareas / mi área / vista general, en lista o tablero (arrastrar y soltar) |
| `/tareas/[id]` | Subtareas, comentarios, archivos, historial, estado |
| `/solicitudes` | Pedidos entre áreas y propuestas para aprobación de Presidencia/VP, con seguimiento |
| `/comunicados` | Anuncios para todos o por área (notifica a los destinatarios) |
| `/notificaciones` | Asignaciones, cambios de eventos, comunicados, recordatorios, tareas vencidas |
| `/buscar` | Buscador general: eventos, tareas, comunicados, solicitudes, documentos |
| `/historial` | Registro de actividades y modificaciones |
| `/reportes` | Avance por área, asistencia, solicitudes |
| `/reportes` → *Bitácora mensual* | PDF del mes (formato de los lineamientos de documentación). El día 1 a las 8:00 llega un correo con el enlace a Presidencia, Vicepresidencia y Chief of Staff. Logo del encabezado: `public/brand/logo-lead.png` |
| `/seguimiento` | Bitácora semanal y agenda de la directiva |
| `/admin/*` | Usuarios, áreas y accesos a calendarios |

Los archivos adjuntos (máx. 4 MB) se guardan en la base de datos. Si en el futuro se necesitan
archivos más grandes, conviene pasar a Vercel Blob.

## Comandos

```bash
npm run dev          # desarrollo
npm run build        # compilar
npm run typecheck    # revisar tipos
npm run db:push      # aplicar el schema a Neon
npm run db:seed      # datos iniciales (idempotente)
npm run db:studio    # Drizzle Studio
```

---

Hecho para LEAD at ULima · 2026
