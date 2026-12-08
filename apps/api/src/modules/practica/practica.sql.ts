/**
 * SQL del MODO PRÁCTICA. Todo ocurre en el esquema "practica" de la misma base de datos:
 * una copia de la estructura del esquema "public" (la bodega real) que se puede borrar sin miedo.
 * Nunca se escribe nada en "public" desde aquí.
 */
export const ESQUEMA_PRACTICA = 'practica';

/** Huella de la estructura real: si cambia (actualización del sistema), la práctica se vuelve a crear. */
export const SQL_HUELLA = `
SELECT md5(string_agg(table_name || '.' || column_name || ':' || udt_name, ',' ORDER BY table_name, column_name)) AS huella
  FROM information_schema.columns WHERE table_schema = 'public'`;

/**
 * Crea el esquema "practica" copiando tablas, tipos (enums), índices, valores por defecto y reglas CHECK
 * de "public". No copia claves foráneas ni disparadores: son datos de usar y botar.
 */
export const SQL_CREAR_ESQUEMA = `
DROP SCHEMA IF EXISTS practica CASCADE;
CREATE SCHEMA practica;
DO $$
DECLARE r record; c record; k record; expr text;
BEGIN
  -- 1) Tipos enum (Rol, MetodoPago, ...) con los mismos valores.
  FOR r IN
    SELECT t.typname, string_agg(quote_literal(e.enumlabel), ',' ORDER BY e.enumsortorder) AS valores
      FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
     WHERE n.nspname = 'public' GROUP BY t.typname
  LOOP
    EXECUTE format('CREATE TYPE practica.%I AS ENUM (%s)', r.typname, r.valores);
  END LOOP;

  -- 2) Tablas con columnas e índices (sin CHECK todavía: se rehacen abajo apuntando a los tipos nuevos).
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\\_prisma%' LOOP
    EXECUTE format('CREATE TABLE practica.%I (LIKE public.%I INCLUDING DEFAULTS INCLUDING INDEXES)', r.tablename, r.tablename);
  END LOOP;

  -- 3) Columnas enum -> tipo de práctica; autoincrementos -> secuencia propia.
  FOR c IN
    SELECT cl.relname AS tabla, a.attname AS col, ty.typname AS tipo, ty.typtype, pg_get_expr(d.adbin, d.adrelid) AS def
      FROM pg_attribute a
      JOIN pg_class cl ON cl.oid = a.attrelid JOIN pg_namespace n ON n.oid = cl.relnamespace
      JOIN pg_type ty ON ty.oid = a.atttypid
      LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
     WHERE n.nspname = 'practica' AND cl.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
  LOOP
    IF c.typtype = 'e' THEN
      IF c.def IS NOT NULL THEN EXECUTE format('ALTER TABLE practica.%I ALTER COLUMN %I DROP DEFAULT', c.tabla, c.col); END IF;
      EXECUTE format('ALTER TABLE practica.%I ALTER COLUMN %I TYPE practica.%I USING %I::text::practica.%I', c.tabla, c.col, c.tipo, c.col, c.tipo);
      IF c.def IS NOT NULL THEN
        EXECUTE format('ALTER TABLE practica.%I ALTER COLUMN %I SET DEFAULT %L::practica.%I', c.tabla, c.col, substring(c.def FROM '^''([^'']*)'''), c.tipo);
      END IF;
    ELSIF c.def LIKE 'nextval(%' THEN
      EXECUTE format('CREATE SEQUENCE practica.%I OWNED BY practica.%I.%I', c.tabla || '_' || c.col || '_seq', c.tabla, c.col);
      EXECUTE format('ALTER TABLE practica.%I ALTER COLUMN %I SET DEFAULT nextval(%L::regclass)', c.tabla, c.col, 'practica.' || c.tabla || '_' || c.col || '_seq');
    END IF;
  END LOOP;

  -- 4) Reglas CHECK (stock no negativo, etc.) apuntando a los tipos de práctica.
  FOR k IN
    SELECT cl.relname AS tabla, co.conname, pg_get_constraintdef(co.oid) AS def
      FROM pg_constraint co JOIN pg_class cl ON cl.oid = co.conrelid JOIN pg_namespace n ON n.oid = cl.relnamespace
     WHERE n.nspname = 'public' AND co.contype = 'c'
  LOOP
    expr := regexp_replace(k.def, '::"([A-Za-z_]+)"', '::practica."\\1"', 'g');
    EXECUTE format('ALTER TABLE practica.%I ADD CONSTRAINT %I %s', k.tabla, k.conname, expr);
  END LOOP;
END $$;

-- Copia filas de la tabla real a la de práctica convirtiendo los enums (no hay conversión automática entre esquemas).
CREATE FUNCTION practica.copiar_de_real(tabla text, extra text DEFAULT '') RETURNS void AS $f$
DECLARE cols text; sel text;
BEGIN
  SELECT string_agg(format('%I', a.attname), ', ' ORDER BY a.attnum),
         string_agg(CASE WHEN t.typtype = 'e' THEN format('%I::text::practica.%I', a.attname, t.typname) ELSE format('%I', a.attname) END, ', ' ORDER BY a.attnum)
    INTO cols, sel
    FROM pg_attribute a JOIN pg_type t ON t.oid = a.atttypid
   WHERE a.attrelid = format('practica.%I', tabla)::regclass AND a.attnum > 0 AND NOT a.attisdropped;
  EXECUTE format('INSERT INTO practica.%I (%s) SELECT %s FROM public.%I %s', tabla, cols, sel, tabla, extra);
END $f$ LANGUAGE plpgsql;`;

/** Usuarios: siempre los mismos que en la bodega real (para entrar con la misma clave). */
export const SQL_COPIAR_USUARIOS = `
DELETE FROM practica.usuarios;
SELECT practica.copiar_de_real('usuarios');`;

/** Catálogo y datos del negocio: copia fresca. Ventas, cajas, fiados, compras... empiezan vacíos. */
export const SQL_COPIAR_CATALOGO = `
SELECT practica.copiar_de_real('configuracion');
SELECT practica.copiar_de_real('categorias');
SELECT practica.copiar_de_real('proveedores');
SELECT practica.copiar_de_real('productos');
SELECT practica.copiar_de_real('correlativos');
UPDATE practica.correlativos SET "ultimoNumero" = 0;`;

/**
 * Stock de práctica: el mismo stock real (copiado, no compartido) y, a los productos sin stock,
 * 50 unidades (o 20 kg si se venden al peso) para que se pueda practicar con todo el catálogo.
 */
export const SQL_STOCK_PRACTICA = `
INSERT INTO practica.lotes (id, "productoId", "codigoLote", "costoUnitario", "cantidadInicial", "cantidadDisponible", "fechaVencimiento")
SELECT id, "productoId", "codigoLote", "costoUnitario", "cantidadDisponible", "cantidadDisponible", "fechaVencimiento"
  FROM public.lotes WHERE "cantidadDisponible" > 0;
INSERT INTO practica.lotes (id, "productoId", "costoUnitario", "cantidadInicial", "cantidadDisponible")
SELECT gen_random_uuid()::text, p.id, p."precioCompra", q.n, q.n
  FROM practica.productos p CROSS JOIN LATERAL (SELECT CASE WHEN p."esPorPeso" THEN 20 ELSE 50 END AS n) q
 WHERE p.activo AND NOT EXISTS (SELECT 1 FROM practica.lotes l WHERE l."productoId" = p.id);
UPDATE practica.productos p SET "stockActual" = COALESCE((SELECT sum("cantidadDisponible") FROM practica.lotes l WHERE l."productoId" = p.id), 0);
INSERT INTO practica.kardex ("productoId", "loteId", tipo, cantidad, "stockResultante", "costoUnitario", "usuarioId", nota)
SELECT l."productoId", l.id, 'STOCK_INICIAL', l."cantidadDisponible",
       sum(l."cantidadDisponible") OVER (PARTITION BY l."productoId" ORDER BY l."fechaVencimiento" NULLS LAST, l.id),
       l."costoUnitario", (SELECT id FROM practica.usuarios WHERE rol = 'ADMIN' ORDER BY "creadoEn" LIMIT 1), 'Stock de práctica'
  FROM practica.lotes l;
INSERT INTO practica.clientes (id, nombre, telefono, "limiteCredito", "actualizadoEn") VALUES
  (gen_random_uuid()::text, 'Señora Rosa (práctica)', '999 111 222', 150, now()),
  (gen_random_uuid()::text, 'Don Julio (práctica)', '999 333 444', 80, now());`;
