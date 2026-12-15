<p align="center">
  <img src="public/brand/logo-lead.png" alt="LEAD at ULima" width="120">
</p>

<h1 align="center">LeadSpace</h1>

<p align="center">
  Plataforma interna de la directiva de <strong>LEAD at ULima</strong>.<br>
  Calendarios, tareas, solicitudes, comunicados, notificaciones por correo, reportes y bitácora, en celular y computadora.
</p>

> **Repositorio privado.** Este README explica qué hace la plataforma y cómo funciona por dentro, para quien
> no tenga acceso a la app. Las capturas usan datos de prueba.

## Contenido

- [Capturas](#capturas)
- [Qué hace](#qué-hace)
- [Cómo funciona por dentro](#cómo-funciona-por-dentro)
- [Acceso y roles](#acceso-y-roles)
- [Notificaciones y correos](#notificaciones-y-correos)
- [Puesta en marcha](#puesta-en-marcha)
- [Variables de entorno](#variables-de-entorno)
- [Módulos](#módulos)
- [Seguridad](#seguridad)
- [Comandos](#comandos)

## Capturas

| Inicio | Calendario |
|:---:|:---:|
| ![Dashboard personal](docs/capturas/inicio.png) | ![Calendario con la vista general de todas las áreas](docs/capturas/calendario.png) |
| **Tareas (tablero)** | **Solicitudes** |
| ![Tablero de tareas con arrastrar y soltar](docs/capturas/tareas.png) | ![Solicitudes entre áreas](docs/capturas/solicitudes.png) |
| **Comunicados** | **Bitácora mensual (PDF)** |
| ![Comunicados con reacciones y encuestas](docs/capturas/comunicados.png) | ![PDF de la bitácora mensual](docs/capturas/bitacora-pdf.png) |
| **Correo de notificación** | **Resumen de progreso** |
| ![Correo que llega al asignar una tarea](docs/capturas/correo.png) | ![Resumen del progreso del equipo](docs/capturas/progreso.png) |

<sub>Cómo tomar o reemplazar las capturas: ver [docs/capturas/README.md](docs/capturas/README.md).</sub>

## Qué hace

**Para cada integrante**
- Un **inicio** con sus tareas, lo que vence pronto, los próximos eventos, los comunicados y las solicitudes por atender.
- **Calendario** de mes, semana o día. Puede suscribirse desde Google Calendar con un enlace personal y ver ahí sus eventos y tareas.
- **Tareas** en lista o tablero (arrastrar y soltar), con subtareas, comentarios, archivos e historial. Las tareas terminadas pasan a revisión del líder, que las aprueba o las devuelve.
- **Solicitudes** a otras áreas, a la directiva o a una persona: pedir apoyo, difusión o colaboración, y seguir su estado.
- **Comunicados** con reacciones, comentarios y encuestas.
- **Notificaciones** en la app y por correo. La pantalla se actualiza sola cuando alguien cambia algo; no hace falta recargar.

**Para líderes de área**
- Página del área con su conformación, subáreas (frentes y cupos), pendientes y actividad reciente.
- Crear eventos y tareas del área, y aprobar las tareas terminadas.

**Para la directiva (Presidencia, Vicepresidencia, Chief of Staff)**
- Vista general de todas las áreas, aprobación de propuestas y reportes de avance, asistencia y solicitudes.
- **Bitácora** semanal por área, agenda de la directiva y evolución de cada área semana a semana.
- **Bitácora mensual en PDF**, con el formato de los lineamientos de documentación. Llega por correo el día 1 de cada mes.
- **Resumen semanal** por correo cada lunes.

**Para administración**
- Alta de personas una por una o **en bloque desde Excel**, con vista previa de errores antes de crear nada.
- Roles, permisos personalizados, áreas, accesos a calendarios privados y limpieza de notificaciones antiguas.

## Cómo funciona por dentro

```mermaid
flowchart LR
  U["Integrantes<br/>(celular o compu)"] -->|Google · Microsoft · contraseña| APP["LeadSpace<br/>Next.js en Vercel"]
  APP <--> DB[("Neon<br/>PostgreSQL")]
  APP -->|correos| MAIL{"Proveedor de correo"}
  MAIL --> GAS["Google Apps Script<br/>(desde Gmail)"]
  MAIL --> RS["Resend<br/>(dominio propio)"]
  CRON["Vercel Cron (1 vez al día)<br/>GitHub Actions (cada 15 min)"] -->|/api/cron/reminders| APP
  GC["Google Calendar"] -->|enlace .ics personal| APP
```

| Pieza | Para qué |
|-------|----------|
| **Next.js 15** (App Router, Server Actions) + TypeScript | La app completa: páginas y lógica en el servidor |
| **Neon** (PostgreSQL) + **Drizzle ORM** | Base de datos. Los adjuntos (máx. 4 MB) también se guardan aquí |
| **Auth.js v5** | Inicio de sesión con Google, Microsoft o correo + contraseña |
| **Resend** o **Google Apps Script** | Envío de correos de notificaciones, recordatorios y reportes |
| **@react-pdf/renderer** | Genera el PDF de la bitácora mensual |
| **Tiptap** | Editor de texto con formato (comunicados, descripciones) |
| **Tailwind CSS 4** · lucide-react | Estilos e íconos |
| **Vercel** + **GitHub Actions** | Hosting y tareas programadas |

**Flujo de una notificación.** Cuando alguien asigna una tarea, publica un comunicado o cambia un evento,
la app guarda una notificación para cada persona involucrada. Si hay un proveedor de correo configurado, el correo se
envía después de responder, para no hacer esperar a quien hizo el cambio. Cada notificación se envía una sola vez:
la app marca la hora de envío, y la tarea programada reintenta las que fallaron en los últimos 3 días.

**Tareas programadas.** `/api/cron/reminders` genera los recordatorios de eventos y tareas por vencer, envía los
correos pendientes, el resumen semanal (lunes desde las 7:00, hora de Lima) y el aviso de la bitácora mensual
(día 1 desde las 8:00). Vercel gratis solo permite llamarla una vez al día, así que un workflow de GitHub Actions
([`.github/workflows/recordatorios.yml`](.github/workflows/recordatorios.yml)) la llama cada 15 minutos. Además,
cada persona recibe sus alertas al abrir la app.

## Acceso y roles

Nadie se registra solo. El administrador agrega el **correo** de cada integrante en
*Administración → Usuarios* y le asigna sus roles. Esa persona entra con su cuenta de Google o
Microsoft de ese mismo correo. Si el correo no está registrado (o la cuenta está desactivada), no entra.
Al crear la cuenta le llega un correo de bienvenida con el botón para entrar (nunca incluye contraseñas).

El primer administrador se define con `ADMIN_EMAILS` en `.env.local`.

### Correo + contraseña

Útil en laptops prestadas, sin iniciar sesión en Google:

- La persona crea su contraseña desde *Iniciar sesión → "¿Primera vez con contraseña?"*: le llega un enlace por
  correo (sirve una vez y vence en 60 minutos). El admin también puede enviárselo desde su ficha de usuario.
- Las contraseñas se guardan con bcrypt; nadie puede verlas. Mínimo 8 caracteres y no puede ser una muy común.
- 5 intentos fallidos seguidos bloquean ese correo por 15 minutos.
- La casilla "dispositivo prestado" cierra la sesión sola en 8 horas.
- Si alguien cambia una contraseña que ya tenía, se cierran todas sus sesiones abiertas.
- **Requiere un proveedor de correo** ([ver abajo](#notificaciones-y-correos)). Se desactiva con `AUTH_PASSWORD="false"`.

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
- **Google Calendar**: en *Calendario → Agregar a Google Calendar* cada persona copia su enlace `.ics` personal.
  El enlace va firmado con `AUTH_SECRET` y solo muestra lo que esa persona puede ver.

## Notificaciones y correos

Las notificaciones siempre aparecen en la app (`/notificaciones`). Para que **también lleguen por correo**,
configura **uno** de estos dos proveedores. Si están los dos, se usa Apps Script. Sin ninguno, no se envían correos y
el inicio de sesión con contraseña no funciona.

| | Google Apps Script | Resend |
|---|---|---|
| Envía desde | Una cuenta de Gmail (ej. la de LEAD) | Un dominio propio (ej. `avisos@lead-ulima.pe`) |
| Necesita dominio | No | Sí, verificado en resend.com |
| Límite | Unos 100 correos al día con una cuenta gratuita de Gmail | Según el plan de Resend |
| Variables | `EMAIL_WEBHOOK_URL`, `EMAIL_WEBHOOK_SECRET` | `RESEND_API_KEY`, `EMAIL_FROM` |
| Código | [`scripts/apps-script-email.gs`](scripts/apps-script-email.gs) | [`src/lib/services/email.ts`](src/lib/services/email.ts) |

### Opción A: Google Apps Script (sin dominio)

1. Entra a https://script.google.com con la cuenta de Gmail que enviará los correos → *Nuevo proyecto*.
2. Pega el contenido de [`scripts/apps-script-email.gs`](scripts/apps-script-email.gs) y cambia `SECRET` por una clave larga.
3. *Implementar → Nueva implementación → Aplicación web*. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier usuario**.
4. Copia la URL que termina en `/exec` a `EMAIL_WEBHOOK_URL`, y la clave a `EMAIL_WEBHOOK_SECRET`.

Si cambias el script: *Gestionar implementaciones → editar → Nueva versión*, para que la misma URL use el código nuevo.
Abrir la URL `/exec` en el navegador muestra cuántos correos quedan hoy.

### Opción B: Resend (con dominio propio)

1. Crea una cuenta en https://resend.com y verifica tu dominio (registros DNS que te indica Resend).
2. Crea una API key y ponla en `RESEND_API_KEY`.
3. Define el remitente en `EMAIL_FROM`, con un correo de ese dominio: `"LEAD ULima <avisos@tudominio.com>"`.

Con el remitente de prueba `onboarding@resend.dev` los correos solo llegan al dueño de la cuenta de Resend, y un
remitente `@gmail.com` no funciona.

### Probar el envío

Con sesión de administrador, abre `/api/email/test`: te envía un correo a ti y muestra qué proveedor se usó y la
respuesta exacta del servicio.

### Qué llega por correo

Asignaciones de tareas, tareas devueltas o aprobadas, cambios de eventos, recordatorios, tareas vencidas, solicitudes,
comunicados, bienvenida a cuentas nuevas, enlaces para crear contraseña, el resumen semanal y la bitácora mensual
(estos dos, solo a la directiva).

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

### Vercel y recordatorios

1. Configura en Vercel las mismas variables de entorno (sin `AUTH_DEV_LOGIN`) y define `CRON_SECRET`.
   `vercel.json` programa `/api/cron/reminders` una vez al día.
2. Para recordatorios cada 15 minutos, en GitHub → *Settings → Secrets and variables → Actions* crea:
   - `APP_URL`: la URL de producción, sin `/` al final.
   - `CRON_SECRET`: el mismo valor que en Vercel.

## Variables de entorno

| Variable | Obligatoria | Para qué |
|----------|:---:|----------|
| `DATABASE_URL` | Sí | Conexión a Neon |
| `AUTH_SECRET` | Sí | Firma de sesiones y de los enlaces de Google Calendar |
| `ADMIN_EMAILS` | Sí | Primeros administradores, separados por coma |
| `NEXT_PUBLIC_APP_URL` | Sí | URL de la app; se usa en los enlaces de los correos |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Recomendada | Entrar con Google |
| `AUTH_MICROSOFT_ENTRA_ID_*` | No | Entrar con Microsoft 365 |
| `EMAIL_KEY` | Recomendada | Cifra los correos de los usuarios en la base ([ver Seguridad](#seguridad)) |
| `EMAIL_WEBHOOK_URL` / `EMAIL_WEBHOOK_SECRET` | Una de las dos opciones | Correos vía Google Apps Script |
| `RESEND_API_KEY` / `EMAIL_FROM` | Una de las dos opciones | Correos vía Resend |
| `CRON_SECRET` | En producción | Protege `/api/cron/reminders` |
| `AUTH_PASSWORD` | No | `"false"` desactiva correo + contraseña |
| `AUTH_DEV_LOGIN` | Solo desarrollo | Entrar escribiendo un correo registrado |

La plantilla completa está en [`.env.example`](.env.example).

## Módulos

| Ruta | Qué hace |
|------|----------|
| `/` | Dashboard personal: tareas, por vencer, vencidas, próximos eventos, actividad de su área, comunicados, solicitudes por atender |
| `/calendario` | Mes / semana / día, filtros por calendario, vista general |
| `/calendario/eventos/[id]` | Detalle: horario, ubicación, áreas, responsables, participantes, recordatorios, asistencia, archivos |
| `/calendario/suscribir` | Enlace personal para ver el calendario en Google Calendar |
| `/tareas` | Mis tareas / mi área / vista general, en lista o tablero (arrastrar y soltar), y cola de revisión |
| `/tareas/[id]` | Subtareas, comentarios, archivos, historial, estado |
| `/solicitudes` | Pedidos entre áreas y propuestas para aprobación de Presidencia/VP, con seguimiento |
| `/comunicados` | Anuncios para todos o por área, con reacciones, comentarios y encuestas |
| `/areas` | Áreas (o *Mi área*): conformación, subáreas, pendientes y actividad reciente |
| `/notificaciones` | Asignaciones, cambios de eventos, comunicados, recordatorios, tareas vencidas |
| `/buscar` | Buscador general: eventos, tareas, comunicados, solicitudes, documentos |
| `/historial` | Registro de actividades y modificaciones |
| `/reportes` | Avance por área, asistencia, solicitudes |
| `/reportes` → *Bitácora mensual* | PDF del mes. El día 1 a las 8:00 llega un correo con el enlace a Presidencia, Vicepresidencia y Chief of Staff. Logo del encabezado: `public/brand/logo-lead.png` |
| `/seguimiento` | Bitácora semanal por área, agenda de la directiva y evolución por semana |
| `/cuenta` | Datos personales y formas de entrar (Google, Microsoft, contraseña) |
| `/admin/usuarios` | Alta de personas, roles, permisos, carga masiva desde Excel |
| `/admin/areas` · `/admin/calendarios` | Áreas y accesos a calendarios privados |
| `/admin/notificaciones` | Limpieza de notificaciones antiguas (solo admin) |

Los archivos adjuntos (máx. 4 MB) se guardan en la base de datos. Si en el futuro se necesitan
archivos más grandes, conviene pasar a Vercel Blob.

## Seguridad

- **Correos cifrados.** Los correos de los usuarios se guardan cifrados (AES-256-GCM) con la clave `EMAIL_KEY`, más
  una huella (HMAC) para encontrarlos al iniciar sesión. Ver [`src/lib/auth/email-crypto.ts`](src/lib/auth/email-crypto.ts).
  - `EMAIL_KEY` debe ser **la misma** en `.env.local` y en Vercel. **Guárdala en un lugar seguro**: si se pierde,
    los correos cifrados no se pueden recuperar (habría que volver a registrarlos).
  - Sin `EMAIL_KEY` la app sigue funcionando con correos sin cifrar y lo avisa en *Administración → Usuarios*.
  - Para cifrar los correos que ya existen: `npm run emails:cifrar` (mantiene el original), revisar que todos
    puedan entrar, y luego `npm run emails:borrar-texto` (borra el original tras comprobar cada uno).
    Ambos aceptan `--prueba` para ver qué harían sin cambiar nada (`npm run emails:cifrar -- --prueba`).
- **Contraseñas** con bcrypt, bloqueo tras 5 intentos y cierre de sesiones al cambiarla.
- **Código en producción** sin mapas de código fuente ni `console.log`, y sin anunciar que usa Next.js.
- **Cabeceras** que impiden mostrar la app dentro de otra página (clickjacking) y obligan a usar HTTPS. Ver
  [`next.config.ts`](next.config.ts).
- **Enlaces firmados**: el enlace del calendario `.ics` no se puede adivinar, y el de crear contraseña sirve una sola vez.

## Comandos

```bash
npm run dev                  # desarrollo
npm run build                # compilar
npm run typecheck            # revisar tipos
npm run db:push              # aplicar el schema a Neon
npm run db:seed              # datos iniciales (idempotente)
npm run db:studio            # Drizzle Studio
npm run emails:cifrar        # cifrar correos existentes (acepta -- --prueba)
npm run emails:borrar-texto  # borrar los correos sin cifrar tras comprobarlos
```

---

Hecho para LEAD at ULima · 2026
