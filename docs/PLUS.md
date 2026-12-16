# Play Crípticos Plus

Suscripción opcional: **USD 1,50 por mes** o **USD 12 por año**. Incluye el sitio sin anuncios, el
Críptico Plus del día (dificultad 4 o más, no suma a la racha del diario), la comparación con la
comunidad (últimos 30 días, recalculada como mucho una vez por día), la insignia Plus y avatares
exclusivos. No da ventajas en torneos ni duelos.

## Cobro: Polar

Polar (polar.sh) actúa como **vendedor registrado** (merchant of record): cobra con tarjeta, emite los
comprobantes y liquida los impuestos de cada país. Paga a la cuenta conectada en Finance → Payout
account. Reemplazó a Lemon Squeezy, que no aprobó la tienda (30/10/2026); antes PayPal Business no
estaba disponible.

Flujo:
1. `POST /api/billing/plus/checkout {plan}` crea un checkout (`POST /v1/checkouts/`) con el producto
   del plan, `external_customer_id` y `metadata.user_id` = id de la cuenta, y vuelve a `/es/plus?plus=ok`.
2. La página consulta `/api/billing/plus` unos segundos mientras llega el webhook.
3. `POST /api/billing/webhook` verifica la firma Standard Webhooks (`webhook-id`, `webhook-timestamp`,
   `webhook-signature`: HMAC-SHA256 de `id.timestamp.cuerpo`; acepta el secreto `whsec_…` en base64 o
   sus bytes tal cual) y aplica los avisos `subscription.*`. El dueño de una suscripción queda fijado
   en el primer aviso. `active`, `trialing` y `past_due` dan Plus hasta `current_period_end` + 3 días;
   cancelada (o con `cancel_at_period_end`) hasta `ends_at`; `unpaid`, `incomplete_expired` o
   terminada la quitan. Un mismo `webhook-id` se aplica una vez.
4. `GET /api/billing/plus/portal` abre el portal de cliente de Polar (sesión con `external_customer_id`)
   para administrar o cancelar.

El beneficio vive en `users.plus_until`, que viaja con la sesión: no suma lecturas a Turso.

## Puesta en marcha

1. Crear la cuenta en https://polar.sh y la organización «Play Crípticos»; en Finance → Payout account
   conectar el cobro y verificar la identidad.
2. Products → dos productos de suscripción: mensual USD 1,50 (month) y anual USD 12 (year). Anotar
   sus ids (UUID).
3. Settings → Developers → token de organización con `checkouts:write`, `customer_sessions:write`,
   `products:read` y `subscriptions:read`.
4. Settings → Webhooks → `https://playcripticos.com/api/billing/webhook`, formato Raw, eventos
   `subscription.*`. Anotar el secreto.
5. En Vercel: `POLAR_ACCESS_TOKEN`, `POLAR_PRODUCT_MONTHLY`, `POLAR_PRODUCT_YEARLY`,
   `POLAR_WEBHOOK_SECRET` y Redeploy. Se pueden borrar las `LEMONSQUEEZY_*`.
6. En /admin → Legal (o Actions → «Aprobar textos legales»), aprobar la revisión
   `plus-polar-2026-11-11` (términos, privacidad y encargados). Al publicarse los términos se
   enciende `billing.polar` y aparece el botón.

Para probar sin cobrar: crear un descuento del 100% en Polar, o usar https://sandbox.polar.sh con
`POLAR_SERVER=sandbox` (claves y productos del sandbox, distintos de los reales).

## Conseguir suscriptores (sin ventajas en torneos ni duelos)

- **Prueba gratis sin tarjeta** (`growth.plus_trial_days` = 7; 0 la apaga): con un toque la cuenta queda Plus
  N días (`users.plus_trial_at`, `plus_until`). Una vez por cuenta y nunca a quien ya tuvo una suscripción.
  Al terminar vuelve sola al plan gratis: no hay nada que cancelar ni se cobra. Se ofrece arriba de
  /es/plus («Probá Plus 7 días gratis»), en la invitación al resolver («Activar 7 días gratis»), en la
  tarjeta de la prueba del día y en la invitación a crear cuenta («Y de regalo: 7 días de Plus»). Sin
  cuenta, «Creá tu cuenta y probá 7 días gratis» lleva a /es/cuenta?via=plus_trial, que activa la prueba
  al registrarse. Durante la prueba se puede pagar (el checkout solo se bloquea con una suscripción
  vigente). Faltando 2 días o menos, y hasta 14 días después de terminar, una barra arriba del contenido
  avisa y lleva a los planes. API: `POST /api/billing/plus/trial`. Contadores: `plus_trial_started`,
  `plus_trial_banner_shown` / `_click`, `plus_trial_subscribed` (compras de cuentas que la habían hecho).
- **Cuenta nueva = prueba incluida** (`growth.plus_trial_on_signup`, encendido): el formulario de registro del sitio
  pide `plus_trial: true` y la cuenta nace con N días de Plus (contador `plus_trial_signup`). El formulario lo dice
  («Tu cuenta incluye 7 días de Plus gratis») y la invitación a crear cuenta lo pone en el título y el botón
  («Crear cuenta + 7 días de Plus»). Al registrarse va a /es/plus?bienvenida=1 a jugar los 10 de hoy (salvo que
  tenga partidas del navegador para sumar: entonces al perfil). Apagado, solo la activa quien llega con
  `via=plus_trial`. Sin `plus_trial` (API, otros clientes) no se activa.
- **Regalo para cuentas que nunca la probaron** (`growth.plus_gift_bar`): barra arriba del contenido, una vez por
  sesión, «Tenés 7 días de Plus de regalo» con «Activarlos»; «×» la calla 7 días. Contadores `plus_gift_*`.
- **Sin cuenta, al terminar el diario**: el aviso del próximo suma «¿Querés más? 7 días de Plus gratis» → crear
  cuenta con la prueba. Contadores `plus_anon_shown` / `_click`.
- **Durante la prueba**: al resolver en modo libre, una vez por sesión, «Tus crípticos Plus de hoy te esperan»
  (contadores `plus_trial_nudge_*`). La prueba solo convence si se juegan los crípticos Plus.
- **Medición liviana**: Actions → «Auditoría de embudo» con «Solo la auditoría liviana de Plus» corre
  `scripts/audit-plus.js` (solo tablas chicas de contadores y totales; no recorre partidas).

- **Prueba gratis del día** (`growth.plus_taste`): cualquier cuenta sin Plus juega gratis el primero de
  los 10 Crípticos Plus del día, en /es/plus («Probá gratis…»). Al terminarlo ve cuántos le quedan y el
  botón «Quiero los 10». Si después se suscribe, ese críptico ya cuenta como jugado. Sin cuenta, la
  página invita a crear una para probarlo.
- **Invitación al resolver** (`growth.plus_upsell`, `growth.plus_upsell_after` = 5): en el modo libre,
  a una cuenta sin Plus que resolvió 5 en la sesión o uno difícil (4★ o más). Una vez por sesión;
  «Ahora no» la calla 7 días en ese navegador. Al terminar el diario, el aviso del próximo suma
  «Mientras tanto: probá gratis el Críptico Plus de hoy».
- **Garantía visible**: debajo de los planes, la garantía de 10 días (la misma de los términos).
- **Embudo** en /admin → Crecimiento → «Invitaciones y siguientes pasos»: invitación mostrada /
  tocada / cerrada, prueba empezada / terminada / «Quiero los 10», visitas a la página, clics en
  pagar (mensual / anual), pagos abiertos y suscripciones nuevas. Contadores diarios sin identificadores.

Cada interruptor se apaga en /admin → Ajustes sin desplegar.

## Panel: Plus (suscriptores y embudo)

/admin → «Plus: suscriptores y embudo» (permiso `analytics.read`; los nombres de quién compró, solo
con `players.read`). Muestra suscriptores activos (mensual / anual), cancelaciones que siguen hasta fin
de período, ingreso mensual estimado (antes de comisiones; el dato exacto está en Polar), compras y
bajas del período, el embudo completo (invitación → página → prueba gratis → clic en pagar → pago
abierto → compra), el gráfico día por día y la lista de las últimas 100 compras con cuenta, plan,
estado y fecha. El Resumen del panel suma una fila «Plus» con los mismos números clave.
API: `GET /api/admin/analytics/plus?period=30d`.

## Plus fundador (pago único) y protección de racha

**Plus fundador.** Un solo pago y Plus para siempre (`users.plus_until` = 2999-12-31), como oferta de lanzamiento con lugares y fecha límite.
- **Producto en Polar:** de pago único (no recurrente). Su id va en `POLAR_PRODUCT_FOUNDER`, y el webhook de Polar tiene que mandar `order.paid` y `order.refunded`. Sin ese producto, la oferta no aparece.
- **Ajustes:**
  - `growth.founder_until`: último día de la oferta (AAAA-MM-DD, UTC). Vacío la apaga.
  - `growth.founder_slots`: cantidad de lugares.
  - `growth.founder_price`: el precio que se muestra. Tiene que coincidir con Polar.
- **Compras:** se guardan en `plus_purchases`. Un reembolso devuelve la cuenta al plan gratis.
- **Bloqueos:** un fundador no puede suscribirse, y ningún aviso de una suscripción vieja le baja el Plus.
- **Panel:** muestra «Fundadores (pago único)» y los contadores `plus_checkout_founder` y `plus_founder_paid`.

**Protección de racha.** Con Plus, los días sin jugar hasta ayer se cubren solos y la racha sigue. Un día cubierto no suma, pero tampoco corta la racha.
- **Tope:** `growth.plus_streak_shields` días por mes (UTC); con 0 queda apagada. Solo se cubre la racha de 2 días o más, y únicamente si el hueco completo entra en el tope.
- **Cuándo se calcula:** al ver el perfil propio o al terminar una partida. Los días cubiertos se guardan en `streak_shields` y quedan aunque después deje Plus.
- **Sin Plus:** si la racha (de 3 días o más) se cortó hace poco y Plus todavía puede cubrir el hueco, el perfil muestra «Recuperar mi racha con Plus». Al activar la prueba o pagar, la racha vuelve.
- **Contadores:** `plus_streak_lost_shown`, `plus_streak_lost_click` y `plus_streak_shield_used`.

## Límite diario del juego gratis («Con Plus jugás ilimitado»)

Desde diciembre de 2026, quien no tiene Plus juega **8 crípticos distintos por día** en el juego libre
(Jugar, todos sus modos, y los crípticos abiertos desde Explorar o desde su página). Se configura en
**Panel → Ajustes → `growth.free_daily_limit`** (número; `0` = sin límite).

- **Cuentan**: los crípticos distintos empezados hoy (día UTC, se reinicia a las 00:00 UTC) por ese navegador o,
  con cuenta, por cualquiera de sus navegadores. Reiniciar el mismo críptico no suma, y un críptico ya empezado hoy
  se puede volver a abrir.
- **No cuentan**: el críptico del día, los crípticos Plus del día, los duelos y los torneos. Siguen abiertos al llegar al límite.
- **Plus** (también durante la prueba gratis) no tiene límite ni contador.
- Con 3 o menos restantes, la partida muestra «Te quedan N gratis hoy» (enlaza a Plus).
- **Al llegar**, en lugar del críptico aparece «Jugaste tus 8 crípticos gratis de hoy. Con Plus jugás ilimitado.» y:
  - sin cuenta: «Probalo gratis 7 días →» lleva a crear la cuenta con la prueba incluida y vuelve a la misma página;
  - cuenta que no usó la prueba: el mismo botón la activa ahí mismo y sigue jugando;
  - cuenta que ya la usó: «Desde USD 1,50/mes →» lleva a los planes.
- Medición: contadores `plus_limit_shown` y `plus_limit_click` en el embudo de Plus del panel.
- Desde el 16/12/2026 el muro es una página de venta: «Usaste 8 de 8 crípticos gratis de hoy» con su barra, y mientras la oferta Fundador esté abierta (`growth.founder_*` y producto en Polar) una tarjeta «Pagás una vez, jugás para siempre: USD 19» con los lugares que quedan, la fecha de cierre y el botón «Quiero ser Fundador» (con cuenta abre el pago; sin cuenta, desde el 16/12 lleva a `/es/cuenta?plan=founder` y, al crear la cuenta o entrar, abre el pago sin otro clic: PR #43). La prueba de 7 días queda debajo como «¿Preferís probar primero?». `/api/game/start` suma `notice.founder` al aviso `free_limit`. Contador nuevo: `plus_limit_founder_click`.
- Sin cuenta, el límite va por navegador: borrar las cookies lo reinicia. Es una invitación, no una barrera de seguridad.

## Fin de la prueba: ventana con pago directo (16/12/2026)

El último día de la prueba y hasta 14 días después de que termina, la primera página del día abre una ventana «Tu prueba de Plus terminó / termina hoy» con los beneficios y botones que abren el pago directo: Plus para siempre (Fundador, mientras esté abierta), anual y mensual. Una vez por día por navegador; «Ahora no» la cierra. Los otros días, y cuando faltan 2 días, sigue la barra fina, que ahora también tiene un botón de pago directo. Contadores: `plus_trial_offer_shown`, `plus_trial_offer_click`, `plus_trial_offer_dismiss`.

### Cómo encajan el muro, el registro con pago y la ventana de fin de prueba (revisión 16/12/2026)

1. Sin Plus juega 8 crípticos → muro de venta (`notice.free_limit`, con `notice.founder` si la oferta está abierta).
2. «Quiero ser Fundador» sin cuenta → `/es/cuenta?plan=founder` → registro (incluye la prueba si `growth.plus_trial_on_signup`) → `/es/plus?plan=founder` abre el pago. Si la oferta cerró, aviso y quedan los planes. Con sesión abierta, `/es/cuenta?plan=…` va directo a `/es/plus?plan=…`.
3. «Probalo gratis» → prueba de 7 días (con cuenta, al toque; sin cuenta, registro con `via=plus_trial`).
4. Durante la prueba no hay límite ni muro. A 2 días del final: barra fina con pago directo. Último día y hasta 14 días después: ventana con los planes (una vez por día por navegador).
5. Al pagar (suscripción o Fundador), `status().trial.active` pasa a falso y no se muestran más avisos.

Los botones de pago de los avisos usan `plusCheckout()` en `public/js/app.js` (`/js/plus.js` tiene los suyos). El texto de lugares es igual en todos lados: «solo N lugares» mientras no se vendió ninguno y «quedan X de N» después.
