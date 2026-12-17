export type HelpFaq = {
  id: string
  audience: "buyer" | "seller"
  question: string
  answer: string
  link?: { href: string; label: string }
}

export const helpFaq: HelpFaq[] = [
  { id: "buyer-order-lookup", audience: "buyer", question: "¿Cómo consulto mi pedido?", answer: "Abre el enlace completo que recibiste por correo de confirmación. Ahí puedes ver el estado y el detalle del pedido; también puedes iniciar sesión con la cuenta usada para comprar.", link: { href: "/orders", label: "Buscar mi pedido" } },
  { id: "buyer-account-orders", audience: "buyer", question: "¿Dónde veo mis pedidos si tengo una cuenta?", answer: "Inicia sesión para consultar los pedidos asociados a tu cuenta desde la sección de pedidos.", link: { href: "/account/orders", label: "Ver mis pedidos" } },
  { id: "buyer-payment-methods", audience: "buyer", question: "¿Qué formas de pago puedo usar?", answer: "Según la configuración de la tienda, puedes pagar con tarjeta mediante Stripe, contra entrega o por transferencia bancaria. Para transferencias se muestran los datos bancarios y una referencia.", link: { href: "/search", label: "Seguir comprando" } },
  { id: "buyer-delivery-options", audience: "buyer", question: "¿Puedo recoger mi pedido o pedir entrega local?", answer: "Sí, una tienda puede ofrecer recoger en tienda o entrega local. La entrega local requiere que la tienda tenga configurada su zona, tarifa y ubicación; las opciones disponibles aparecen durante el checkout.", link: { href: "/cart", label: "Ir al carrito" } },
  { id: "buyer-cart-stores", audience: "buyer", question: "¿Cómo funciona el carrito con varias tiendas?", answer: "El carrito agrupa los productos por tienda para que cada compra conserve su propia tienda y checkout.", link: { href: "/cart", label: "Revisar mi carrito" } },
  { id: "buyer-coupons", audience: "buyer", question: "¿Cómo uso un cupón?", answer: "Escribe el código del cupón en el checkout. El sistema lo valida para la tienda correspondiente antes de confirmar el pedido y aplica el descuento si es válido.", link: { href: "/cart", label: "Abrir el carrito" } },
  { id: "seller-products", audience: "seller", question: "¿Cómo agrego productos y un precio anterior?", answer: "Desde Productos puedes crear o importar productos. Cada producto tiene su precio actual y, si quieres, un precio anterior más alto: así se muestra como oferta con su porcentaje de descuento.", link: { href: "/dashboard", label: "Abrir mi panel" } },
  { id: "seller-inventory", audience: "seller", question: "¿Puedo controlar inventario y filtrar productos?", answer: "Sí. Puedes administrar el inventario, ver productos activos o en borrador y filtrar los que tienen poco stock o están agotados. El umbral de poco stock es de tres unidades o menos cuando el inventario está activo.", link: { href: "/dashboard", label: "Gestionar productos" } },
  { id: "seller-orders-attention", audience: "seller", question: "¿Qué significa “Por atender” en pedidos?", answer: "Es el filtro que reúne pedidos que requieren una acción, como revisar una transferencia, preparar un pedido pagado o continuar con la entrega o recolección.", link: { href: "/dashboard", label: "Revisar pedidos" } },
  { id: "seller-whatsapp-phone", audience: "seller", question: "¿Dónde configuro el teléfono de WhatsApp de mi tienda?", answer: "En Configuración de tu tienda escribe un celular de 10 dígitos. Con un número válido, tus clientes ven el botón de WhatsApp en tu tienda y en cada producto, y en tus pedidos aparece un enlace para escribirle al comprador.", link: { href: "/dashboard", label: "Abrir ajustes de tienda" } },
  { id: "seller-plans-commission", audience: "seller", question: "¿Qué incluyen los planes y cómo se calcula la comisión?", answer: "Los planes definen límites de productos, pedidos mensuales y una comisión por venta directa. La comisión aplica a ventas directas pagadas en la página; revisa el plan actual y sus porcentajes en Planes y precios.", link: { href: "/plans", label: "Ver planes y precios" } },
  { id: "seller-stripe", audience: "seller", question: "¿Cómo conecto Stripe para aceptar tarjetas?", answer: "Conecta y configura Stripe desde los ajustes de tu tienda. El pago con tarjeta solo se ofrece cuando la tienda tiene habilitados sus pagos con Stripe.", link: { href: "/dashboard", label: "Configurar mi tienda" } },
]
