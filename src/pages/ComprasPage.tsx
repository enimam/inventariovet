import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { PageHeader, DataTableShell, StatusBadge } from "@/components/shared/UIComponents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Plus, Trash2, Building2, Loader2, Eye, CheckCircle2, XCircle, Pencil } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

const emptyItem = { producto_id: "", cantidad: 1, numero_lote: "", fecha_vencimiento: "", precio_unitario: 0 };

interface CompraItem {
  producto_id: string;
  producto_nombre: string;
  cantidad: number;
  numero_lote: string;
  fecha_vencimiento: string;
  precio_unitario: number;
}

interface PendingCompra {
  id: string;
  fecha: string;
  sede_id: string;
  sede_nombre: string;
  proveedor_id: string | null;
  proveedor_nombre: string | null;
  total: number;
  items: CompraItem[];
}

interface CompraRow {
  id: string;
  fecha: string;
  sede_nombre: string;
  proveedor_nombre: string | null;
  total: number;
  estado: string;
  source: "pending" | "db";
  pendingData?: PendingCompra;
}

// Componente para agregar proveedor (fuera del padre para evitar re-renders)
interface AddProveedorDialogProps {
  onCreated: () => void;
}

function AddProveedorDialog({ onCreated }: AddProveedorDialogProps) {
  const [open, setOpen] = useState(false);
  const [nombre, setNombre] = useState("");
  const [contacto, setContacto] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    if (!nombre.trim()) return toast.error("El nombre es obligatorio");
    setLoading(true);
    try {
      const { error } = await supabase.from('proveedores').insert({ nombre, contacto: contacto || null });
      if (error) throw error;
      toast.success(`Proveedor "${nombre}" agregado`);
      setNombre("");
      setContacto("");
      setOpen(false);
      onCreated();
    } catch (e: any) {
      toast.error("Error al guardar proveedor", { description: e.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 gap-1">
          <Building2 className="h-3.5 w-3.5" /> Nuevo Proveedor
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xs">
        <DialogHeader><DialogTitle>Agregar Proveedor</DialogTitle></DialogHeader>
        <div className="grid gap-3 py-2">
          <div className="grid gap-1.5">
            <Label>Nombre *</Label>
            <Input autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre del proveedor" />
          </div>
          <div className="grid gap-1.5">
            <Label>Contacto / Teléfono</Label>
            <Input value={contacto} onChange={(e) => setContacto(e.target.value)} placeholder="Opcional" />
          </div>
          <Button className="w-full" onClick={handleSave} disabled={loading}>
            {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Guardando...</> : "Guardar Proveedor"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function ComprasPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingDetalleId, setLoadingDetalleId] = useState<string | null>(null);
  const [loadingAprobacionId, setLoadingAprobacionId] = useState<string | null>(null);
  const [proveedorId, setProveedorId] = useState("ninguno");
  const [sedeId, setSedeId] = useState<string | null>(null);
  const [items, setItems] = useState([{ ...emptyItem }]);
  const [editingPendingId, setEditingPendingId] = useState<string | null>(null);
  const [detalleOpen, setDetalleOpen] = useState(false);
  const [detalleTitle, setDetalleTitle] = useState("Detalle de compra");
  const [detalleItems, setDetalleItems] = useState<CompraItem[]>([]);

  // 1. Fetch User Profile & Role
  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase.from('usuarios').select('*, roles(nombre)').eq('id', user.id).single();
      if (data && !sedeId) setSedeId(data.sede_id);
      return data;
    },
  });

  // 2. Fetch Sedes
  const { data: sedes } = useQuery({
    queryKey: ['sedes'],
    queryFn: async () => {
      const { data } = await supabase.from('sedes').select('*').order('nombre');
      return data;
    },
  });

  const { data: proveedores } = useQuery({
    queryKey: ['proveedores'],
    queryFn: async () => {
      const { data } = await supabase.from('proveedores').select('*').order('nombre');
      return data;
    },
  });

  const { data: productos } = useQuery({
    queryKey: ['productos'],
    queryFn: async () => {
      const { data } = await supabase.from('productos').select('*').order('nombre');
      return data;
    },
  });

  const { data: compras, isLoading: comprasLoading } = useQuery({
    queryKey: ['compras'],
    queryFn: async () => {
      const { data } = await supabase
        .from('compras')
        .select('*, proveedores(nombre), usuarios(nombre_completo), sedes(nombre)')
        .order('fecha', { ascending: false });
      return data;
    },
  });

  const { data: comprasPendientes, isLoading: pendientesLoading } = useQuery({
    queryKey: ['compras-pendientes'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('compras_pendientes')
        .select(`
          id,
          fecha,
          total,
          sede_id,
          proveedor_id,
          sedes(nombre),
          proveedores(nombre),
          compras_pendientes_detalle(
            producto_id,
            cantidad,
            precio_unitario,
            numero_lote,
            fecha_vencimiento,
            productos(nombre)
          )
        `)
        .eq('estado', 'PENDIENTE')
        .order('fecha', { ascending: false });

      if (error) throw error;

      return (data || []).map((row: any) => ({
        id: String(row.id),
        fecha: row.fecha,
        sede_id: row.sede_id,
        sede_nombre: row.sedes?.nombre || 'N/A',
        proveedor_id: row.proveedor_id || null,
        proveedor_nombre: row.proveedores?.nombre || null,
        total: Number(row.total || 0),
        items: (row.compras_pendientes_detalle || []).map((item: any, idx: number) => ({
          producto_id: String(item.producto_id || `producto-${idx + 1}`),
          producto_nombre: item.productos?.nombre || `Producto ${idx + 1}`,
          cantidad: Number(item.cantidad || 0),
          precio_unitario: Number(item.precio_unitario || 0),
          numero_lote: item.numero_lote || "",
          fecha_vencimiento: item.fecha_vencimiento || "",
        })),
      })) as PendingCompra[];
    },
  });

  const addItem = () => setItems([...items, { ...emptyItem }]);
  const removeItem = (i: number) => setItems(items.filter((_, idx) => idx !== i));
  const updateItem = (i: number, field: string, value: any) => {
    const newItems = [...items];
    (newItems[i] as any)[field] = value;
    setItems(newItems);
  };

  const total = items.reduce((acc, item) => acc + (Number(item.precio_unitario) * item.cantidad), 0);

  const resetCompraForm = () => {
    setEditingPendingId(null);
    setProveedorId("ninguno");
    setItems([{ ...emptyItem }]);
  };

  const handleOpenNuevaCompra = () => {
    resetCompraForm();
    setOpen(true);
  };

  const handleGuardarPendiente = async () => {
    if (!sedeId) return toast.error("Seleccione una sede obligatoria");
    if (items.some(i => !i.producto_id)) return toast.error("Seleccione todos los productos");
    if (items.some(i => i.cantidad <= 0)) return toast.error("La cantidad debe ser mayor a cero");

    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();

      const payload = {
        p_sede_id: sedeId,
        p_usuario_id: user?.id,
        p_proveedor_id: proveedorId !== "ninguno" ? proveedorId : null,
        p_total: total,
        p_items: items.map((item) => ({
          producto_id: item.producto_id,
          cantidad: item.cantidad,
          precio_unitario: Number(item.precio_unitario || 0),
          numero_lote: item.numero_lote || null,
          fecha_vencimiento: item.fecha_vencimiento || null,
        })),
      };

      const { error } = editingPendingId
        ? await supabase.rpc('actualizar_compra_pendiente', {
            p_compra_pendiente_id: editingPendingId,
            ...payload,
          })
        : await supabase.rpc('crear_compra_pendiente', payload);

      if (error) throw error;

      setOpen(false);
      resetCompraForm();
      queryClient.invalidateQueries({ queryKey: ['compras-pendientes'] });
      if (editingPendingId) {
        toast.success("Compra pendiente actualizada");
      } else {
        toast.success("Compra guardada como pendiente", {
          description: "Debe aprobarse antes de ingresar al stock.",
        });
      }
    } catch (error: any) {
      toast.error("No se pudo guardar la compra pendiente", { description: error.message });
    } finally {
      setLoading(false);
    }
  };

  const handleEditarPendiente = (pending: PendingCompra) => {
    setEditingPendingId(pending.id);
    setSedeId(pending.sede_id);
    setProveedorId(pending.proveedor_id || "ninguno");
    const mappedItems = pending.items.map((item) => ({
      producto_id: item.producto_id,
      cantidad: Math.max(1, Number(item.cantidad) || 1),
      numero_lote: item.numero_lote || "",
      fecha_vencimiento: item.fecha_vencimiento ? String(item.fecha_vencimiento).slice(0, 10) : "",
      precio_unitario: Number(item.precio_unitario || 0),
    }));
    setItems(mappedItems.length ? mappedItems : [{ ...emptyItem }]);
    setOpen(true);
  };

  const fetchCompraItems = async (compraId: string): Promise<CompraItem[] | null> => {
    const candidates = ['compra_detalle', 'compras_detalle', 'detalle_compras', 'detalle_compra'];

    for (const tableName of candidates) {
      const { data, error } = await supabase
        .from(tableName)
        .select('producto_id, cantidad, precio_unitario, numero_lote, fecha_vencimiento, productos(nombre)')
        .eq('compra_id', compraId);

      if (error) continue;
      if (!data?.length) continue;

      return data.map((item: any, idx: number) => ({
        producto_id: String(item.producto_id || `producto-${idx + 1}`),
        producto_nombre: item.productos?.nombre || `Producto ${idx + 1}`,
        cantidad: Number(item.cantidad || 0),
        precio_unitario: Number(item.precio_unitario || 0),
        numero_lote: item.numero_lote || "",
        fecha_vencimiento: item.fecha_vencimiento || "",
      }));
    }

    return null;
  };

  const handleVerDetallePendiente = (pending: PendingCompra) => {
    setDetalleTitle(`Detalle compra pendiente ${pending.id.slice(-6).toUpperCase()}`);
    setDetalleItems(pending.items);
    setDetalleOpen(true);
  };

  const handleVerDetalleCompra = async (compra: any) => {
    const compraId = String(compra.id);
    setLoadingDetalleId(compraId);
    try {
      const itemsDetalle = await fetchCompraItems(compraId);
      if (!itemsDetalle?.length) {
        toast.error("No se encontró detalle de la compra", {
          description: "Verifique la tabla de detalle en la base de datos.",
        });
        return;
      }

      setDetalleTitle(`Detalle compra ${compraId.slice(0, 8).toUpperCase()}`);
      setDetalleItems(itemsDetalle);
      setDetalleOpen(true);
    } catch (error: any) {
      toast.error("Error al cargar detalle", { description: error.message });
    } finally {
      setLoadingDetalleId(null);
    }
  };

  const handleAprobarPendiente = async (pending: PendingCompra) => {
    setLoadingAprobacionId(pending.id);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      const { error } = await supabase.rpc('aprobar_compra_pendiente', {
        p_compra_pendiente_id: pending.id,
        p_usuario_id: user?.id,
      });

      if (error) throw error;

      queryClient.invalidateQueries({ queryKey: ['compras-pendientes'] });
      queryClient.invalidateQueries({ queryKey: ['compras'] });
      queryClient.invalidateQueries({ queryKey: ['inventario'] });
      toast.success("Compra aprobada", { description: "El stock ya fue actualizado." });
    } catch (error: any) {
      toast.error("No se pudo aprobar la compra", { description: error.message });
    } finally {
      setLoadingAprobacionId(null);
    }
  };

  const handleCancelarPendiente = (pendingId: string) => {
    setLoadingAprobacionId(pendingId);
    supabase
      .from('compras_pendientes')
      .update({ estado: 'CANCELADA' })
      .eq('id', pendingId)
      .then(({ error }) => {
        if (error) {
          toast.error("No se pudo cancelar la compra", { description: error.message });
          return;
        }
        queryClient.invalidateQueries({ queryKey: ['compras-pendientes'] });
        toast.success("Compra pendiente cancelada");
      })
      .finally(() => setLoadingAprobacionId(null));
  };

  const comprasRows: CompraRow[] = useMemo(() => {
    const pendientes: CompraRow[] = (comprasPendientes || []).map((p) => ({
      id: p.id,
      fecha: p.fecha,
      sede_nombre: p.sede_nombre,
      proveedor_nombre: p.proveedor_nombre,
      total: p.total,
      estado: 'PENDIENTE',
      source: 'pending',
      pendingData: p,
    }));

    const recibidas: CompraRow[] = (compras || []).map((c: any) => ({
      id: String(c.id),
      fecha: c.fecha,
      sede_nombre: c.sedes?.nombre || 'N/A',
      proveedor_nombre: c.proveedores?.nombre || null,
      total: Number(c.total || 0),
      estado: c.estado || 'RECIBIDA',
      source: 'db',
    }));

    return [...pendientes, ...recibidas].sort((a, b) =>
      new Date(b.fecha).getTime() - new Date(a.fecha).getTime()
    );
  }, [comprasPendientes, compras]);

  const detalleTotal = detalleItems.reduce((acc, item) => acc + (item.cantidad * item.precio_unitario), 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Compras" description="Registro y gestión de compras a proveedores">
        <div className="flex gap-2">
          <AddProveedorDialog onCreated={() => queryClient.invalidateQueries({ queryKey: ['proveedores'] })} />
          <Dialog
            open={open}
            onOpenChange={(next) => {
              setOpen(next);
              if (!next) resetCompraForm();
            }}
          >
            <DialogTrigger asChild>
              <Button onClick={handleOpenNuevaCompra}><Plus className="h-4 w-4 mr-2" /> Nueva Compra</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingPendingId ? "Editar Compra Pendiente" : "Registrar Compra"}</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-3 gap-4">
                  <div className="grid gap-2">
                    <Label>Sede <span className="text-muted-foreground text-xs">(Obligatorio)</span></Label>
                    <Select 
                      value={sedeId || ""} 
                      onValueChange={setSedeId}
                      disabled={profile?.roles?.nombre !== 'SUPER_ADMIN'}
                    >
                      <SelectTrigger className={profile?.roles?.nombre !== 'SUPER_ADMIN' ? "bg-muted" : ""}>
                        <SelectValue placeholder="Seleccione Sede" />
                      </SelectTrigger>
                      <SelectContent>
                        {sedes?.map((s: any) => (
                          <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label>Proveedor <span className="text-muted-foreground text-xs">(opcional)</span></Label>
                    <Select value={proveedorId} onValueChange={setProveedorId}>
                      <SelectTrigger><SelectValue placeholder="Sin proveedor" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ninguno">Sin proveedor</SelectItem>
                        {proveedores?.map((p: any) => (
                          <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label>Total Estimado</Label>
                    <div className="h-10 px-3 flex items-center bg-muted rounded-md font-bold text-lg text-primary">
                      S/ {total.toFixed(2)}
                    </div>
                  </div>
                </div>

                <Card>
                  <CardHeader className="py-3 px-4">
                    <CardTitle className="text-sm">Productos</CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 space-y-3">
                    {items.map((item, i) => (
                      <div key={i} className="grid grid-cols-[1fr_80px_110px_120px_130px_40px] md:grid-cols-[1fr_100px_120px_120px_140px_40px] gap-3 items-end">
                        <div className="space-y-1">
                          {i === 0 && <Label className="text-xs">Producto</Label>}
                          <Select value={item.producto_id} onValueChange={(v) => updateItem(i, 'producto_id', v)}>
                            <SelectTrigger className="h-9"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                            <SelectContent>
                              {productos?.map((p: any) => (
                                <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          {i === 0 && <Label className="text-xs">Cant.</Label>}
                          <Input type="number" min="1" value={item.cantidad} onChange={(e) => updateItem(i, 'cantidad', parseInt(e.target.value) || 1)} className="h-9" />
                        </div>
                        <div className="space-y-1">
                          {i === 0 && <Label className="text-xs">P. Unitario</Label>}
                          <Input type="number" min="0" step="0.01" value={item.precio_unitario} onChange={(e) => updateItem(i, 'precio_unitario', parseFloat(e.target.value) || 0)} className="h-9" />
                        </div>
                        <div className="space-y-1">
                          {i === 0 && <Label className="text-xs">N° Lote</Label>}
                          <Input placeholder="Lote" value={item.numero_lote} onChange={(e) => updateItem(i, 'numero_lote', e.target.value)} className="h-9 text-xs" />
                        </div>
                        <div className="space-y-1">
                          {i === 0 && <Label className="text-xs">Vence</Label>}
                          <Input type="date" value={item.fecha_vencimiento} onChange={(e) => updateItem(i, 'fecha_vencimiento', e.target.value)} className="h-9 p-1 text-[10px]" />
                        </div>
                        <Button variant="ghost" size="icon" className="h-9 w-9 text-destructive" onClick={() => removeItem(i)} disabled={items.length === 1}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                    <Button variant="outline" size="sm" onClick={addItem} className="w-full h-8 text-xs">
                      <Plus className="h-3.5 w-3.5 mr-1" /> Agregar producto
                    </Button>
                  </CardContent>
                </Card>

                <Button className="w-full h-11" onClick={handleGuardarPendiente} disabled={loading}>
                  {loading
                    ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Guardando...</>
                    : editingPendingId
                      ? "Guardar cambios"
                      : "Guardar Compra Pendiente"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </PageHeader>

      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Sede</TableHead>
              <TableHead>Proveedor</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {comprasLoading || pendientesLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                  <TableCell className="text-right"><Skeleton className="h-5 w-20 ml-auto" /></TableCell>
                  <TableCell><Skeleton className="h-6 w-20 rounded-full" /></TableCell>
                  <TableCell className="text-right"><Skeleton className="h-8 w-40 ml-auto" /></TableCell>
                </TableRow>
              ))
            ) : (
              comprasRows.map((c: CompraRow) => (
                <TableRow key={c.id}>
                  <TableCell className="text-muted-foreground text-sm">
                    {format(new Date(c.fecha), 'dd/MM/yyyy HH:mm')}
                  </TableCell>
                  <TableCell className="text-sm font-medium">{c.sede_nombre}</TableCell>
                  <TableCell className="font-medium">{c.proveedor_nombre || <span className="text-muted-foreground">Sin proveedor</span>}</TableCell>
                  <TableCell className="text-right font-bold">S/ {Number(c.total).toFixed(2)}</TableCell>
                  <TableCell>
                    <StatusBadge
                      status={c.source === 'pending' ? 'warning' : 'active'}
                      label={c.source === 'pending' ? 'Pendiente' : 'Recibida'}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1"
                        onClick={() => c.source === 'pending' && c.pendingData ? handleVerDetallePendiente(c.pendingData) : handleVerDetalleCompra({ id: c.id })}
                        disabled={loadingDetalleId === c.id}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {loadingDetalleId === c.id ? 'Cargando...' : 'Detalle'}
                      </Button>

                      {c.source === 'pending' && c.pendingData && (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="gap-1"
                            onClick={() => handleEditarPendiente(c.pendingData!)}
                            disabled={loadingAprobacionId === c.id}
                          >
                            <Pencil className="h-3.5 w-3.5" /> Editar
                          </Button>
                          <Button
                            size="sm"
                            className="gap-1"
                            onClick={() => handleAprobarPendiente(c.pendingData!)}
                            disabled={loadingAprobacionId === c.id}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {loadingAprobacionId === c.id ? 'Aprobando...' : 'Aprobar'}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="gap-1 text-destructive"
                            onClick={() => handleCancelarPendiente(c.id)}
                            disabled={loadingAprobacionId === c.id}
                          >
                            <XCircle className="h-3.5 w-3.5" /> Cancelar
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
            {!comprasLoading && comprasRows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  No se encontraron compras.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DataTableShell>

      <Dialog open={detalleOpen} onOpenChange={setDetalleOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detalleTitle}</DialogTitle>
          </DialogHeader>

          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Producto</TableHead>
                  <TableHead className="text-right">Cant.</TableHead>
                  <TableHead className="text-right">P. Unitario</TableHead>
                  <TableHead>N° Lote</TableHead>
                  <TableHead>Vence</TableHead>
                  <TableHead className="text-right">Subtotal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detalleItems.map((item, idx) => (
                  <TableRow key={`${item.producto_id}-${idx}`}>
                    <TableCell className="font-medium">{item.producto_nombre}</TableCell>
                    <TableCell className="text-right">{item.cantidad}</TableCell>
                    <TableCell className="text-right">S/ {item.precio_unitario.toFixed(2)}</TableCell>
                    <TableCell>{item.numero_lote || '-'}</TableCell>
                    <TableCell>{item.fecha_vencimiento ? format(new Date(item.fecha_vencimiento), 'dd/MM/yyyy') : '-'}</TableCell>
                    <TableCell className="text-right">S/ {(item.cantidad * item.precio_unitario).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
                {detalleItems.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                      No hay items para mostrar.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex justify-end text-sm font-semibold">
            Total: S/ {detalleTotal.toFixed(2)}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
