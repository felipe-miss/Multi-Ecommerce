# Checkout: QA local + crítica de diseño

13 de noviembre de 2026. Rama `codex/shop-promo-test`. Todo en local: app `localhost:1500`, Postgres TEST `shop_aionsite_test`, Stripe en modo TEST con webhook local. Sin despliegue, sin cobros reales, sin correos ni WhatsApp reales.

Method: dual-agent (A: revisión de diseño · B: detector + overlay). QA funcional ejecutado aparte en un navegador Playwright independiente.

## 1. QA funcional: qué se probó y resultado

| # | Caso | Resultado |
|---|------|-----------|
| 1 | PDP → variante Verde → cantidad 2 → añadir | OK; el panel del carrito se abre al instante |
| 2 | Validación de campos (nombre corto, correo y teléfono inválidos, ciudad de 1 letra) | Bloquea correctamente; **mensajes engañosos** ("Nombre requerido" con texto escrito) |
| 3 | Entrega local sin configurar | **Se puede elegir**; total queda en "Calculando…" y aparece "Recalcular total", que no sirve |
| 4 | Cupón inexistente `FALSO10` | Bloquea; el error sale 3 veces y el total desaparece hasta quitar el cupón |
| 5 | Pago contra entrega con doble clic en Confirmar | OK: 1 solo pedido `PENDING_PAYMENT` (20 MXN), carrito vaciado |
| 6 | Transferencia en móvil (390 px) | OK: pedido `AWAITING_CONFIRMATION`, código `TRF-…`; sin scroll horizontal |
| 7 | Tarjeta TEST 4000 0000 0000 0002 | Rechazo mostrado por Stripe; sin pedido creado |
| 8 | Tarjeta TEST 4242 4242 4242 4242 | OK: webhook → pedido `PAID`, borrador TEST `PAID`; recarga del success estable |
| 9 | Inventario | `stock` 96 → 92 (2 COD + 1 transf. + 1 tarjeta) correcto; **cantidad de la variante sigue en 100** |
| 10 | API: cantidad 99, variante inexistente, sin variante, `expectedTotal` manipulado | Todos rechazados por el servidor (422/409) |
| 11 | `/checkout/success` sin parámetros o con `order_id` falso | **Muestra "Pedido confirmado" y vacía el carrito** |
| 12 | `/checkout/success?session_id=cs_test_fake` | **Error 500** ("This page couldn't load") |
| 13 | `/orders?id=7` sin sesión | **Devuelve el pedido de otra persona con nombre, correo y teléfono** |
| 14 | Carrito persistido con productos/tiendas que ya no existen | Se muestran indefinidamente; checkout de esa "tienda" es un callejón sin salida |

Pruebas unitarias: 70/70. Detector de diseño (CLI): 0 hallazgos. Overlay en navegador: solo "stragglers" tipográficos (1 palabra sola en última línea).

## 2. Hallazgos por severidad

### P0 — bloquear antes de producción

1. **Fuga de datos personales en `/orders?id=`** — `src/app/(public)/orders/page.tsx:60-66`. La búsqueda usa `endsWith` sobre el id sin autenticación ni token. `?id=7` (un carácter) devolvió el pedido de un invitado con correo y teléfono. El número corto que se muestra al cliente (`#87YQEXH7`) basta para abrir el pedido. Además la página muestra al comprador la "Comisión plataforma", estados crudos en inglés (`PENDING`) y datos bancarios en pedidos contra entrega.
   *Arreglo:* acceso solo con sesión del dueño del pedido o con un token firmado/aleatorio de un solo uso enviado por correo; nunca `endsWith`; ocultar comisión y enums.
2. **Página de éxito falsa que borra el carrito** — `src/app/(public)/checkout/success/page.tsx`, `clear-cart-on-success.tsx`. Sin pedido encontrado igual dice "Pedido confirmado" y ejecuta `clearCart()` sobre todas las tiendas. `session_id` inválido → 500.
   *Arreglo:* estado neutral "No encontramos tu pedido" + `try/catch` en `sessions.retrieve`; limpiar solo los artículos de la tienda del pedido y solo si el pedido existe.

### P1

3. **El inventario por variante nunca se descuenta** — `src/app/api/checkout/route.ts:296`, `src/lib/test-checkout.ts:117`, webhook. Solo baja `product.stock`; `variantOptions[].quantity` queda igual. Con dos variantes (Rojo 5 / Verde 5, stock 10) se pueden vender 10 Rojo. Hoy la PDP dice "92 disponibles" y la variante "100".
4. **Carrito con artículos fantasma** — `src/stores/cart.ts`. Nada reconcilia el carrito persistido con el servidor: productos borrados, tiendas inactivas o precios viejos persisten; dos grupos "ISLA PAPEL" distintos aparecieron juntos. *Arreglo:* validar el carrito al abrirlo (quote por tienda) y marcar/quitar lo no disponible con un mensaje claro.
5. **Entrega local seleccionable sin configurar** — `checkout-form.tsx:285`. Deshabilitar u ocultar la opción con razón para el comprador; si solo hay recogida, preseleccionarla sin radio.
6. **Cupón inválido bloquea toda la compra** — `checkout-form.tsx:244,264,291,293`. Cotizar sin cupón cuando falla, mostrar el error una vez bajo el campo y mantener el último total válido.
7. **Éxito por transferencia no dice cuánto transferir** — la tarjeta muestra código, titular y cuenta, pero no el importe; tampoco botón de copiar. Es el dato que el comprador necesita.

### P2

8. Lenguaje de vendedor ante el comprador: "Pendiente de configurar", "Sin configurar", "bajo su propio riesgo", "Pago transferencia".
9. Mensajes de validación imprecisos (`checkout-customer.ts`): "Nombre requerido" cuando el nombre es corto; teléfono sin pista de 10 dígitos/+52.
10. "Compra como invitado" aparece también con sesión iniciada; "Compra protegida · Pago seguro" en la PDP aunque la tienda solo acepta efectivo/transferencia.
11. Página de éxito: número de pedido duplicado, sin dirección/horario de recogida, "No se guardó dirección de entrega" en recogida (suena a error), colores verdes fuera de tokens.
12. "Recalcular total" aparece para errores que recalcular no arregla.
13. Stepper del carrito llega a 99 aunque haya menos stock (el error llega recién en checkout).

### P3

14. Títulos de página genéricos ("AionSite Shop") en carrito y checkout.
15. Botón de la PDP negro vs. primario terracota en el resto.
16. Stragglers tipográficos en el aviso de recogida y en la barra fija móvil.
17. La sesión Stripe TEST muestra una sola línea "Compra Shop AionSite (TEST)" sin artículos (aceptable en TEST, no replicar en LIVE).

### Estado de los P0 (corregidos el mismo día, sin commit)

- **P0-1:** `/orders` busca solo por id exacto y exige enlace firmado (`?t=`, HMAC con `AUTH_SECRET`, `src/lib/order-access.ts`), sesión del comprador, miembro de la tienda o admin. Inexistente y ajeno muestran la misma respuesta. Correos y página de éxito usan el enlace firmado. Se quitaron de la vista del comprador la comisión, los estados crudos y los IDs de Stripe; la tarjeta de transferencia solo aparece en pedidos por transferencia. **Efecto colateral:** los enlaces de correos ya enviados (`/orders/<id>` sin token) solo abren con sesión iniciada.
- **P0-2:** la página de éxito solo confirma con un pedido verificado (sesión de Stripe válida o `order_id` + token firmado); si no, muestra "No encontramos tu pedido" y conserva el carrito. `session_id` inválido ya no da 500. Solo se quitan los artículos de la tienda del pedido. Además: monto a transferir visible, número de pedido sin duplicar y estado "Estamos confirmando tu pago" si Stripe aún no confirma.
- Verificado en local: `?id=7`, sufijos, id completo sin token y token falso → denegado sin datos; success falso/sin parámetros/sesión falsa → "No encontramos tu pedido" con carrito intacto; transferencia → éxito con token → "Ver mi pedido" OK. Tipado OK, 74/74 pruebas, lint y detector sin hallazgos. Capturas 15–16.

### Estado de los P1 (corregidos, sin commit)

- **P1-3 stock por variante:** `changeVariantStock` (`src/lib/variant-stock.ts`) bloquea la fila del producto y descuenta la cantidad de la variante junto con `stock` en checkout, pago TEST y webhook; liberar reservas y reembolsos la devuelven. `0` ahora significa agotada (antes se convertía en "sin límite"); el formulario del vendedor y la API aceptan 0. Verificado: compra de 2 → stock 91→89 y Verde 100→98. **Pendiente:** los productos existentes arrastran la diferencia anterior (Verde 98 vs. stock 89); no se corrigieron datos.
- **P1-4 carrito fantasma:** `/api/cart/validate` + `CartSync` en carrito, panel y checkout. Quita productos/tiendas inexistentes, actualiza precio y nombre, recorta cantidades al stock y avisa con un solo toast. Verificado con un artículo falso y un precio viejo (7 → 10).
- **P1-5 entrega local:** la opción queda deshabilitada con "Esta tienda no hace entregas a domicilio" mientras la tienda no la configure.
- **P1-6 cupón inválido:** se recalcula sin el cupón, el total sigue visible, el error aparece una sola vez junto al campo y la barra dice "El cupón no aplica. Corrígelo o quítalo para confirmar." "Recalcular total" solo aparece en errores de red/servidor.
- **P1-7:** resuelto con los P0 (monto a transferir).
- Pruebas: 91/91 (nuevas: `variant-stock.test.ts`, `cart-validation.test.ts`). Capturas 17–18.
- **Bloqueo ajeno:** otra sesión añadió columnas Stripe al schema y la migración `20261113000000_stripe_seller_flows`, no aplicada en la base TEST local; `/api/stores` y la ficha de producto responden 500. La UI del checkout se verificó simulando solo la respuesta de `/api/stores` con los datos reales de la tienda.

### Estado de los P2 (2026-12-15, implementados por Codex CLI y revisados, sin commit)

- **P2-13 cantidades:** el carrito guarda el límite real (`maxQuantity`) y el botón "+" se detiene ahí con "Solo hay N disponibles".
- **P2-9 y parte de P2-10:** errores distintos para vacío e inválido, pista "10 dígitos, con lada", la barra nombra solo los campos que faltan y "Compra como invitado" solo aparece sin sesión.
- **P2-8 y resto de P2-10:** sin "Pendiente de configurar", "Pago transferencia" ni "Compra protegida"; "Pago con tarjeta procesado por Stripe" solo si la tienda acepta tarjeta.
- **P2-11:** tarjeta "Recoges en tienda" con dirección, horario, teléfono y mapa en la confirmación y en el pedido.
- Verificado en local: 127/127 pruebas, tipos y lint; compra por transferencia completa desde la interfaz y carrito en móvil. No probado: comprador con sesión iniciada y tienda con tarjeta real activa.

## 3. Lo que funciona bien

- Total calculado en servidor con `expectedTotal`; manipulación rechazada. Token idempotente: doble clic no duplica pedidos.
- Barra fija móvil con total + motivo de bloqueo + CTA, respeta safe-area y desplaza el foco.
- Flujo TEST aislado: el pedido solo se crea al confirmar el pago; rechazos no generan pedidos.
- Separación por tienda clara ("Comprar en ISLA PAPEL", "los demás productos seguirán guardados").

## 4. Puntuación Nielsen: 19/40 (Pobre)

| # | Heurística | Nota |
|---|------------|------|
| 1 | Estado del sistema | 2 |
| 2 | Lenguaje del usuario | 2 |
| 3 | Control y libertad | 2 |
| 4 | Consistencia | 2 |
| 5 | Prevención de errores | 1 |
| 6 | Reconocer vs. recordar | 3 |
| 7 | Flexibilidad | 2 |
| 8 | Minimalismo | 2 |
| 9 | Recuperación de errores | 1 |
| 10 | Ayuda | 2 |

## Evidencia

Capturas en `outputs/qa-checkout/` (01–14). Pedidos TEST creados en esta pasada: `87YQEXH7` (COD), `RPVJ6JH2` (transferencia), `YBN040M1` (tarjeta 4242).
