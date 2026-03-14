import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PawPrint, Eye, EyeOff } from "lucide-react";
import logo from "@/assets/logo-light.png";

import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

export default function LoginPage() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        toast.error("Error al iniciar sesión", {
          description: error.message,
        });
        return;
      }

      if (data.user) {
        toast.success("Bienvenido al sistema");
        navigate("/");
      }
    } catch (error: any) {
      toast.error("Error inesperado", {
        description: error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-primary relative overflow-hidden items-center justify-center p-12">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-20 w-72 h-72 rounded-full bg-accent" />
          <div className="absolute bottom-20 right-20 w-96 h-96 rounded-full bg-primary-foreground/20" />
        </div>
        <div className="relative z-10 text-primary-foreground max-w-md">
          <PawPrint className="h-16 w-16 mb-8 opacity-80" />
          <h1 className="text-4xl font-bold mb-4">Sistema de Gestión Veterinaria</h1>
          <p className="text-lg opacity-80 leading-relaxed">
            Administra inventario, ventas y operaciones de todas tus sedes desde un solo lugar.
          </p>
          <div className="mt-12 grid grid-cols-3 gap-6">
            {[
              { label: "Sedes", value: "3" },
              { label: "Productos", value: "2,450" },
              { label: "Usuarios", value: "28" },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="text-3xl font-bold">{stat.value}</p>
                <p className="text-sm opacity-70">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right panel - Login form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <div className="w-full max-w-sm space-y-8">
          <div className="text-center">
            <img src={logo} alt="RGV Publicidad" className="h-12 mx-auto mb-6" />
            <h2 className="text-2xl font-semibold">Iniciar Sesión</h2>
            <p className="text-muted-foreground text-sm mt-1">
              Ingresa tus credenciales para acceder al sistema
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email">Correo electrónico</Label>
              <Input
                id="email"
                type="email"
                placeholder="correo@veterinaria.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Contraseña</Label>
                <button type="button" className="text-xs text-primary hover:underline">
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>


            <Button type="submit" className="w-full h-11" disabled={loading}>
              {loading ? "Ingresando..." : "Ingresar al sistema"}
            </Button>
          </form>

          <p className="text-center text-xs text-muted-foreground">
            VetAdmin © 2026 — Sistema de gestión veterinaria
          </p>
        </div>
      </div>
    </div>
  );
}
