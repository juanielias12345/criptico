# Correos

El sitio manda un solo correo automático: **«Tu prueba de Plus terminó»**.

## Cuándo se manda
- Tarea programada `trial_end_email` (corre con el cron diario de Vercel, 06:00 UTC).
- A cada cuenta con correo cuya prueba gratis de Plus (`users.plus_trial_at`) venció en los últimos 14 días sin pagar
  (sin suscripción activa ni compra Fundador), que no esté suspendida, borrada ni dada de baja.
- Una sola vez por cuenta (`users.trial_end_email_at`). Si el envío falla, se reintenta en la próxima vuelta.
- Hasta 40 correos por vuelta.
- Interruptor: Panel → Ajustes → `growth.trial_end_email` (false = apagado).
- Contador: `plus_trial_email_sent` (eventos de interfaz). Los clics llegan con `utm_campaign=trial_end`.

## Qué dice
Asunto «Tu prueba de Plus terminó: quedate con Plus para siempre» mientras la oferta Fundador está abierta
(precio, lugares que quedan y fecha de cierre salen de los ajustes), y «Tu prueba de Plus terminó» con los
precios mensual y anual cuando no. El botón lleva a `/es/plus#plus-plans`. Texto en `src/services/trial-email.js`.

## Baja
Cada correo trae un enlace firmado `/es/correos/baja?u=…&t=…` y la cabecera `List-Unsubscribe`.
La baja se guarda en `users.email_optout_at` y no se manda nada más a esa cuenta.

## Proveedor (variables de entorno en Vercel)
Sin proveedor configurado la tarea no hace nada.

**Gmail (lo que se usa hoy)**: cuenta playcripticos@gmail.com.
1. En esa cuenta, activar la verificación en 2 pasos (myaccount.google.com → Seguridad).
2. Crear una contraseña de aplicación: myaccount.google.com/apppasswords → nombre «Play Crípticos» → copiar los 16 caracteres.
3. En Vercel → Settings → Environment Variables (Production):
   - `SMTP_USER` = `playcripticos@gmail.com`
   - `SMTP_PASS` = la contraseña de aplicación (con o sin espacios)
4. Redeploy.
Límite de Gmail: unos 500 correos por día.

**Resend (alternativa, si algún día crece el volumen)**: `RESEND_API_KEY` y `MAIL_FROM`
(por ejemplo `Play Crípticos <hola@playcripticos.com>`, con el dominio verificado en Resend).
Si está `RESEND_API_KEY`, tiene prioridad sobre SMTP. Opcional: `MAIL_REPLY_TO`.
