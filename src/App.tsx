import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import DashboardLayout from "./layouts/DashboardLayout";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import ProductosPage from "./pages/ProductosPage";
import InventarioPage from "./pages/InventarioPage";
import ComprasPage from "./pages/ComprasPage";
import VentasPage from "./pages/VentasPage";
import ConsumoMedicoPage from "./pages/ConsumoMedicoPage";
import TransferenciasPage from "./pages/TransferenciasPage";
import ReportesPage from "./pages/ReportesPage";
import SedesPage from "./pages/SedesPage";
import UsuariosPage from "./pages/UsuariosPage";
import CategoriasPage from "./pages/CategoriasPage";
import ConfiguracionPage from "./pages/ConfiguracionPage";
import AjustesInventarioPage from "./pages/AjustesInventarioPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<DashboardLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/sedes" element={<SedesPage />} />
            <Route path="/usuarios" element={<UsuariosPage />} />
            <Route path="/productos" element={<ProductosPage />} />
            <Route path="/categorias" element={<CategoriasPage />} />
            <Route path="/inventario" element={<InventarioPage />} />
            <Route path="/compras" element={<ComprasPage />} />
            <Route path="/ventas" element={<VentasPage />} />
            <Route path="/consumo-medico" element={<ConsumoMedicoPage />} />
            <Route path="/transferencias" element={<TransferenciasPage />} />
            <Route path="/ajustes-inventario" element={<AjustesInventarioPage />} />
            <Route path="/reportes" element={<ReportesPage />} />
            <Route path="/configuracion" element={<ConfiguracionPage />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
