import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Marco } from './components/Marco';
import { ProveedorAvisos } from './components/ui';
import { ProveedorAuth, ProveedorCaja, ProveedorConfig, useAuth } from './lib/contexto';
import Ajustes from './pages/Ajustes';
import Caja from './pages/Caja';
import Compras from './pages/Compras';
import Fiado from './pages/Fiado';
import Ingresar from './pages/Ingresar';
import Inicio from './pages/Inicio';
import Productos from './pages/Productos';
import Reportes from './pages/Reportes';
import Vender from './pages/Vender';
import Ventas from './pages/Ventas';

function Rutas() {
  const { usuario, esAdmin } = useAuth();
  if (!usuario) return <Ingresar />;
  return (
    <ProveedorConfig>
      <ProveedorCaja key={usuario.id}>
        <Routes>
          <Route element={<Marco />}>
            <Route index element={<Inicio />} />
            <Route path="vender" element={<Vender />} />
            <Route path="caja" element={<Caja />} />
            <Route path="fiado" element={<Fiado />} />
            <Route path="ventas" element={<Ventas />} />
            <Route path="productos" element={<Productos />} />
            {esAdmin && <Route path="compras" element={<Compras />} />}
            {esAdmin && <Route path="reportes" element={<Reportes />} />}
            {esAdmin && <Route path="ajustes" element={<Ajustes />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </ProveedorCaja>
    </ProveedorConfig>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ProveedorAvisos>
        <ProveedorAuth>
          <Rutas />
        </ProveedorAuth>
      </ProveedorAvisos>
    </BrowserRouter>
  );
}
