-- Área "Directiva" (Presidencia, Vicepresidencia y Chief of Staff)
-- Área reservada: NINGUNA otra área la ve (ni líderes, ni sublíderes, ni voluntarias).
-- Solo la ven Presidencia, Vicepresidencia, Chief of Staff y el admin.
-- Ejecutar en el SQL Editor de Neon. Se puede correr más de una vez sin problema.

-- 1. Columna para marcar áreas reservadas
ALTER TABLE areas ADD COLUMN IF NOT EXISTS restricted boolean NOT NULL DEFAULT false;

-- 2. Crear el área
INSERT INTO areas (name, slug, color, description, restricted, sort_order)
VALUES (
  'Directiva Superior',
  'directiva',
  '#1A1E62',
  'Presidencia, Vicepresidencia y Chief of Staff. Sin voluntarias. Área reservada: solo la ve la directiva.',
  true,
  0
)
ON CONFLICT (slug) DO UPDATE SET restricted = true, name = EXCLUDED.name, description = EXCLUDED.description;

-- 3. Calendario del área (también reservado: solo la directiva entra a calendarios de otras áreas)
INSERT INTO calendars (name, type, area_id, color)
SELECT 'Directiva Superior', 'area', a.id, a.color
FROM areas a
WHERE a.slug = 'directiva'
  AND NOT EXISTS (SELECT 1 FROM calendars c WHERE c.area_id = a.id);

-- 4. Si ya habías corrido este script antes: renombrar a "Directiva Superior"
UPDATE areas SET name = 'Directiva Superior' WHERE slug = 'directiva';
UPDATE calendars c SET name = 'Directiva Superior'
FROM areas a WHERE c.area_id = a.id AND a.slug = 'directiva' AND c.type = 'area';
