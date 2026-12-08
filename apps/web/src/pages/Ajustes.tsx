import { KeyRound, MonitorSmartphone, Save, Smartphone, UserCheck, UserPlus, UserX, Wifi } from 'lucide-react';
import QRCode from 'qrcode';
import { FormEvent, useEffect, useState } from 'react';
import { PracticaYDatos } from '../components/EmpezarDeCero';
import { Boton, Campo, Cargando, Modal, Opciones, Paginador, Titulo, useAviso, useDatos } from '../components/ui';
import { api } from '../lib/api';
import { useAuth, useConfig } from '../lib/contexto';
import { fechaHora } from '../lib/formato';

export default function Ajustes() {
  const [pestana, setPestana] = useState<'negocio' | 'usuarios' | 'celulares' | 'auditoria' | 'practica'>('negocio');
  return (
    <div className="mx-auto max-w-5xl">
      <Titulo>Ajustes</Titulo>
      <Opciones valor={pestana} alCambiar={setPestana} opciones={[{ valor: 'negocio', texto: 'Mi negocio' }, { valor: 'usuarios', texto: 'Usuarios' }, { valor: 'celulares', texto: 'Celulares y tablets' }, { valor: 'auditoria', texto: 'Quién hizo qué' }, { valor: 'practica', texto: 'Práctica y empezar de cero' }]} />
      <div className="mt-5">{pestana === 'negocio' ? <Negocio /> : pestana === 'usuarios' ? <Usuarios /> : pestana === 'celulares' ? <Celulares /> : pestana === 'practica' ? <PracticaYDatos /> : <Auditoria />}</div>
    </div>
  );
}

function Negocio() {
  const aviso = useAviso();
  const { config, recargarConfig } = useConfig();
  const [f, setF] = useState<any>(null);
  useEffect(() => { if (config) setF({ ...config, ruc: config.ruc ?? '', direccion: config.direccion ?? '', telefono: config.telefono ?? '' }); }, [config]);
  if (!f) return <Cargando />;
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('/configuracion', { method: 'PATCH', body: { nombreNegocio: f.nombreNegocio, ruc: f.ruc || undefined, direccion: f.direccion || undefined, telefono: f.telefono || undefined, mensajePieTicket: f.mensajePieTicket, diasAlertaVencimiento: f.diasAlertaVencimiento } });
      aviso('Datos del negocio guardados.', 'exito'); recargarConfig();
    } catch (err: any) { aviso(err.message, 'error'); }
  };
  return (
    <form onSubmit={guardar} className="space-y-4 rounded-3xl border-3 border-linea bg-papel p-5">
      <p className="text-lg text-suave">Estos datos salen en el ticket y en la boleta.</p>
      <Campo etiqueta="Nombre de la bodega" value={f.nombreNegocio} onChange={(e) => setF({ ...f, nombreNegocio: e.target.value })} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="RUC" inputMode="numeric" value={f.ruc} onChange={(e) => setF({ ...f, ruc: e.target.value })} />
        <Campo etiqueta="Teléfono" value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} />
      </div>
      <Campo etiqueta="Dirección" value={f.direccion} onChange={(e) => setF({ ...f, direccion: e.target.value })} />
      <Campo etiqueta="Mensaje al final del ticket" value={f.mensajePieTicket} onChange={(e) => setF({ ...f, mensajePieTicket: e.target.value })} />
      <div>
        <p className="mb-1 text-lg font-bold">Avisar de vencimientos con anticipación de</p>
        <Opciones valor={f.diasAlertaVencimiento} alCambiar={(d) => setF({ ...f, diasAlertaVencimiento: d })} opciones={[7, 15, 30].map((d) => ({ valor: d, texto: `${d} días` }))} />
      </div>
      <Boton type="submit" color="cobrar" tamano="lg" icono={Save}>GUARDAR</Boton>
    </form>
  );
}

function Usuarios() {
  const aviso = useAviso();
  const { usuario: yo } = useAuth();
  const usuarios = useDatos(() => api('/usuarios'), []);
  const [nuevo, setNuevo] = useState(false);
  const [clave, setClave] = useState<any>(null);
  const cambiar = async (u: any, body: any, texto: string) => {
    try { await api(`/usuarios/${u.id}`, { method: 'PATCH', body }); aviso(texto, 'exito'); usuarios.recargar(); }
    catch (e: any) { aviso(e.message, 'error'); }
  };
  return (
    <>
      <Boton color="cobrar" tamano="lg" icono={UserPlus} className="mb-4" onClick={() => setNuevo(true)}>NUEVO USUARIO</Boton>
      {usuarios.cargando ? <Cargando /> : (
        <ul className="space-y-2">
          {usuarios.datos?.map((u: any) => (
            <li key={u.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-3 p-4 ${u.activo ? 'border-linea bg-papel' : 'border-linea bg-fondo opacity-70'}`}>
              <span className="text-lg"><b className="text-xl">{u.nombre}</b> ({u.username})<br />
                <span className="text-suave">{u.rol === 'ADMIN' ? 'Administrador' : 'Vendedor'}{!u.activo && ', desactivado'}{u.ultimoLogin && `, entró por última vez ${fechaHora(u.ultimoLogin)}`}</span>
              </span>
              <span className="flex flex-wrap gap-2">
                <Boton icono={KeyRound} onClick={() => setClave(u)}>Cambiar clave</Boton>
                {u.id !== yo?.id && (u.activo
                  ? <Boton color="peligro" icono={UserX} onClick={() => cambiar(u, { activo: false }, `${u.nombre} ya no puede entrar.`)}>Desactivar</Boton>
                  : <Boton icono={UserCheck} onClick={() => cambiar(u, { activo: true }, `${u.nombre} puede entrar de nuevo.`)}>Activar</Boton>)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {nuevo && <NuevoUsuario alCerrar={() => setNuevo(false)} alCrear={() => { setNuevo(false); usuarios.recargar(); }} />}
      {clave && <CambiarClave usuario={clave} alCerrar={() => setClave(null)} />}
    </>
  );
}

function NuevoUsuario({ alCerrar, alCrear }: { alCerrar: () => void; alCrear: () => void }) {
  const aviso = useAviso();
  const [f, setF] = useState({ nombre: '', username: '', password: '', rol: 'VENDEDOR' });
  const crear = async (e: FormEvent) => {
    e.preventDefault();
    try { await api('/usuarios', { method: 'POST', body: f }); aviso('Usuario creado.', 'exito'); alCrear(); }
    catch (err: any) { aviso(err.message, 'error'); }
  };
  return (
    <Modal titulo="Nuevo usuario" alCerrar={alCerrar} ancho="max-w-lg">
      <form onSubmit={crear} className="space-y-4">
        <Campo etiqueta="Nombre" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} required autoFocus />
        <Campo etiqueta="Usuario para entrar" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase().replace(/\s/g, '') })} required ayuda="Sin espacios. Ej: maria" />
        <Campo etiqueta="Contraseña (mínimo 8)" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} minLength={8} required />
        <Opciones valor={f.rol} alCambiar={(r) => setF({ ...f, rol: r })} opciones={[{ valor: 'VENDEDOR', texto: 'Vendedor' }, { valor: 'ADMIN', texto: 'Administrador' }]} />
        <Boton type="submit" color="cobrar" tamano="lg" ancho>CREAR USUARIO</Boton>
      </form>
    </Modal>
  );
}

function CambiarClave({ usuario, alCerrar }: { usuario: any; alCerrar: () => void }) {
  const aviso = useAviso();
  const [clave, setClave] = useState('');
  const guardar = async () => {
    try { await api(`/usuarios/${usuario.id}`, { method: 'PATCH', body: { password: clave } }); aviso('Clave cambiada.', 'exito'); alCerrar(); }
    catch (e: any) { aviso(e.message, 'error'); }
  };
  return (
    <Modal titulo={`Nueva clave para ${usuario.nombre}`} alCerrar={alCerrar} ancho="max-w-md">
      <Campo etiqueta="Nueva contraseña (mínimo 8)" type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoFocus />
      <Boton color="cobrar" tamano="lg" ancho className="mt-4" disabled={clave.length < 8} onClick={guardar}>GUARDAR CLAVE</Boton>
    </Modal>
  );
}

const ACCIONES: Record<string, string> = {
  CAMBIO_PRECIO: 'Cambió un precio', ANULACION_VENTA: 'Anuló una venta', MERMA: 'Dio de baja mercadería', APERTURA_CAJA: 'Abrió caja',
  CIERRE_CAJA: 'Cerró caja', ABONO_FIADO: 'Recibió un pago de fiado', COMPRA: 'Registró una compra', PRODUCTO_CREADO: 'Creó un producto',
  PRODUCTO_DESACTIVADO: 'Activó o desactivó un producto', USUARIO_CREADO: 'Creó un usuario', USUARIO_MODIFICADO: 'Modificó un usuario', CONFIG_CAMBIADA: 'Cambió datos del negocio',
  DATOS_REINICIADOS: 'Empezó de cero (borró ventas, cajas y movimientos)',
};

function Auditoria() {
  const [pagina, setPagina] = useState(1);
  const [accion, setAccion] = useState('');
  const r = useDatos(() => api(`/auditoria?limite=25&pagina=${pagina}${accion ? `&accion=${accion}` : ''}`), [pagina, accion]);
  const resumen = (d: any) => {
    if (!d) return '';
    if (d.motivo) return `Motivo: ${d.motivo}${d.pedidoPor ? ` · Lo pidió ${d.pedidoPor}, autorizó ${d.autorizadoPor}` : ''}`;
    if (d.borrado) return `Se borraron ${d.borrado.ventas} ventas y ${d.borrado.cajas} cajas${d.copia ? ` · Copia: ${d.copia}` : ''}`;
    if (d.diferencia !== undefined) return `Esperado S/ ${d.esperado}, contado S/ ${d.contado}`;
    if (d.antes) return `Venta S/ ${d.antes.venta} a S/ ${d.despues.venta}`;
    if (d.detalle) return `${d.producto ?? ''}: ${d.detalle}`;
    if (d.cliente) return `${d.cliente}: S/ ${d.monto}`;
    if (d.proveedor) return `${d.proveedor}: S/ ${d.total}`;
    return d.nombre ?? d.username ?? '';
  };
  return (
    <>
      <Opciones valor={accion} alCambiar={(a) => { setAccion(a); setPagina(1); }} opciones={[{ valor: '', texto: 'Todo' }, { valor: 'ANULACION_VENTA', texto: 'Anulaciones' }, { valor: 'CAMBIO_PRECIO', texto: 'Precios' }, { valor: 'MERMA', texto: 'Bajas' }, { valor: 'CIERRE_CAJA', texto: 'Cierres de caja' }]} />
      {r.cargando && !r.datos ? <Cargando /> : (
        <ul className="mt-4 divide-y-2 divide-linea rounded-2xl border-3 border-linea bg-papel">
          {r.datos?.datos.map((a: any) => (
            <li key={a.id} className="p-3 text-lg">
              <b>{a.usuario?.nombre ?? 'Sistema'}</b> {(ACCIONES[a.accion] ?? a.accion).toLowerCase()}
              <span className="block text-suave">{fechaHora(a.creadoEn)}</span>
              {resumen(a.detalle) && <span className="block">{resumen(a.detalle)}</span>}
            </li>
          ))}
        </ul>
      )}
      {r.datos && <Paginador pagina={pagina} total={r.datos.total} limite={25} alCambiar={setPagina} />}
    </>
  );
}

// ---------------------------------------------------------------- Conectar celulares y tablets
function Qr({ texto }: { texto: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => { QRCode.toDataURL(texto, { width: 320, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1C2240', light: '#FFFFFF' } }).then(setSrc).catch(() => setSrc('')); }, [texto]);
  return src ? <img src={src} alt={`Código QR para abrir ${texto}`} className="h-64 w-64 rounded-2xl border-3 border-linea bg-papel p-2" /> : <div className="h-64 w-64" />;
}

function Celulares() {
  const r = useDatos<{ puerto: number; direcciones: { adaptador: string; url: string }[] }>(() => api('/sistema/conexion'), []);
  const desdeRed = !['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (r.cargando && !r.datos) return <Cargando />;
  const direcciones = r.datos?.direcciones ?? [];
  const principal = desdeRed ? window.location.origin : direcciones[0]?.url;
  const pasos = [
    { icono: Wifi, titulo: 'Conéctalo al mismo Wi-Fi', texto: 'El celular o la tablet debe estar en el Wi-Fi de la bodega. No necesita internet: basta con que el router esté prendido.' },
    { icono: Smartphone, titulo: 'Escanea el código con la cámara', texto: 'Abre la cámara del celular, apunta al código y toca el enlace que aparece. O escribe la dirección en Chrome.' },
    { icono: KeyRound, titulo: 'Entra con tu usuario', texto: 'Cada persona con su propio usuario. El dueño puede tener la sesión abierta en la computadora y en su celular a la vez.' },
    { icono: MonitorSmartphone, titulo: 'Déjalo como una app', texto: 'Android (Chrome): menú ⋮ → "Agregar a pantalla principal". iPhone (Safari): botón Compartir → "Agregar a inicio". Aparece el ícono de Bodegas Pro.' },
  ];
  return (
    <div className="grid gap-5 lg:grid-cols-[auto_1fr]">
      <section className="flex flex-col items-center rounded-3xl border-3 border-linea bg-papel p-5 text-center">
        {principal ? (
          <>
            <Qr texto={principal} />
            <p className="mt-3 text-lg text-suave">o escribe en el navegador:</p>
            <p className="num font-display text-2xl font-semibold">{principal.replace('http://', '')}</p>
            {direcciones.length > 1 && !desdeRed && (
              <p className="mt-3 max-w-xs text-suave">Si no abre, prueba: {direcciones.slice(1).map((d) => d.url.replace('http://', '')).join(', ')}</p>
            )}
          </>
        ) : (
          <p className="max-w-xs text-xl">Esta computadora no está conectada a ninguna red Wi-Fi o cable. Conéctala al router de la bodega y vuelve a abrir esta pestaña.</p>
        )}
      </section>
      <section className="space-y-3">
        {pasos.map((p, i) => (
          <div key={i} className="flex gap-4 rounded-3xl border-3 border-transparent bg-papel p-4 shadow-[0_3px_0_#D3DDF0]">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-cielo text-white"><p.icono size={30} strokeWidth={2.4} /></span>
            <div><p className="font-display text-xl font-semibold">{i + 1}. {p.titulo}</p><p className="text-lg text-suave">{p.texto}</p></div>
          </div>
        ))}
        <div className="rounded-3xl border-3 border-fiado bg-fiado-claro p-4 text-lg text-fiado-texto">
          <b>Ten en cuenta:</b> la computadora debe estar prendida para que los celulares funcionen. En el celular no se puede escanear con su cámara
          (el navegador lo bloquea sin conexión segura): para escanear usa un lector de códigos Bluetooth. Si no conecta, revisa que el Wi-Fi de la
          computadora esté como <b>red privada</b> en Windows.
        </div>
      </section>
    </div>
  );
}
