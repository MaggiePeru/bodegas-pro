# Bodegas Pro

**Sistema de ventas para bodegas de barrio en Perú**, pensado para que cualquier persona lo use desde el primer día:
botones grandes, colores que significan siempre lo mismo y cero menús escondidos.

Cobra con vuelto automático en Efectivo, Yape, Plin o Tarjeta, anota el fiado con límite por cliente, cuadra la caja,
vende al peso, avisa lo que se acaba o vence y saca reportes en Excel y PDF. Funciona en la computadora del mostrador
y en tablets o celulares conectados al mismo Wi-Fi, **sin necesidad de internet**.

<p align="center">
  <img src="docs/capturas/01-ingreso-kiosko.png" alt="Pantalla de ingreso con forma de kiosko" width="49%">
  <img src="docs/capturas/03-vender.png" alt="Pantalla de venta con productos y carrito" width="49%">
</p>

---

## Contenido

- [Qué puede hacer](#qué-puede-hacer)
- [Cómo instalarlo y probarlo](#cómo-instalarlo-y-probarlo)
- [Cómo se usa](#cómo-se-usa)
- [Antes de usarlo en tu bodega de verdad](#antes-de-usarlo-en-tu-bodega-de-verdad)
- [Si algo falla](#si-algo-falla)
- [Para programadores](#para-programadores)
- [Qué falta](#qué-falta)
- [Licencia](#licencia)

---

## Qué puede hacer

| | |
|---|---|
| **Vender rápido** | Toca el producto o pásalo por el lector de código de barras. Botones **+ / −** gigantes. |
| **Cobrar sin errores** | El vuelto aparece al instante. Pago mixto (parte Yape, parte efectivo). Ticket o boleta con IGV, listo para ticketera de 80 mm. |
| **Productos al peso** | Arroz, azúcar o huevos a granel: escribe los kilos o **cuántos soles** quiere el cliente. |
| **Fiado** | Límite de crédito por cliente, pago inicial opcional, abonos parciales y estado de cuenta. |
| **Caja** | Abre con el sencillo; al cerrar, el sistema dice si está **cuadrado, sobra o falta**, con totales por Efectivo, Yape, Plin y Tarjeta. |
| **Inventario** | Compras por lote con fecha de vencimiento. Siempre vende primero lo que vence antes y **bloquea lo vencido**. Bajas por rotura o vencimiento. |
| **Avisos al entrar** | Lo que se está acabando (y cuántos días alcanza) y lo que vence en 7, 15 o 30 días. |
| **Reportes** | Lo que más se vende, lo que más ganancia deja, productos importantes (ABC), ventas por hora, mermas y quién debe. En Excel y PDF. |
| **Seguridad** | Dos roles (Administrador y Vendedor). El vendedor no ve costos ni ganancias. Todo cambio importante queda registrado: quién, qué y cuándo. |
| **Catálogo inicial** | 213 productos peruanos de 210 marcas en 8 categorías, listos para vender. |

**Código de colores fijo** (el mismo en todas las pantallas):
🟩 verde = cobrar, efectivo, confirmar · 🟪 morado = Yape · 🟦 turquesa = Plin · 🟧 ámbar = fiado y alertas · 🟥 rojo = anular, bajas, cerrar caja.

<p align="center">
  <img src="docs/capturas/05-cobrar-vuelto.png" alt="Ventana de cobro con vuelto" width="49%">
  <img src="docs/capturas/02-inicio.png" alt="Inicio con resumen del día y alertas" width="49%">
</p>

---

## Cómo instalarlo y probarlo

### 1. Instala estos dos programas (solo una vez)

| Programa | Para qué | Dónde |
|---|---|---|
| **Node.js** versión **LTS** (22.12 o más nueva) | Hace funcionar el sistema | https://nodejs.org |
| **Docker Desktop** | Guarda la base de datos | https://www.docker.com/products/docker-desktop |

Después de instalarlos, **reinicia la computadora**. Luego abre Docker Desktop y espera a que abajo diga **"Engine running"**.

### 2. Descarga el proyecto

En esta página toca el botón verde **Code → Download ZIP**. Haz clic derecho sobre el archivo descargado,
elige **"Extraer todo…"** y déjalo, por ejemplo, en el Escritorio.

¿Usas Git? Entonces: `git clone https://github.com/MaggiePeru/bodegas-pro.git`

### 3. Inicia el sistema

- **Windows:** doble clic en **`iniciar.bat`**. Si aparece un aviso azul de Windows, toca *Más información → Ejecutar de todas formas*.
- **Mac o Linux:** en una terminal dentro de la carpeta, escribe `./iniciar.sh`

La primera vez tarda entre 5 y 10 minutos porque descarga e instala todo. Verás los pasos del `[1/5]` al `[5/5]`.
Al terminar se abre solo el navegador en **http://localhost:3000**.

> **No cierres la ventana negra:** mientras esté abierta, el sistema funciona. Para apagarlo, ciérrala.
> Los días siguientes solo abre Docker Desktop y haz doble clic en `iniciar.bat`; arranca en segundos.

### 4. Entra con estos usuarios de prueba

| Usuario | Contraseña | Puede |
|---|---|---|
| `admin` | `Admin#2026` | Todo: precios, compras, reportes, anular ventas, usuarios |
| `vendedor` | `Vende#2026` | Vender, abrir y cerrar su caja, fiar y cobrar el fiado |

### Prueba rápida (2 minutos)

1. Toca **Vender**, escribe `100` y toca **ABRIR CAJA**.
2. Toca dos productos y luego **COBRAR**.
3. Toca el billete **S/ 50**: el vuelto aparece al instante. Toca **CONFIRMAR COBRO** e **IMPRIMIR TICKET**.
4. Prueba **FIAR** con un cliente nuevo y al final **Caja → CERRAR CAJA**.

### Usarlo desde una tablet o celular del local

Con la computadora encendida y el sistema abierto, en la tablet (conectada al **mismo Wi-Fi**) entra a
`http://IP-DE-LA-COMPUTADORA:3000`. La IP la ves en Windows escribiendo `ipconfig` en una ventana de comandos
(es la "Dirección IPv4", algo como `192.168.1.25`). Si no conecta, permite Node.js en el Firewall de Windows.

---

## Cómo se usa

### Una venta típica

1. **Caja → ABRIR CAJA** con el sencillo del cajón. Sin caja abierta no se puede vender.
2. **Vender:** toca los productos o pásalos por el lector de códigos.
3. **COBRAR:** elige cómo paga, toca o escribe el billete con que paga y entrega el **vuelto** que muestra la pantalla.
4. **FIAR** en vez de cobrar, si el cliente lleva a cuenta.
5. Al final del día: **CERRAR CAJA**, cuenta el efectivo y el sistema dice si cuadra.

### Lector de código de barras

<p align="center">
  <img src="docs/capturas/04-escanear-cantidad.png" alt="Ventana ¿Cuántos lleva? después de escanear" width="49%">
  <img src="docs/capturas/07-codigo-nuevo.png" alt="Ventana de código nuevo" width="49%">
</p>

- **Lector USB o Bluetooth** (desde unos S/ 60, el más recomendado): pasa el producto **en cualquier momento**, sin hacer
  clic en ningún lado. Aparece **"¿Cuántos lleva?"** con 1 ya escrito: Enter para agregar, o escribe la cantidad.
  Si pasas el mismo producto otra vez, suma uno.
- **Cámara:** botón **CÁMARA**. Funciona en la computadora donde está instalado el sistema. En tablets y celulares
  conectados por Wi-Fi el navegador no permite la cámara por seguridad; ahí usa un lector Bluetooth.
- **La primera vez que escanees cada producto** saldrá *"Código nuevo"*, porque los códigos del catálogo son de ejemplo.
  El administrador toca **ES UN PRODUCTO QUE YA TENGO**, lo busca por nombre y listo: desde entonces el lector lo reconoce siempre.
- También funciona en **Compras** (pasa cada producto y escribe la cantidad) y en **Productos** (abre el producto para editarlo).

### Teclado de la computadora

Todos los teclados numéricos de la pantalla aceptan también el teclado físico: números, punto o coma para decimales,
borrar y **Enter para confirmar**.

### Redondeo en efectivo

Como ya no circulan monedas de 1 y 5 céntimos, cuando **todo** se paga en efectivo el total se redondea:
de **.95 a .99 sube** al sol siguiente (S/ 10.97 → S/ 11.00) y **el resto baja** a la decena de céntimos
(S/ 10.94 → S/ 10.90). Con Yape, Plin, tarjeta o pagos mixtos se cobra exacto. El ticket muestra la línea "Redondeo".

> Indecopi (Ley 29571) exige que el redondeo favorezca al cliente; el tramo hacia arriba es una decisión del negocio.
> Se cambia en `apps/api/src/common/money.ts` y `apps/web/src/lib/formato.ts`.

<p align="center">
  <img src="docs/capturas/10-caja.png" alt="Caja con totales por forma de pago" width="49%">
  <img src="docs/capturas/09-reportes.png" alt="Reporte de productos importantes" width="49%">
</p>

---

## Antes de usarlo en tu bodega de verdad

El sistema viene con **stock y fechas de vencimiento de ejemplo** para poder probarlo. Para usarlo de verdad:

1. **Empieza sin stock de ejemplo.** Abre `apps/api/.env` con el Bloc de notas y cambia a `STOCK_DE_EJEMPLO=false`.
   Si ya lo probaste y quieres empezar de cero, cierra el sistema y en la carpeta ejecuta `docker compose down -v`.
   **Esto borra todas las ventas y datos.** Al volver a iniciar, el catálogo se carga sin stock.
2. **Cambia las contraseñas** de `admin` y `vendedor` en **Ajustes → Usuarios**. Crea un usuario para cada persona que atiende.
3. **Escribe los datos de tu bodega** (nombre, RUC, dirección) en **Ajustes → Mi negocio**. Salen en el ticket.
4. **Registra tu mercadería** con **Compras**, indicando cantidad, costo y fecha de vencimiento.
5. **Saca una copia de seguridad cada semana** (todavía no es automática). En la carpeta del sistema:
   ```
   docker compose exec -T db pg_dump -U postgres bodegas_pro > respaldo.sql
   ```
   y guarda `respaldo.sql` en un USB o en la nube.
6. **Revisa con tu contador:** la ganancia se calcula con IGV incluido, y las boletas de más de S/ 700 piden DNI o RUC.

### Actualizar a una versión nueva

Reemplaza los archivos por los de la versión nueva **sin borrar** `apps/api/.env` y vuelve a abrir `iniciar.bat`.
Detecta solo que hay una versión nueva, reinstala y prepara la pantalla. Tus ventas y productos no se tocan.

---

## Si algo falla

| Mensaje | Qué hacer |
|---|---|
| `Tu Node.js es muy antiguo` o `Prisma only supports Node.js versions 20.19+` | Instala la versión **LTS** desde nodejs.org, reinicia y vuelve a intentar. Comprueba con `node -v`. |
| `Falta Docker` o `No se pudo encender la base de datos` | Abre Docker Desktop y espera a que diga **"Engine running"**. |
| `port is already allocated` | Otro programa usa el puerto **55432**. Cambia el número en `docker-compose.yml` y en `apps/api/.env`. |
| `EPERM: operation not permitted` | Reinicia la computadora (Windows dejó archivos bloqueados), borra la carpeta `node_modules` y vuelve a abrir `iniciar.bat`. |
| La tablet no conecta | Misma red Wi-Fi que la computadora, y permite Node.js en el Firewall de Windows. |

---

## Para programadores

### Tecnologías

| Parte | Tecnología |
|---|---|
| Interfaz | React 18 + Vite + Tailwind CSS + Lucide, fuentes Atkinson Hyperlegible y Fredoka |
| Servidor | Node.js + NestJS 10, autenticación JWT (access + refresh con rotación), BCrypt |
| Base de datos | PostgreSQL 16 + Prisma 7 |
| Documentos | ExcelJS (.xlsx), PDFKit (tickets de 80 mm y reportes) |
| Códigos de barras | Lector USB/Bluetooth como teclado + cámara con zxing |

### Estructura

```
bodegas-pro/
├── apps/
│   ├── api/                     Servidor NestJS (también sirve la interfaz compilada)
│   │   ├── prisma/
│   │   │   ├── schema.prisma        Modelo de datos (23 tablas)
│   │   │   ├── reglas_extra.sql     Reglas que Prisma no expresa: CHECK, historial inmutable, búsqueda
│   │   │   └── catalogo-peru.json   Catálogo inicial de 213 productos
│   │   ├── src/
│   │   │   ├── common/              Dinero, bloqueos, errores en español, guardias de rol
│   │   │   ├── modules/             auth, usuarios, catalogo, inventario, caja, ventas,
│   │   │   │                        clientes, alertas, reportes, auditoria, configuracion
│   │   │   └── seed/                Datos iniciales e importación del catálogo
│   │   └── test/                    56 pruebas (incluye concurrencia)
│   └── web/                     Interfaz React
│       └── src/
│           ├── components/          Botones, teclado numérico, kiosko, escáner
│           ├── lib/                 Cliente HTTP, formato de soles, centro de teclado
│           └── pages/               Inicio, Vender, Caja, Fiado, Ventas, Productos, Compras, Reportes, Ajustes
├── docs/                        Capturas y documentación técnica
├── docker-compose.yml           PostgreSQL en el puerto 55432
├── iniciar.bat / iniciar.sh     Instalación e inicio en un clic
└── VERSION                      Al cambiarla, el instalador reinstala y recompila solo
```

### Comandos (en la carpeta raíz)

| Comando | Qué hace |
|---|---|
| `npm install` | Instala todo y crea `apps/api/.env` con claves secretas aleatorias |
| `npm run preparar` | Crea o actualiza las tablas y aplica las reglas de la base de datos (se puede repetir) |
| `npm run dev` | Modo desarrollo: API en `:3000` e interfaz en `:5173`, con recarga en vivo |
| `npm run compilar` | Compila la interfaz y la API |
| `npm run iniciar` | Producción: todo en http://localhost:3000 |
| `npm test` | Ejecuta las 56 pruebas del servidor (antes, una vez: `npm run test:preparar-bd --prefix apps/api`) |

### Lo que lo hace confiable

- **Cada venta es una sola transacción:** si falla el stock, el pago o la caja, se deshace todo.
- **Nunca se vende lo que no hay:** bloqueo pesimista `SELECT … FOR UPDATE` sobre el producto y sus lotes.
  Una prueba automática pone a 8 vendedores a comprar la última unidad al mismo tiempo: solo uno lo logra.
- **La base de datos se protege sola:** reglas que impiden stock negativo, y un historial (kardex, auditoría, movimientos
  de caja y de crédito) que nadie puede editar ni borrar, ni siquiera el propio programa.
- **Dinero sin errores de redondeo:** todos los montos son decimales exactos, nunca números de coma flotante.

Más detalle (endpoints, roles, modelo de datos y bloqueos) en **[docs/ARQUITECTURA.md](docs/ARQUITECTURA.md)**.

### Capacidad medida

En una PC de 2 núcleos y 7 GB de RAM:

| Prueba | Resultado |
|---|---|
| Productos en el catálogo | 50 213 sin problema (no hay un límite fijo) |
| Buscar un producto entre 50 213 | 74 ms (el más lento: 123 ms) |
| Escanear un código | 14 ms |
| 8 cajeros vendiendo a la vez | 63 ventas por segundo, 0 errores |
| 8 cajeros vendiendo el mismo producto | 80 ventas por segundo, 0 errores, nunca stock negativo |
| Reportes de un año (92 mil ventas) | entre 40 y 120 ms, incluso en Excel o PDF |
| Espacio en disco de ese año | 191 MB |

Una bodega muy concurrida hace unas 250 ventas **al día**: el rendimiento no es un límite.

---

## Qué falta

Ordenado por importancia:

1. **Copias de seguridad automáticas.** Hoy son manuales (ver arriba).
2. **Envío de boletas a SUNAT.** El PDF de la boleta se genera con IGV, pero el envío requiere contratar un proveedor
   de facturación electrónica (OSE o PSE).
3. **Imprimir directo en la ticketera**, sin abrir el PDF.
4. **Conexión segura (https) en la red del local**, para usar la cámara en tablets y celulares.
5. **Cargar o actualizar productos desde un Excel** dentro de la aplicación.
6. **Seguir vendiendo si se apaga la computadora principal.** Hoy todo depende de ella.

---

## Licencia

Código abierto bajo la [licencia MIT](LICENSE): puedes usarlo, modificarlo y compartirlo libremente, siempre que
mantengas el aviso de autoría. Hecho por [MaggiePeru](https://github.com/MaggiePeru).
