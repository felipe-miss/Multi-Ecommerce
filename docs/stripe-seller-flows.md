# Cobros de vendedores: dos modalidades

Implementación local, actualizada el 17 de noviembre de 2026, rama codex/shop-promo-test. Sin despliegue ni movimientos LIVE.

## Verificación del 17 de noviembre

Con la autorización del usuario se habilitó OAuth únicamente en el sandbox Entorno de prueba de AionSite Shop y se registró http://localhost:1500/api/stripe/connect/callback. El Dashboard mostró la opción habilitada y el retorno guardado. No se tocaron OAuth LIVE ni retornos de producción.

Se completó el recorrido propietario local → Conectar mi cuenta de Stripe → autorización TEST → retorno al panel, usando la opción oficial de Stripe «Usa una cuenta en blanco». La tienda sintética stripe-own-flows-test quedó OWN, conectada a una cuenta Standard mexicana. Esta es una cuenta de prueba creada por Stripe; no se conectó una cuenta comercial real del usuario ni se acreditó su identidad.

La tienda stripe-flows-test mantiene la modalidad MANAGED, aceptación registrada y calendario manual. Las dos cuentas siguen con charges_enabled=false y payouts_enabled=false, por lo que los nuevos flujos bloquean tarjeta hasta completar la verificación correspondiente. El onboarding administrado mostró un desafío hCaptcha al continuar con el teléfono de prueba; no se resolvió ni se eludió. El alta y el bloqueo de cuenta sin verificar se comprobaron por API.

La base TEST local estaba detenida; se volvió a iniciar su instancia existente con prisma dev, conservando sus datos. El verificador de integración pasó nuevamente con OAuth configurado: permisos 403, consentimiento 422, inicio OAuth 200, retorno cancelado 307, estado inválido/reutilizado 400, alta administrada 200 y bloqueo del vendedor para liquidar como administrador 403. Un administrador sintético recibió 409 al intentar liquidar el martes 17: solo se autoriza los viernes, sin mover saldo.

Pruebas globales actuales: 100 aprobadas, cero fallos. TypeScript, lint del verificador y git diff --check aprobados. Esta continuación cambió únicamente el verificador y la documentación; no repitió la compilación ni las tarjetas de la plataforma ya verificadas anteriormente. Evidencias: outputs/stripe-two-flows-verification.json, outputs/stripe-connected-accounts-20261117.json y outputs/stripe-flows-tests-20261117.log. Aplicación local disponible en localhost:1500, con modo TEST y base aislada.

Pendiente antes de habilitar ventas con estas cuentas: cada vendedor debe completar su identidad y banco ante Stripe. No se ejecutó una liquidación con saldo de una cuenta verificada ni una liquidación bancaria real. No hay commit, push, migraciones de producción o publicación en esta continuación.

## Vendedor

Panel de la tienda → Configuración → Cobros con tarjeta.

El propietario puede mostrar u ocultar tarjeta. La preferencia se respeta en el checkout, las etiquetas públicas y la API de confirmación, incluso en TEST. Deshabilitar tarjeta no cancela pedidos ni pagos ya iniciados.

Cobro administrado por AionSite: el vendedor acepta la comisión del plan y el corte de los viernes. Stripe abre un formulario para verificar identidad y banco. Se crea una cuenta Express mediante Accounts v2, con cobros y transferencias habilitables y calendario de depósitos manual. Hasta terminar la verificación, esta modalidad no ofrece tarjeta, tampoco en TEST.

Cuenta propia: el vendedor autoriza su cuenta Standard existente mediante OAuth. Conserva su administración y calendario de depósitos. Se exige una cuenta mexicana y autorización read_write en el mismo modo TEST/LIVE de la plataforma. El estado del retorno se almacena mediante hash, dura diez minutos y se consume una sola vez, comprobando sesión y propiedad. Rechazar autorización no conecta ninguna cuenta.

Ambas opciones conservan los destination charges existentes: el pago se origina en la plataforma y Stripe deriva el importe al saldo conectado, reteniendo la comisión del plan. OWN no cambia el sistema a direct charges. Las comisiones de procesamiento, reembolsos y disputas de estos cobros siguen siendo responsabilidad de la plataforma según su configuración y contrato con Stripe. No se solicitan claves secretas al vendedor.

Las conexiones previas quedan LEGACY; no se modifica automáticamente su calendario. Cambiar una conexión existente a otra cuenta/modalidad requiere revisión de soporte para no perder trazabilidad de saldo y pedidos.

## Administrador

Panel de administración → Liquidaciones.

Consulta saldo y estado por vendedor administrado. Disponible y pendiente se leen directamente del saldo conectado en Stripe, en MXN. El disponible ya refleja el reparto de la compra: no se vuelve a descontar la comisión. El administrador revisa el importe y confirma la liquidación los viernes, con fecha calculada en America/Mexico_City. Se envía al banco registrado en Stripe, sin tomar el dinero de una cuenta personal del administrador.

Solo PLATFORM_ADMIN puede solicitarla; la cuenta debe seguir bajo control de la plataforma, ser mexicana, tener banco verificado, depósitos habilitados y calendario manual. Hay un único registro por cuenta y viernes, con monto, actor y modo. Reintentar una respuesta incierta usa el mismo registro e idempotency key. Los eventos conectados actualizan el estado consultando el payout actual, para evitar regresiones por eventos fuera de orden. Una liquidación fallida no se vuelve a enviar automáticamente ese mismo viernes.

El saldo pendiente pasa a otro corte cuando esté disponible. Autorizar el viernes no garantiza llegada al banco ese día. Las cuentas propias no aparecen para liquidación administrada.

## Configuración externa

Se identificó el Client ID del sandbox AionSite Shop y se guardó en STRIPE_TEST_CONNECT_CLIENT_ID de .env.local, que sigue ignorado por Git. OAuth TEST y el retorno local quedaron habilitados el 17 de noviembre, como se detalla arriba.

La autorización pendiente del 13 de noviembre fue concedida por el usuario. La conexión OAuth se completó con una cuenta TEST en blanco; conectar una cuenta comercial existente requiere que su titular la autorice y que Stripe termine sus verificaciones.

Para LIVE se necesitarán STRIPE_CONNECT_CLIENT_ID, el retorno HTTPS del dominio publicado y un webhook que reciba eventos de cuentas conectadas. No se guardó un Client ID LIVE ni se activó OAuth LIVE. Mantener la verificación de identidad/banco de cada vendedor y sus consentimientos.

## Migración y comprobaciones del 13 de noviembre

Migración aditiva 20261113000000_stripe_seller_flows: preferencias y aceptación por tienda, intentos OAuth y auditoría de liquidaciones. prisma generate pasó. prisma migrate deploy falló con Schema engine error en el PostgreSQL emulado local; el SQL se aplicó transaccionalmente solo a shop_aionsite_test y se registró el historial local mediante scripts/verify-stripe-flows.ts --migrate. No se aplicó a bases externas; validar el despliegue normal de migraciones antes de publicar.

- 93 pruebas unitarias aprobadas. Incluyen límites de viernes en hora de México, rechazo fuera de viernes, consentimiento, cuenta propia excluida de liquidación administrada, saldo cambiado, monto neto sin doble comisión y reintentos idempotentes.
- TypeScript aprobado y lint de archivos de esta implementación aprobado. El lint global encontró además archivos temporales de otras tareas; no se modificaron para este trabajo.
- Compilación de producción aprobada; registro en outputs/stripe-flows-build.log.
- API y Stripe TEST: alta administrada real devuelve onboarding, cuenta v2 con dashboard Express y calendario manual. Propietario ausente 403; consentimiento ausente 422; vendedor intentando liquidarse como administrador 403; estado OAuth inválido/reutilizado 400; cancelación 307 y estado consumido.
- Navegador: configuración de vendedor en 1440 px y 390 px, aviso de OAuth pendiente, interruptor de tarjeta efectivo y pantalla de liquidaciones del administrador. Cuenta sin verificar bloquea consulta/liquidación. Ancho de configuración móvil: 390/390, sin desbordamiento horizontal observado.
- Capturas de configuración: outputs/stripe-flows-settings-desktop.png y outputs/stripe-flows-settings-mobile.png. La captura automatizada de administración tuvo fallos intermitentes; su navegación y bloqueo sí se comprobaron.
- Tras guardar el Client ID, la repetición del verificador encontró desconexiones intermitentes del PostgreSQL emulado durante la autenticación; no se presenta como un nuevo pase de integración. La evidencia JSON conserva la pasada anterior con OAuth aún sin Client ID. La compilación y los tipos sí corresponden a la implementación posterior.

No se ejecutó una liquidación bancaria real ni una liquidación TEST con saldo de una cuenta totalmente verificada. La prueba OAuth posterior del 17 de noviembre queda descrita al inicio; no se declara validado el reparto monetario del nuevo modo conectado. Las pruebas anteriores de tarjetas de la plataforma son una evidencia distinta y no sustituyen estas comprobaciones pendientes. Se conservaron cambios concurrentes de otras tareas, sin commit ni push en este encargo.

Fuentes: [alta de cuentas actual](https://docs.stripe.com/connect/accounts-v2/account-creation), [OAuth](https://docs.stripe.com/connect/oauth-reference), [depósitos manuales](https://docs.stripe.com/connect/manual-payouts), [destination charges](https://docs.stripe.com/connect/destination-charges).

## Configuración LIVE y pruebas del 17 de noviembre

OAuth LIVE quedó habilitado en Stripe y el retorno https://shop.aionsite.com.mx/api/stripe/connect/callback quedó registrado como predeterminado. El Client ID LIVE y el secreto separado de Connect se guardaron en .env.local y en el entorno Production de Vercel, sin imprimir valores. Local conserva modo TEST.

Se creó el webhook Connect LIVE we_1Ucr61IecXF2Xs1SnsiwQt91 para account.updated, account.application.deauthorized y payout.created/updated/paid/failed/canceled. Está deshabilitado hasta desplegar el receptor que acepta su firma. No se publicaron los cambios locales concurrentes ni se ejecutaron migraciones de producción. El retorno publicado responde 404; guardar variables en Vercel no actualiza el despliegue existente.

Verificación actual: 106 pruebas automáticas aprobadas y scripts/verify-stripe-flows.ts aprobado en base TEST local aislada. Stripe TEST API: pm_card_visa por 10 MXN simulado devolvió succeeded; pm_card_chargeDeclined devolvió card_declined. No se crearon pedidos de tienda con estas dos llamadas; no verifican checkout completo ni reparto a vendedores. Sin cargos reales. Pendiente publicar código y migración, verificar receptor/retorno y entonces activar webhook LIVE. Las cuentas de vendedores requieren identidad/banco antes de cobrar y recibir liquidaciones.
