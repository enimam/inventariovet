import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { PageHeader, DataTableShell, StatusBadge } from "@/components/shared/UIComponents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Plus, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

export default function AjustesInventarioPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    producto_id: "",
    cantidad_ajustada: 0,
    motivo: ""
  });

  // 1. Fetch Products
  const { data: productos } = useQuery({
    queryKey: ['productos'],
    queryFn: async () => {
      const { data } = await supabase.from('productos').select('*');
      return data;
    },
  });

  // 2. Fetch Recent Adjustments
  const { data: ajustes, isLoading: ajustesLoading } = useQuery({
    queryKey: ['ajustes-inventario'],
    queryFn: async () => {
      const { data } = await supabase
        .from('ajustes_inventario')
        .select(`
          *,
          productos(nombre),
          usuarios(nombre_completo)
        `)
        .order('fecha', { ascending: false })
        .limit(10);
      return data;
    },
  });

  const handleRegisterAjuste = async () => {
    if (!form.producto_id || form.cantidad_ajustada === 0 || !form.motivo) {
      toast.error("Complete todos los campos obligatorios");
      return;
    }

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: profile } = await supabase.from('usuarios').select('sede_id').eq('id', user?.id).single();

      const { error } = await supabase.rpc('registrar_ajuste_inventario', {
        p_sede_id: profile.sede_id,
        p_usuario_id: user?.id,
        p_producto_id: form.producto_id,
        p_cantidad_ajustada: form.cantidad_ajustada,
        p_motivo: form.motivo
      });

      if (error) throw error;

      toast.success("Ajuste de inventario registrado");
      setOpen(false);
      setForm({ producto_id: "", cantidad_ajustada: 0, motivo: "" });
      queryClient.invalidateQueries({ queryKey: ['ajustes-inventario'] });
      queryClient.invalidateQueries({ queryKey: ['inventario'] });
    } catch (error: any) {
      toast.error("Error al registrar ajuste", { description: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Ajustes de Inventario" description="Correcciones y ajustes manuales de stock">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" className="border-warning text-warning hover:bg-warning/10">
              <Plus className="h-4 w-4 mr-2" /> Nuevo Ajuste
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-warning" /> 
                Registrar Ajuste de Inventario
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label>Producto</Label>
                <Select value={form.producto_id} onValueChange={(v) => setForm({ ...form, producto_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Seleccionar producto" /></SelectTrigger>
                  <SelectContent>
                    {productos?.map((p: any) => (
                      <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Cantidad a Ajustar</Label>
                <div className="flex items-center gap-2">
                  <Input 
                    type="number" 
                    value={form.cantidad_ajustada} 
                    onChange={(e) => setForm({ ...form, cantidad_ajustada: parseInt(e.target.value) || 0 })} 
                    className="flex-1"
                  />
                  <span className="text-xs text-muted-foreground w-32">
                    (Use números negativos para restar stock)
                  </span>
                </div>
              </div>
              <div className="grid gap-2">
                <Label>Motivo del ajuste</Label>
                <Input 
                  value={form.motivo} 
                  onChange={(e) => setForm({ ...form, motivo: e.target.value })} 
                  placeholder="Ej: Producto dañado, error en conteo..." 
                />
              </div>
              <Button className="w-full mt-2 bg-warning hover:bg-warning/90 text-warning-foreground" onClick={handleRegisterAjuste} disabled={loading}>
                {loading ? "Registrando..." : "Registrar Ajuste"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Producto</TableHead>
              <TableHead>Ajuste</TableHead>
              <TableHead>Motivo</TableHead>
              <TableHead>Usuario</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ajustesLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-48" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                </TableRow>
              ))
            ) : (
              ajustes?.map((a: any) => (
                <TableRow key={a.id}>
                  <TableCell className="text-muted-foreground text-sm">
                    {format(new Date(a.fecha), 'dd/MM/yyyy HH:mm')}
                  </TableCell>
                  <TableCell className="font-medium">{a.productos?.nombre}</TableCell>
                  <TableCell>
                    <span className={a.cantidad_ajustada > 0 ? "text-green-600" : "text-destructive"}>
                      {a.cantidad_ajustada > 0 ? `+${a.cantidad_ajustada}` : a.cantidad_ajustada}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm">{a.motivo}</TableCell>
                  <TableCell className="text-sm">{a.usuarios?.nombre_completo}</TableCell>
                </TableRow>
              ))
            )}
            {!ajustesLoading && ajustes?.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  No hay ajustes registrados.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DataTableShell>
    </div>
  );
}
