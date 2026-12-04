-- ============================================================================
--  BODEGAS PRO - reglas_extra.sql  (IDEMPOTENTE: se puede ejecutar varias veces)
--  Barreras de seguridad que Prisma no puede expresar. Se aplican con: npm run db:preparar
-- ============================================================================

-- 1) Búsqueda rápida por nombre
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE INDEX IF NOT EXISTS productos_nombre_trgm ON productos USING gin (nombre gin_trgm_ops);

-- 2) Nunca stock negativo
ALTER TABLE lotes DROP CONSTRAINT IF EXISTS lotes_cantidad_valida;
ALTER TABLE lotes ADD CONSTRAINT lotes_cantidad_valida
  CHECK ("cantidadDisponible" >= 0 AND "cantidadDisponible" <= "cantidadInicial");
ALTER TABLE productos DROP CONSTRAINT IF EXISTS productos_stock_no_negativo;
ALTER TABLE productos ADD CONSTRAINT productos_stock_no_negativo CHECK ("stockActual" >= 0);
ALTER TABLE productos DROP CONSTRAINT IF EXISTS productos_precios_validos;
ALTER TABLE productos ADD CONSTRAINT productos_precios_validos CHECK ("precioVenta" >= 0 AND "precioCompra" >= 0);

-- 3) Montos y cantidades positivos
ALTER TABLE venta_detalles DROP CONSTRAINT IF EXISTS venta_detalles_cantidad_positiva;
ALTER TABLE venta_detalles ADD CONSTRAINT venta_detalles_cantidad_positiva CHECK (cantidad > 0);
ALTER TABLE pagos_venta DROP CONSTRAINT IF EXISTS pagos_venta_monto_positivo;
ALTER TABLE pagos_venta ADD CONSTRAINT pagos_venta_monto_positivo CHECK (monto > 0);
ALTER TABLE abonos_fiado DROP CONSTRAINT IF EXISTS abonos_monto_positivo;
ALTER TABLE abonos_fiado ADD CONSTRAINT abonos_monto_positivo CHECK (monto > 0);
ALTER TABLE compra_detalles DROP CONSTRAINT IF EXISTS compra_detalles_valida;
ALTER TABLE compra_detalles ADD CONSTRAINT compra_detalles_valida CHECK (cantidad > 0 AND "costoUnitario" >= 0);
ALTER TABLE clientes DROP CONSTRAINT IF EXISTS clientes_deuda_no_negativa;
ALTER TABLE clientes ADD CONSTRAINT clientes_deuda_no_negativa CHECK ("saldoDeuda" >= 0);
ALTER TABLE ventas DROP CONSTRAINT IF EXISTS ventas_saldo_valido;
ALTER TABLE ventas ADD CONSTRAINT ventas_saldo_valido CHECK ("saldoPendiente" >= 0 AND "saldoPendiente" <= total);
-- Redondeo de efectivo: máximo 9 céntimos hacia abajo o 5 hacia arriba (.95-.99 sube al sol siguiente)
ALTER TABLE ventas DROP CONSTRAINT IF EXISTS ventas_redondeo_a_favor_cliente;
ALTER TABLE ventas DROP CONSTRAINT IF EXISTS ventas_redondeo_valido;
ALTER TABLE ventas ADD CONSTRAINT ventas_redondeo_valido CHECK (redondeo >= -0.09 AND redondeo <= 0.05);

-- 4) Mermas: cantidad positiva y motivo escrito obligatorio
ALTER TABLE mermas DROP CONSTRAINT IF EXISTS mermas_valida;
ALTER TABLE mermas ADD CONSTRAINT mermas_valida CHECK (cantidad > 0 AND length(trim(detalle)) > 0);

-- 5) Una venta ANULADA debe tener motivo, quién y cuándo
ALTER TABLE ventas DROP CONSTRAINT IF EXISTS ventas_anulacion_completa;
ALTER TABLE ventas ADD CONSTRAINT ventas_anulacion_completa CHECK (
  estado = 'COMPLETADA'
  OR ("anuladaPorId" IS NOT NULL AND "fechaAnulacion" IS NOT NULL AND length(trim(coalesce("motivoAnulacion", ''))) > 0)
);

-- 6) Caja: coherencia entre estado y marca de "caja abierta"
ALTER TABLE cajas DROP CONSTRAINT IF EXISTS cajas_estado_coherente;
ALTER TABLE cajas ADD CONSTRAINT cajas_estado_coherente CHECK (
  (estado = 'ABIERTA' AND "usuarioAbiertaId" IS NOT NULL)
  OR (estado = 'CERRADA' AND "usuarioAbiertaId" IS NULL AND "fechaCierre" IS NOT NULL)
);

-- 7) Historial INMUTABLE: nadie puede editar ni borrar
CREATE OR REPLACE FUNCTION bloquear_modificacion() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Este registro es historico y no se puede modificar ni borrar (%).', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS kardex_inmutable ON kardex;
CREATE TRIGGER kardex_inmutable BEFORE UPDATE OR DELETE ON kardex FOR EACH ROW EXECUTE FUNCTION bloquear_modificacion();
DROP TRIGGER IF EXISTS auditoria_inmutable ON auditoria;
CREATE TRIGGER auditoria_inmutable BEFORE UPDATE OR DELETE ON auditoria FOR EACH ROW EXECUTE FUNCTION bloquear_modificacion();
DROP TRIGGER IF EXISTS historial_precios_inmutable ON historial_precios;
CREATE TRIGGER historial_precios_inmutable BEFORE UPDATE OR DELETE ON historial_precios FOR EACH ROW EXECUTE FUNCTION bloquear_modificacion();
DROP TRIGGER IF EXISTS movimientos_caja_inmutable ON movimientos_caja;
CREATE TRIGGER movimientos_caja_inmutable BEFORE UPDATE OR DELETE ON movimientos_caja FOR EACH ROW EXECUTE FUNCTION bloquear_modificacion();
DROP TRIGGER IF EXISTS movimientos_credito_inmutable ON movimientos_credito;
CREATE TRIGGER movimientos_credito_inmutable BEFORE UPDATE OR DELETE ON movimientos_credito FOR EACH ROW EXECUTE FUNCTION bloquear_modificacion();
