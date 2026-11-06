-- Seed inicial para LEAD at ULima
-- RECOMENDADO: usar `npm run db:seed` (src/db/seed.ts). Además de esto crea el calendario
-- general, uno por área, los calendarios privados y los administradores de ADMIN_EMAILS.
-- Este archivo es solo una alternativa mínima para el SQL Editor de Neon (DESPUÉS de npm run db:push):
-- sin calendarios, la sección Calendario quedará vacía.

-- Ciclo actual
INSERT INTO cycles (name, start_date, is_current)
VALUES ('2026-II', '2026-11-02', true)
ON CONFLICT DO NOTHING;

-- Áreas
INSERT INTO areas (name, slug, color, sort_order) VALUES
  ('Marketing', 'marketing', '#F59E0B', 1),
  ('Gestión Humana', 'gestion-humana', '#10B981', 2),
  ('Treasure', 'treasure', '#3B82F6', 3),
  ('Pilar Excelencia Femenina', 'pilar-excelencia-femenina', '#EC4899', 4),
  ('Pilar Academia', 'pilar-academia', '#8B5CF6', 5),
  ('Pilar Liderazgo', 'pilar-liderazgo', '#dbd006', 6)
ON CONFLICT (name) DO NOTHING;

-- Usuarios de ejemplo (puedes cambiar emails)
INSERT INTO users (email, full_name) VALUES
  ('yadira@leadulima.org', 'Yadira Beltrán'),
  ('vp@leadulima.org', 'Angelyne Alvarez'),
  ('adriana@leadulima.org', 'Adriana Callupe')
ON CONFLICT (email) DO NOTHING;

-- Roles (ajusta los IDs después de insertar usuarios)
-- Ejemplo conceptual:
-- INSERT INTO user_roles (user_id, role) 
-- SELECT id, 'presidencia' FROM users WHERE email = 'yadira@leadulima.org';
-- INSERT INTO user_roles (user_id, role) 
-- SELECT id, 'admin' FROM users WHERE email = 'vp@leadulima.org';
-- INSERT INTO user_roles (user_id, role) 
-- SELECT id, 'vicepresidencia' FROM users WHERE email = 'vp@leadulima.org';
-- INSERT INTO user_roles (user_id, role) 
-- SELECT id, 'admin' FROM users WHERE email = 'adriana@leadulima.org';
-- INSERT INTO user_roles (user_id, role) 
-- SELECT id, 'chief_of_staff' FROM users WHERE email = 'adriana@leadulima.org';
