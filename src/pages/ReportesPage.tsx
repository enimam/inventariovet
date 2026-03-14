import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { PageHeader } from "@/components/shared/UIComponents";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FileText, Download, Warehouse, BarChart3, AlertTriangle, Calendar } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";

const reportes = [
  {
    title: "Inventario actual",
    description: "Stock actual de todos los productos por sede",
    icon: Warehouse,
  },
  {
    title: "Kardex de productos",
    description: "Movimientos detallados de entrada y salida",
    icon: FileText,
  },
  {
    title: "Productos por vencer",
    description: "Medicamentos próximos a su fecha de vencimiento",
    icon: AlertTriangle,
  },
  {
    title: "Ventas por sede",
    description: "Resumen de ventas agrupadas por sede y período",
    icon: BarChart3,
  },
  {
    title: "Compras del período",
    description: "Detalle de compras realizadas por proveedor",
    icon: Calendar,
  },
  {
    title: "Consumo médico",
    description: "Reporte de medicamentos utilizados por veterinario",
    icon: FileText,
  },
];

export default function ReportesPage() {
  const [sedeId, setSedeId] = useState("all");

  const { data: sedes } = useQuery({
    queryKey: ['sedes'],
    queryFn: async () => {
      const { data } = await supabase.from('sedes').select('*');
      return data;
    },
  });

  const handleGenerateReport = (title: string) => {
    toast.success(`Generando reporte: ${title}`, {
      description: `Filtrando por sede: ${sedeId === 'all' ? 'Todas' : sedes?.find((s: any) => s.id === sedeId)?.nombre}`
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Reportes" description="Generación de informes del sistema">
        <Select value={sedeId} onValueChange={setSedeId}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Sede" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las sedes</SelectItem>
            {sedes?.map((s: any) => (
              <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {reportes.map((r) => (
          <Card key={r.title} className="group hover:shadow-md transition-shadow">
            <CardHeader className="pb-3">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
                  <r.icon className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base">{r.title}</CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">{r.description}</p>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full gap-2"
                onClick={() => handleGenerateReport(r.title)}
              >
                <Download className="h-3.5 w-3.5" /> Generar reporte
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
