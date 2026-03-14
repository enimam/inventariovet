import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { PageHeader } from "@/components/shared/UIComponents";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export default function ConfiguracionPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    nombre_empresa: "",
    ruc: "",
    direccion: "",
    telefono: "",
    mensaje_pie_ticket: "",
    alertas_stock: true,
    alertas_vencimiento: true
  });

  const { data: config, isLoading } = useQuery({
    queryKey: ['configuracion'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('configuracion')
        .select('*')
        .eq('id', 'global')
        .single();
      
      if (error) throw error;
      return data;
    }
  });

  useEffect(() => {
    if (config) {
      setForm({
        nombre_empresa: config.nombre_empresa || "",
        ruc: config.ruc || "",
        direccion: config.direccion || "",
        telefono: config.telefono || "",
        mensaje_pie_ticket: config.mensaje_pie_ticket || "",
        alertas_stock: config.alertas_stock,
        alertas_vencimiento: config.alertas_vencimiento
      });
    }
  }, [config]);

  const updateConfigMutation = useMutation({
    mutationFn: async (updatedConfig: typeof form) => {
      const { data, error } = await supabase
        .from('configuracion')
        .update(updatedConfig)
        .eq('id', 'global');
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['configuracion'] });
      toast.success("Configuración guardada correctamente");
    },
    onError: (error: any) => {
      toast.error("Error al guardar la configuración", { description: error.message });
    }
  });

  const handleSave = () => {
    updateConfigMutation.mutate(form);
  };

  if (isLoading) {
    return (
      <div className="flex h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Configuración" description="Ajustes generales del sistema" />
      <div className="grid gap-6 max-w-2xl pb-10">
        <Card>
          <CardHeader><CardTitle className="text-base">Empresa y Recibo</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="nombre_empresa">Nombre de la empresa</Label>
                <Input 
                  id="nombre_empresa"
                  value={form.nombre_empresa} 
                  onChange={(e) => setForm({...form, nombre_empresa: e.target.value})}
                  placeholder="Nombre de la veterinaria"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="ruc">RUC / NIT</Label>
                <Input 
                  id="ruc"
                  value={form.ruc} 
                  onChange={(e) => setForm({...form, ruc: e.target.value})}
                  placeholder="Número de identificación"
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="direccion">Dirección</Label>
              <Input 
                id="direccion"
                value={form.direccion} 
                onChange={(e) => setForm({...form, direccion: e.target.value})}
                placeholder="Dirección que aparecerá en el ticket"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="telefono">Teléfono</Label>
              <Input 
                id="telefono"
                value={form.telefono} 
                onChange={(e) => setForm({...form, telefono: e.target.value})}
                placeholder="Teléfono de contacto"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="mensaje_pie_ticket">Mensaje al pie del ticket</Label>
              <Input 
                id="mensaje_pie_ticket"
                value={form.mensaje_pie_ticket} 
                onChange={(e) => setForm({...form, mensaje_pie_ticket: e.target.value})}
                placeholder="Ej: ¡Gracias por su confianza!"
              />
            </div>

            <Button 
              className="w-full mt-2" 
              onClick={handleSave}
              disabled={updateConfigMutation.status === 'pending'}
            >
              {updateConfigMutation.status === 'pending' ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Guardando...</>
              ) : "Guardar Cambios"}
            </Button>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader><CardTitle className="text-base">Notificaciones</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Alertas de stock mínimo</p>
                <p className="text-xs text-muted-foreground">Recibir notificaciones cuando un producto llegue al stock mínimo</p>
              </div>
              <Switch 
                checked={form.alertas_stock} 
                onCheckedChange={(checked) => setForm({...form, alertas_stock: checked})} 
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Medicamentos por vencer</p>
                <p className="text-xs text-muted-foreground">Alertas de medicamentos próximos a vencer</p>
              </div>
              <Switch 
                checked={form.alertas_vencimiento} 
                onCheckedChange={(checked) => setForm({...form, alertas_vencimiento: checked})} 
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
