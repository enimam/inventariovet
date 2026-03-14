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
import { Plus, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

export default function TransferenciasPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    sede_origen_id: "",
    sede_destino_id: "",
    producto_id: "",
    cantidad: 1
  });

  // 1. Fetch Sedes
  const { data: sedes } = useQuery({
    queryKey: ['sedes'],
    queryFn: async () => {
      const { data } = await supabase.from('sedes').select('*');
      return data;
    },
  });

  // 2. Fetch Products
  const { data: productos } = useQuery({
    queryKey: ['productos'],
    queryFn: async () => {
      const { data } = await supabase.from('productos').select('*');
      return data;
    },
  });

  // 3. Fetch Recent Transfers
  const { data: transferencias, isLoading: transfersLoading } = useQuery({
    queryKey: ['transferencias'],
    queryFn: async () => {
      const { data } = await supabase
        .from('transferencias')
        .select(`
          *,
          origen:sedes!sede_origen_id(nombre),
          destino:sedes!sede_destino_id(nombre),
          transferencia_detalle(count)
        `)
        .order('fecha', { ascending: false });
      return data;
    },
  });

  const handleCreateTransfer = async () => {
    if (!form.sede_origen_id || !form.sede_destino_id || !form.producto_id || !form.cantidad) {
      toast.error("Complete todos los campos");
      return;
    }

    if (form.sede_origen_id === form.sede_destino_id) {
      toast.error("La sede de destino no puede ser la misma que la de origen");
      return;
    }

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      const { data, error } = await supabase.rpc('registrar_transferencia', {
        p_sede_origen_id: form.sede_origen_id,
        p_sede_destino_id: form.sede_destino_id,
        p_usuario_id: user?.id,
        p_items: [{
          producto_id: form.producto_id,
          cantidad: form.cantidad,
          lote_id: null
        }]
      });

      if (error) throw error;

      toast.success("Transferencia realizada");
      setOpen(false);
      setForm({ sede_origen_id: "", sede_destino_id: "", producto_id: "", cantidad: 1 });
      queryClient.invalidateQueries({ queryKey: ['transferencias'] });
      queryClient.invalidateQueries({ queryKey: ['inventario'] });
    } catch (error: any) {
      toast.error("Error en transferencia", { description: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Transferencias" description="Movimientos de inventario entre sedes">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" /> Nueva Transferencia</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Crear Transferencia</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-[1fr_auto_1fr] gap-3 items-end">
                <div className="grid gap-2">
                  <Label>Sede origen</Label>
                  <Select value={form.sede_origen_id} onValueChange={(v) => setForm({ ...form, sede_origen_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Origen" /></SelectTrigger>
                    <SelectContent>
                      {sedes?.map((s: any) => (
                        <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground mb-2" />
                <div className="grid gap-2">
                  <Label>Sede destino</Label>
                  <Select value={form.sede_destino_id} onValueChange={(v) => setForm({ ...form, sede_destino_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Destino" /></SelectTrigger>
                    <SelectContent>
                      {sedes?.map((s: any) => (
                        <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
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
                <Label>Cantidad</Label>
                <Input type="number" value={form.cantidad} onChange={(e) => setForm({ ...form, cantidad: parseInt(e.target.value) || 0 })} min={1} />
              </div>
              <Button className="w-full mt-2" onClick={handleCreateTransfer} disabled={loading}>
                {loading ? "Procesando..." : "Realizar Transferencia"}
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
              <TableHead>Origen</TableHead>
              <TableHead></TableHead>
              <TableHead>Destino</TableHead>
              <TableHead>Productos</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transfersLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-4" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-6 w-24 rounded-full" /></TableCell>
                </TableRow>
              ))
            ) : (
              transferencias?.map((t: any) => (
                <TableRow key={t.id}>
                  <TableCell className="text-muted-foreground text-sm">
                    {format(new Date(t.fecha), 'dd/MM/yyyy HH:mm')}
                  </TableCell>
                  <TableCell>{t.origen?.nombre}</TableCell>
                  <TableCell><ArrowRight className="h-3.5 w-3.5 text-muted-foreground" /></TableCell>
                  <TableCell>{t.destino?.nombre}</TableCell>
                  <TableCell>{t.transferencia_detalle?.[0]?.count || 1}</TableCell>
                  <TableCell>
                    <StatusBadge status="active" label="Completada" />
                  </TableCell>
                </TableRow>
              ))
            )}
            {!transfersLoading && transferencias?.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  No hay transferencias registradas.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DataTableShell>
    </div>
  );
}
