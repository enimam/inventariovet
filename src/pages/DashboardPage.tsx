import {
  DollarSign,
  AlertTriangle,
  Building2,
  Clock,
} from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { StatCard, PageHeader, StatusBadge } from "@/components/shared/UIComponents";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface LowStockItem {
  id: string;
  nombre: string;
  stockMinimo: number;
  stockTotal: number;
  deficit: number;
}

export default function DashboardPage() {
  const todayDate = new Date();
  const today = format(todayDate, "yyyy-MM-dd");
  const monthStart = format(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1), "yyyy-MM-dd");

  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(today);
  const [selectedSedeId, setSelectedSedeId] = useState("all");

  const normalizedStartDate = startDate <= endDate ? startDate : endDate;
  const normalizedEndDate = startDate <= endDate ? endDate : startDate;

  const formatDateRangeLabel = (value: string) => format(new Date(`${value}T00:00:00`), "dd/MM/yyyy");

  const { data: profile } = useQuery({
    queryKey: ['dashboard-user-profile'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      const { data } = await supabase
        .from('usuarios')
        .select('id, rol, sede_id')
        .eq('id', user.id)
        .single();

      return data;
    },
  });

  const isSuperAdmin = profile?.rol === 'SUPER_ADMIN';
  const effectiveSedeId = isSuperAdmin
    ? (selectedSedeId === "all" ? null : selectedSedeId)
    : (profile?.sede_id || null);

  const { data: sedes } = useQuery({
    queryKey: ['dashboard-sedes'],
    enabled: !!isSuperAdmin,
    queryFn: async () => {
      const { data } = await supabase
        .from('sedes')
        .select('id, nombre')
        .order('nombre');
      return data || [];
    },
  });

  // Fetch Dashboard Stats
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard-stats', normalizedStartDate, normalizedEndDate, effectiveSedeId || 'all'],
    queryFn: async () => {
      // 1. Sales in date range
      let salesQuery = supabase
        .from('ventas')
        .select('total')
        .gte('fecha', `${normalizedStartDate}T00:00:00`)
        .lte('fecha', `${normalizedEndDate}T23:59:59`);

      if (effectiveSedeId) {
        salesQuery = salesQuery.eq('sede_id', effectiveSedeId);
      }

      const { data: salesInRange } = await salesQuery;
      
      const totalSales = salesInRange?.reduce((sum, v) => sum + Number(v.total), 0) || 0;

      return { totalSales };
    }
  });

  // Fetch low stock products that require attention
  const { data: lowStockProducts, isLoading: lowStockLoading } = useQuery({
    queryKey: ['low-stock-products'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('productos')
        .select('id, nombre, stock_minimo, stock!left(cantidad_total)');

      if (error) throw error;

      return (data || [])
        .map((producto: any): LowStockItem => {
          const stockRows = producto.stock || [];
          const stockTotal = stockRows.reduce((sum: number, row: any) => sum + Number(row.cantidad_total || 0), 0);
          const stockMinimo = Number(producto.stock_minimo || 0);

          return {
            id: producto.id,
            nombre: producto.nombre,
            stockMinimo,
            stockTotal,
            deficit: Math.max(stockMinimo - stockTotal, 0),
          };
        })
        .filter((item: LowStockItem) => item.stockTotal <= item.stockMinimo)
        .sort((a: LowStockItem, b: LowStockItem) => b.deficit - a.deficit)
        .slice(0, 10);
    }
  });

  // Fetch Sales by Sede
  const { data: salesBySede } = useQuery({
    queryKey: ['sales-by-sede', normalizedStartDate, normalizedEndDate, effectiveSedeId || 'all'],
    queryFn: async () => {
      let salesBySedeQuery = supabase
        .from('ventas')
        .select('total, sedes(nombre)')
        .gte('fecha', `${normalizedStartDate}T00:00:00`)
        .lte('fecha', `${normalizedEndDate}T23:59:59`);

      if (effectiveSedeId) {
        salesBySedeQuery = salesBySedeQuery.eq('sede_id', effectiveSedeId);
      }

      const { data: sedesVentas } = await salesBySedeQuery;

      const grouped = sedesVentas?.reduce((acc: any, curr: any) => {
        const name = curr.sedes?.nombre || 'Desconocida';
        acc[name] = (acc[name] || 0) + Number(curr.total);
        return acc;
      }, {});
      return Object.entries(grouped || {}).map(([sede, ventas]) => ({ sede, ventas }));
    }
  });

  // Fetch Recent Movements
  const { data: recentMovements, isLoading: movementsLoading } = useQuery({
    queryKey: ['recent-movements'],
    queryFn: async () => {
      const { data } = await supabase
        .from('movimientos_inventario')
        .select(`
          *,
          usuarios(nombre_completo),
          productos(nombre)
        `)
        .order('fecha', { ascending: false })
        .limit(5);
      return data;
    }
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`Resumen general de operaciones — ${format(new Date(), "d 'de' MMMM yyyy", { locale: es })}`}
      >
        <div className="flex flex-wrap items-end gap-2">
          {isSuperAdmin && (
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Sede</p>
              <Select value={selectedSedeId} onValueChange={setSelectedSedeId}>
                <SelectTrigger className="h-9 w-[200px]">
                  <SelectValue placeholder="Seleccionar sede" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las sedes</SelectItem>
                  {sedes?.map((sede: any) => (
                    <SelectItem key={sede.id} value={sede.id}>{sede.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Desde</p>
            <Input
              type="date"
              className="h-9 w-[170px]"
              value={startDate}
              max={today}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Hasta</p>
            <Input
              type="date"
              className="h-9 w-[170px]"
              value={endDate}
              max={today}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
      </PageHeader>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {statsLoading || lowStockLoading ? (
          Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))
        ) : (
          <>
            <StatCard
              title="Importe de ventas"
              value={`S/ ${stats?.totalSales.toLocaleString()}`}
              change={`${formatDateRangeLabel(normalizedStartDate)} - ${formatDateRangeLabel(normalizedEndDate)}`}
              changeType="positive"
              icon={<DollarSign className="h-5 w-5" />}
            />
            <StatCard
              title="Stock bajo"
              value={lowStockProducts?.length || 0}
              change="Requieren atención"
              changeType="negative"
              icon={<AlertTriangle className="h-5 w-5" />}
            />
          </>
        )}
      </div>

      {/* Ventas por sede + Movimientos */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Building2 className="h-4 w-4" /> Ventas por sede (rango)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={salesBySede || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(210 20% 91%)" />
                <XAxis dataKey="sede" tick={{ fontSize: 12 }} stroke="hsl(215 15% 50%)" />
                <YAxis tick={{ fontSize: 12 }} stroke="hsl(215 15% 50%)" />
                <Tooltip formatter={(value: number) => [`S/ ${value.toLocaleString()}`, "Ventas"]} />
                <Bar dataKey="ventas" fill="hsl(262, 72%, 55%)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Clock className="h-4 w-4" /> Movimientos recientes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead>Cantidad</TableHead>
                  <TableHead className="text-right">Fecha</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movementsLoading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-16 ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : (
                  recentMovements?.map((m: any) => (
                    <TableRow key={m.id}>
                      <TableCell>
                        <StatusBadge
                          status={m.tipo_movimiento === "VENTA" ? "active" : m.tipo_movimiento === "COMPRA" ? "warning" : "inactive"}
                          label={m.tipo_movimiento}
                        />
                      </TableCell>
                      <TableCell className="text-sm">{m.productos?.nombre}</TableCell>
                      <TableCell className="font-medium text-sm">{m.cantidad}</TableCell>
                      <TableCell className="text-right text-sm text-muted-foreground">
                        {format(new Date(m.fecha), 'HH:mm')}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" /> Productos con stock que requieren atención
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Producto</TableHead>
                <TableHead className="text-right">Stock actual</TableHead>
                <TableHead className="text-right">Stock mínimo</TableHead>
                <TableHead className="text-right">Déficit</TableHead>
                <TableHead className="text-right">Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lowStockLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-5 w-12 ml-auto" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-5 w-12 ml-auto" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-5 w-12 ml-auto" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-6 w-20 ml-auto rounded-full" /></TableCell>
                  </TableRow>
                ))
              ) : (
                lowStockProducts?.map((item: LowStockItem) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.nombre}</TableCell>
                    <TableCell className="text-right">{item.stockTotal}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{item.stockMinimo}</TableCell>
                    <TableCell className="text-right font-medium">{item.deficit}</TableCell>
                    <TableCell className="text-right">
                      <StatusBadge
                        status={item.stockTotal <= item.stockMinimo * 0.3 ? "danger" : "warning"}
                        label={item.stockTotal <= item.stockMinimo * 0.3 ? "Crítico" : "Bajo"}
                      />
                    </TableCell>
                  </TableRow>
                ))
              )}
              {!lowStockLoading && (lowStockProducts?.length || 0) === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-6">
                    No hay productos con stock bajo para mostrar.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
