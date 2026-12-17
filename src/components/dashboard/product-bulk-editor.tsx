"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ProductStatusUpdater } from "@/components/dashboard/product-status-updater"
import { formatPrice } from "@/lib/utils"
import { getDiscountPercent } from "@/lib/discount"
import { countByView, filterProducts, getInventoryState, type InventoryView } from "@/lib/product-inventory"

type ProductStatusValue = "DRAFT" | "ACTIVE" | "PAUSED" | "DELETED"
type BulkAction = "status" | "setPrice" | "adjustPricePercent" | "setStock" | "featured" | "delete"

type ProductRow = {
  id: string
  name: string
  sku: string | null
  price: number
  comparePrice: number | null
  stock: number
  manageStock: boolean
  status: ProductStatusValue
  featured: boolean
  category: { name: string }
}

const STATUS_LABELS: Record<Exclude<ProductStatusValue, "DELETED">, string> = {
  DRAFT: "Borrador",
  ACTIVE: "Activo",
  PAUSED: "Pausado",
}

export function ProductBulkEditor({
  storeSlug,
  products,
  initialView = "all",
}: {
  storeSlug: string
  products: ProductRow[]
  initialView?: InventoryView
}) {
  const router = useRouter()
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [action, setAction] = useState<BulkAction>("status")
  const [status, setStatus] = useState<Exclude<ProductStatusValue, "DELETED">>("ACTIVE")
  const [price, setPrice] = useState("")
  const [percent, setPercent] = useState("")
  const [stock, setStock] = useState("")
  const [featured, setFeatured] = useState("true")
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState("")
  const [view, setView] = useState<InventoryView>(initialView)

  const counts = useMemo(() => countByView(products), [products])
  const visibleProducts = useMemo(() => filterProducts(products, { view, query }), [products, query, view])
  const visibleIds = useMemo(() => new Set(visibleProducts.map((product) => product.id)), [visibleProducts])
  const visibleSelectedIds = useMemo(() => selectedIds.filter((id) => visibleIds.has(id)), [selectedIds, visibleIds])

  const selectedCount = visibleSelectedIds.length
  const selectedProducts = useMemo(
    () => visibleProducts.filter((product) => visibleSelectedIds.includes(product.id)),
    [visibleProducts, visibleSelectedIds]
  )
  const allSelected = visibleProducts.length > 0 && selectedCount === visibleProducts.length

  function toggleProduct(productId: string) {
    setSelectedIds((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId]
    )
  }

  function toggleAll() {
    setSelectedIds((current) => allSelected
      ? current.filter((id) => !visibleIds.has(id))
      : [...new Set([...current, ...visibleProducts.map((product) => product.id)])])
  }

  function buildPayload() {
    if (action === "status") return { action, productIds: visibleSelectedIds, status }
    if (action === "setPrice") return { action, productIds: visibleSelectedIds, price: Number(price) }
    if (action === "adjustPricePercent") return { action, productIds: visibleSelectedIds, percent: Number(percent) }
    if (action === "setStock") return { action, productIds: visibleSelectedIds, stock: Number(stock) }
    if (action === "featured") return { action, productIds: visibleSelectedIds, featured: featured === "true" }
    return { action, productIds: visibleSelectedIds }
  }

  function validateAction() {
    if (selectedIds.length === 0) return "Selecciona al menos un producto"
    if (action === "setPrice" && (!price || Number(price) <= 0)) return "Ingresa un precio valido"
    if (action === "adjustPricePercent" && (percent === "" || Number(percent) < -99 || Number(percent) > 500)) return "Ingresa un porcentaje entre -99 y 500"
    if (action === "setStock" && (!stock || Number(stock) < 0 || !Number.isInteger(Number(stock)))) return "Ingresa un stock entero valido"
    return null
  }

  async function applyBulkAction() {
    const validationError = validateAction()
    if (validationError) {
      toast.error(validationError)
      return
    }

    if (action === "delete") {
      const names = selectedProducts.slice(0, 3).map((product) => product.name).join(", ")
      const suffix = selectedCount > 3 ? ` y ${selectedCount - 3} mas` : ""
      if (!window.confirm(`Eliminar ${selectedCount} producto(s): ${names}${suffix}?`)) return
    }

    setLoading(true)
    const response = await fetch(`/api/stores/${storeSlug}/products/bulk`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildPayload()),
    })
    setLoading(false)

    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      toast.error(data.message ?? "No se pudo actualizar")
      return
    }

    const data = await response.json().catch(() => ({ updated: selectedCount }))
    toast.success(`${data.updated ?? selectedCount} producto(s) actualizados`)
    setSelectedIds([])
    router.refresh()
  }

  return (
    <div className="space-y-3">
      <div className="space-y-3">
        <div>
          <label htmlFor="product-search" className="mb-1 block text-sm font-medium">Buscar por nombre o SKU</label>
          <Input id="product-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nombre o SKU" className="max-w-md" />
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Filtrar productos">
          {([
            ["all", "Todos"],
            ["active", "Activos"],
            ["draft", "Borradores y pausados"],
            ["low", "Poco stock"],
            ["out", "Agotados"],
          ] as const).map(([value, label]) => counts[value] > 0 || view === value || value === "all" ? (
            <Button key={value} type="button" variant={view === value ? "default" : "outline"} className="min-h-11" onClick={() => setView(value)} aria-pressed={view === value}>
              {label} ({counts[value]})
            </Button>
          ) : null)}
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-muted/20 p-3">
        <div className="min-w-[150px]">
          <p className="text-xs font-medium text-muted-foreground">Seleccionados</p>
          <p className="text-sm font-semibold">{selectedCount} de {visibleProducts.length}</p>
        </div>
        <div className="w-48">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Accion masiva</p>
          <Select value={action} onValueChange={(value) => setAction(value as BulkAction)} disabled={loading}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="status">Cambiar estado</SelectItem>
              <SelectItem value="setPrice">Fijar precio</SelectItem>
              <SelectItem value="adjustPricePercent">Ajustar precio %</SelectItem>
              <SelectItem value="setStock">Fijar stock</SelectItem>
              <SelectItem value="featured">Destacado</SelectItem>
              <SelectItem value="delete">Eliminar</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {action === "status" && (
          <div className="w-44">
            <p className="mb-1 text-xs font-medium text-muted-foreground">Estado</p>
            <Select value={status} onValueChange={(value) => setStatus(value as typeof status)} disabled={loading}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {action === "setPrice" && (
          <div className="w-40">
            <p className="mb-1 text-xs font-medium text-muted-foreground">Precio MXN</p>
            <Input value={price} onChange={(event) => setPrice(event.target.value)} type="number" min="0.01" step="0.01" disabled={loading} />
          </div>
        )}

        {action === "adjustPricePercent" && (
          <div className="w-40">
            <p className="mb-1 text-xs font-medium text-muted-foreground">% ajuste</p>
            <Input value={percent} onChange={(event) => setPercent(event.target.value)} type="number" min="-99" max="500" step="0.01" disabled={loading} />
          </div>
        )}

        {action === "setStock" && (
          <div className="w-40">
            <p className="mb-1 text-xs font-medium text-muted-foreground">Stock</p>
            <Input value={stock} onChange={(event) => setStock(event.target.value)} type="number" min="0" step="1" disabled={loading} />
          </div>
        )}

        {action === "featured" && (
          <div className="w-40">
            <p className="mb-1 text-xs font-medium text-muted-foreground">Destacado</p>
            <Select value={featured} onValueChange={setFeatured} disabled={loading}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="true">Si</SelectItem>
                <SelectItem value="false">No</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        <Button onClick={() => void applyBulkAction()} disabled={loading || selectedCount === 0} variant={action === "delete" ? "destructive" : "default"}>
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : action === "delete" ? <Trash2 className="mr-2 h-4 w-4" /> : null}
          Aplicar
        </Button>
        <Button type="button" variant="ghost" onClick={() => setSelectedIds([])} disabled={loading || selectedCount === 0}>
          Limpiar
        </Button>
      </div>

      <div className="rounded-xl border overflow-x-auto overflow-hidden">
        <table className="min-w-max w-full whitespace-nowrap text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="w-12 px-4 py-3 text-left">
                <input
                  aria-label="Seleccionar todos los productos"
                  checked={allSelected}
                  onChange={toggleAll}
                  type="checkbox"
                  className="h-4 w-4 rounded border-input"
                />
              </th>
              <th className="text-left px-4 py-3 font-medium">Producto</th>
              <th className="text-left px-4 py-3 font-medium hidden md:table-cell">Categoria</th>
              <th className="text-right px-4 py-3 font-medium">Precio</th>
              <th className="text-right px-4 py-3 font-medium">Stock</th>
              <th className="text-center px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {visibleProducts.map((product) => {
              const selected = selectedIds.includes(product.id)
              const discount = getDiscountPercent(product.price, product.comparePrice)
              return (
                <tr key={product.id} className="hover:bg-muted/30 transition-colors data-[selected=true]:bg-muted/40" data-selected={selected}>
                  <td className="px-4 py-3">
                    <input
                      aria-label={`Seleccionar ${product.name}`}
                      checked={selected}
                      onChange={() => toggleProduct(product.id)}
                      type="checkbox"
                      className="h-4 w-4 rounded border-input"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium truncate max-w-[200px]">{product.name}</p>
                    {product.sku && (
                      <p className="text-xs text-muted-foreground">SKU: {product.sku}</p>
                    )}
                    {product.featured && (
                      <p className="text-xs text-amber-700">Destacado</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
                    {product.category.name}
                  </td>
                  <td className="px-4 py-3 text-right font-medium">
                    {formatPrice(product.price)}
                    {discount !== null && product.comparePrice !== null && (
                      <p className="text-xs text-muted-foreground line-through">
                        {formatPrice(product.comparePrice)}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {(() => {
                      const inventory = getInventoryState(product)
                      if (inventory === "untracked") return <span className="text-xs text-muted-foreground">Sin control</span>
                      if (inventory === "out") return <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Agotado</span>
                      if (inventory === "low") return <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Quedan {product.stock}</span>
                      return <span>{product.stock}</span>
                    })()}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <ProductStatusUpdater
                      key={`${product.id}-${product.status}`}
                      storeSlug={storeSlug}
                      productId={product.id}
                      currentStatus={product.status}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/dashboard/${storeSlug}/products/${product.id}/edit`}>
                        Editar
                      </Link>
                    </Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {visibleProducts.length === 0 && (
        <div className="rounded-xl border px-4 py-8 text-center text-sm text-muted-foreground">
          <p>Ningún producto coincide.</p>
          <Button type="button" variant="link" className="mt-2 min-h-11" onClick={() => { setQuery(""); setView("all") }}>
            Quitar filtros
          </Button>
        </div>
      )}
    </div>
  )
}
