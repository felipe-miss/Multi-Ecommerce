# QA — flujos de cobro de vendedores (MANAGED / OWN)

Fecha: 17 nov 2026 · Rama `codex/shop-promo-test` · Revisión de código + tipos + pruebas. Sin llamadas a Stripe LIVE ni despliegue.

## Resultado

| Revisión | Resultado |
|---|---|
| `tsc --noEmit` | OK |
| Pruebas unitarias | 100/100 (93 previas + 7 nuevas) |
| ESLint | 0 errores (14 warnings previas en archivos ajenos) |

## Lo que funciona bien

- **MANAGED (tú liquidas los viernes):** cuenta Express v2 con depósitos manuales; el vendedor acepta las condiciones (`managed-friday-v1`); el cobro es destination charge con la comisión retenida al cobrar, sin doble descuento al liquidar. La liquidación solo la hace PLATFORM_ADMIN, solo en viernes (hora CDMX), con un registro por cuenta y viernes, idempotency key y verificación de que el saldo coincide con el que vio el admin.
- **OWN (cuenta propia):** OAuth con un state de un solo uso (guardado como hash, expira en 10 min, valida dueño y modo TEST/LIVE). Exige una cuenta Standard mexicana con alcance `read_write`. No se puede cambiar de modalidad sin soporte.
- Interruptor para activar o desactivar tarjeta, respetado en el checkout LIVE y TEST. MANAGED y OWN no aceptan tarjeta si la cuenta no está verificada.

## Fallas encontradas (corregidas)

1. **Alta: los eventos de cuentas conectadas se rechazaban en producción.** El webhook validaba con un solo secreto. Stripe firma con otro secreto los eventos de Connect (`payout.*`, `account.updated` de vendedores, `account.application.deauthorized`). Consecuencia: los estados de las liquidaciones nunca se actualizaban y `stripeOnboarded` no se sincronizaba. → Ahora se aceptan `STRIPE_CONNECT_WEBHOOK_SECRET` / `STRIPE_TEST_CONNECT_WEBHOOK_SECRET`.
2. **Alta: fallaban los reembolsos de cobros que no son destination charges** (TEST y tiendas LEGACY en TEST). La ruta siempre mandaba `reverse_transfer` y `refund_application_fee`, y Stripe rechaza esos flags si el cobro no tiene transferencia. → Ahora se revisa el PaymentIntent y esos flags se mandan solo cuando aplican.

## Mejoras de robustez aplicadas

1. Webhook con varios secretos, para eventos de la plataforma y de Connect (`src/lib/stripe-webhook-secrets.ts`).
2. Reembolsos según el tipo de cobro (`src/lib/stripe-refund-policy.ts`).
3. Reconciliación de liquidaciones: al consultar el saldo, los payouts en `pending` o `in_transit` se actualizan con su estado real en Stripe, aunque se pierda un webhook.
4. Alta MANAGED en orden seguro: primero se reclama la tienda en la base de datos y solo después se cambia el calendario de depósitos. Así una carrera con OWN no puede alterar una cuenta ajena.

## Segunda ronda: riesgos corregidos

1. **Reserva y saldo negativo.** `STRIPE_MANAGED_RESERVE_BPS` (puntos base; `1000` = 10 %) retiene una parte del saldo en cada liquidación para cubrir reembolsos y disputas. Si un reembolso deja el saldo en negativo, no se liquida nada y el panel lo muestra; el negativo se compensa solo con las ventas siguientes, porque Stripe descuenta del mismo saldo.
2. **Reintento de liquidación fallida el mismo viernes.** Nuevo campo `attempt`. Un payout en `failed` o `canceled` se puede reenviar con el saldo actual, con un número de intento y una idempotency key nuevos. Solo un admin gana el reintento (compare-and-set), y el webhook ignora eventos tardíos de intentos anteriores (`metadata.sellerPayoutAttempt`).
3. **Desconexión de cuenta propia.** Si el vendedor revoca el acceso de su cuenta OWN, la tienda vuelve a LEGACY sin cuenta y puede conectar otra él mismo. Las cuentas MANAGED solo se bloquean.
4. **Migración regenerada** con `prisma migrate diff`: nombres de constraints e índices según Prisma, FK `RESTRICT/CASCADE`, más CHECKs y un índice `(storeId, createdAt)` para el historial. ⚠️ La base local `shop_aionsite_test` tiene la versión anterior aplicada; hay que resetearla o aplicar el ajuste antes de volver a probar.

## Mejoras generales de ecommerce

1. **Headers de seguridad** en `next.user-config.ts`: `nosniff`, `Referrer-Policy`, `frame-ancestors` (anti-clickjacking, compatible con la vista previa de v0), `Permissions-Policy`, HSTS en producción y sin `X-Powered-By`.
2. **Rate limiter sin fuga de memoria:** limpia las entradas vencidas y tiene un tope de 10 000 claves.
3. **Rate limit en endpoints caros:** subida de imágenes (30/min por usuario) y en Stripe, alta administrada, OAuth (10/min) y reembolsos (20/min).
4. **Crons más seguros:** comparación del `CRON_SECRET` en tiempo constante, con un mínimo de 16 caracteres, en los 3 crons. El cron de reservas ahora también purga los estados OAuth vencidos.

Verificación: `tsc` OK · 106/106 pruebas · lint sin errores · `next build` OK (`outputs/qa-build-2026-11-17.log`).

## Riesgos abiertos (no son bugs de código)

- **Reembolso después de liquidar:** con `reverse_transfer`, si el vendedor ya recibió el depósito del viernes, su saldo queda negativo. Con `losses_collector: application`, la pérdida la cubre la plataforma. Conviene definir una política: retener una reserva o descontarlo en el siguiente corte.
- **Liquidación fallida:** si falla por saldo insuficiente, ese viernes queda bloqueado (diseño intencional); se reintenta el siguiente.
- **Desautorización OWN:** si el vendedor desconecta su cuenta, la tienda queda en OWN sin tarjeta. Para conectar otra cuenta se necesita soporte.
- **Migración escrita a mano:** los nombres de constraints y FK no siguen la convención de Prisma. Hay que correr `prisma migrate diff` contra una base real antes de `migrate deploy`. En la base local emulada `migrate deploy` falló.
- **Pendiente con Stripe real:** OAuth TEST sigue deshabilitado en el Dashboard. No se ha probado un payout TEST con una cuenta verificada.

## Prueba de punta a punta en Stripe TEST (17 nov, tarde)

Entorno: servidor local `:1500`, `stripe listen` reenviando eventos de la plataforma y de Connect (`scripts/stripe-test-listen.mjs` ahora incluye `--forward-connect-to`), base local `shop_aionsite_test` ajustada a la migración nueva sin borrar datos (respaldo en `outputs/shop_aionsite_test-backup-2026-11-17.json`).

| Paso | Resultado |
|---|---|
| `scripts/verify-stripe-flows.ts`: permisos (403), consentimiento (422), interruptor de tarjeta, OAuth configurado (200), state inválido (400), cancelación (307), replay (400), alta MANAGED con depósitos `manual`, vendedor no puede liquidarse (403), corte de viernes (409) | ✅ |
| Compra TEST como invitado en `isla-papel` con tarjeta 4242 → Stripe Checkout → regreso a "Pedido confirmado" | ✅ |
| Webhooks `checkout.session.completed`, `payment_intent.*`, `charge.updated` | ✅ 200 |
| Pedido `PAID`, pago `SUCCEEDED`, stock 89 → 88 | ✅ |
| Sesión vencida (`checkout.session.expired`) | ✅ 200, sin pedido ni stock reservado |
| Reembolso desde el panel del vendedor (tras reiniciar la base emulada) | ✅ 200 → pedido y pago `REFUNDED`, stock repuesto, 4 webhooks 200; segundo intento 409 "ya fue reembolsado" |
| Cobro con destino a vendedor + liquidación del viernes | ⏸ Bloqueado: la cuenta MANAGED tiene 21 requisitos pendientes; se completan solo en el formulario de Stripe. |
| Cuenta propia (OAuth) | ⏸ Conectada (Standard MX), pero Stripe la tiene en `pending_verification`. |

### Falla encontrada en la prueba real (corregida)

**Carrera entre webhook, página de éxito y reembolso.** El webhook `checkout.session.completed` y la página `/checkout/success` confirman la misma compra al mismo tiempo (lo mismo pasa con el reembolso del vendedor y `charge.refunded`). El que pierde espera el candado de la fila y Prisma lo cortaba con sus límites por defecto (2 s para empezar, 5 s para ejecutar). Resultado observado: el comprador pagó y vio un **error 500**, y ninguno de los dos caminos creó el pedido; el vendedor vio 500 aunque el dinero sí se devolvió. La lógica de no duplicar ya era correcta (nunca hubo doble pedido ni doble reposición de stock).
- `PAYMENT_TX_OPTIONS` (`maxWait` 10 s, `timeout` 15 s) en todas las transacciones que compiten: confirmación del webhook, confirmación TEST, liberación de reserva y reembolso.
- La página de éxito ya no truena: si pierde la carrera muestra "Esperando confirmación" con el botón para reintentar. Verificado: recuperó el pedido atorado.
- La ruta de reembolso responde 202 "Reembolso enviado" si Stripe ya devolvió el dinero pero la actualización local falla; el webhook la termina.
- Repetido con compra y reembolso nuevos: todo 200, sin errores.

Hallazgos de entorno (no son bugs de la app):
- La base emulada se trabó a media prueba; se reinició con su misma carpeta de datos (`…/Packages/OpenAI.Codex_…/LocalCache/Local/prisma-dev-nodejs/Data/shop-aionsite-test`), sin perder datos. Su daemon tiene la depuración fija: si se lanza escribiendo la salida a un archivo se vuelve lentísimo (19 s por transacción); hay que mandar la salida a `NUL`.
- `prisma.config.ts` quita `sslmode=disable`, así que `prisma migrate` no conecta a la base local; para el ajuste se usó una configuración temporal.
- La base emulada admite una sola conexión; abrir otra desde un script corta la del servidor y puede trabarla. Para pruebas de punta a punta conviene un Postgres local real (Docker) en lugar de `prisma dev`.
- El borrador de un checkout TEST vencido queda en `PENDING` (no bloquea nada; solo es ruido en la tabla).

## Configuración necesaria

En el Dashboard de Stripe, crear un endpoint de webhook **"Connected accounts"** con la misma URL `/api/webhooks/stripe` y los eventos `account.updated`, `account.application.deauthorized` y `payout.*`. Su secreto va en `STRIPE_CONNECT_WEBHOOK_SECRET` (y en `STRIPE_TEST_CONNECT_WEBHOOK_SECRET` para el sandbox). En local, `stripe listen --forward-connect-to` usa un único secreto, y con eso basta.
