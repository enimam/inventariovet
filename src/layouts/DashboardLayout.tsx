import { useState, createContext, useContext, useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { AppSidebar } from "@/components/AppSidebar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Bell, Search, ChevronDown, LogOut, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { toast } from "sonner";

interface UserProfile {
  name: string;
  email: string;
  role: string;
  sede: string;
}

interface AuthContextType {
  user: UserProfile | null;
  logout: () => void;
  loading: boolean;
}

export const AuthContext = createContext<AuthContextType>({
  user: null,
  logout: () => {},
  loading: true,
});

export const useAuth = () => useContext(AuthContext);

export default function DashboardLayout() {
  const navigate = useNavigate();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function getProfile() {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        
        if (!authUser) {
          navigate("/login");
          return;
        }

        const { data: profile, error } = await supabase
          .from('usuarios')
          .select('*, sedes(nombre)')
          .eq('id', authUser.id)
          .maybeSingle(); // Usar maybeSingle para evitar error si no existe

        if (error) throw error;

        if (profile) {
          setUser({
            name: profile.nombre_completo || "Usuario",
            email: authUser.email || "",
            role: profile.rol,
            sede: profile.sedes?.nombre || "Global",
          });
        } else {
          // Fallback para usuario no vinculado todavía
          setUser({
            name: authUser.email?.split('@')[0] || "Usuario",
            email: authUser.email || "",
            role: "Pendiente de vincular",
            sede: "Sin sede",
          });
          console.warn("User auth exists but profile in 'usuarios' table is missing.");
        }
      } catch (error: any) {
        console.error("Error loading profile:", error);
        // Solo mostrar error si no es un problema de conectividad obvio
        if (error.message !== 'Failed to fetch') {
          toast.error("Error al cargar perfil", { 
            description: "Asegúrate de haber ejecutado el script SQL y vinculado tu usuario." 
          });
        }
      } finally {
        setLoading(false);
      }
    }

    getProfile();
  }, [navigate]);

  const logout = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  return (
    <AuthContext.Provider value={{ user, logout, loading }}>
      <SidebarProvider>
        <div className="min-h-screen flex w-full">
          <AppSidebar />
          <div className="flex-1 flex flex-col min-w-0">
            <header className="h-14 border-b bg-card flex items-center justify-between px-4 gap-4 sticky top-0 z-30">
              <div className="flex items-center gap-2">
                <SidebarTrigger />
                <div className="relative hidden md:block">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar..."
                    className="pl-9 w-64 h-9 bg-muted/50 border-0"
                  />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Button variant="ghost" size="icon" className="relative">
                  <Bell className="h-4 w-4" />
                  <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-destructive text-destructive-foreground text-[10px] flex items-center justify-center">
                    3
                  </span>
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="gap-2 h-9 px-2" disabled={loading}>
                      <Avatar className="h-7 w-7">
                        <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                          {user?.name?.[0] || <Loader2 className="h-3 w-3 animate-spin" />}
                        </AvatarFallback>
                      </Avatar>
                      {!loading && user && (
                        <div className="hidden md:block text-left">
                          <p className="text-sm font-medium leading-none">{user.name}</p>
                          <p className="text-xs text-muted-foreground">{user.sede}</p>
                        </div>
                      )}
                      {loading && <div className="hidden md:block h-4 w-24 bg-muted animate-pulse rounded" />}
                      <ChevronDown className="h-3 w-3 text-muted-foreground" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem>Mi perfil</DropdownMenuItem>
                    <DropdownMenuItem>Configuración</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={logout} className="text-destructive">
                      <LogOut className="mr-2 h-4 w-4" />
                      Cerrar sesión
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </header>
            <main className="flex-1 p-4 md:p-6 overflow-auto">
              <Outlet />
            </main>
          </div>
        </div>
      </SidebarProvider>
    </AuthContext.Provider>
  );
}
