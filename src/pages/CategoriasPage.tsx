import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { PageHeader } from "@/components/shared/UIComponents";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Loader2, Edit, Trash2, AlertCircle, CornerDownRight } from "lucide-react";
import { toast } from "sonner";

export default function CategoriasPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [nombre, setNombre] = useState("");
  const [parentId, setParentId] = useState<string>("none");
  
  const [editOpen, setEditOpen] = useState(false);
  const [editCategory, setEditCategory] = useState<any>(null);
  const [editNombre, setEditNombre] = useState("");
  const [editParentId, setEditParentId] = useState<string>("none");

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteCategory, setDeleteCategory] = useState<any>(null);

  const { data: categorias, isLoading, error } = useQuery({
    queryKey: ['categorias'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categorias')
        .select('*, productos(count)')
        .order('nombre');
      
      if (error) throw error;
      return data;
    },
  });

  const mainCategories = categorias?.filter((c: any) => !c.parent_id) || [];
  const getSubcategories = (id: string) => categorias?.filter((c: any) => c.parent_id === id) || [];

  const addCategoryMutation = useMutation({
    mutationFn: async ({ nombre, parent_id }: { nombre: string, parent_id: string | null }) => {
      const { data, error } = await supabase
        .from('categorias')
        .insert([{ nombre, sede_id: null, parent_id }])
        .select();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      toast.success("Categoría creada");
      setOpen(false);
      setNombre("");
      setParentId("none");
    },
    onError: (err: any) => {
      toast.error("Error al crear categoría", { description: err.message });
    }
  });

  const editCategoryMutation = useMutation({
    mutationFn: async ({ id, nombre, parent_id }: { id: string, nombre: string, parent_id: string | null }) => {
      const { data, error } = await supabase
        .from('categorias')
        .update({ nombre, parent_id })
        .eq('id', id)
        .select();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      toast.success("Categoría actualizada");
      setEditOpen(false);
    },
    onError: (err: any) => {
      toast.error("Error al actualizar categoría", { description: err.message });
    }
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('categorias')
        .delete()
        .eq('id', id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      toast.success("Categoría eliminada");
      setDeleteOpen(false);
    },
    onError: (err: any) => {
      toast.error("No se pudo eliminar", { description: "Revisa que no tenga productos o subcategorías asignados." });
    }
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return toast.error("El nombre es obligatorio");
    addCategoryMutation.mutate({ nombre, parent_id: parentId === "none" ? null : parentId });
  };

  const handleEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editNombre.trim()) return toast.error("El nombre es obligatorio");
    if (editCategory.id === editParentId) return toast.error("Una categoría no puede ser hija de sí misma");
    editCategoryMutation.mutate({ 
      id: editCategory.id, 
      nombre: editNombre, 
      parent_id: editParentId === "none" ? null : editParentId 
    });
  };

  const handleDelete = () => {
    deleteCategoryMutation.mutate(deleteCategory.id);
  };

  const openEditModal = (cat: any) => {
    setEditCategory(cat);
    setEditNombre(cat.nombre);
    setEditParentId(cat.parent_id || "none");
    setEditOpen(true);
  };

  const openDeleteModal = (cat: any) => {
    const hasProducts = cat.productos && cat.productos[0]?.count > 0;
    const hasSubcats = getSubcategories(cat.id).length > 0;

    if (hasProducts || hasSubcats) {
      toast.error("No se puede eliminar", {
        description: `Esta categoría tiene ${hasProducts ? cat.productos[0].count + ' producto(s)' : ''} ${hasProducts && hasSubcats ? 'y ' : ''}${hasSubcats ? 'subcategorías' : ''} asignadas.`
      });
      return;
    }
    setDeleteCategory(cat);
    setDeleteOpen(true);
  };

  if (error) {
    return (
      <div className="p-8 text-center bg-destructive/10 text-destructive rounded-lg border border-destructive/20">
        <p className="font-semibold">Error al cargar categorías</p>
        <p className="text-sm opacity-80">{(error as any).message}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Categorías y Subcategorías" description="Gestión global de clasificación de productos">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" /> Nueva Categoría</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Crear Categoría</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="nombre">Nombre</Label>
                <Input 
                  id="nombre" 
                  value={nombre} 
                  onChange={(e) => setNombre(e.target.value)} 
                  placeholder="Ej: Insumos, Vacunas..." 
                />
              </div>
              <div className="grid gap-2">
                <Label>Subcategoría de (Opcional)</Label>
                <Select value={parentId} onValueChange={setParentId}>
                  <SelectTrigger><SelectValue placeholder="Ninguna (Categoría Principal)" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Ninguna (Categoría Principal)</SelectItem>
                    {mainCategories.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>{c.nombre}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" className="w-full" disabled={addCategoryMutation.isPending}>
                {addCategoryMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Guardando...</> : "Guardar Categoría"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </PageHeader>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="p-5 rounded-xl border bg-card">
              <Skeleton className="h-5 w-32 mb-2" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))
        ) : (
          mainCategories?.map((cat: any) => {
            const subs = getSubcategories(cat.id);
            return (
              <div key={cat.id} className="p-5 rounded-xl border bg-card hover:shadow-sm transition-shadow flex flex-col justify-between group">
                <div>
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium text-lg group-hover:text-primary transition-colors">{cat.nombre}</h3>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        {cat.productos?.[0]?.count || 0} prod. directos
                      </p>
                    </div>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => openEditModal(cat)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => openDeleteModal(cat)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  
                  {subs.length > 0 && (
                    <div className="mt-4 space-y-2">
                       {subs.map((sub: any) => (
                         <div key={sub.id} className="flex items-center justify-between bg-muted/40 p-2 rounded-md group/sub border border-transparent hover:border-border transition-colors">
                           <div className="flex items-center gap-2">
                             <CornerDownRight className="h-4 w-4 text-muted-foreground" />
                             <div>
                               <p className="text-sm font-medium">{sub.nombre}</p>
                               <p className="text-xs text-muted-foreground">{sub.productos?.[0]?.count || 0} prod.</p>
                             </div>
                           </div>
                           <div className="flex gap-1 opacity-0 group-hover/sub:opacity-100 transition-opacity">
                             <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditModal(sub)}>
                               <Edit className="h-3.5 w-3.5" />
                             </Button>
                             <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => openDeleteModal(sub)}>
                               <Trash2 className="h-3.5 w-3.5" />
                             </Button>
                           </div>
                         </div>
                       ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        {!isLoading && mainCategories.length === 0 && (
          <div className="col-span-full py-12 text-center text-muted-foreground">
            No se encontraron categorías.
          </div>
        )}
      </div>

      {/* Edit Modal */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar Categoría</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEdit} className="space-y-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="editNombre">Nombre</Label>
              <Input 
                id="editNombre" 
                value={editNombre} 
                onChange={(e) => setEditNombre(e.target.value)} 
              />
            </div>
            
            {/* Solo se puede mover si no es padre de ninguna (solo permitimos 1 nivel de anidaded por diseño UI simple) */}
            {getSubcategories(editCategory?.id).length === 0 && (
              <div className="grid gap-2">
                <Label>Subcategoría de (Opcional)</Label>
                <Select value={editParentId} onValueChange={setEditParentId}>
                  <SelectTrigger><SelectValue placeholder="Ninguna (Categoría Principal)" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Ninguna (Categoría Principal)</SelectItem>
                    {mainCategories
                      .filter((c: any) => c.id !== editCategory?.id)
                      .map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>{c.nombre}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={editCategoryMutation.isPending}>
               {editCategoryMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Actualizando...</> : "Actualizar Categoría"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" /> 
              Eliminar Categoría
            </DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p>¿Estás seguro de que deseas eliminar <strong>{deleteCategory?.nombre}</strong>?</p>
            <p className="text-sm text-muted-foreground mt-2">Esta acción no se puede deshacer.</p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button variant="destructive" onClick={handleDelete} disabled={deleteCategoryMutation.isPending}>
              {deleteCategoryMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Eliminar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
