import { plural } from "./plural"

export type StoreReadinessProduct = {
  status: string
  images: string[]
}

export type StoreReadinessData = {
  slug: string
  address?: string | null
  phone?: string | null
  openingHours?: string | null
  stripeOnboarded: boolean
  stripePaymentsEnabled: boolean
  cashOnDeliveryEnabled: boolean
  transferEnabled: boolean
  transferAccountName?: string | null
  transferAccountNumber?: string | null
  transferBank?: string | null
  logoUrl?: string | null
  description?: string | null
  products: StoreReadinessProduct[]
}

export type StoreReadinessItem = {
  id: string
  label: string
  doneLabel: string
  hint: string
  done: boolean
  href: string
  required: boolean
}

export type StoreReadiness = {
  items: StoreReadinessItem[]
  done: number
  total: number
  requiredPending: number
}

const settingsHref = (slug: string) => `/dashboard/${slug}/settings`

export function getStoreReadiness(data: StoreReadinessData): StoreReadiness {
  const products = data.products.filter((product) => product.status !== "DELETED")
  const activeProducts = products.filter((product) => product.status === "ACTIVE")
  const activeProductsWithoutPhoto = activeProducts.filter((product) => product.images.length === 0).length
  const hasTransferDetails = [data.transferAccountName, data.transferAccountNumber, data.transferBank]
    .every((value) => Boolean(value?.trim()))
  const hasPaymentMethod =
    (data.stripeOnboarded && data.stripePaymentsEnabled) ||
    data.cashOnDeliveryEnabled ||
    (data.transferEnabled && hasTransferDetails)
  const settings = settingsHref(data.slug)

  const items: StoreReadinessItem[] = [
    {
      id: "address",
      label: "Añade la dirección de tu tienda",
      doneLabel: "Dirección",
      hint: "Ayuda a tus clientes a saber dónde encontrarte.",
      done: Boolean(data.address?.trim()),
      href: settings,
      required: true,
    },
    {
      id: "phone",
      label: "Añade un teléfono de contacto",
      doneLabel: "Teléfono",
      hint: "Tus clientes podrán comunicarse contigo si lo necesitan.",
      done: Boolean(data.phone?.trim()),
      href: settings,
      required: true,
    },
    {
      id: "opening-hours",
      label: "Define tu horario de atención",
      doneLabel: "Horario",
      hint: "Indica cuándo pueden visitarte o escribirte.",
      done: Boolean(data.openingHours?.trim()),
      href: settings,
      required: true,
    },
    {
      id: "active-product",
      label: "Publica al menos un producto",
      doneLabel: "Productos publicados",
      hint: activeProducts.length > 0 ? "Ya tienes productos publicados." : products.length > 0 ? "Activa un producto para empezar a vender." : "Crea tu primer producto.",
      done: activeProducts.length > 0,
      href: products.length > 0 ? `/dashboard/${data.slug}/products` : `/dashboard/${data.slug}/products/new`,
      required: true,
    },
    {
      id: "payment-method",
      label: "Configura una forma de pago",
      doneLabel: "Forma de pago",
      hint: "Elige una forma de pago que tus clientes puedan usar.",
      done: hasPaymentMethod,
      href: settings,
      required: true,
    },
  ]

  if (data.transferEnabled && !hasTransferDetails) {
    items.push({
      id: "transfer-details",
      label: "Completa los datos para transferencia",
      doneLabel: "Datos para transferencia",
      hint: "Tus clientes necesitan estos datos para pagarte por transferencia.",
      done: false,
      href: settings,
      required: true,
    })
  }

  items.push(
    {
      id: "logo",
      label: "Añade el logo de tu tienda",
      doneLabel: "Logo",
      hint: "Haz que tu tienda sea reconocible.",
      done: Boolean(data.logoUrl?.trim()),
      href: settings,
      required: false,
    },
    {
      id: "description",
      label: "Escribe una descripción",
      doneLabel: "Descripción",
      hint: "Cuenta brevemente qué vendes y qué te distingue.",
      done: Boolean(data.description?.trim()),
      href: settings,
      required: false,
    },
  )

  if (activeProducts.length > 0) {
    items.push({
      id: "product-photos",
      label: `${plural(activeProductsWithoutPhoto, "producto", "productos")} sin foto`,
      doneLabel: "Fotos de productos",
      hint: "Las fotos ayudan a tus clientes a elegir.",
      done: activeProductsWithoutPhoto === 0,
      href: `/dashboard/${data.slug}/products`,
      required: false,
    })
  }

  return {
    items,
    done: items.filter((item) => item.done).length,
    total: items.length,
    requiredPending: items.filter((item) => item.required && !item.done).length,
  }
}
