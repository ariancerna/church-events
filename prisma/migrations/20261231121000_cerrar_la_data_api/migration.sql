-- Supabase publica en internet el esquema "public" a través de su Data API. Esta
-- app no la usa: entra por Prisma, con el dueño de las tablas. Aquí se cierra esa
-- puerta por partida doble, para que ninguna clave de Supabase lea ni cambie nada
-- aunque alguien vuelva a encender la Data API en el panel.
--
--  1. RLS activado y SIN políticas: nadie ve ninguna fila. No afecta a Prisma,
--     porque RLS no se aplica al dueño de la tabla.
--  2. Se retiran los permisos que Supabase da por su cuenta a sus tres roles, en
--     lo que ya existe y en lo que se cree después.
--
-- Las tablas NUEVAS no heredan el punto 1: su migración tiene que llevar
-- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`. Si se olvida, falla
-- tests/db/data-api.test.ts.
--
-- Se recorre el catálogo en vez de escribir la lista para incluir también
-- "_prisma_migrations", que unas veces existe y otras no. En un Postgres que no
-- es de Supabase esos roles no están, y el punto 2 no hace nada.
DO $$
DECLARE
  tabla text;
  rol text;
BEGIN
  FOR tabla IN
    SELECT tablename FROM pg_tables WHERE schemaname = current_schema()
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tabla);
  END LOOP;

  FOR rol IN
    SELECT rolname FROM pg_roles
    WHERE rolname IN ('anon', 'authenticated', 'service_role')
  LOOP
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM %I', current_schema(), rol);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM %I', current_schema(), rol);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON TABLES FROM %I', current_schema(), rol);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM %I', current_schema(), rol);
  END LOOP;
END $$;
