# Instalar Bodegas Pro en una bodega real

Guía para quien instala el sistema en la computadora del cliente. Se hace **una sola vez**, en unos 30 minutos,
y después el dueño no tiene que tocar nada técnico: prende la computadora y Bodegas Pro se abre solo.

> ¿Solo quieres probarlo o programar? Usa `iniciar.bat` con Docker, como explica el [README](../README.md).
> Esta guía es para dejarlo funcionando de verdad.

## Qué queda instalado

| Pieza | Qué hace |
|---|---|
| **PostgreSQL 16** | Guarda los datos. Queda como servicio de Windows: arranca solo al prender la PC. |
| **Bodegas Pro** | Arranca solo al prender la PC, sin ventanas, y se reinicia solo si algo falla. |
| **Copias de seguridad** | Automáticas todos los días a las 13:00 y a las 21:30. Si la PC estaba apagada, se hacen al prenderla. |
| **Ícono "Bodegas Pro"** | En el escritorio y en el menú Inicio. Abre el sistema como una aplicación, sin barra del navegador. |
| **Paso en el Firewall** | Para que entren los celulares y tablets del Wi-Fi de la bodega. |

Todo queda en **`C:\BodegasPro`**. No necesita Docker ni internet para funcionar día a día.

---

## Antes de ir a la bodega

- [ ] Computadora con **Windows 10 u 11 de 64 bits** (no hace falta que sea potente).
- [ ] **Internet durante la instalación** (para descargar Node.js, PostgreSQL y las piezas del programa).
- [ ] Una cuenta de Windows **con permiso de administrador**.
- [ ] El **zip del proyecto** (en GitHub: botón verde **Code → Download ZIP**) en un USB o descargado ahí mismo.
- [ ] Opcional: lector de códigos de barras USB, impresora térmica de 80 mm y un **UPS** (no-break).

Conversa con el dueño antes y anota:

- [ ] **Nombre de la bodega** (sale en el ticket).
- [ ] **Contraseña del dueño** (usuario `admin`) y **del vendedor** (usuario `vendedor`). Mínimo 8 caracteres.
- [ ] Si quiere empezar con el **catálogo de 213 productos peruanos** o con la lista vacía.
- [ ] Dónde guardar **una copia extra de los respaldos**: OneDrive (si lo usa) o un USB que quede conectado.

---

## Instalación paso a paso

### 1. Descomprime el proyecto
Clic derecho en el zip → **Extraer todo…** → en el Escritorio o en Descargas. No importa dónde: el instalador lo copia solo a `C:\BodegasPro`.

### 2. Abre el instalador
Entra a la carpeta **`instalador`** y haz doble clic en **`INSTALAR-EN-BODEGA.bat`**.

- Si aparece un aviso azul *"Windows protegió su PC"*: **Más información → Ejecutar de todas formas**.
- Windows pedirá permiso de administrador: **Sí**.

### 3. Responde las preguntas (2 minutos)
El instalador pregunta todo al principio; **Enter** acepta lo que está entre corchetes:

1. Nombre de la bodega.
2. Contraseña del dueño, dos veces. No se ve mientras la escribes: es normal.
3. Contraseña del vendedor, dos veces.
4. ¿Cargar el catálogo de 213 productos? (sin stock: el stock real se registra después con Compras).
5. ¿Es solo una prueba con stock de ejemplo? Para una bodega real: **N**.
6. ¿Copia extra de los respaldos en OneDrive o en otra carpeta?
7. ¿Abrir Bodegas Pro solo al encender la computadora? Recomendado: **S**.

### 4. Déjalo trabajar (10 a 20 minutos)
Verás los pasos del `[1/9]` al `[9/9]`. Instala Node.js y PostgreSQL si faltan, crea la base de datos, prepara el
programa y lo deja funcionando. **No cierres la ventana.** Si algo falla, el mensaje en rojo dice qué pasó:
toma una foto de la ventana.

Si Windows avisa que la red Wi-Fi está como **pública**, responde **S** para marcarla como privada.
Si no, Windows no deja entrar a los celulares.

### 5. Comprueba que quedó bien
Al terminar se abre Bodegas Pro solo. Revisa con el dueño:

- [ ] Entra con `admin` y su contraseña.
- [ ] **Ajustes → Mi negocio**: completa RUC, dirección y teléfono.
- [ ] Sal y vuelve a entrar con **PRACTICAR**: abre caja, haz una venta de prueba e imprime el ticket (debe decir
      *PRÁCTICA*). Así la prueba no queda en las ventas reales.
- [ ] **Ajustes → Celulares y tablets**: escanea el código QR con un celular y entra.
- [ ] **Reinicia la computadora**: Bodegas Pro debe abrirse solo después de iniciar sesión.
- [ ] Anota la carpeta de respaldos: `C:\BodegasPro\respaldos`.

Al final también queda el archivo `C:\BodegasPro\datos-instalacion.txt`, con la contraseña de administrador de
PostgreSQL. **Guárdala en un lugar seguro** (solo la necesita un técnico, nunca el dueño).

---

## Celulares y tablets

**Sí se puede usar** desde cualquier celular o tablet conectado al **mismo Wi-Fi** de la bodega. No necesita
internet: basta con que el router esté prendido.

1. En la computadora: **Ajustes → Celulares y tablets**. Aparece un **código QR**.
2. En el celular: abre la **cámara**, apunta al código y toca el enlace. O escribe la dirección que aparece
   debajo del QR, por ejemplo `192.168.1.25:3000`.
3. Entra con tu usuario.
4. Para dejarlo como una app con su ícono:
   - **Android (Chrome):** menú **⋮ → Agregar a pantalla principal**.
   - **iPhone (Safari):** botón **Compartir → Agregar a inicio**.

Para tener en cuenta:

- **La computadora debe estar prendida.** Es la que guarda los datos; los celulares solo se conectan a ella.
- **Cada persona con su usuario.** El dueño puede tener su sesión abierta en la computadora y en el celular a la vez.
- **Escanear desde el celular:** el navegador no permite usar la cámara del celular dentro del sistema (por seguridad,
  sin conexión https). Para escanear en una tablet usa un **lector de códigos Bluetooth**: funciona como un teclado.
- **Ideal para el dueño:** ver las ventas del día, la caja y quién debe desde cualquier rincón de la bodega.
- **Si la dirección cambia:** el router puede darle otra dirección a la computadora. Si un día el celular no conecta,
  vuelve a escanear el QR. Para que no cambie, se puede reservar la dirección en el router (pregúntale al técnico de internet).

---

## Mantenimiento

Todo está en `C:\BodegasPro\instalador`. Cada archivo pide permiso de administrador solo.

| Archivo | Para qué |
|---|---|
| `RESPALDAR-AHORA.bat` | Saca una copia de seguridad en este momento (por ejemplo, antes de llevarse la PC a reparar). |
| `RESTAURAR-RESPALDO.bat` | Recupera los datos de una copia. Muestra la lista, eliges el número y escribes **SI** para confirmar. Antes guarda una copia del estado actual, por si te equivocas. |
| `REINICIAR-SISTEMA.bat` | Apaga y vuelve a prender Bodegas Pro, si algo se ve raro. |
| `INSTALAR-EN-BODEGA.bat` | También sirve para **actualizar** (ver abajo). |

### Copias de seguridad
- Se guardan en `C:\BodegasPro\respaldos`, con nombres como `bodegas-2026-12-07_2130.dump`.
- Se conservan **30 días**, y siempre al menos las 7 más recientes.
- Si elegiste OneDrive o un USB, cada copia se duplica ahí. **Una copia solo en la misma computadora no protege
  si se daña el disco o roban la PC**: la copia extra es muy recomendable.

### Actualizar a una versión nueva
1. Descarga y descomprime la versión nueva, en cualquier carpeta.
2. Abre **`instalador\INSTALAR-EN-BODEGA.bat`** de la versión nueva.
3. Detecta que ya estaba instalado: **saca una copia de seguridad**, actualiza el programa y lo vuelve a encender.
   No pregunta nada ni toca las ventas, los productos, los usuarios ni las contraseñas.

### Si se daña la computadora
1. En la computadora nueva, instala Bodegas Pro con esta guía.
2. Copia el respaldo más reciente (de OneDrive o del USB) a `C:\BodegasPro\respaldos`.
3. Abre `RESTAURAR-RESPALDO.bat` y elige ese respaldo.

### Si algo no funciona

| Qué pasa | Qué hacer |
|---|---|
| El ícono abre una página en blanco o "no se puede conectar" | Espera un minuto (puede estar arrancando) y vuelve a abrirlo. Si sigue, `REINICIAR-SISTEMA.bat`. |
| Los celulares no conectan | Mismo Wi-Fi; vuelve a escanear el QR; la red de Windows debe ser **privada** (Configuración → Red e Internet → Wi-Fi → la red → Tipo de perfil de red: Privada). |
| El instalador dice que falta "Instalador de aplicación" (winget) | Actualízalo desde Microsoft Store, o instala Node.js LTS desde nodejs.org y PostgreSQL 16 desde postgresql.org, y vuelve a abrir el instalador. |
| Ya había otro PostgreSQL en la computadora | El instalador lo detecta y pide la contraseña de su usuario `postgres`. Usa su propia base de datos (`bodegas_pro`) sin tocar las demás. |
| Quiero ver qué pasó | Registros en `C:\BodegasPro\registros`: `sistema-AAAA-MM.log` y `respaldos-AAAA-MM.log`. |

---

## Demostraciones a posibles clientes

Lleva una laptop con Bodegas Pro instalado (respondiendo **S** a *"¿Es solo una prueba con stock de ejemplo?"*) y usa
siempre **PRACTICAR**: el cliente vende, cobra con Yape, fía y cierra caja él mismo. Entre una visita y otra, toca
**Empezar práctica de cero** en la franja de arriba y queda como nueva.

Cuando un cliente compra, en **su** computadora haz la instalación normal (respuesta **N** a la prueba). Si por error
vendieron fuera de la práctica, **Ajustes → Práctica y empezar de cero** lo deja limpio (con copia de seguridad antes).

---

## Antes del primer día de ventas

1. **Inventario inicial:** cuenta la mercadería y regístrala en **Compras**, con cantidad, costo y vencimiento.
   Es lo más trabajoso: calcula una tarde.
2. **Códigos de barras reales:** la primera vez que escanees cada producto aparece *"Código nuevo"*: elige
   **ES UN PRODUCTO QUE YA TENGO** y búscalo. Se puede ir haciendo durante la primera semana.
3. **Clientes de fiado:** regístralos con su límite. Las deudas que ya tenían se siguen llevando en el cuaderno
   hasta que las paguen: el sistema todavía no tiene una opción para cargar deudas antiguas.
4. **Capacitación de 30 minutos** con quien atiende, en **modo práctica** (botón PRACTICAR al ingresar): una venta,
   un fiado, una anulación y un cierre de caja. Nada de eso cuenta. Al terminar, **Empezar práctica de cero**.
   Si alguna prueba se hizo fuera de la práctica: **Ajustes → Práctica y empezar de cero → EMPEZAR DE CERO**.
5. **Dos semanas de marcha blanca:** se sigue anotando en el cuaderno y se compara la caja cada noche.

### Sobre SUNAT
El ticket de Bodegas Pro es un **control interno**, no un comprobante de pago. Una bodega en el **Nuevo RUS** emite
boletas de venta (en talonario, o gratis con la App Emprender SUNAT o SUNAT en línea) o tickets de máquina
registradora autorizada. En otros regímenes la boleta debe ser electrónica y hay que conectar el sistema con un
proveedor de facturación electrónica (OSE o PSE), algo que todavía no está hecho. **Confírmalo con el contador del cliente.**
