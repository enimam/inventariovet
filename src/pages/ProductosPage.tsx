import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { PageHeader, DataTableShell } from "@/components/shared/UIComponents";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Plus, Search, Edit, Trash2, Loader2, Upload, AlertCircle, DownloadCloud } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";

export default function ProductosPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  
  // Create State
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    nombre: "",
    categoria_id: "",
    precio_venta: 0,
    stock_minimo: 0,
    es_medicamento: false,
    codigo_barras: ""
  });

  // Edit State
  const [editOpen, setEditOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<any>(null);
  const [editForm, setEditForm] = useState({
    nombre: "",
    categoria_id: "",
    precio_venta: 0,
    stock_minimo: 0,
    es_medicamento: false,
    codigo_barras: ""
  });

  // Delete State
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteProduct, setDeleteProduct] = useState<any>(null);

  // CSV State
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);

  // 1. Fetch Categories
  const { data: categories } = useQuery({
    queryKey: ['categorias'],
    queryFn: async () => {
      const { data, error } = await supabase.from('categorias').select('*');
      if (error) throw error;
      
      // Formatear nombres para subcategorías
      return data.map(c => {
        if (c.parent_id) {
           const parent = data.find(p => p.id === c.parent_id);
           return { ...c, nombreCompleto: parent ? `${parent.nombre} > ${c.nombre}` : c.nombre };
        }
        return { ...c, nombreCompleto: c.nombre };
      }).sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto));
    },
  });

  // 2. Fetch Products
  const { data: productos, isLoading, error } = useQuery({
    queryKey: ['productos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('productos')
        .select(`
          *,
          categorias(nombre, parent_id)
        `)
        .order('nombre');
      
      if (error) throw error;
      return data;
    },
  });

  const getCategoryName = (catId: string) => {
    const cat = categories?.find(c => c.id === catId);
    return cat ? cat.nombreCompleto : "Sin categoría";
  };

  const addProductMutation = useMutation({
    mutationFn: async (newProduct: any) => {
      const productToInsert = {
        ...newProduct,
        codigo_barras: newProduct.codigo_barras?.trim() || null
      };
      const { data, error } = await supabase
        .from('productos')
        .insert([productToInsert])
        .select();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['productos'] });
      toast.success("Producto creado con éxito");
      setOpen(false);
      setForm({ nombre: "", categoria_id: "", precio_venta: 0, stock_minimo: 0, es_medicamento: false, codigo_barras: "" });
    },
    onError: (err: any) => {
      toast.error("Error al crear producto", { description: err.message });
    }
  });

  const editProductMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string, data: any }) => {
      const productToUpdate = {
        ...data,
        codigo_barras: data.codigo_barras?.trim() || null
      };
      const { error } = await supabase
        .from('productos')
        .update(productToUpdate)
        .eq('id', id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['productos'] });
      toast.success("Producto actualizado");
      setEditOpen(false);
    },
    onError: (err: any) => {
      toast.error("Error al actualizar producto", { description: err.message });
    }
  });

  const deleteProductMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('productos')
        .delete()
        .eq('id', id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['productos'] });
      toast.success("Producto eliminado");
      setDeleteOpen(false);
    },
    onError: (err: any) => {
      toast.error("No se pudo eliminar", { description: "Revisa que este producto no tenga historial de ventas o inventario." });
    }
  });

  const importCsvMutation = useMutation({
    mutationFn: async (productsToInsert: any[]) => {
      const { data, error } = await supabase
        .from('productos')
        .insert(productsToInsert)
        .select();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['productos'] });
      toast.success(`Se importaron ${data.length} productos masivamente`);
      setCsvOpen(false);
      setCsvFile(null);
    },
    onError: (err: any) => {
      toast.error("Error al importar CSV", { description: err.message });
    }
  });

  const filtered = productos?.filter((p: any) => {
    const matchSearch = p.nombre.toLowerCase().includes(search.toLowerCase());
    const matchCat = categoryFilter === "all" || p.categoria_id === categoryFilter;
    return matchSearch && matchCat;
  }) || [];

  const handleSave = () => {
    if (!form.nombre || !form.categoria_id || form.precio_venta <= 0) {
      return toast.error("Complete los campos requeridos y asegúrese que el precio sea mayor a 0.");
    }
    addProductMutation.mutate(form);
  };

  const handleEditSave = () => {
    if (!editForm.nombre || !editForm.categoria_id || editForm.precio_venta <= 0) {
      return toast.error("Complete los campos requeridos y asegúrese que el precio sea > 0");
    }
    editProductMutation.mutate({ id: editProduct.id, data: editForm });
  };

  const openEditModal = (product: any) => {
    setEditProduct(product);
    setEditForm({
      nombre: product.nombre,
      categoria_id: product.categoria_id || "",
      precio_venta: product.precio_venta,
      stock_minimo: product.stock_minimo,
      es_medicamento: product.es_medicamento,
      codigo_barras: product.codigo_barras || ""
    });
    setEditOpen(true);
  };

  const handleDelete = () => {
    deleteProductMutation.mutate(deleteProduct.id);
  };

  const handleImportCsv = () => {
    if (!csvFile) return toast.error("Seleccione un archivo CSV primero");
    
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const text = e.target?.result as string;
        // Basic CSV parsing correctly handling typical standard without complex commas in quotes
        const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        if (lines.length < 2) throw new Error("El archivo CSV debe tener al menos una cabecera y una fila de datos.");
        
        const headers = lines[0].toLowerCase().split(',').map(h => h.trim());
        if (!headers.includes('nombre')) throw new Error("Falta la columna 'nombre' en la cabecera del CSV");
        
        const productsToInsert = [];
        for (let i = 1; i < lines.length; i++) {
          const values = lines[i].split(',').map(v => v.trim());
          const product: any = {};
          
          headers.forEach((header, index) => {
             const val = values[index];
             if (!val) return;
             if (header === 'nombre') product.nombre = val;
             if (header === 'precio_venta' || header === 'precio') product.precio_venta = parseFloat(val) || 0;
             if (header === 'stock_minimo') product.stock_minimo = parseInt(val) || 0;
             if (header === 'es_medicamento' || header === 'medicamento') product.es_medicamento = ['true', '1', 'si', 'sí', 'yes'].includes(val.toLowerCase());
             if (header === 'codigo_barras' || header === 'codigo') product.codigo_barras = val;
             
             // Buscar categoría por el nombre exacto
             if (header === 'categoria') {
                const cat = categories?.find(c => c.nombre.toLowerCase() === val.toLowerCase() || c.nombreCompleto.toLowerCase() === val.toLowerCase());
                if (cat) product.categoria_id = cat.id;
             }
          });
          
          // Require at least a name
          if (product.nombre) {
             // assign dummy logic defaults if completely missing
             if (product.precio_venta === undefined) product.precio_venta = 0.01;
             productsToInsert.push(product);
          }
        }
        
        if (productsToInsert.length === 0) throw new Error("No se encontraron filas con datos válidos en el CSV");
        
        importCsvMutation.mutate(productsToInsert);
      } catch (err: any) {
        toast.error("Error procesando CSV", { description: err.message });
      }
    };
    reader.readAsText(csvFile);
  };

  const getCsvTemplateUrl = () => {
    const headers = "nombre,categoria,precio_venta,stock_minimo,codigo_barras,es_medicamento\nEjemplo Producto,Vacunas,15.50,10,123456789,si";
    const blob = new Blob([headers], { type: "text/csv" });
    return URL.createObjectURL(blob);
  };

  if (error) {
    return (
      <div className="p-8 text-center bg-destructive/10 text-destructive rounded-lg border border-destructive/20">
        <p className="font-semibold">Error al cargar productos</p>
        <p className="text-sm opacity-80">{(error as any).message}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Productos" description="Gestión del catálogo global de productos y medicamentos">
        <div className="flex items-center gap-2">
          {/* CSV Import Dialog */}
          <Dialog open={csvOpen} onOpenChange={setCsvOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="border-dashed border-2 bg-muted/30">
                <Upload className="h-4 w-4 mr-2" /> Importar CSV
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Importar Productos masivamente</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="text-sm text-muted-foreground bg-muted/50 p-3 rounded-lg flex items-start gap-2">
                  <AlertCircle className="h-5 w-5 shrink-0 text-primary" />
                  <p>
                    Asegúrese de cargar un archivo separado por comas (.csv) con encabezados: 
                    <br/><code className="text-xs font-mono bg-background px-1 py-0.5 rounded border mt-1 select-all">nombre, categoria, precio_venta, stock_minimo, es_medicamento</code>
                  </p>
                </div>
                
                <div className="grid w-full max-w-sm items-center gap-1.5">
                  <Label htmlFor="csv">Archivo CSV</Label>
                  <Input 
                    id="csv" 
                    type="file" 
                    accept=".csv"
                    onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                  />
                </div>

                <div className="flex items-center justify-between mt-2 pt-2 border-t">
                  <a href={getCsvTemplateUrl()} download="plantilla_productos.csv">
                    <Button variant="link" size="sm" className="px-0 text-xs">
                      <DownloadCloud className="h-3 w-3 mr-1" /> Descargar Plantilla
                    </Button>
                  </a>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCsvOpen(false)}>Cancelar</Button>
                <Button onClick={handleImportCsv} disabled={!csvFile || importCsvMutation.isPending}>
                  {importCsvMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Procesar CSV"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* New Product Dialog */}
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" /> Nuevo Producto
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Crear Producto</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label>Nombre del producto</Label>
                  <Input 
                    value={form.nombre} 
                    onChange={(e) => setForm({...form, nombre: e.target.value})}
                    placeholder="Ej: Amoxicilina 500mg" 
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Categoría</Label>
                    <Select value={form.categoria_id} onValueChange={(v) => setForm({...form, categoria_id: v})}>
                      <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>
                        {categories?.map((c: any) => (
                          <SelectItem key={c.id} value={c.id}>{c.nombreCompleto}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label>Precio Venta (S/)</Label>
                    <Input 
                      type="number" 
                      value={form.precio_venta} 
                      onChange={(e) => setForm({...form, precio_venta: parseFloat(e.target.value) || 0})}
                      placeholder="0.00" 
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Stock mínimo alerta</Label>
                    <Input 
                      type="number" 
                      value={form.stock_minimo} 
                      onChange={(e) => setForm({...form, stock_minimo: parseInt(e.target.value) || 0})}
                      placeholder="10" 
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label>Código de Barras</Label>
                    <Input 
                      value={form.codigo_barras} 
                      onChange={(e) => setForm({...form, codigo_barras: e.target.value})}
                      placeholder="Opcional" 
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between py-2 border-t pt-4">
                  <div className="space-y-0.5">
                    <Label>Es medicamento</Label>
                    <p className="text-xs text-muted-foreground">Requiere control de lotes y vencimiento</p>
                  </div>
                  <Switch 
                    checked={form.es_medicamento} 
                    onCheckedChange={(checked) => setForm({...form, es_medicamento: checked})} 
                  />
                </div>
                <Button className="w-full mt-2" onClick={handleSave} disabled={addProductMutation.isPending}>
                  {addProductMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Guardando...</> : "Guardar Producto"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </PageHeader>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar producto por nombre..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[280px]">
            <SelectValue placeholder="Categoría" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las categorías</SelectItem>
            {categories?.map((c: any) => (
              <SelectItem key={c.id} value={c.id}>{c.nombreCompleto}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Producto</TableHead>
              <TableHead>Categoría / Subcategoría</TableHead>
              <TableHead>Precio</TableHead>
              <TableHead>Stock Mín.</TableHead>
              <TableHead>Med.</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-4" /></TableCell>
                  <TableCell className="text-right"><Skeleton className="h-8 w-16 ml-auto" /></TableCell>
                </TableRow>
              ))
            ) : (
              filtered.map((p: any) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.nombre}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {getCategoryName(p.categoria_id)}
                  </TableCell>
                  <TableCell>S/ {Number(p.precio_venta).toFixed(2)}</TableCell>
                  <TableCell>{p.stock_minimo}</TableCell>
                  <TableCell>{p.es_medicamento ? "✅" : "❌"}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditModal(p)}>
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => { setDeleteProduct(p); setDeleteOpen(true); }}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
            {!isLoading && filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  No se encontraron productos.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DataTableShell>

      {/* Edit Product Modal */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Editar Producto</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Nombre del producto</Label>
              <Input 
                value={editForm.nombre} 
                onChange={(e) => setEditForm({...editForm, nombre: e.target.value})}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Categoría</Label>
                <Select value={editForm.categoria_id} onValueChange={(v) => setEditForm({...editForm, categoria_id: v})}>
                  <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                  <SelectContent>
                    {categories?.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>{c.nombreCompleto}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Precio Venta (S/)</Label>
                <Input 
                  type="number" 
                  value={editForm.precio_venta} 
                  onChange={(e) => setEditForm({...editForm, precio_venta: parseFloat(e.target.value) || 0})}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Stock mínimo</Label>
                <Input 
                  type="number" 
                  value={editForm.stock_minimo} 
                  onChange={(e) => setEditForm({...editForm, stock_minimo: parseInt(e.target.value) || 0})}
                />
              </div>
              <div className="grid gap-2">
                <Label>Código de Barras</Label>
                <Input 
                  value={editForm.codigo_barras} 
                  onChange={(e) => setEditForm({...editForm, codigo_barras: e.target.value})}
                />
              </div>
            </div>
            <div className="flex items-center justify-between py-2 border-t pt-4">
              <div className="space-y-0.5">
                <Label>Es medicamento</Label>
              </div>
              <Switch 
                checked={editForm.es_medicamento} 
                onCheckedChange={(checked) => setEditForm({...editForm, es_medicamento: checked})} 
              />
            </div>
            <Button className="w-full mt-2" onClick={handleEditSave} disabled={editProductMutation.isPending}>
              {editProductMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Actualizando...</> : "Actualizar Producto"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" /> Eliminar Producto
            </DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p>¿Estás seguro de que deseas eliminar <strong>{deleteProduct?.nombre}</strong>?</p>
            <p className="text-sm text-muted-foreground mt-2">No será posible eliminarlo si ya tiene transacciones de inventario en la base de datos.</p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button variant="destructive" onClick={handleDelete} disabled={deleteProductMutation.isPending}>
              {deleteProductMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Eliminar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
