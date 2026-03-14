import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { PageHeader, DataTableShell, StatusBadge } from "@/components/shared/UIComponents";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Plus, Loader2, Eye, EyeOff } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

const emptyForm = {
  email: "",
  password: "",
  nombre_completo: "",
  rol: "CAJA",
  sede_id: ""
};

export default function UsuariosPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const { data: sedes } = useQuery({
    queryKey: ['sedes'],
    queryFn: async () => {
      const { data } = await supabase.from('sedes').select('*');
      return data;
    },
  });

  const { data: usuarios, isLoading, error } = useQuery({
    queryKey: ['usuarios'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('usuarios')
        .select('*, sedes(nombre)');
      if (error) throw error;
      return data;
    },
  });

  const addUserMutation = useMutation({
    mutationFn: async (payload: typeof emptyForm) => {
      // Llamar al Edge Function para crear el usuario
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/crear-usuario`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session?.access_token}`,
          },
          body: JSON.stringify(payload),
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Error al crear usuario');
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['usuarios'] });
      toast.success("Usuario creado exitosamente");
      setOpen(false);
      setForm(emptyForm);
    },
    onError: (error: any) => {
      toast.error("Error al crear usuario", { description: error.message });
    }
  });

  const handleSave = () => {
    if (!form.email || !form.password || !form.nombre_completo || !form.sede_id) {
      return toast.error("Complete todos los campos obligatorios");
    }
    if (form.password.length < 6) {
      return toast.error("La contraseña debe tener al menos 6 caracteres");
    }
    addUserMutation.mutate(form);
  };

  if (error) {
    return (
      <div className="p-8 text-center bg-destructive/10 text-destructive rounded-lg border border-destructive/20">
        <p className="font-semibold">Error al cargar usuarios</p>
        <p className="text-sm opacity-80">{(error as any).message}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Usuarios" description="Gestión de usuarios del sistema">
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setForm(emptyForm); }}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" /> Nuevo Usuario</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Crear Nuevo Usuario</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label>Nombre Completo *</Label>
                <Input
                  autoFocus
                  value={form.nombre_completo}
                  onChange={(e) => setForm({ ...form, nombre_completo: e.target.value })}
                  placeholder="Nombre y Apellido"
                />
              </div>
              <div className="grid gap-2">
                <Label>Correo Electrónico *</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="usuario@veterinaria.com"
                />
              </div>
              <div className="grid gap-2">
                <Label>Contraseña *</Label>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Mínimo 6 caracteres"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>Sede *</Label>
                  <Select value={form.sede_id} onValueChange={(v) => setForm({ ...form, sede_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                    <SelectContent>
                      {sedes?.map((s: any) => (
                        <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label>Rol *</Label>
                  <Select value={form.rol} onValueChange={(v) => setForm({ ...form, rol: v })}>
                    <SelectTrigger><SelectValue placeholder="Rol" /></SelectTrigger>
                    <SelectContent>
                      {['SUPER_ADMIN', 'ADMIN_SEDE', 'VETERINARIO', 'CAJA'].map((r) => (
                        <SelectItem key={r} value={r}>{r}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button className="w-full mt-2" onClick={handleSave} disabled={addUserMutation.status === 'pending'}>
                {addUserMutation.status === 'pending' ? (
                  <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creando usuario...</>
                ) : "Crear Usuario"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Usuario</TableHead>
              <TableHead>Sede</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-8 w-8 rounded-full" />
                      <Skeleton className="h-5 w-32" />
                    </div>
                  </TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-6 w-16 rounded-full" /></TableCell>
                </TableRow>
              ))
            ) : (
              usuarios?.map((u: any) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-primary/10 text-primary text-xs">
                          {u.nombre_completo?.split(" ").map((n: string) => n[0]).join("").slice(0, 2) || "U"}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-medium">{u.nombre_completo || "Sin nombre"}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{u.sedes?.nombre || "Global"}</TableCell>
                  <TableCell>
                    <StatusBadge
                      status={u.rol === 'SUPER_ADMIN' ? 'active' : 'info'}
                      label={u.rol}
                    />
                  </TableCell>
                  <TableCell>
                    <StatusBadge status="active" label="Activo" />
                  </TableCell>
                </TableRow>
              ))
            )}
            {!isLoading && usuarios?.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                  No se encontraron usuarios.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DataTableShell>
    </div>
  );
}
