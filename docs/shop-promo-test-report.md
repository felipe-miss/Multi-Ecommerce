# Shop AionSite: conexión Stripe TEST y promociones

Actualizado: 13 de noviembre de 2026. Rama: codex/shop-promo-test.

Stripe TEST conectado localmente. Se reutilizó el sandbox existente de AionSite Shop (acct_1TsqjFIa4URRn2Yl). Clave TEST y secreto del webhook guardados únicamente en .env.local, excluido de Git. Las claves LIVE existentes se conservaron. No se desplegó ni se cobró dinero real.

## Verificación obligatoria

1. Build de producción: código 0, sin los errores de columnas de la base anterior al usar la base local preparada. Typecheck: código 0. Pruebas: 70 aprobadas y cero fallos. Lint: cero errores y 14 advertencias existentes.
2. /plans: ocho planes verificados en Chrome. Promos 40, 80, 320 y 800 MXN; precios normales tachados, ahorro y etiqueta -20% Lanzamiento. Starter conserva 20 productos/100 pedidos/3%; Pro 80/150/2%; Business 150/250/1%; Agency ilimitado/0%. Captura móvil: outputs/promo-plans-mobile.png.
3. Adquirir promo: las cuatro solicitudes autenticadas de suscripción generaron sesiones Stripe TEST por 40, 80, 320 y 800 MXN. Stripe confirmó el cupón LANZAMIENTO20 con 20% y duración repeating de tres meses. Los precios recurrentes base son los normales, por lo que al terminar el cupón se cobra el precio normal. Se verificó la configuración; no se adelantó el reloj tres meses ni se completaron las cuatro suscripciones. Evidencia: outputs/promo-api-verification.json.
4. Invitado: Chrome recorrió inicio → tiendas → ISLA PAPEL → FOAMY DIAMANTADO, Color Verde → añadir → carrito → checkout → Stripe TEST. La tarjeta 4242 4242 4242 4242, caducidad 12/34 y CVC 123 confirmó el pedido R4IV0UFZ. Base: PAID, customerId null. Stripe: livemode false, payment_status paid, 10 MXN. No se solicitó login. Datos y precio son sintéticos; no es una compra en la tienda real. Evidencia: outputs/promo-paid-evidence.json.
5. La tarjeta 4000 0000 0000 0002 fue rechazada en la misma sesión antes de probar 4242. Mensaje visible: Tu tarjeta ha sido rechazada. Prueba otra tarjeta. En ese momento había cero pedidos y un intento separado. Evidencia: outputs/promo-declined-evidence.json.
6. Contraentrega y transferencia: verificadas mediante solicitudes HTTP reales al checkout local como invitado. Contraentrega creó PENDING_PAYMENT; transferencia creó AWAITING_CONFIRMATION con referencia TRF-5602FCB5F5. Sin correos ni WhatsApp reales. Evidencia: outputs/promo-api-verification.json.
7. Chrome con viewport de 390 × 844: /plans y /checkout revisados; textos, precios y métodos de pago legibles. El checkout mostró Tarjeta (TEST), contraentrega y transferencia. La captura de planes está guardada. Varias capturas del checkout fallaron por tiempo de espera del navegador; su revisión visual sí se realizó. La vista del navegador se restauró al finalizar.
8. Sin despliegue, push ni cambios de datos de tiendas reales. Cambios locales en codex/shop-promo-test. Se preservó el trabajo existente; no se creó un commit mezclándolo con estos cambios.

## Entorno conectado

- Aplicación: http://localhost:1500.
- Base PostgreSQL local: instancia Prisma dev llamada shop-aionsite-test, puerto 51214, base shop_aionsite_test. La base real no se usa con STRIPE_MODE=test.
- Se aplicó el SQL de migraciones únicamente en la base local y se registró su historial. prisma migrate deploy falló inicialmente con Schema engine error; el montaje local requirió aplicar SQL directamente y preparar los roles locales que esperaban las migraciones de Supabase. Esto no demuestra que el despliegue estándar de migraciones funcione en otro entorno.
- Fixtures exclusivamente locales: ISLA PAPEL y FOAMY DIAMANTADO / Verde a 10 MXN, más una tienda y propietario sintéticos para verificar suscripciones. No se copiaron contactos reales.
- Webhook local activo hacia /api/webhooks/stripe. Stripe entregó payment_intent.payment_failed, payment_intent.succeeded y checkout.session.completed con respuesta HTTP 200.
- El checkout TEST guarda intentos separados; solo crea pedidos tras confirmar pago. Revalida existencias/límites y reembolsa en TEST si la compra ya no puede cumplirse. El caso de reembolso por cambio de existencias no se ejecutó en esta verificación.
- Vigencia de nuevas altas: 13–30 de noviembre de 2026 en America/Mexico_City. Sin restricciones por ciudad; texto para Ciudad del Carmen, Mérida, Villahermosa y Cancún.

## Reiniciar las pruebas locales

Los secretos ya están configurados; no pegarlos en el chat ni trasladarlos a producción.

- Base local: npx prisma dev --name shop-aionsite-test --detach
- Webhook: node scripts/stripe-test-listen.mjs (mantenerlo abierto; actualiza el secreto local si cambia).
- Aplicación: npm run dev
- Fixtures locales: npx tsx scripts/seed-shop-test.ts
- Verificar pagos offline y los cuatro importes de suscripción: npx tsx scripts/verify-shop-test.ts

El verificador genera nuevos pedidos sintéticos y sesiones TEST; no ejecutarlo sobre producción. El guardado de fixtures actualiza exclusivamente los planes de esta base local para que coincidan con los originales verificados. El seed general del proyecto no se utilizó.

El catálogo estático preexistente declara Business al 0%, mientras la base real consultada anteriormente declara 1%. No se cambió el catálogo original. La migración promo clona los valores de la base y los fixtures locales reproducen el 1% verificado.

Evidencia adicional: outputs/promo-build.log, outputs/promo-typecheck.log, outputs/promo-lint.log, outputs/promo-tests.log y outputs/promo-webhook-local.log. La documentación de Stripe CLI y Prisma dev se consultó mediante Context7.
