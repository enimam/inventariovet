import {
  LayoutDashboard,
  Building2,
  Users,
  Package,
  Tags,
  Warehouse,
  ShoppingCart,
  Receipt,
  Stethoscope,
  ArrowLeftRight,
  ClipboardList,
  BarChart3,
  Settings,
  PawPrint,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useLocation } from "react-router-dom";
import logo from "@/assets/logo-light.png";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";

const mainItems = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard },
  { title: "Sedes", url: "/sedes", icon: Building2 },
  { title: "Usuarios", url: "/usuarios", icon: Users },
];

const inventoryItems = [
  { title: "Productos", url: "/productos", icon: Package },
  { title: "Categorías", url: "/categorias", icon: Tags },
  { title: "Inventario", url: "/inventario", icon: Warehouse },
];

const operationItems = [
  { title: "Compras", url: "/compras", icon: ShoppingCart },
  { title: "Ventas", url: "/ventas", icon: Receipt },
  { title: "Consumo Médico", url: "/consumo-medico", icon: Stethoscope },
  { title: "Transferencias", url: "/transferencias", icon: ArrowLeftRight },
  { title: "Ajustes Inventario", url: "/ajustes-inventario", icon: ClipboardList },
];

const reportItems = [
  { title: "Reportes", url: "/reportes", icon: BarChart3 },
  { title: "Configuración", url: "/configuracion", icon: Settings },
];

const groups = [
  { label: "General", items: mainItems },
  { label: "Catálogo", items: inventoryItems },
  { label: "Operaciones", items: operationItems },
  { label: "Sistema", items: reportItems },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const location = useLocation();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border p-4">
        {!collapsed ? (
          <div className="flex items-center gap-2">
            <img src={logo} alt="RGV Publicidad" className="h-8 w-auto" />
          </div>
        ) : (
          <div className="flex justify-center">
            <PawPrint className="h-6 w-6 text-primary" />
          </div>
        )}
      </SidebarHeader>

      <SidebarContent className="px-2">
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground/70 mb-1">
              {!collapsed && group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={location.pathname === item.url}
                      tooltip={item.title}
                    >
                      <NavLink
                        to={item.url}
                        end={item.url === "/"}
                        className="gap-3 rounded-lg transition-colors"
                        activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                      >
                        <item.icon className="h-4 w-4 shrink-0" />
                        {!collapsed && <span>{item.title}</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-3">
        {!collapsed && (
          <p className="text-[10px] text-muted-foreground text-center">
            VetAdmin v1.0 © 2026
          </p>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
