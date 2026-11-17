-- ============================================================================
-- LEAD at ULima · Puesta al día de la base de datos (Neon)
-- Pegar completo en el SQL Editor de Neon y ejecutar.
--
-- Solo AGREGA lo que falta respecto al esquema del código (src/db/schema):
-- no borra ni renombra nada. Se puede ejecutar varias veces sin duplicar.
-- ============================================================================

BEGIN;

-- 1. Tipos (enums) que faltan ------------------------------------------------
DO $$ BEGIN
  CREATE TYPE access_level AS ENUM ('ver', 'editar', 'administrar');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE attendance_status AS ENUM ('presente', 'tarde', 'ausente', 'justificado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Visibilidad "Líderes y directiva" para eventos
ALTER TYPE event_visibility ADD VALUE IF NOT EXISTS 'lideres';

-- Correo de notificaciones: marca de envío
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS emailed_at timestamptz;

-- Eventos repetidos
ALTER TABLE events ADD COLUMN IF NOT EXISTS series_id  uuid;
ALTER TABLE events ADD COLUMN IF NOT EXISTS recurrence text;
CREATE INDEX IF NOT EXISTS events_series_idx ON events (series_id);

-- Subáreas de cada área y sus integrantes
CREATE TABLE IF NOT EXISTS subareas (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  area_id          uuid NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
  name             text NOT NULL,
  purpose          text,
  responsibilities text,
  deliverable      text,
  slots            integer,
  sort_order       integer NOT NULL DEFAULT 0,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subareas_area_idx ON subareas (area_id);
CREATE TABLE IF NOT EXISTS subarea_members (
  subarea_id uuid NOT NULL REFERENCES subareas(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_lead    boolean NOT NULL DEFAULT false,
  PRIMARY KEY (subarea_id, user_id)
);

-- Tareas por subárea
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS subarea_id uuid REFERENCES subareas(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS tasks_subarea_idx ON tasks (subarea_id);

-- 2. Columnas que faltan en tablas existentes -------------------------------
ALTER TABLE tasks              ADD COLUMN IF NOT EXISTS is_private    boolean NOT NULL DEFAULT false;
ALTER TABLE events             ADD COLUMN IF NOT EXISTS updated_by    uuid REFERENCES users(id);
ALTER TABLE event_participants ADD COLUMN IF NOT EXISTS attendance    attendance_status;
ALTER TABLE event_participants ADD COLUMN IF NOT EXISTS attendance_at timestamptz;

-- 3. Tablas que faltan -------------------------------------------------------

-- Acceso a calendarios (por persona o por rol)
CREATE TABLE IF NOT EXISTS calendar_access (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  calendar_id uuid NOT NULL REFERENCES calendars(id) ON DELETE CASCADE,
  user_id     uuid REFERENCES users(id) ON DELETE CASCADE,
  role        user_role,
  level       access_level NOT NULL DEFAULT 'ver',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS calendar_access_calendar_idx ON calendar_access (calendar_id);

-- Adjuntos (tareas, eventos, comunicados, solicitudes)
CREATE TABLE IF NOT EXISTS attachments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL,
  entity_id   uuid NOT NULL,
  file_name   text NOT NULL,
  mime_type   text NOT NULL,
  size        integer NOT NULL,
  uploaded_by uuid REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attachments_entity_idx ON attachments (entity_type, entity_id);

-- Contenido de los adjuntos (base64)
CREATE TABLE IF NOT EXISTS file_blobs (
  attachment_id uuid PRIMARY KEY REFERENCES attachments(id) ON DELETE CASCADE,
  data          text NOT NULL
);

-- Comunicados (area_id NULL = para toda la organización)
CREATE TABLE IF NOT EXISTS announcements (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title      text NOT NULL,
  body       text NOT NULL,
  area_id    uuid REFERENCES areas(id) ON DELETE CASCADE,
  pinned     boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Historial de actividades
CREATE TABLE IF NOT EXISTS activity_log (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  action      text NOT NULL,
  entity_type text NOT NULL,
  entity_id   uuid,
  summary     text NOT NULL,
  area_id     uuid REFERENCES areas(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_created_idx ON activity_log (created_at);
CREATE INDEX IF NOT EXISTS activity_entity_idx  ON activity_log (entity_type, entity_id);

-- 4. Restricciones e índices que faltan -------------------------------------
DO $$ BEGIN
  ALTER TABLE users ADD CONSTRAINT users_email_unique UNIQUE (email);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE areas ADD CONSTRAINT areas_name_unique UNIQUE (name);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE areas ADD CONSTRAINT areas_slug_unique UNIQUE (slug);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

-- Necesario para guardar el estado semanal de las áreas desde la Bitácora
CREATE UNIQUE INDEX IF NOT EXISTS area_weekly_unique ON area_weekly_status (cycle_id, area_id, week_number);
CREATE UNIQUE INDEX IF NOT EXISTS user_roles_unique  ON user_roles (user_id, role, area_id);

CREATE INDEX IF NOT EXISTS events_start_idx  ON events (start_at);
CREATE INDEX IF NOT EXISTS tasks_parent_idx  ON tasks (parent_task_id);
CREATE INDEX IF NOT EXISTS tasks_area_idx    ON tasks (area_id);

-- 5. Calendarios base (hoy la tabla calendars está vacía) --------------------
-- Calendario general
INSERT INTO calendars (name, type, color)
SELECT 'General LEAD', 'general', '#4F46E5'
WHERE NOT EXISTS (SELECT 1 FROM calendars WHERE type = 'general');

-- Un calendario por área (toma el color del área)
INSERT INTO calendars (name, type, area_id)
SELECT a.name, 'area', a.id
FROM areas a
WHERE NOT EXISTS (SELECT 1 FROM calendars c WHERE c.type = 'area' AND c.area_id = a.id);

-- Calendarios privados, con acceso de edición para los roles indicados
WITH privados(name, color, roles) AS (
  VALUES
    ('Presidencia',        '#18181B', ARRAY['presidencia']::user_role[]),
    ('Vicepresidencia',    '#3F3F46', ARRAY['vicepresidencia']::user_role[]),
    ('Reuniones internas', '#71717A', ARRAY['presidencia', 'vicepresidencia']::user_role[])
),
nuevos AS (
  INSERT INTO calendars (name, type, color)
  SELECT p.name, 'private', p.color
  FROM privados p
  WHERE NOT EXISTS (SELECT 1 FROM calendars c WHERE c.type = 'private' AND c.name = p.name)
  RETURNING id, name
)
INSERT INTO calendar_access (calendar_id, role, level)
SELECT n.id, unnest(p.roles), 'editar'
FROM nuevos n
JOIN privados p ON p.name = n.name;

-- Solicitudes dirigidas a una persona
ALTER TABLE requests ADD COLUMN IF NOT EXISTS to_user_id uuid REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS requests_to_user_idx ON requests (to_user_id);

-- Varios destinatarios: comunicados y solicitudes a varias áreas y/o roles de la directiva
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS area_ids uuid[]      NOT NULL DEFAULT '{}'::uuid[];
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS roles    user_role[] NOT NULL DEFAULT '{}'::user_role[];
ALTER TABLE requests      ADD COLUMN IF NOT EXISTS to_area_ids uuid[]      NOT NULL DEFAULT '{}'::uuid[];
ALTER TABLE requests      ADD COLUMN IF NOT EXISTS to_roles    user_role[] NOT NULL DEFAULT '{}'::user_role[];
-- Copia el destino antiguo (un solo área / rol) a las listas nuevas
UPDATE announcements SET area_ids = ARRAY[area_id] WHERE area_id IS NOT NULL AND cardinality(area_ids) = 0;
UPDATE requests SET to_area_ids = ARRAY[to_area_id] WHERE to_area_id IS NOT NULL AND cardinality(to_area_ids) = 0;
UPDATE requests SET to_roles = ARRAY[to_role] WHERE to_role IS NOT NULL AND cardinality(to_roles) = 0;

-- "Me gusta" en comunicados
CREATE TABLE IF NOT EXISTS announcement_reactions (
  announcement_id uuid NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, user_id)
);

-- Comentarios en comunicados
CREATE TABLE IF NOT EXISTS announcement_comments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id uuid NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id         uuid REFERENCES users(id) ON DELETE SET NULL,
  content         text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz
);
ALTER TABLE announcement_comments ADD COLUMN IF NOT EXISTS updated_at timestamptz;
CREATE INDEX IF NOT EXISTS announcement_comments_ann_idx ON announcement_comments (announcement_id, created_at);

-- Comunicados: enlaces, respuestas en hilo y encuestas
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS links jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE announcement_comments ADD COLUMN IF NOT EXISTS parent_id   uuid REFERENCES announcement_comments(id) ON DELETE CASCADE;
ALTER TABLE announcement_comments ADD COLUMN IF NOT EXISTS reply_to_id uuid REFERENCES announcement_comments(id) ON DELETE SET NULL;
CREATE TABLE IF NOT EXISTS announcement_polls (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id uuid NOT NULL UNIQUE REFERENCES announcements(id) ON DELETE CASCADE,
  question        text NOT NULL,
  multiple        boolean NOT NULL DEFAULT false,
  anonymous       boolean NOT NULL DEFAULT false,
  closed          boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS announcement_poll_options (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id    uuid NOT NULL REFERENCES announcement_polls(id) ON DELETE CASCADE,
  label      text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS announcement_poll_options_poll_idx ON announcement_poll_options (poll_id);
CREATE TABLE IF NOT EXISTS announcement_poll_votes (
  poll_id    uuid NOT NULL REFERENCES announcement_polls(id) ON DELETE CASCADE,
  option_id  uuid NOT NULL REFERENCES announcement_poll_options(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (option_id, user_id)
);
CREATE INDEX IF NOT EXISTS announcement_poll_votes_poll_idx ON announcement_poll_votes (poll_id, user_id);

-- Inicio de sesión con correo + contraseña (además de Google)
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash       text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;

-- Correos cifrados (ver src/lib/auth/email-crypto.ts y scripts/encrypt-emails.ts)
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_enc  text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_hash text;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_hash_idx ON users (email_hash);
CREATE TABLE IF NOT EXISTS password_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_tokens_user_idx ON password_tokens (user_id);
CREATE TABLE IF NOT EXISTS login_attempts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind       text NOT NULL,
  email      text NOT NULL,
  ip         text,
  success    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_attempts_email_idx ON login_attempts (email, created_at);
CREATE INDEX IF NOT EXISTS login_attempts_ip_idx    ON login_attempts (ip, created_at);

-- Solicitudes a áreas: false = solo llega al líder (Directiva Superior, salvo que marque "también al sublíder")
ALTER TABLE requests ADD COLUMN IF NOT EXISTS include_sublider boolean NOT NULL DEFAULT true;

COMMIT;

-- 6. Comprobación (debe devolver 5 filas, una por tabla nueva) --------------
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('calendar_access', 'attachments', 'file_blobs', 'announcements', 'activity_log')
ORDER BY table_name;
