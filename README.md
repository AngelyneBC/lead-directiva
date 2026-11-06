# LEAD at ULima – Plataforma Interna de Directiva

Plataforma interna para la directiva de LEAD at ULima.  
Incluye: Seguimiento/Bitácora (reemplazo del Excel), Calendarios multi-área, Tareas, Agenda de Directiva, Dashboard por permisos, etc.

## Stack

- **Next.js 15** (App Router) + TypeScript
- **Neon** (PostgreSQL)
- **Drizzle ORM**
- Tailwind CSS + shadcn/ui (próximo)
- Deploy en **Vercel**

## Estructura del proyecto

```
src/
├── app/                  # App Router
│   ├── (dashboard)/      # Rutas protegidas
│   ├── api/
│   └── auth/
├── components/
├── db/
│   ├── schema/           # Drizzle schema (enums, users, areas, bitácora, calendars, tasks...)
│   ├── migrations/
│   └── index.ts          # Cliente de Neon
├── lib/
│   └── utils.ts
└── types/
```

## Setup rápido

### 1. Instalar dependencias

```bash
cd lead-ulima
npm install
```

### 2. Configurar Neon

1. Crea un proyecto en https://neon.tech
2. Copia la connection string
3. Crea el archivo `.env.local`:

```bash
cp .env.example .env.local
```

Pega tu `DATABASE_URL` en `.env.local`.

### 3. Crear las tablas

Opción A – Push directo (recomendado al inicio):

```bash
npm run db:push
```

Opción B – Generar migraciones:

```bash
npm run db:generate
npm run db:migrate
```

### 4. Datos iniciales

Puedes ejecutar el script SQL completo (áreas + ciclo actual) directamente en el SQL Editor de Neon.

### 5. Desarrollo

```bash
npm run dev
```

Abre http://localhost:3000

## Roles del sistema

| Rol               | Descripción                                      |
|-------------------|--------------------------------------------------|
| `admin`           | Acceso total (tú y Chief of Staff)               |
| `presidencia`     | Yadira                                           |
| `vicepresidencia` | Tú                                               |
| `chief_of_staff`  | Adriana                                          |
| `lider`           | Jefe de Área o Director de Pilar                 |
| `sublider`        | Sublíder del área/pilar                          |
| `miembro`         | Miembro normal                                   |

Una persona puede tener **varios roles** al mismo tiempo (ej. `admin` + `vicepresidencia`).

## Próximos pasos recomendados

1. Configurar Auth (Auth.js o Clerk)
2. Crear layout del dashboard + navegación
3. Módulo **Bitácora / Seguimiento** (prioridad #1)
4. Dashboard semanal + estado de áreas
5. Calendarios + Eventos
6. Tareas

## Comandos útiles

```bash
npm run db:studio     # Abrir Drizzle Studio
npm run db:generate   # Generar migraciones
npm run db:push       # Aplicar schema a Neon
```

---

Hecho para LEAD at ULima · 2026
