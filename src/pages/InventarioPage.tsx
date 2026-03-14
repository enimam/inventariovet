import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { PageHeader, StatusBadge, DataTableShell } from "@/components/shared/UIComponents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Search, FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { format } from "date-fns";

interface InventarioItem {
  id: string;
  producto_id: string;
  producto_nombre: string;
  stock_minimo: number;
  cantidad_total: number;
  sede_id: string | null;
  sede_nombre: string;
}

interface KardexMovimiento {
  id: string;
  fecha: string;
  tipo_movimiento: string;
  cantidad: number;
  motivo: string;
  usuario_nombre: string;
}

export default function InventarioPage() {
  const [search, setSearch] = useState("");
  const [sedeId, setSedeId] = useState("mine");
  const [kardexOpen, setKardexOpen] = useState(false);
  const [kardexItem, setKardexItem] = useState<InventarioItem | null>(null);

  const { data: profile } = useQuery({
    queryKey: ['user-profile'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      const { data } = await supabase
        .from('usuarios')
        .select('id, sede_id, rol, sedes(nombre)')
        .eq('id', user.id)
        .single();

      return data;
    },
  });

  const isSuperAdmin = profile?.rol === 'SUPER_ADMIN';
  const effectiveSedeId = sedeId === 'mine' ? (profile?.sede_id || null) : sedeId === 'all' ? null : sedeId;

  const { data: sedes } = useQuery({
    queryKey: ['sedes'],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase.from('sedes').select('*');
      return data;
    },
  });

  const { data: inventario, isLoading, error } = useQuery({
    queryKey: ['inventario', effectiveSedeId || 'all'],
    enabled: !!profile,
    queryFn: async () => {
      let query = supabase
        .from('productos')
        .select(`
          id,
          nombre,
          stock_minimo,
          stock!left(cantidad_total, sede_id, sedes(nombre))
        `);

      if (effectiveSedeId) {
        query = query.eq('stock.sede_id', effectiveSedeId);
      }

      const { data, error } = await query;
      if (error) throw error;

      const mapped: InventarioItem[] = (data || []).map((producto: any) => {
        const stockRows = producto.stock || [];
        const totalStock = effectiveSedeId
          ? Number(stockRows[0]?.cantidad_total || 0)
          : stockRows.reduce((sum: number, row: any) => sum + Number(row.cantidad_total || 0), 0);

        return {
          id: `${producto.id}-${effectiveSedeId || 'all'}`,
          producto_id: producto.id,
          producto_nombre: producto.nombre,
          stock_minimo: Number(producto.stock_minimo || 0),
          cantidad_total: totalStock,
          sede_id: effectiveSedeId,
          sede_nombre: effectiveSedeId
            ? (stockRows[0]?.sedes?.nombre || profile?.sedes?.nombre || 'Mi sede')
            : 'Todas las sedes',
        };
      });

      return mapped;
    },
  });

  const { data: kardexMovs, isLoading: kardexLoading, error: kardexError } = useQuery({
    queryKey: ['kardex', kardexItem?.producto_id, kardexItem?.sede_id || 'all'],
    enabled: !!kardexItem,
    retry: 0,
    queryFn: async () => {
      if (!kardexItem?.producto_id) return [];

      const productColumns = ['producto_id', 'id_producto'];
      const sedeColumns = ['sede_id', 'id_sede'];
      const compraDetailTables = ['compra_detalle', 'compras_detalle', 'detalle_compras', 'detalle_compra'];
      const ventaDetailTables = ['detalle_ventas', 'detalle_venta', 'ventas_detalle', 'venta_detalles'];
      let lastError: any = null;

      const runWithTimeout = async <T,>(factory: (signal: AbortSignal) => Promise<T>): Promise<T> => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 7000);
        try {
          return await factory(controller.signal);
        } finally {
          clearTimeout(timeout);
        }
      };

      const normalizeRows = (rows: any[]): KardexMovimiento[] => {
        return (rows || []).map((row: any) => ({
          id: String(row.id),
          fecha: row.fecha || row.created_at || new Date().toISOString(),
          tipo_movimiento: String(row.tipo_movimiento || 'MOVIMIENTO'),
          cantidad: Number(row.cantidad || 0),
          motivo: row.motivo || '-',
          usuario_nombre: row.usuario_nombre || '-',
        }));
      };

      // 1) Fuente principal: movimientos_inventario
      for (const productColumn of productColumns) {
        for (const sedeColumn of [undefined, ...sedeColumns]) {
          if (!sedeColumn && kardexItem.sede_id) {
            // Primero intentamos con sede exacta; la variante sin sede la probamos luego.
            continue;
          }

          try {
            const result = await runWithTimeout(async (signal) => {
              let query = supabase
                .from('movimientos_inventario')
                .select('id, fecha, created_at, tipo_movimiento, cantidad, motivo')
                .eq(productColumn, kardexItem.producto_id)
                .order('fecha', { ascending: false })
                .limit(80)
                .abortSignal(signal);

              if (sedeColumn && kardexItem.sede_id) {
                query = query.eq(sedeColumn, kardexItem.sede_id);
              }

              return query;
            });

            const { data, error } = result as any;
            if (error) {
              lastError = error;
              continue;
            }

            const normalized = normalizeRows(data || []);
            if (normalized.length > 0) return normalized;
          } catch (error: any) {
            lastError = error;
          }
        }
      }

      // 2) Fallback: reconstruir desde detalles de compras
      for (const tableName of compraDetailTables) {
        for (const productColumn of productColumns) {
          try {
            const detailsResult = await runWithTimeout(async (signal) => {
              return supabase
                .from(tableName)
                .select('id, compra_id, cantidad')
                .eq(productColumn, kardexItem.producto_id)
                .limit(150)
                .abortSignal(signal);
            });

            const { data: compraDetails, error: detailError } = detailsResult as any;
            if (detailError) {
              lastError = detailError;
              continue;
            }

            if (!compraDetails?.length) continue;

            const compraIds = [...new Set(compraDetails.map((d: any) => d.compra_id).filter(Boolean))];
            if (!compraIds.length) continue;

            const comprasResult = await runWithTimeout(async (signal) => {
              let query = supabase
                .from('compras')
                .select('id, fecha, sede_id')
                .in('id', compraIds)
                .abortSignal(signal);

              if (kardexItem.sede_id) {
                query = query.eq('sede_id', kardexItem.sede_id);
              }
              return query;
            });

            const { data: comprasData, error: comprasError } = comprasResult as any;
            if (comprasError) {
              lastError = comprasError;
              continue;
            }

            const compraMap = new Map((comprasData || []).map((c: any) => [String(c.id), c]));
            const rows: KardexMovimiento[] = compraDetails
              .filter((d: any) => compraMap.has(String(d.compra_id)))
              .map((d: any) => ({
                id: `compra-${d.id}`,
                fecha: compraMap.get(String(d.compra_id))?.fecha || new Date().toISOString(),
                tipo_movimiento: 'COMPRA',
                cantidad: Number(d.cantidad || 0),
                motivo: 'Ingreso por compra',
                usuario_nombre: '-',
              }));

            if (rows.length > 0) {
              return rows.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
            }
          } catch (error: any) {
            lastError = error;
          }
        }
      }

      // 3) Fallback: reconstruir desde detalles de ventas
      for (const tableName of ventaDetailTables) {
        for (const productColumn of productColumns) {
          try {
            const detailsResult = await runWithTimeout(async (signal) => {
              return supabase
                .from(tableName)
                .select('id, venta_id, cantidad')
                .eq(productColumn, kardexItem.producto_id)
                .limit(150)
                .abortSignal(signal);
            });

            const { data: ventaDetails, error: detailError } = detailsResult as any;
            if (detailError) {
              lastError = detailError;
              continue;
            }

            if (!ventaDetails?.length) continue;

            const ventaIds = [...new Set(ventaDetails.map((d: any) => d.venta_id).filter(Boolean))];
            if (!ventaIds.length) continue;

            const ventasResult = await runWithTimeout(async (signal) => {
              let query = supabase
                .from('ventas')
                .select('id, fecha, sede_id')
                .in('id', ventaIds)
                .abortSignal(signal);

              if (kardexItem.sede_id) {
                query = query.eq('sede_id', kardexItem.sede_id);
              }
              return query;
            });

            const { data: ventasData, error: ventasError } = ventasResult as any;
            if (ventasError) {
              lastError = ventasError;
              continue;
            }

            const ventaMap = new Map((ventasData || []).map((v: any) => [String(v.id), v]));
            const rows: KardexMovimiento[] = ventaDetails
              .filter((d: any) => ventaMap.has(String(d.venta_id)))
              .map((d: any) => ({
                id: `venta-${d.id}`,
                fecha: ventaMap.get(String(d.venta_id))?.fecha || new Date().toISOString(),
                tipo_movimiento: 'VENTA',
                cantidad: Number(d.cantidad || 0) * -1,
                motivo: 'Salida por venta',
                usuario_nombre: '-',
              }));

            if (rows.length > 0) {
              return rows.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
            }
          } catch (error: any) {
            lastError = error;
          }
        }
      }

      if (lastError) throw lastError;
      return [] as KardexMovimiento[];
    },
  });

  const filtered = inventario?.filter((i: InventarioItem) =>
    i.producto_nombre.toLowerCase().includes(search.toLowerCase())
  ) || [];

  const openKardex = (item: InventarioItem) => {
    setKardexItem(item);
    setKardexOpen(true);
  };

  if (error) {
    return (
      <div className="p-8 text-center bg-destructive/10 text-destructive rounded-lg border border-destructive/20">
        <p className="font-semibold">Error al cargar inventario</p>
        <p className="text-sm opacity-80">{(error as any).message}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Inventario" description="Control de stock por sede y producto" />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar producto..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={sedeId} onValueChange={setSedeId}>
          <SelectTrigger className="w-[200px]"><SelectValue placeholder="Filtrar por Sede" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="mine">Mi sede</SelectItem>
            {isSuperAdmin && <SelectItem value="all">Todas las sedes</SelectItem>}
            {sedes?.map((s: any) => (
              <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Producto</TableHead>
              <TableHead>Sede</TableHead>
              <TableHead>Stock Actual</TableHead>
              <TableHead>Mínimo</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Kardex</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-6 w-16 rounded-full" /></TableCell>
                  <TableCell className="text-right"><Skeleton className="h-8 w-16 ml-auto" /></TableCell>
                </TableRow>
              ))
            ) : (
              filtered.map((item: InventarioItem) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.producto_nombre}</TableCell>
                  <TableCell>{item.sede_nombre}</TableCell>
                  <TableCell className="font-semibold">{item.cantidad_total}</TableCell>
                  <TableCell className="text-muted-foreground">{item.stock_minimo}</TableCell>
                  <TableCell>
                    <StatusBadge
                      status={item.cantidad_total <= item.stock_minimo * 0.3 ? "danger" : item.cantidad_total <= item.stock_minimo ? "warning" : "active"}
                      label={item.cantidad_total <= item.stock_minimo * 0.3 ? "Crítico" : item.cantidad_total <= item.stock_minimo ? "Bajo" : "Normal"}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={() => openKardex(item)}>
                      <FileText className="h-3.5 w-3.5" /> Kardex
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
            {!isLoading && filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  No hay stock registrado.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DataTableShell>

      <Dialog open={kardexOpen} onOpenChange={setKardexOpen}>
        <DialogContent className="w-[95vw] max-w-4xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Kardex de producto</DialogTitle>
            <DialogDescription>
              {kardexItem ? `${kardexItem.producto_nombre} - ${kardexItem.sede_nombre}` : 'Detalle de movimientos'}
            </DialogDescription>
          </DialogHeader>

          <DataTableShell>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Cantidad</TableHead>
                  <TableHead>Motivo</TableHead>
                  <TableHead>Usuario</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {kardexLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-14" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-44" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-36" /></TableCell>
                    </TableRow>
                  ))
                ) : (
                  kardexMovs?.map((mov: KardexMovimiento) => (
                    <TableRow key={mov.id}>
                      <TableCell className="text-sm text-muted-foreground">{format(new Date(mov.fecha), 'dd/MM/yyyy HH:mm')}</TableCell>
                      <TableCell>
                        <StatusBadge
                          status={mov.tipo_movimiento === 'VENTA' ? 'active' : mov.tipo_movimiento === 'COMPRA' ? 'warning' : 'info'}
                          label={mov.tipo_movimiento}
                        />
                      </TableCell>
                      <TableCell className="font-semibold">{mov.cantidad}</TableCell>
                      <TableCell className="text-sm">{mov.motivo || '-'}</TableCell>
                      <TableCell className="text-sm">{mov.usuario_nombre || '-'}</TableCell>
                    </TableRow>
                  ))
                )}

                {!kardexLoading && !kardexMovs?.length && (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                      No hay movimientos de kardex para este producto.
                    </TableCell>
                  </TableRow>
                )}

                {!kardexLoading && kardexError && (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center text-destructive">
                      Error al cargar kardex: {(kardexError as any).message}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </DataTableShell>
        </DialogContent>
      </Dialog>
    </div>
  );
}
