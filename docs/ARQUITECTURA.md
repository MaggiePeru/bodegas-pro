# Arquitectura de Bodegas Pro

Documento técnico para quien quiera entender o modificar el código. Para instalar y usar el sistema, ve al
[README](../README.md).

## Visión general

```
Navegador (PC, tablet, celular)                Computadora del mostrador
┌──────────────────────────┐   HTTP / JSON    ┌───────────────────────────────┐     ┌──────────────┐
│ React + Tailwind         │ ───────────────▶ │ NestJS  (puerto 3000)         │ ──▶ │ PostgreSQL   │
│ (compilado en web/dist)  │ ◀─────────────── │  /api/*   → controladores     │     │ (Docker,     │
└──────────────────────────┘                  │  /*       → sirve la interfaz │     │  puerto 55432)│
                                              └───────────────────────────────┘     └──────────────┘
```

En producción **un solo proceso** sirve la API bajo `/api` y la interfaz compilada en el resto de rutas, así que
todo funciona en `http://localhost:3000` sin internet. En desarrollo, Vite (`:5173`) reenvía `/api` al servidor.

## Roles

| Rol | Puede |
|---|---|
| `ADMIN` | Todo: productos y precios, compras, bajas, anular ventas, reportes, auditoría, usuarios, cerrar cualquier caja, empezar de cero |
| `VENDEDOR` | Vender, abrir y cerrar **su** caja, clientes y fiado (sin fijar límites de crédito), consultar productos y alertas, anular sus ventas con la contraseña del dueño, modo práctica |

El vendedor **no recibe** costos ni ganancias: el servidor los quita de las respuestas, no solo la interfaz.
Si un administrador desactiva a un usuario, este pierde el acceso en su siguiente pedido, sin esperar a que venza su sesión.

## API

Todas las rutas empiezan con `/api` y necesitan `Authorization: Bearer <accessToken>`, salvo las marcadas como públicas.

| Área | Ruta | Rol |
|---|---|---|
| Sesión | `POST /auth/login`, `POST /auth/refresh` | Pública |
| | `POST /auth/logout` (cierra solo la sesión de ese dispositivo), `GET /auth/yo` | Todos |
| Sistema | `GET /sistema/conexion` (direcciones de la red local para conectar celulares) | Todos |
| Configuración | `GET /configuracion/publica` (nombre de la bodega para el ingreso) | Pública |
| | `GET /configuracion` · `PATCH /configuracion` | Todos · Admin |
| Usuarios | `GET /usuarios`, `POST /usuarios`, `PATCH /usuarios/:id` | Admin |
| Productos | `GET /productos?q=&categoriaId=&pagina=&limite=&soloStockBajo=` | Todos |
| | `GET /productos/por-codigo/:codigo`, `GET /productos/:id` | Todos |
| | `POST /productos`, `PATCH /productos/:id` (incluye cambiar el código de barras), `DELETE /productos/:id` (desactiva), `POST /productos/:id/reactivar`, `GET /productos/:id/historial-precios`, `GET /productos/:id/lotes` | Admin |
| Catálogo | `GET /categorias` · `POST /categorias`, `GET/POST /proveedores` | Todos · Admin |
| Inventario | `POST/GET /compras`, `GET /kardex?productoId=`, `POST/GET /mermas` | Admin |
| Caja | `POST /caja/abrir`, `GET /caja/actual`, `POST /caja/cerrar`, `GET /caja/historial`, `GET /caja/:id` | Todos (la propia) |
| | `POST /caja/:id/cerrar` (cerrar la de otro) | Admin |
| Ventas | `POST /ventas`, `GET /ventas`, `GET /ventas/:id`, `GET /ventas/:id/comprobante` (PDF 80 mm) | Todos (las propias) |
| | `POST /ventas/:id/anular` (motivo obligatorio; un vendedor envía además `autorizaUsuario` y `autorizaClave` de un administrador, y solo para sus propias ventas) | Todos |
| Práctica | `GET /practica/estado`, `POST /practica/entrar`, `POST /practica/reiniciar` | Todos |
| Sistema | `POST /sistema/empezar-de-cero` (`clave`, `confirmacion: "EMPEZAR DE CERO"`, `stock: CERO\|MANTENER`, `borrarClientes`, `sinCopia?`) | Admin |
| Clientes | `GET/POST /clientes`, `PATCH /clientes/:id`, `GET /clientes/:id/estado-cuenta`, `POST /clientes/:id/abonos` | Todos |
| Alertas | `GET /alertas?dias=7\|15\|30`, `GET /alertas/stock-bajo`, `GET /alertas/por-vencer`, `GET /resumen-dia` | Todos |
| Reportes | `GET /reportes/{top-productos,abc,ventas-por-hora,utilidad,mermas,deudas}?desde=&hasta=&formato=json\|xlsx\|pdf` | Admin |
| Auditoría | `GET /auditoria?accion=&usuarioId=&desde=&hasta=` | Admin |

### Ejemplo: `POST /ventas`

```json
{
  "items":  [{ "productoId": "…", "cantidad": 0.35 }],
  "pagos":  [{ "metodo": "YAPE", "monto": 5 }, { "metodo": "EFECTIVO", "monto": 5.97 }],
  "efectivoRecibido": 10,
  "esFiado": false,
  "clienteId": "…",
  "tipoComprobante": "TICKET",
  "clienteTipoDoc": "DNI", "clienteNumeroDoc": "45678912", "clienteNombre": "Juan"
}
```

El **precio lo pone siempre el servidor**; nunca se confía en el que envía la pantalla.
Los montos y cantidades viajan como **texto** (`"12.9"`) para no perder precisión.

### Errores

Siempre con la misma forma y en español claro:

```json
{ "statusCode": 409, "error": "Conflicto", "mensaje": "Stock insuficiente de \"Inca Kola 1.5L\": solo quedan 2 unidades para vender.", "ruta": "/api/ventas", "fecha": "…" }
```

Códigos usados: `400` datos inválidos, `401` sin sesión, `403` sin permiso, `404` no existe, `409` conflicto de negocio.

## Modelo de datos

24 tablas en [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma). Las más importantes:

| Tabla | Qué guarda |
|---|---|
| `productos` | Catálogo. `stockActual` es la suma de sus lotes. Nunca se borra: se desactiva. |
| `lotes` | Cada ingreso de mercadería con su **costo real** y **fecha de vencimiento**. |
| `ventas`, `venta_detalles` | La venta y sus líneas, con copia del nombre y precio del momento. |
| `venta_detalle_lotes` | **De qué lote salió cada unidad y a qué costo.** Da la ganancia exacta y permite devolver el stock a los mismos lotes al anular. |
| `pagos_venta` | Pagos mixtos: varias filas por venta (Efectivo, Yape, Plin, Tarjeta). |
| `cajas`, `movimientos_caja` | Apertura, cierre con cuadre y cada entrada o salida de dinero. |
| `clientes`, `movimientos_credito`, `abonos_fiado`, `abono_aplicaciones` | Fiado: deuda, cargos, abonos y a qué venta se aplicó cada abono. |
| `kardex` | Cada movimiento de inventario con el stock resultante. |
| `auditoria` | Quién hizo qué y cuándo: precios, anulaciones, bajas, cajas, abonos, compras, usuarios. |
| `sesiones` | Una fila por dispositivo con sesión abierta. El refresh token rota en cada uso; reusar uno viejo cierra esa sesión. Cambiar la contraseña o desactivar al usuario cierra todas. |

## Modo práctica

Todo pedido con la cabecera **`X-Modo: practica`** se atiende sobre el esquema **`practica`** de la misma base de datos,
nunca sobre `public` (la bodega real):

- [`common/modo.ts`](../apps/api/src/common/modo.ts): un middleware guarda el modo del pedido en un `AsyncLocalStorage`.
  Login, sesiones, `/sistema` y `/practica` siempre usan los datos reales; en práctica no se pueden crear ni cambiar usuarios.
- [`prisma/prisma.service.ts`](../apps/api/src/prisma/prisma.service.ts): `PrismaService` es un `Proxy`. En modo práctica
  redirige cada consulta, transacción y SQL directo a un segundo cliente Prisma con `schema: 'practica'` y
  `search_path=practica,public`. Los servicios no cambian: siguen usando `this.prisma`. `prisma.real` fuerza los datos reales.
- [`modules/practica`](../apps/api/src/modules/practica/practica.sql.ts): el esquema se crea copiando de `public` las
  tablas, los enums, los índices, los `CHECK` y las secuencias (sin claves foráneas ni disparadores), y luego usuarios,
  catálogo y stock (más 50 unidades de práctica a lo que no tiene). Se marca con una huella de la estructura: si una
  actualización cambia las tablas, la práctica se vuelve a crear sola. Un candado `pg_advisory_xact_lock` evita que dos
  equipos la rehagan a la vez.
- Los respaldos excluyen el esquema de práctica (`pg_dump --exclude-schema=practica`). Tickets, PDF y Excel de práctica
  llevan la marca *PRÁCTICA*.

## Empezar de cero

[`modules/sistema/empezar-de-cero.ts`](../apps/api/src/modules/sistema/empezar-de-cero.ts): verifica la contraseña del
administrador y la frase, saca una copia con `scripts/respaldo.js` (si falla, no borra nada salvo que se confirme
`sinCopia`), y en una transacción vacía con `TRUNCATE ... RESTART IDENTITY` ventas, pagos, cajas, fiados, kardex,
mermas y auditoría. Es la única forma de vaciar las tablas protegidas: sus disparadores impiden `UPDATE` y `DELETE`
fila por fila, pero no `TRUNCATE`, que solo puede hacer el dueño de la base de datos. Con `stock: MANTENER` los lotes se
quedan como stock inicial con su movimiento de kardex; los correlativos vuelven a 0 y queda una única línea de
auditoría `DATOS_REINICIADOS`.

## Cómo se evita vender lo que no hay

1. **Una transacción por venta** (`PrismaService.tx`): si falla cualquier paso, se deshace todo. Si PostgreSQL aborta
   por un bloqueo cruzado, se reintenta sola hasta 3 veces.
2. **Bloqueo pesimista** en [`common/bloqueos.ts`](../apps/api/src/common/bloqueos.ts):
   ```sql
   SELECT … FROM productos WHERE id IN (…) ORDER BY id FOR UPDATE;
   SELECT … FROM lotes
    WHERE "productoId" = $1 AND "cantidadDisponible" > 0
      AND ("fechaVencimiento" IS NULL OR "fechaVencimiento" >= hoy_en_Lima)   -- lo vencido no se vende
    ORDER BY "fechaVencimiento" ASC NULLS LAST, "fechaIngreso" ASC              -- primero lo que vence antes
    FOR UPDATE;
   ```
3. **Orden global de bloqueos** para que dos operaciones nunca se esperen mutuamente:
   caja → cliente → venta → producto → lote → correlativo, y dentro de cada tipo por `id`.
4. **La caja se bloquea en modo compartido** (`FOR SHARE`) al vender y en modo exclusivo al cerrar: el cierre espera a
   que terminen las ventas en curso y ninguna venta entra en una caja ya cerrada.

Las pruebas de [`test/concurrencia.e2e-spec.ts`](../apps/api/test/concurrencia.e2e-spec.ts) lo demuestran contra un
PostgreSQL real: 8 vendedores por la última unidad (solo 1 vende), 40 intentos sobre 10 unidades (exactamente 10),
compras, ventas y bajas simultáneas sin errores, y cierre de caja con ventas en curso. Si se quita el `FOR UPDATE`,
la prueba falla.

## Reglas en la propia base de datos

[`apps/api/prisma/reglas_extra.sql`](../apps/api/prisma/reglas_extra.sql) se aplica en cada `npm run preparar`
y es la última barrera aunque el código tuviera un error:

- `CHECK`: stock y cantidades nunca negativos, mermas con motivo escrito, ventas anuladas con motivo, quién y cuándo,
  redondeo de efectivo entre −0.09 y +0.05, coherencia entre estado de caja y su marca de "abierta".
- **Una sola caja abierta por usuario**, garantizado con un índice único.
- **Historial inmutable:** disparadores que impiden `UPDATE` y `DELETE` en `kardex`, `auditoria`, `historial_precios`,
  `movimientos_caja` y `movimientos_credito`.
- Búsqueda por nombre sin importar tildes (`unaccent`) y con índice trigram.

## Interfaz

- **Centro de teclado** ([`web/src/lib/teclado.ts`](../apps/web/src/lib/teclado.ts)): distingue a una persona de un
  lector de códigos, porque el lector escribe todo en milisegundos y termina con Enter. Así el lector funciona en
  cualquier momento, sin tener que hacer clic en un buscador, y los teclados en pantalla aceptan el teclado físico.
- **Cámara** con zxing, cargada solo cuando se usa para no hacer más pesada la aplicación.
- Pensada para **pantallas táctiles**: botones de al menos 60 px y, en pantallas bajas (laptops de 768 px), versiones
  compactas para que el botón de confirmar siempre se vea sin desplazarse.

## Catálogo inicial

[`apps/api/prisma/catalogo-peru.json`](../apps/api/prisma/catalogo-peru.json) se importa **una sola vez por versión**
(`CATALOGO_VERSION` en `src/seed/seed.ts`, anotada en la tabla `configuracion`). Nunca duplica: salta los productos
cuyo código o nombre ya existe, y respeta los códigos que el dueño haya cambiado. Con `STOCK_DE_EJEMPLO=false` en
`.env` se carga sin stock.

## Pruebas

```
npm run test:preparar-bd --prefix apps/api   # una vez: crea las tablas en la base de pruebas
npm test                                     # 60 pruebas
```

Las pruebas **vacían** la base que usan, por eso se niegan a correr si el nombre de `TEST_DATABASE_URL` no contiene "test".

## En la computadora de la bodega

El instalador de Windows ([`instalador/bodegas.ps1`](../instalador/bodegas.ps1)) deja:

| Pieza | Cómo |
|---|---|
| Base de datos | PostgreSQL 16 nativo (instalado con `winget`), base `bodegas_pro` con un usuario propio **sin** permisos de superusuario y orden alfabético en español (ICU `es-PE`). |
| Arranque | Tarea programada **al iniciar Windows** como SYSTEM, sin límite de tiempo ni de batería, que ejecuta [`scripts/supervisor.js`](../apps/api/scripts/supervisor.js). |
| Supervisor | Inicia `dist/main.js`, lo reinicia si se cae (espera creciente de 2 a 30 s), cierra procesos huérfanos de una ejecución anterior y guarda todo en `registros/sistema-AAAA-MM.log`. |
| Respaldos | Tarea diaria (13:00 y 21:30, o al prender la PC si estaba apagada) con [`scripts/respaldo.js`](../apps/api/scripts/respaldo.js): `pg_dump -Fc`, verificación con `pg_restore -l`, copia extra opcional y retención de 30 días (mínimo 7 copias). |
| Restaurar | [`scripts/restaurar.js`](../apps/api/scripts/restaurar.js): respalda el estado actual y restaura en una sola transacción (`--single-transaction --exit-on-error`). |
| Red | Regla de Firewall de entrada para el puerto del sistema en redes privadas y de dominio. |
| Secretos | `apps/api/.env` y `datos-instalacion.txt` solo legibles por Administradores y SYSTEM. |

Las piezas en Node (supervisor, respaldo y restauración) se probaron en Linux con PostgreSQL 16 y un usuario sin
superpoderes: caída y reinicio, proceso huérfano, respaldo, restauración y que las reglas sigan activas después.
El script de PowerShell se revisó con el analizador de PowerShell (sintaxis y compatibilidad con Windows PowerShell 5.1),
pero **todavía no se ha ejecutado en un Windows real**.
