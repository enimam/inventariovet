import {
  DollarSign,
  Package,
  AlertTriangle,
  TrendingUp,
  Building2,
  ShoppingCart,
  Clock,
} from "lucide-react";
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
  LineChart,
  Line,
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export default function DashboardPage() {
  const today = new Date().toISOString().split('T')[0];

  // Fetch Dashboard Stats
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: async () => {
      // 1. Daily Sales
      const { data: salesToday } = await supabase
        .from('ventas')
        .select('total')
        .gte('fecha', `${today}T00:00:00`)
        .lte('fecha', `${today}T23:59:59`);
      
      const totalSales = salesToday?.reduce((sum, v) => sum + Number(v.total), 0) || 0;

      // 2. Total Stock
      const { data: stockData } = await supabase
        .from('stock')
        .select('cantidad_total');
      const totalStock = stockData?.reduce((sum, s) => sum + Number(s.cantidad_total), 0) || 0;

      // 3. Low Stock Alert Count
      const { count: lowStockCount } = await supabase
        .from('stock')
        .select('*', { count: 'exact', head: true })
        .lt('cantidad_total', 10); // Simplificado por ahora

      // 4. Recent Transactions count
      const { count: transactionCount } = await supabase
        .from('movimientos_inventario')
        .select('*', { count: 'exact', head: true })
        .gte('fecha', `${today}T00:00:00`);

      return { totalSales, totalStock, lowStockCount, transactionCount };
    }
  });

  // Fetch Sales by Sede
  const { data: salesBySede } = useQuery({
    queryKey: ['sales-by-sede'],
    queryFn: async () => {
      const { data, error } = await supabase.from('inventario_por_sede').select('*'); // Usando la vista como proxy o agrupando
      // Agrupar manualmente si la vista no es suficiente
      const { data: sedesVentas } = await supabase.from('ventas').select('total, sedes(nombre)');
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
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statsLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))
        ) : (
          <>
            <StatCard
              title="Ventas del día"
              value={`S/ ${stats?.totalSales.toLocaleString()}`}
              change="Hoy"
              changeType="positive"
              icon={<DollarSign className="h-5 w-5" />}
            />
            <StatCard
              title="Stock total"
              value={stats?.totalStock.toLocaleString() || 0}
              change="Todas las sedes"
              changeType="neutral"
              icon={<Package className="h-5 w-5" />}
            />
            <StatCard
              title="Stock bajo"
              value={stats?.lowStockCount || 0}
              change="Requieren atención"
              changeType="negative"
              icon={<AlertTriangle className="h-5 w-5" />}
            />
            <StatCard
              title="Transacciones hoy"
              value={stats?.transactionCount || 0}
              change="Movimientos"
              changeType="positive"
              icon={<TrendingUp className="h-5 w-5" />}
            />
          </>
        )}
      </div>

      {/* Ventas por sede + Movimientos */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Building2 className="h-4 w-4" /> Ventas por sede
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
    </div>
  );
}
