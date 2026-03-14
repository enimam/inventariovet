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
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

export default function ConsumoMedicoPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    veterinario_id: "",
    producto_id: "",
    lote_id: "",
    cantidad: 1,
    paciente: ""
  });

  // 1. Fetch Veterinarians (users with VETERINARIO role)
  const { data: veterinarios } = useQuery({
    queryKey: ['veterinarios'],
    queryFn: async () => {
      const { data } = await supabase.from('usuarios').select('*').eq('rol', 'VETERINARIO');
      return data;
    },
  });

  // 2. Fetch Products
  const { data: productos } = useQuery({
    queryKey: ['productos-medicamentos'],
    queryFn: async () => {
      const { data } = await supabase.from('productos').select('*').eq('es_medicamento', true);
      return data;
    },
  });

  // 3. Fetch Lots for selected product
  const { data: lotes } = useQuery({
    queryKey: ['lotes', form.producto_id],
    enabled: !!form.producto_id,
    queryFn: async () => {
      const { data } = await supabase.from('lotes').select('*').eq('producto_id', form.producto_id);
      return data;
    },
  });

  // 4. Fetch Recent Consumptions
  const { data: consumos, isLoading: consumosLoading } = useQuery({
    queryKey: ['consumos-medicos'],
    queryFn: async () => {
      const { data } = await supabase
        .from('consumos_medicos')
        .select(`
          *,
          productos(nombre),
          lotes(numero_lote),
          usuarios(nombre_completo)
        `)
        .order('fecha', { ascending: false })
        .limit(10);
      return data;
    },
  });

  const handleRegisterConsumo = async () => {
    if (!form.producto_id || !form.veterinario_id || !form.cantidad) {
      toast.error("Complete todos los campos obligatorios");
      return;
    }

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: profile } = await supabase.from('usuarios').select('sede_id').eq('id', user?.id).single();

      const { error } = await supabase.rpc('registrar_consumo_medico', {
        p_sede_id: profile.sede_id,
        p_usuario_id: form.veterinario_id,
        p_producto_id: form.producto_id,
        p_cantidad: form.cantidad,
        p_lote_id: form.lote_id || null
      });

      if (error) throw error;

      toast.success("Consumo médico registrado");
      setOpen(false);
      setForm({ veterinario_id: "", producto_id: "", lote_id: "", cantidad: 1, paciente: "" });
      queryClient.invalidateQueries({ queryKey: ['consumos-medicos'] });
      queryClient.invalidateQueries({ queryKey: ['inventario'] });
    } catch (error: any) {
      toast.error("Error al registrar consumo", { description: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Consumo Médico" description="Registro de medicamentos usados en atención veterinaria">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" /> Registrar Consumo</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Registrar Consumo Médico</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label>Veterinario responsable</Label>
                <Select value={form.veterinario_id} onValueChange={(v) => setForm({ ...form, veterinario_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Seleccionar veterinario" /></SelectTrigger>
                  <SelectContent>
                    {veterinarios?.map((v: any) => (
                      <SelectItem key={v.id} value={v.id}>{v.nombre_completo}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Paciente (Mascota - Opcional)</Label>
                <Input value={form.paciente} onChange={(e) => setForm({ ...form, paciente: e.target.value })} placeholder="Nombre de la mascota" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>Medicamento</Label>
                  <Select value={form.producto_id} onValueChange={(v) => setForm({ ...form, producto_id: v, lote_id: "" })}>
                    <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                    <SelectContent>
                      {productos?.map((p: any) => (
                        <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label>Lote</Label>
                  <Select value={form.lote_id} onValueChange={(v) => setForm({ ...form, lote_id: v })}>
                    <SelectTrigger disabled={!form.producto_id}><SelectValue placeholder="Opcional" /></SelectTrigger>
                    <SelectContent>
                      {lotes?.map((l: any) => (
                        <SelectItem key={l.id} value={l.id}>{l.numero_lote}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-2">
                <Label>Cantidad utilizada</Label>
                <Input type="number" value={form.cantidad} onChange={(e) => setForm({ ...form, cantidad: parseInt(e.target.value) || 0 })} min={1} />
              </div>
              <Button className="w-full mt-2" onClick={handleRegisterConsumo} disabled={loading}>
                {loading ? "Registrando..." : "Registrar Consumo"}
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
              <TableHead>Medicamento</TableHead>
              <TableHead>Lote</TableHead>
              <TableHead>Cantidad</TableHead>
              <TableHead>Veterinario</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {consumosLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-48" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                </TableRow>
              ))
            ) : (
              consumos?.map((c: any) => (
                <TableRow key={c.id}>
                  <TableCell className="text-muted-foreground text-sm">
                    {format(new Date(c.fecha), 'dd/MM/yyyy HH:mm')}
                  </TableCell>
                  <TableCell className="font-medium">{c.productos?.nombre}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{c.lotes?.numero_lote || "—"}</TableCell>
                  <TableCell className="font-semibold">{c.cantidad}</TableCell>
                  <TableCell>{c.usuarios?.nombre_completo}</TableCell>
                </TableRow>
              ))
            )}
            {!consumosLoading && consumos?.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  No hay consumos registrados.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DataTableShell>
    </div>
  );
}
