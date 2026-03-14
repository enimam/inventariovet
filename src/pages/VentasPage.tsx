import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { PageHeader, StatusBadge } from "@/components/shared/UIComponents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Trash2, Search, ShoppingCart, DollarSign, Receipt, Printer, Eye } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface CartItem {
  id: string;
  nombre: string;
  precio: number;
  cantidad: number;
  stock_disponible: number;
}

interface VentaPreview {
  id: string;
  items: CartItem[];
  total: number;
  fecha: Date;
}

// --- Componente de Ticket para Impresión ---
interface TicketProps {
  venta: VentaPreview | null;
  config: any;
  profile: any;
}

function TicketVenta({ venta, config, profile }: TicketProps) {
  if (!venta || !config) return null;

  return (
    <div id="ticket-print" className="font-mono text-[10px] space-y-1 p-2">
      <div className="text-center space-y-0.5 border-b pb-1 mb-1">
        <p className="font-bold text-xs uppercase">{config.nombre_empresa}</p>
        <p>RUC: {config.ruc}</p>
        <p>{profile?.sedes?.nombre}</p>
        <p className="text-[9px]">{config.direccion}</p>
        <p>Telf: {config.telefono}</p>
      </div>

      <div className="space-y-0.5 border-b pb-1 mb-1">
        <p>FECHA: {format(venta.fecha, 'dd/MM/yyyy HH:mm')}</p>
        <p>TICKET: {venta.id.substring(0, 8).toUpperCase()}</p>
        <p>VENDEDOR: {profile.nombre_completo}</p>
      </div>

      <table className="w-full text-left">
        <thead>
          <tr className="border-b">
            <th className="font-normal py-0.5">DESCRIPCIÓN</th>
            <th className="font-normal text-right py-0.5">CANT</th>
            <th className="font-normal text-right py-0.5">TOTAL</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-dashed">
          {venta.items.map((item, idx) => (
            <tr key={idx}>
              <td className="py-0.5 uppercase">{item.nombre}</td>
              <td className="text-right py-0.5">{item.cantidad}</td>
              <td className="text-right py-0.5">{(item.precio * item.cantidad).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="pt-1 space-y-0.5 border-t">
        <div className="flex justify-between font-bold text-xs">
          <span>TOTAL</span>
          <span>S/ {venta.total.toFixed(2)}</span>
        </div>
      </div>

      <div className="text-center pt-3 mt-3 border-t">
        <p className="italic">{config.mensaje_pie_ticket}</p>
        <p className="mt-2 text-[8px]">Software by CitasPet Ventas</p>
      </div>
    </div>
  );
}

export default function VentasPage() {
  const queryClient = useQueryClient();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchProd, setSearchProd] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingDetalleVentaId, setLoadingDetalleVentaId] = useState<string | null>(null);
  const [lastVenta, setLastVenta] = useState<VentaPreview | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  // 1. Get current user profile and sede
  const { data: profile } = useQuery({
    queryKey: ['user-profile'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from('usuarios')
        .select('*, sedes(*)')
        .eq('id', user.id)
        .single();
      return data;
    },
  });

  // 2. Fetch Business Config
  const { data: config } = useQuery({
    queryKey: ['configuracion-venta'],
    queryFn: async () => {
      const { data } = await supabase.from('configuracion').select('*').eq('id', 'global').single();
      return data;
    },
  });

  // 3. Fetch products + stock in this sede
  const { data: productos, isLoading: prodsLoading } = useQuery({
    queryKey: ['productos-venta', profile?.sede_id],
    enabled: !!profile?.sede_id,
    queryFn: async () => {
      // Query productos joining with stock for the specific sede
      const { data, error } = await supabase
        .from('productos')
        .select('*, stock!left(cantidad_total)')
        .eq('stock.sede_id', profile?.sede_id);
      
      if (error) throw error;
      
      return data.map(p => ({
        ...p,
        stock_total: p.stock?.[0]?.cantidad_total || 0
      }));
    },
  });

  // 4. Fetch recent sales
  const { data: ventasRecientes, isLoading: ventasLoading } = useQuery({
    queryKey: ['ventas-recientes', profile?.sede_id],
    enabled: !!profile?.sede_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ventas')
        .select('*, sedes(nombre)')
        .eq('sede_id', profile?.sede_id)
        .order('fecha', { ascending: false })
        .limit(10);
      if (error) throw error;
      return data;
    },
  });

  const addToCart = (prod: any) => {
    if (prod.stock_total <= 0) return toast.error("Sin stock disponible");
    
    const existing = cart.find((c) => c.id === prod.id);
    if (existing) {
      if (existing.cantidad >= prod.stock_total) return toast.error("Stock insuficiente");
      setCart(cart.map((c) => c.id === prod.id ? { ...c, cantidad: c.cantidad + 1 } : c));
    } else {
      setCart([...cart, { 
        id: prod.id, 
        nombre: prod.nombre, 
        precio: Number(prod.precio_venta), 
        cantidad: 1,
        stock_disponible: prod.stock_total
      }]);
    }
  };

  const removeFromCart = (id: string) => setCart(cart.filter((c) => c.id !== id));
  
  const updateQty = (id: string, qty: number) => {
    if (qty <= 0) return removeFromCart(id);
    const item = cart.find(c => c.id === id);
    if (item && qty > item.stock_disponible) {
      toast.error(`Stock máximo: ${item.stock_disponible}`);
      return;
    }
    setCart(cart.map((c) => c.id === id ? { ...c, cantidad: qty } : c));
  };

  const total = cart.reduce((acc, c) => acc + c.precio * c.cantidad, 0);

  const filteredProducts = productos?.filter((p: any) =>
    p.nombre.toLowerCase().includes(searchProd.toLowerCase()) ||
    (p.codigo_barras && p.codigo_barras.includes(searchProd))
  ) || [];

  const handleRegisterVenta = async () => {
    if (!profile) return toast.error("Sesión no válida");
    if (cart.length === 0) return toast.error("Carrito vacío");

    const cartSnapshot = cart.map((item) => ({ ...item }));
    const totalSnapshot = cartSnapshot.reduce((acc, c) => acc + c.precio * c.cantidad, 0);

    setLoading(true);
    try {
      const { data: idVenta, error } = await supabase.rpc('registrar_venta', {
        p_sede_id: profile.sede_id,
        p_usuario_id: profile.id,
        p_total: totalSnapshot,
        p_items: cartSnapshot.map(item => ({
          producto_id: item.id,
          cantidad: item.cantidad,
          precio_unitario: item.precio,
          lote_id: null
        }))
      });

      if (error) throw error;

      // Almacenar datos para imprimir antes de limpiar el carrito
      const ventaData = {
        id: idVenta,
        items: cartSnapshot,
        total: totalSnapshot,
        fecha: new Date()
      };
      setLastVenta(ventaData);
      setConfirmOpen(false);
      setPreviewOpen(true);

      toast.success("Venta registrada con éxito", {
        description: "Revisa la vista preliminar y luego imprime el ticket.",
      });
      
      // Limpiar y Recargar
      setCart([]);
      queryClient.invalidateQueries({ queryKey: ['ventas-recientes'] });
      queryClient.invalidateQueries({ queryKey: ['productos-venta'] });

    } catch (error: any) {
      toast.error("Error al registrar venta", { description: error.message });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenConfirm = () => {
    if (!profile) {
      toast.error("Sesión no válida");
      return;
    }
    if (cart.length === 0) {
      toast.error("Carrito vacío");
      return;
    }
    setConfirmOpen(true);
  };

  const handlePrintTicket = () => {
    if (!lastVenta) {
      toast.info("No hay ticket para imprimir");
      return;
    }
    window.print();
  };

  const fetchVentaItems = async (ventaId: string): Promise<CartItem[] | null> => {
    const candidates = [
      { table: 'detalle_ventas', fk: 'venta_id' },
      { table: 'detalle_venta', fk: 'venta_id' },
      { table: 'ventas_detalle', fk: 'venta_id' },
      { table: 'venta_detalles', fk: 'venta_id' },
    ];

    for (const source of candidates) {
      const { data, error } = await supabase
        .from(source.table)
        .select('producto_id, cantidad, precio_unitario, productos(nombre)')
        .eq(source.fk, ventaId);

      if (error) continue;
      if (!data?.length) continue;

      return data
        .map((item: any, index: number) => ({
          id: String(item.producto_id ?? `producto-${index}`),
          nombre: item.productos?.nombre || `Producto ${index + 1}`,
          precio: Number(item.precio_unitario ?? 0),
          cantidad: Number(item.cantidad ?? 0),
          stock_disponible: 0,
        }))
        .filter((item) => item.cantidad > 0);
    }

    return null;
  };

  const handleOpenVentaDetalle = async (venta: any) => {
    const ventaId = String(venta.id);

    if (lastVenta?.id === ventaId && lastVenta.items.length > 0) {
      setPreviewOpen(true);
      return;
    }

    setLoadingDetalleVentaId(ventaId);
    try {
      const items = await fetchVentaItems(ventaId);
      if (!items?.length) {
        toast.error("No se pudo cargar el detalle de la venta", {
          description: "No se encontraron productos para este ticket.",
        });
        return;
      }

      setLastVenta({
        id: ventaId,
        items,
        total: Number(venta.total ?? 0),
        fecha: new Date(venta.fecha),
      });
      setPreviewOpen(true);
    } catch (error: any) {
      toast.error("Error al abrir detalle de venta", { description: error.message });
    } finally {
      setLoadingDetalleVentaId(null);
    }
  };

  const totalItemsVenta = lastVenta?.items.reduce((acc, item) => acc + item.cantidad, 0) || 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Punto de Venta" description={`Sede: ${profile?.sedes?.nombre || 'Cargando...'}`}>
        {lastVenta && (
          <Button variant="outline" size="sm" onClick={() => setPreviewOpen(true)} className="gap-2 no-print">
            <Eye className="h-4 w-4" /> Vista Preliminar
          </Button>
        )}
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 no-print">
        {/* Product search */}
        <div className="lg:col-span-2 space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre o código de barras..."
              value={searchProd}
              onChange={(e) => setSearchProd(e.target.value)}
              className="pl-9 h-11"
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {prodsLoading ? (
              Array.from({ length: 9 }).map((_, i) => (
                <Skeleton key={i} className="h-28 rounded-xl" />
              ))
            ) : (
              filteredProducts.map((p: any) => (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  disabled={p.stock_total <= 0}
                  className={`p-4 rounded-xl border bg-card hover:border-primary/50 hover:shadow-sm transition-all text-left group relative ${p.stock_total <= 0 ? 'opacity-50 grayscale cursor-not-allowed' : ''}`}
                >
                  <p className="font-medium text-sm group-hover:text-primary transition-colors line-clamp-1">{p.nombre}</p>
                  <p className="text-xl font-bold mt-1">S/ {Number(p.precio_venta).toFixed(2)}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <StatusBadge 
                      status={p.stock_total <= 5 ? "warning" : "info"} 
                      label={`Stock: ${p.stock_total}`} 
                      className="text-[10px] h-5"
                    />
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Cart */}
        <Card className="h-fit sticky top-20 border-primary/20 bg-primary/[0.02]">
          <CardHeader className="pb-3 border-b border-primary/10">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-primary" /> Carrito de venta
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            {cart.length === 0 ? (
              <div className="text-center py-12 space-y-2 opacity-50">
                <Receipt className="h-10 w-10 mx-auto" />
                <p className="text-sm">Carrito vacío</p>
              </div>
            ) : (
              <>
                <div className="max-h-[40vh] overflow-y-auto pr-2 space-y-3 custom-scrollbar">
                  {cart.map((item) => (
                    <div key={item.id} className="flex gap-2 bg-card p-2 rounded-lg border shadow-sm">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate leading-none mb-1">{item.nombre}</p>
                        <p className="text-xs text-muted-foreground">Unit: S/ {item.precio.toFixed(2)}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Input
                          type="number"
                          value={item.cantidad}
                          onChange={(e) => updateQty(item.id, parseInt(e.target.value) || 0)}
                          className="w-16 h-7 text-center text-xs"
                          min={1}
                        />
                        <p className="text-sm font-bold text-primary">
                          S/ {(item.precio * item.cantidad).toFixed(2)}
                        </p>
                      </div>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-7 w-7 text-destructive hover:bg-destructive/10" 
                        onClick={() => removeFromCart(item.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="pt-2">
                  <div className="flex items-center justify-between py-2 border-t border-dashed">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>S/ {(total / 1).toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-t text-primary">
                    <span className="font-bold">TOTAL</span>
                    <span className="text-2xl font-black">S/ {total.toFixed(2)}</span>
                  </div>
                </div>

                <Button 
                  className="w-full h-12 gap-2 text-lg font-bold shadow-lg shadow-primary/20" 
                  disabled={cart.length === 0 || loading || !profile}
                  onClick={handleOpenConfirm}
                >
                  <DollarSign className="h-5 w-5" /> 
                  {loading ? "PROCESANDO..." : "COBRAR"}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 no-print">
        <Card className="border-primary/15">
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Receipt className="h-4 w-4 text-primary" /> Productos vendidos (ultima venta)
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {!lastVenta ? (
              <p className="text-sm text-muted-foreground">Aun no hay ventas registradas en esta sesion.</p>
            ) : (
              <div className="space-y-3">
                <div className="rounded-lg border bg-primary/[0.04] p-3 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Ticket</p>
                    <p className="font-semibold tracking-wide">{lastVenta.id.substring(0, 8).toUpperCase()}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Total</p>
                    <p className="text-xl font-black text-primary">S/ {lastVenta.total.toFixed(2)}</p>
                  </div>
                </div>
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Producto</TableHead>
                        <TableHead className="text-right">Cant.</TableHead>
                        <TableHead className="text-right">Subtotal</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lastVenta.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-medium">{item.nombre}</TableCell>
                          <TableCell className="text-right">{item.cantidad}</TableCell>
                          <TableCell className="text-right">S/ {(item.precio * item.cantidad).toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="text-xs text-muted-foreground flex items-center justify-between">
                  <span>Items vendidos: {totalItemsVenta}</span>
                  <span>{format(lastVenta.fecha, 'dd/MM/yyyy HH:mm')}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-base font-medium">Ventas recientes</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {ventasLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : !ventasRecientes?.length ? (
              <p className="text-sm text-muted-foreground">No hay ventas recientes para mostrar.</p>
            ) : (
              <div className="rounded-md border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ticket</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ventasRecientes.map((venta: any) => (
                      <TableRow key={venta.id}>
                        <TableCell className="font-medium">{String(venta.id).substring(0, 8).toUpperCase()}</TableCell>
                        <TableCell>{format(new Date(venta.fecha), 'dd/MM HH:mm')}</TableCell>
                        <TableCell className="text-right">S/ {Number(venta.total).toFixed(2)}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            disabled={loadingDetalleVentaId === String(venta.id)}
                            onClick={() => handleOpenVentaDetalle(venta)}
                          >
                            <Eye className="h-4 w-4" />
                            {loadingDetalleVentaId === String(venta.id) ? "Cargando..." : "Ver detalle"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="w-[95vw] max-w-2xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Confirmar venta</DialogTitle>
            <DialogDescription>
              Revisa los productos y decide si deseas aceptar o cancelar la venta.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Producto</TableHead>
                    <TableHead className="text-right">Cant.</TableHead>
                    <TableHead className="text-right">Precio</TableHead>
                    <TableHead className="text-right">Subtotal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cart.map((item) => (
                    <TableRow key={`confirm-${item.id}`}>
                      <TableCell className="font-medium">{item.nombre}</TableCell>
                      <TableCell className="text-right">{item.cantidad}</TableCell>
                      <TableCell className="text-right">S/ {item.precio.toFixed(2)}</TableCell>
                      <TableCell className="text-right">S/ {(item.precio * item.cantidad).toFixed(2)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="rounded-md bg-primary/[0.08] p-3 flex items-center justify-between">
              <span className="font-semibold">Total de la venta</span>
              <span className="text-2xl font-black text-primary">S/ {total.toFixed(2)}</span>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={loading}>
              Cancelar venta
            </Button>
            <Button className="gap-2" onClick={handleRegisterVenta} disabled={loading || cart.length === 0}>
              <DollarSign className="h-4 w-4" /> {loading ? "Procesando..." : "Aceptar venta"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="w-[95vw] max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Vista preliminar del ticket</DialogTitle>
            <DialogDescription>
              Verifica los productos vendidos antes de imprimir el comprobante.
            </DialogDescription>
          </DialogHeader>

          {lastVenta ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-md border bg-white shadow-sm">
                <TicketVenta venta={lastVenta} config={config} profile={profile} />
              </div>
              <div className="rounded-md border p-3 space-y-3 bg-muted/25">
                <h3 className="font-semibold">Productos vendidos</h3>
                <div className="rounded-md border bg-card overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Producto</TableHead>
                        <TableHead className="text-right">Cant.</TableHead>
                        <TableHead className="text-right">Subtotal</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lastVenta.items.map((item) => (
                        <TableRow key={`preview-${item.id}`}>
                          <TableCell>{item.nombre}</TableCell>
                          <TableCell className="text-right">{item.cantidad}</TableCell>
                          <TableCell className="text-right">S/ {(item.precio * item.cantidad).toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="rounded-md bg-primary/[0.08] p-3 flex items-center justify-between">
                  <span className="font-medium">Total a cobrar</span>
                  <span className="text-xl font-black text-primary">S/ {lastVenta.total.toFixed(2)}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">No hay ticket para previsualizar.</div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>Cerrar</Button>
            <Button className="gap-2" onClick={handlePrintTicket} disabled={!lastVenta}>
              <Printer className="h-4 w-4" /> Imprimir ticket
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

