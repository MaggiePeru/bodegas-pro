# Bodegas Pro

[![CI](https://github.com/MaggiePeru/bodegas-pro/actions/workflows/ci.yml/badge.svg)](https://github.com/MaggiePeru/bodegas-pro/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-E0234E?logo=nestjs&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green)

**Sistema de ventas para bodegas de barrio en Perú**, pensado para que cualquier persona lo use desde el primer día:
botones grandes, colores que significan siempre lo mismo y cero menús escondidos.

Cobra con vuelto automático en Efectivo, Yape, Plin o Tarjeta, anota el fiado con límite por cliente, cuadra la caja,
vende al peso, avisa lo que se acaba o vence y saca reportes en Excel y PDF. Funciona en la computadora del mostrador
y en tablets o celulares conectados al mismo Wi-Fi, **sin necesidad de internet**.

<p align="center">
  <img src="docs/capturas/01-ingreso-kiosko.png" alt="Pantalla de ingreso con forma de kiosko" width="49%">
  <img src="docs/capturas/03-vender.png" alt="Pantalla de venta con productos y carrito" width="49%">
</p>

> **Resumen para reclutadores / English summary:** full-stack point-of-sale system for small Peruvian grocery stores
> (TypeScript, NestJS, React, PostgreSQL + Prisma, Docker). It includes JWT authentication with refresh-token rotation,
> role-based access, transactional sales with row-level locking, an immutable audit trail enforced by the database,
> automated tests (including a concurrency test) run in CI, and a one-click Windows installer.

### Qué demuestra este proyecto

- **Arquitectura full stack:** API REST en NestJS, interfaz React con Vite y Tailwind, y PostgreSQL con Prisma, organizados en módulos (`auth`, `ventas`, `inventario`, `caja`, `reportes`...).
- **Integridad de los datos:** cada venta es una sola transacción, con bloqueo de filas (`SELECT … FOR UPDATE`) para no vender stock que no existe.
- **Reglas en la base de datos:** restricciones `CHECK` e historial que ni el propio programa puede editar o borrar.
- **Seguridad:** autenticación JWT con rotación de tokens, dos roles, y un vendedor que nunca recibe costos ni ganancias desde el servidor.
- **Dinero sin errores:** montos con decimales exactos, nunca números de coma flotante.
- **Pruebas automáticas** de flujo, pagos, modo práctica y concurrencia, que corren en GitHub Actions en cada cambio.
- **Producto real:** instalador de Windows, copias de seguridad automáticas, modo práctica y documentación con capturas.

> **Sobre las contraseñas que aparecen en este README:** `admin` / `Admin#2026` y `vendedor` / `Vende#2026` son usuarios de
> **demostración** para probarlo en tu computadora. Las claves de `docker-compose.yml` y `.env.example` también son de
> prueba, para uso local. `npm install` genera claves secretas aleatorias en tu `.env`, y el instalador de la bodega pide
> contraseñas propias para el dueño y el vendedor y genera sus claves secretas al azar.

---

## Contenido

- [Qué puede hacer](#qué-puede-hacer)
- [Instalarlo en una bodega real](#instalarlo-en-una-bodega-real)
- [Usarlo desde el celular o la tablet](#usarlo-desde-el-celular-o-la-tablet)
- [Probarlo en tu computadora](#probarlo-en-tu-computadora)
- [Cómo se usa](#cómo-se-usa)
- [Practicar, anular y empezar de cero](#practicar-anular-y-empezar-de-cero)
- [Antes de empezar a vender de verdad](#antes-de-empezar-a-vender-de-verdad)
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
| **Modo práctica** | Botón **PRACTICAR**: empleados nuevos y clientes prueban todo (vender, cobrar, fiar, cerrar caja) en una copia de la bodega. **Nada queda registrado** en las ventas reales. |
| **Anular por error** | Justo después de cobrar o desde Ventas. El vendedor necesita la contraseña del dueño en ese momento; el dinero y el stock vuelven solos. |
| **Empezar de cero** | Después de la demostración: borra ventas, cajas y fiados de prueba y deja productos y usuarios. Con copia de seguridad antes. |
| **Seguridad** | Dos roles (Administrador y Vendedor). El vendedor no ve costos ni ganancias. Todo cambio importante queda registrado: quién, qué y cuándo. |
| **Catálogo inicial** | 213 productos peruanos de 210 marcas en 8 categorías, listos para vender. |

**Código de colores fijo** (el mismo en todas las pantallas):
🟩 verde = cobrar, efectivo, confirmar · 🟪 morado = Yape · 🟦 turquesa = Plin · 🟧 ámbar = fiado y alertas · 🟥 rojo = anular, bajas, cerrar caja.

<p align="center">
  <img src="docs/capturas/05-cobrar-vuelto.png" alt="Ventana de cobro con vuelto" width="49%">
  <img src="docs/capturas/02-inicio.png" alt="Inicio con resumen del día y alertas" width="49%">
</p>

---

## Instalarlo en una bodega real

Un instalador de un solo clic deja todo listo en la computadora del cliente (Windows 10 u 11):

1. Descarga el proyecto (botón verde **Code → Download ZIP**) y descomprímelo.
2. En la carpeta **`instalador`**, doble clic en **`INSTALAR-EN-BODEGA.bat`** y acepta el permiso de administrador.
3. Responde 7 preguntas: nombre de la bodega, contraseñas del dueño y del vendedor, catálogo, copia extra de respaldos…
4. Déjalo trabajar de 10 a 20 minutos.

Instala **PostgreSQL** y **Node.js** si faltan (sin Docker) y deja el sistema así:

- **Arranca solo** al prender la computadora, sin ventanas, y se reinicia solo si algo falla.
- **Copias de seguridad automáticas** todos los días a las 13:00 y 21:30, con copia extra opcional en OneDrive o un USB.
- **Ícono "Bodegas Pro"** en el escritorio, que lo abre como una aplicación.
- **Celulares y tablets** del Wi-Fi de la bodega pueden entrar.

El mismo instalador **actualiza** a una versión nueva sin tocar los datos, y la carpeta `instalador` trae
`RESPALDAR-AHORA.bat`, `RESTAURAR-RESPALDO.bat` y `REINICIAR-SISTEMA.bat`.

**Guía completa, con lista de verificación para el día de la instalación:
[docs/INSTALACION-BODEGA.md](docs/INSTALACION-BODEGA.md)**

---

## Usarlo desde el celular o la tablet

Sí: cualquier celular o tablet conectado al **mismo Wi-Fi** de la bodega puede usarlo, sin internet.
En la computadora entra a **Ajustes → Celulares y tablets**, escanea el código QR con la cámara del celular y entra
con tu usuario. Para dejarlo como app: en Chrome, menú **⋮ → Agregar a pantalla principal**.

Cada persona entra con su usuario, y el dueño puede tener su sesión abierta en la computadora y en su celular a la vez.

<p align="center">
  <img src="docs/capturas/13-celulares-qr.png" alt="Ajustes, Celulares y tablets, con código QR" width="58%">
  <img src="docs/capturas/14-celular-inicio.png" alt="Inicio en un celular" width="19%">
  <img src="docs/capturas/15-celular-caja.png" alt="Caja en un celular" width="19%">
</p>

> La computadora debe estar prendida, porque guarda los datos. Para escanear códigos en una tablet usa un lector
> Bluetooth: el navegador no deja usar la cámara del celular sin conexión segura (https).

---

## Probarlo en tu computadora

Para conocerlo o programar, sin instalar nada permanente. Usa Docker para la base de datos.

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
| `admin` | `Admin#2026` | Todo: precios, compras, reportes, anular ventas, usuarios, empezar de cero |
| `vendedor` | `Vende#2026` | Vender, abrir y cerrar su caja, fiar y cobrar el fiado |

### Prueba rápida (2 minutos)

1. Toca **Vender**, escribe `100` y toca **ABRIR CAJA**.
2. Toca dos productos y luego **COBRAR**.
3. Toca el billete **S/ 50**: el vuelto aparece al instante. Toca **CONFIRMAR COBRO** e **IMPRIMIR TICKET**.
4. Prueba **FIAR** con un cliente nuevo y al final **Caja → CERRAR CAJA**.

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

## Practicar, anular y empezar de cero

<p align="center">
  <img src="docs/capturas/16-modo-practica.png" alt="Modo práctica con la franja de aviso" width="49%">
  <img src="docs/capturas/17-anular-vendedor.png" alt="Anulación con la contraseña del dueño" width="49%">
</p>

### Modo práctica (para aprender o hacer demostraciones)

- En la pantalla de ingreso: escribe usuario y contraseña y toca **PRACTICAR** en vez de INGRESAR.
  También desde **Inicio → Modo práctica**.
- Arriba aparece una franja oscura con **MODO PRÁCTICA**: todo lo que se haga ahí (abrir caja, vender, fiar, anular,
  cerrar caja, reportes) ocurre en **una copia** de la bodega. Las ventas, la caja y el stock reales **no cambian**.
- La copia tiene los mismos productos y precios; los que no tienen stock reciben 50 unidades (o 20 kg) de práctica.
  Los tickets de práctica dicen **\*\*\* PRÁCTICA \*\*\***.
- **Empezar práctica de cero** borra lo practicado; **Salir de práctica** vuelve a la bodega real.
- Ideal para enseñarle el sistema a un cliente y que lo pruebe él mismo, sin tener que borrar nada después.

### Anular una venta por error o emergencia

- **Recién cobrada:** en la ventana del vuelto, **"Me equivoqué: anular esta venta"**.
- **De antes:** en **Ventas**, toca la venta → **ANULAR VENTA**.
- Elige el motivo (*Me equivoqué de producto*, *Cobré de más*...). El **dueño** anula directo; un **vendedor** necesita
  que el dueño escriba ahí mismo su usuario y contraseña, para que nadie anule a escondidas.
- El dinero sale de la caja (o se borra la deuda si fue fiado) y los productos vuelven al stock. La venta no desaparece:
  queda marcada **ANULADA**, con quién la pidió y quién la autorizó, en **Ajustes → Quién hizo qué**.

### Empezar de cero (después de la demostración)

En **Ajustes → Práctica y empezar de cero**, solo el dueño. Borra ventas, cajas, fiados, compras, bajas y el registro de
movimientos; conserva productos, precios, usuarios y datos del negocio. Pregunta si el stock queda **en cero** (para
contarlo y cargarlo con Compras) o se **mantiene** como stock inicial, y si se borran los clientes de fiado. Pide
escribir **EMPEZAR DE CERO** y la contraseña, y saca una **copia de seguridad antes**: si fue un error, se recupera con
`RESTAURAR-RESPALDO.bat`. Los tickets vuelven a empezar en el número 1.

<p align="center"><img src="docs/capturas/18-empezar-de-cero.png" alt="Ventana Empezar de cero" width="60%"></p>

> Por qué no se puede borrar "un mes de ventas": cada venta está unida a la caja de ese día, a las deudas y al stock,
> y la ley pide conservar los registros que sustentan las operaciones (Código Tributario, art. 87). El sistema guarda
> todo sin límite de días y ocupa poco: unos 200 MB por año en una bodega muy movida.

---

## Antes de empezar a vender de verdad

El instalador de la bodega ya se encarga de las contraseñas, de empezar sin stock de ejemplo y de las copias de
seguridad. Lo que queda por hacer con el dueño:

0. Si hiciste pruebas fuera del modo práctica: **Ajustes → Práctica y empezar de cero → EMPEZAR DE CERO**.
1. **Datos de la bodega** (RUC, dirección, teléfono) en **Ajustes → Mi negocio**. Salen en el ticket.
2. **Inventario inicial:** cuenta la mercadería y regístrala con **Compras** (cantidad, costo y vencimiento).
3. **Un usuario para cada persona** que atiende, en **Ajustes → Usuarios**.
4. **Códigos de barras reales:** la primera vez que escanees cada producto, elige *"Es un producto que ya tengo"*.
5. **Revisa con el contador:** el ticket es un control interno, no un comprobante de pago de SUNAT. La ganancia se
   calcula con IGV incluido, y las boletas de más de S/ 700 piden DNI o RUC.

La guía [docs/INSTALACION-BODEGA.md](docs/INSTALACION-BODEGA.md) trae la lista completa, la capacitación y la marcha blanca.

---

## Si algo falla

| Mensaje | Qué hacer |
|---|---|
| `Tu Node.js es muy antiguo` o `Prisma only supports Node.js versions 20.19+` | Instala la versión **LTS** desde nodejs.org, reinicia y vuelve a intentar. Comprueba con `node -v`. |
| `Falta Docker` o `No se pudo encender la base de datos` | Abre Docker Desktop y espera a que diga **"Engine running"**. |
| `port is already allocated` | Otro programa usa el puerto **55432**. Cambia el número en `docker-compose.yml` y en `apps/api/.env`. |
| `EPERM: operation not permitted` | Reinicia la computadora (Windows dejó archivos bloqueados), borra la carpeta `node_modules` y vuelve a abrir `iniciar.bat`. |
| La tablet no conecta | Misma red Wi-Fi que la computadora, y la red de Windows marcada como **privada**. |

Problemas de la instalación en una bodega: ver la tabla al final de [docs/INSTALACION-BODEGA.md](docs/INSTALACION-BODEGA.md).

---

## Para programadores

### Tecnologías

| Parte | Tecnología |
|---|---|
| Interfaz | React 18 + Vite + Tailwind CSS + Lucide, fuentes Atkinson Hyperlegible y Fredoka |
| Servidor | Node.js + NestJS 10, autenticación JWT (access + refresh con rotación, una sesión por dispositivo), BCrypt |
| Base de datos | PostgreSQL 16 + Prisma 7 |
| Documentos | ExcelJS (.xlsx), PDFKit (tickets de 80 mm y reportes) |
| Códigos de barras | Lector USB/Bluetooth como teclado + cámara con zxing |
| Instalación en Windows | PowerShell + winget (PostgreSQL 16 y Node.js LTS), Programador de tareas, `pg_dump` para respaldos |

### Estructura

```
bodegas-pro/
├── apps/
│   ├── api/                     Servidor NestJS (también sirve la interfaz compilada)
│   │   ├── prisma/
│   │   │   ├── schema.prisma        Modelo de datos (24 tablas)
│   │   │   ├── reglas_extra.sql     Reglas que Prisma no expresa: CHECK, historial inmutable, búsqueda
│   │   │   └── catalogo-peru.json   Catálogo inicial de 213 productos
│   │   ├── src/
│   │   │   ├── common/              Dinero, bloqueos, errores en español, guardias de rol
│   │   │   ├── modules/             auth, usuarios, catalogo, inventario, caja, ventas,
│   │   │   │                        clientes, alertas, reportes, auditoria, configuracion, sistema
│   │   │   └── seed/                Datos iniciales e importación del catálogo
│   │   ├── scripts/                 supervisor.js, respaldo.js, restaurar.js (producción)
│   │   └── test/                    68 pruebas (incluye concurrencia y modo práctica)
│   └── web/                     Interfaz React
│       └── src/
│           ├── components/          Botones, teclado numérico, kiosko, escáner
│           ├── lib/                 Cliente HTTP, formato de soles, centro de teclado
│           └── pages/               Inicio, Vender, Caja, Fiado, Ventas, Productos, Compras, Reportes, Ajustes
├── instalador/                  Instalación real en Windows: INSTALAR-EN-BODEGA.bat y herramientas
├── docs/                        Guía de instalación, arquitectura y capturas
├── docker-compose.yml           PostgreSQL en el puerto 55432 (para probar)
├── iniciar.bat / iniciar.sh     Probarlo con Docker en un clic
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
| `npm test` | Ejecuta las 68 pruebas del servidor (antes, una vez: `npm run test:preparar-bd --prefix apps/api`) |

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

1. **Envío de boletas a SUNAT.** El PDF de la boleta se genera con IGV, pero el envío requiere contratar un proveedor
   de facturación electrónica (OSE o PSE).
2. **Imprimir directo en la ticketera**, sin abrir el PDF.
3. **Conexión segura (https) en la red del local**, para usar la cámara en tablets y celulares.
4. **Cargar o actualizar productos desde un Excel** dentro de la aplicación.
5. **Cargar deudas antiguas de fiado** al empezar (hoy se siguen en el cuaderno hasta que se paguen).
6. **Seguir vendiendo si se apaga la computadora principal.** Hoy todo depende de ella.
7. **Probar el instalador en muchas computadoras distintas.** Se probaron sus piezas, pero aún no en Windows real.

---

## Licencia

Código abierto bajo la [licencia MIT](LICENSE): puedes usarlo, modificarlo y compartirlo libremente, siempre que
mantengas el aviso de autoría. Hecho por [MaggiePeru](https://github.com/MaggiePeru).
