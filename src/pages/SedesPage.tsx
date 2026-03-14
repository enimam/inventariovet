import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, DataTableShell, StatusBadge } from "@/components/shared/UIComponents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Plus, MapPin, Phone, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";

type Sede = {
  id: string;
  nombre: string;
  direccion?: string;
  telefono?: string;
  ciudad?: string;
};

type SedeForm = { nombre: string; direccion: string; telefono: string; ciudad: string };
const emptyForm: SedeForm = { nombre: "", direccion: "", telefono: "", ciudad: "" };

// ✅ Componente fuera del padre para que React no lo desmonte en cada render
interface SideFormProps {
  form: SedeForm;
  onChange: (form: SedeForm) => void;
  onSubmit: (e: React.FormEvent) => void;
  isPending: boolean;
  nombreRef: React.RefObject<HTMLInputElement>;
}

function SedeFormFields({ form, onChange, onSubmit, isPending, nombreRef }: SideFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4 py-4">
      <div className="grid gap-2">
        <Label htmlFor="nombre">Nombre de la sede *</Label>
        <Input
          ref={nombreRef}
          id="nombre"
          value={form.nombre}
          onChange={(e) => onChange({ ...form, nombre: e.target.value })}
          placeholder="Ej: Sede Norte"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ciudad">Ciudad</Label>
        <Input
          id="ciudad"
          value={form.ciudad}
          onChange={(e) => onChange({ ...form, ciudad: e.target.value })}
          placeholder="Ej: Lima"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="direccion">Dirección</Label>
        <Input
          id="direccion"
          value={form.direccion}
          onChange={(e) => onChange({ ...form, direccion: e.target.value })}
          placeholder="Av. Principal 123"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="telefono">Teléfono</Label>
        <Input
          id="telefono"
          value={form.telefono}
          onChange={(e) => onChange({ ...form, telefono: e.target.value })}
          placeholder="+51 999 888 777"
        />
      </div>
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Guardando...</> : "Guardar Sede"}
      </Button>
    </form>
  );
}

export default function SedesPage() {
  const queryClient = useQueryClient();
  const [openAdd, setOpenAdd] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [editingSede, setEditingSede] = useState<Sede | null>(null);
  const [form, setForm] = useState<SedeForm>(emptyForm);
  const nombreRef = useRef<HTMLInputElement>(null);

  const { data: sedes, isLoading, error } = useQuery({
    queryKey: ['sedes'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sedes').select('*').order('nombre');
      if (error) throw error;
      return data as Sede[];
    },
  });

  const addSedeMutation = useMutation({
    mutationFn: async (payload: SedeForm) => {
      const body: any = { nombre: payload.nombre, direccion: payload.direccion, telefono: payload.telefono };
      if (payload.ciudad.trim()) body.ciudad = payload.ciudad;
      const { data, error } = await supabase.from('sedes').insert([body]).select();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sedes'] });
      toast.success("Sede creada exitosamente");
      setOpenAdd(false);
      setForm(emptyForm);
    },
    onError: (error: any) => toast.error("Error al crear la sede", { description: error.message }),
  });

  const editSedeMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: SedeForm }) => {
      const body: any = { nombre: payload.nombre, direccion: payload.direccion, telefono: payload.telefono, ciudad: payload.ciudad || null };
      const { data, error } = await supabase.from('sedes').update(body).eq('id', id).select();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sedes'] });
      toast.success("Sede actualizada exitosamente");
      setOpenEdit(false);
      setEditingSede(null);
    },
    onError: (error: any) => toast.error("Error al actualizar la sede", { description: error.message }),
  });

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nombre.trim()) return toast.error("El nombre es obligatorio");
    addSedeMutation.mutate(form);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSede || !form.nombre.trim()) return toast.error("El nombre es obligatorio");
    editSedeMutation.mutate({ id: editingSede.id, payload: form });
  };

  const openEditDialog = (s: Sede) => {
    setEditingSede(s);
    setForm({ nombre: s.nombre, direccion: s.direccion || "", telefono: s.telefono || "", ciudad: s.ciudad || "" });
    setOpenEdit(true);
  };

  const handleFocus = (e: Event) => {
    e.preventDefault();
    setTimeout(() => nombreRef.current?.focus(), 50);
  };

  if (error) {
    return (
      <div className="p-8 text-center bg-destructive/10 text-destructive rounded-lg border border-destructive/20">
        <p className="font-semibold">Error al cargar sedes</p>
        <p className="text-sm opacity-80">{(error as any).message}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Sedes" description="Gestión de sedes de la cadena veterinaria">
        {/* Add Dialog */}
        <Dialog open={openAdd} onOpenChange={(v) => { setOpenAdd(v); if (!v) setForm(emptyForm); }}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" /> Nueva Sede</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md" onOpenAutoFocus={handleFocus}>
            <DialogHeader><DialogTitle>Agregar Nueva Sede</DialogTitle></DialogHeader>
            <SedeFormFields
              form={form}
              onChange={setForm}
              onSubmit={handleAddSubmit}
              isPending={addSedeMutation.status === 'pending'}
              nombreRef={nombreRef}
            />
          </DialogContent>
        </Dialog>
      </PageHeader>

      {/* Edit Dialog */}
      <Dialog open={openEdit} onOpenChange={(v) => { setOpenEdit(v); if (!v) setEditingSede(null); }}>
        <DialogContent className="sm:max-w-md" onOpenAutoFocus={handleFocus}>
          <DialogHeader><DialogTitle>Editar Sede: {editingSede?.nombre}</DialogTitle></DialogHeader>
          <SedeFormFields
            form={form}
            onChange={setForm}
            onSubmit={handleEditSubmit}
            isPending={editSedeMutation.status === 'pending'}
            nombreRef={nombreRef}
          />
        </DialogContent>
      </Dialog>

      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Ciudad</TableHead>
              <TableHead>Dirección</TableHead>
              <TableHead>Teléfono</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-48" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-28" /></TableCell>
                  <TableCell><Skeleton className="h-6 w-16 rounded-full" /></TableCell>
                  <TableCell><Skeleton className="h-8 w-8" /></TableCell>
                </TableRow>
              ))
            ) : (
              sedes?.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.nombre}</TableCell>
                  <TableCell className="text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {s.ciudad || "No especificada"}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{s.direccion || "—"}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {s.telefono ? (
                      <span className="flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 shrink-0" /> {s.telefono}
                      </span>
                    ) : "—"}
                  </TableCell>
                  <TableCell><StatusBadge status="active" label="Activa" /></TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditDialog(s)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
            {!isLoading && sedes?.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  No se encontraron sedes registradas.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DataTableShell>
    </div>
  );
}
