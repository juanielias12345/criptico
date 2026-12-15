# Estrategia orgánica según métricas (23/10–10/11/2026)

Qué dicen los números de Metricool, qué cambiamos y qué quedó programado del 20/11 al 3/12. Solo crecimiento orgánico, sin pauta.

## 1. Qué funciona y qué no

| Red | Estado al 10/11 | Lo que funciona | Lo que no |
|---|---|---|---|
| TikTok | 657 seguidores (desde 2) | Videos virales con respuestas de 3–4 letras y truco fácil: LEÓN 30.950 vistas, SOL 18.476, ASA 6.925, RATA 5.435 | Los últimos videos caen (744 → 99 vistas) |
| Instagram | 958 seguidores (desde 419) | Imagen del críptico a las 09:00 (más alcance, 5–17 comentarios). Carruseles educativos: más guardados y compartidos | Promos de producto (torneo, duelos): alcance 126–246. Reels: 6–8 s de visión media en videos de 16 s; 46–88 % se salta |
| Facebook | 5 seguidores | Reels con 200–900 vistas | Casi sin interacción |
| YouTube | 4 suscriptores, máx. 376 vistas | — | **No publica desde el 4/11.** Hay que revisar o reconectar YouTube en Metricool |

Sitio: Google trae el 56 % de las visitas, directo el 30 % e Instagram el 8,6 %. Vuelve al día siguiente cerca del 10,6 % de los visitantes. La palanca principal es que resuelvan su primer críptico.

## 2. Qué cambiamos

1. **Videos más cortos y fáciles.** Serie «Relámpago»: 14 videos de 8,6 s (r01–r14). El críptico abre el video, hay cuenta regresiva de 5 s y una ayuda con la primera letra. Después, la solución en una línea. Respuestas cortas (OSO, MAR, CASA…) como las virales.
2. **TikTok dos veces por día**: Relámpago a las 10:00 y el críptico del día a las 18:00 (las mejores horas medidas). El texto invita a comentar la respuesta.
3. **Instagram**: Relámpago como *trial reel* a las 18:00. Se muestra primero a quien no te sigue, así que es para captar gente nueva. Sigue la imagen de las 09:00 y siguen los carruseles educativos.
4. **YouTube Shorts y reels de Facebook** con el Relámpago, con enlace directo al críptico en el sitio (/es/c/…), para que la persona resuelva su primero.
5. **Menos piezas de producto.** Se sacaron los carruseles de fin de semana en Facebook, que no rendían.
6. **Horarios en 00:00 UTC.** No se nombra ningún país.

Programado: **164 piezas del 20/11 al 3/12** (IG 66, FB 42, TikTok 28, YouTube 28). Calendario en `data/social/semanas-20-11.json`, generado con `scripts/social/relampago/calendario.py <sha>`.

## 3. Tareas manuales

- **Trial reels**: si uno anda bien con no seguidores, compartilo al feed desde Instagram. No se comparte solo.
- **YouTube**: reconectarlo en Metricool. Si no, los Shorts programados van a fallar.
- **Comentarios**: contestar en la primera hora, que es cuando más empuja el algoritmo.

## 4. Respuestas automáticas para comentarios y DM

Sirven para la Bandeja de entrada de Metricool (si el plan tiene respuestas automáticas) o para las automatizaciones nativas de Meta (Meta Business Suite > Bandeja de entrada > Automatizaciones), en Instagram y Facebook. TikTok no deja automatizar DM a terceros.

### Comentario con palabra clave → respuesta pública y DM

| Palabra clave | Respuesta pública | DM |
|---|---|---|
| JUGAR, LINK, ENLACE | ¡Te mandamos el enlace por mensaje! 🧩 | ¡Hola! Acá tenés el críptico de hoy, gratis y sin registrarte: https://playcripticos.com/es/diario Si te trabás, cada uno tiene ayudas. |
| CÓMO, AYUDA, NO ENTIENDO | ¡Te explicamos por mensaje! 💡 | Un críptico tiene dos partes: una **definición** (al principio o al final) y un **juego de palabras** que lleva a la misma respuesta. El número es la cantidad de letras. Guía en 7 pasos: https://playcripticos.com/es/ayuda |
| TRUCOS | ¡Van por mensaje! | Los 5 trucos más comunes: anagrama («revuelto», «loco»), palabra escondida («oculta», «en»), quitar letras («sin», «pierde»), sonar igual («se oye», «suena») y unir partes. Practicalos acá: https://playcripticos.com/es/jugar |

### Primer DM (respuesta de bienvenida)

> ¡Hola! Gracias por escribirnos 🧩 Cada día hay un críptico nuevo en https://playcripticos.com/es/diario (abre a las 00:00 UTC). Si es una consulta, contanos y te respondemos a la brevedad.

### Preguntas frecuentes (botones del DM)

- **¿Es gratis?** Sí. Podés jugar todo gratis y sin registrarte. La cuenta sirve para guardar tu racha.
- **¿A qué hora sale el diario?** A las 00:00 UTC: 18 h México, 19 h Colombia y Perú, 21 h Chile, 1 h España.
- **Tengo un críptico para proponer.** ¡Genial! Mandalo desde https://playcripticos.com/es/contribuir y lo revisamos.

### Más palabras clave para mensajes directos

| Palabra clave | Respuesta |
|---|---|
| TRUCOS | Los 5 trucos más comunes: anagrama («revuelto», «loco»), palabra escondida («oculta», «en»), quitar letras («sin», «pierde»), sonar igual («se oye», «suena») y unir partes. Practicalos acá: https://playcripticos.com/es/jugar |
| PISTA | Cada críptico en la web tiene ayudas paso a paso: primero te marca la definición, después el truco y al final una letra. Probalo acá: https://playcripticos.com/es/diario |
| SOLUCIÓN | ¡No te la podemos spoilear! 😄 La solución sale en historias a las 00:00 UTC. Mientras, en la web podés pedir ayudas sin ver la respuesta: https://playcripticos.com/es/diario |
| EMPEZAR, PRINCIPIANTE | ¡Bienvenido! Arrancá por la guía de 7 pasos, que tiene ejemplos para resolver ahí mismo: https://playcripticos.com/es/ayuda Después probá los de dificultad 1 en https://playcripticos.com/es/jugar |
| DESAFÍO, DUELO | Podés retar a un amigo a un duelo o anotarte en el torneo semanal: https://playcripticos.com/es/desafios |
| TORNEO | El torneo es semanal y gratis. Cada ronda abre a las 00:00 UTC y sumás puntos por cada críptico resuelto: https://playcripticos.com/es/torneos |
| RACHA | Para no perder tu racha, creá una cuenta gratis en la web: así guarda tus resultados aunque cambies de celular. https://playcripticos.com/es/cuenta |
| PROPONER | ¡Nos encanta! Mandá tu críptico desde https://playcripticos.com/es/contribuir Lo revisamos y, si queda, sale con tu nombre. |
| APP | Por ahora no hay app en las tiendas, pero podés instalar la web: abrí playcripticos.com en el celular y elegí «Agregar a la pantalla de inicio». |

Comentarios con palabra clave: TRUCOS (pública «¡Te los mandamos por mensaje! 💡» + DM de TRUCOS) y QUIERO (pública «¡Va por mensaje! 🧩» + DM de JUGAR). La mayoría de los comentarios son la respuesta al críptico. Por eso hay una automatización más, para **cualquier comentario** en todas las publicaciones, con respuesta neutra que no confirma si está bien (no spoilea):
- Públicas (rotan): «🧩 ¡Gracias por jugar! La solución sale en historias a las 00:00 UTC.» / «👀 Anotada. ¿Acertaste? Lo sabés a las 00:00 UTC en historias.» / «¡Buena! 🧩 Si te quedaste con ganas, hay más en el enlace que te mandamos.»
- DM: «¡Gracias por jugar! 🧩 Si querés saber al instante si acertaste, cada críptico se puede resolver en la web, con ayudas: https://playcripticos.com/es/diario»
No responder «¡Correcto!» automáticamente (exige configurarlo a mano cada día y spoilea).

### Mensaje automático (fuera de horario, 0 a 9 h)

> ¡Gracias por escribir! Ahora no estamos conectados, pero te respondemos apenas volvamos. Mientras, el críptico de hoy te espera en https://playcripticos.com/es/diario 🧩

Dónde se configura: Meta Business Suite > Mensajes > Automatizaciones (business.facebook.com/latest/inbox/automated_responses). Si Instagram no aparece como canal: en Instagram, Configuración > Mensajes y respuestas a historias > Herramientas conectadas > Permitir acceso a los mensajes.

Regla: las respuestas automáticas nunca dan la solución del día. Las consultas de pagos, cuentas o quejas las contesta una persona.

## 5. Cómo medimos

Medición después del 3/12, comparada con 23/10–10/11:
- TikTok: vistas medianas por video y % de videos de más de 1.000 vistas.
- Instagram: alcance de trial reels con no seguidores, y seguidores nuevos por semana.
- Sitio: visitas desde TikTok, Instagram y YouTube, y cuántas resuelven su primer críptico.

Si Relámpago supera al video largo en TikTok, pasa a ser el formato principal en las próximas semanas.

## 6. Campaña Plus (12/11–2/12)

Las promos de producto son lo que peor rinde (alcance 126–246), así que la campaña de Plus no vende directo: muestra un críptico difícil y ofrece **probar uno gratis hoy** en /es/plus (`growth.plus_taste`). Plus: USD 1,50 por mes o USD 12 por año, sin anuncios, 10 Crípticos Plus por día, comparación con la comunidad, insignia. Sin ventajas en torneos ni duelos.

| Fecha (12:30 ART) | Pieza | Redes |
|---|---|---|
| 12/11 13:00 IG, 13:30 FB · 13/11 13:00 TikTok | Carrusel «Gratis y Plus: qué cambia» (k5, 5 láminas, pago con Polar) | IG, FB, TikTok (JPEG) |
| 14/11 | p1 «Sol y dado se juntan: militar (7)» | IG reel, FB reel, TikTok, YouTube Short |
| 19/11 | p2 «Da vueltas al astro rey: flor amarilla (7)» | ídem |
| 21/11 | p3 «Bolsa grande al revés: aves de corral (4)» | ídem |
| 25/11 | p4 «Nota musical y océano: mover la barca (5)» | ídem |
| 28/11 | p5 «Animal andino que escupe, o fuego de la vela (5)» | ídem |
| 2/12 | p6 «Detiene tropiezos: lo abrís al saltar del avión (10)» | ídem |

Videos «Nivel Plus» de 8,6 s (`scripts/social/relampago/plus-serie.json`, `node scripts/social/relampago/render.js plus-serie.json`). Enlaces de FB y YouTube con `utm_campaign=plus`. 28 piezas en total.

No publicar los borradores del video v6 (dicen «Muy pronto»).

Medición: en /admin → «Plus: suscriptores y embudo» (visitas a /es/plus, prueba gratis, checkout, altas) y visitas con `utm_campaign=plus`.

## 7. Medición 20/11–1/12 y calendario 4/12–17/12

### Qué mostraron los números

| Red | Seguidores | Lo que rindió | Lo que no |
|---|---|---|---|
| Instagram | 1.055 → 2.105 (se duplicó) | Imagen del críptico de las 09:00 (alcance 1,2k–22,7k, la que trae seguidores); «Dos para el finde» (~3k); carrusel «Así se resuelve» (1,5–1,9k); reel de la solución (1,1–3,2k); reels Plus (1,3–2,8k) | Relámpago como trial reel (~150); carrusel «Cómo funciona» (0,4–1k); «Soluciones del finde» como post (0,4–0,7k) |
| TikTok | 854 → 994 | Relámpago los primeros días (6,3k / 8,0k / 6,8k); Plus (0,7–1,1k) | Relámpago se gastó (0,2–0,9k); críptico diario (0,1–1,2k) |
| YouTube | 5 → 10 | 1–3,3k vistas por día, ya publica bien | — |
| Facebook | 5 → 12 | — | Casi sin alcance |

Plus: nadie compró todavía.

### Qué cambia del 4/12 al 17/12 (176 piezas: IG 66, FB 46, TT 32, YT 32)

- **Relámpago** sigue (r15–r28, respuestas cortas y fáciles, que es lo que se viralizó) pero en IG pasa de trial reel a **reel normal a las 12:30** (el trial no llegaba a nadie). TT y YT a las 10:00, FB 12:45.
- **CTA de Plus en cada críptico de las 09:00 de IG**, la pieza de más alcance: «¿Querés uno más difícil? Probá gratis el Plus del día en playcripticos.com/es/plus».
- **4 videos Nivel Plus nuevos** (p7–p10, `plus-serie-2.json`) el 5, 9, 12 y 16/12 a las 16:00 en las 4 redes, con `utm_campaign=plus` en FB y YT.
- **Fuera los carruseles «Cómo funciona»** (4 y 9/12) por bajo alcance, y los del 14 y 16/12 porque nombraban una región.
- **«Soluciones del finde» pasa a historia** del domingo 12:00.
- Se mantienen: críptico 09:00 IG / 09:30 FB, reel de la solución 21:00 IG y YT, historia de la solución 21:05, FB reel 21:15, TikTok diario 18:00, «Dos para el finde» sábado 12:00, «Así se resuelve» jueves 13:00.
- El críptico del 5/12 se reescribió («Cantan gorriones y esconden un baile de salón (5)», TANGO) para no nombrar región.

Generado con `python3 scripts/social/relampago/calendario-2.py <sha>`; datos en `data/social/semanas-04-12.json`; medios fijados al commit 3a67532.

### Comparación 20/11–3/12 vs 23/10–10/11 (medida el 4/12)

| Métrica | 23/10–10/11 | 20/11–3/12 |
|---|---|---|
| TikTok: videos publicados | 23 | 33 |
| TikTok: vistas medianas por video | 1.327 | 754 |
| TikTok: % de videos con más de 1.000 vistas | 87 % | 18 % |
| TikTok: vistas totales | 121.863 | 41.420 |
| TikTok: videos de 8 s (Relámpago y Plus) | — | mediana 838, 28 % > 1.000 |
| TikTok: video largo de 16 s | mediana 1.327 | mediana 700, 7 % > 1.000 |
| TikTok: seguidores nuevos por semana | ~240 (2 → 657) | ~85 (854 → 1.027) |
| Instagram: seguidores nuevos por semana | ~200 (419 → 958) | ~600 (1.056 → 2.252) |
| Instagram: alcance de trial reels Relámpago | — | ~150 |

Lectura: Instagram triplicó el ritmo de seguidores gracias a la imagen del críptico de las 09:00. TikTok cayó: publicar más videos repartió y bajó las vistas. Relámpago (8 s) rinde más que el video de 16 s, así que pasa a ser el formato principal en TikTok, como decía la regla de la sección 5. Pero solo los 3 primeros días pasaron de 6.000; después se gastó. Para enero conviene variar el gancho o el formato, en vez de sumar más videos iguales.

Visitas al sitio desde redes y el embudo de Plus (`utm_campaign=plus`) no se pueden leer desde acá: se ven en /admin → «Plus: suscriptores y embudo».

### Próxima medición

Después del 17/12: alcance del reel Relámpago en IG (normal vs. trial), pruebas gratis de Plus desde IG (/admin → «Plus: suscriptores y embudo») y si TikTok recupera con las series nuevas.

## 8. Medición 1–9/12, calendario 18–31/12 y plan para crecer y vender Plus

### 8.1 Métricas por red (1–9/12)

Seguidores: Instagram 1.828 (26/11) → 2.252 (3/12) → 2.651 (8/12), unos 560 por semana y acelerando. TikTok 948 → 1.027 → 1.070, unos 60 por semana y frenando. YouTube 6 → 10 → 12. Facebook 8 → 15 → 23.

| Red | Formato | Resultado típico | Mejor pieza |
|---|---|---|---|
| Instagram | Reel normal «¿Lo sacás en 5 segundos?» 12:30 | 2.200–2.500 de alcance, 3.800–4.300 vistas | 8/12: 4.285 vistas |
| Instagram | Reel de prueba (trial) 18:00 | 110–210 de alcance | — (dejar de usar) |
| Instagram | Reel diario de 16 s 21:00 | 900–1.900 de alcance | 6/12: 1.923 |
| Instagram | Reel «Nivel Plus» | 1.000–2.000 de alcance | 5/12: 2.009 |
| Instagram | Imagen del críptico 09:00 | 1.400–8.400 de alcance, hasta 36 seguidores nuevos por post | 7/12: 8.436 de alcance, 36 seguidores |
| TikTok | Relámpago 8 s 10:00 | mediana ~780 vistas | 2/12: 890 |
| TikTok | Video diario 16 s 18:00 | mediana ~260 vistas | 3/12: 521 |
| TikTok | «Nivel Plus» 8 s | 1.071–1.385 vistas | 5/12: 1.385 |
| YouTube | Short 8 s | ~1.000 vistas cada uno desde el 3/12 | 6/12: 1.053 |
| YouTube | Diario 16 s | 200–750 vistas | 4/12: 752 |
| Facebook | Reels | ~250 vistas, con picos de 5.000–7.000 | 4/12: 6.984 |

Conclusiones:
1. El formato de 8 s gana en todas las redes, unas 3 veces más que el de 16 s.
2. Los desafíos «Nivel Plus» son lo que más rinde en TikTok y empatan con lo mejor en las otras redes. Además son la publicidad de Plus.
3. En Instagram, la imagen de las 09:00 es lo que más seguidores trae. Hay que mantenerla.
4. Los reels de prueba de Instagram casi no se ven. Ya están eliminados del calendario.
5. YouTube volvió a funcionar y los Shorts de 8 s rinden ~1.000 vistas.
6. TikTok es el único que se estanca, porque el gancho viejo se gastó. Por eso hay 4 ganchos nuevos del 18 al 31/12.

### 8.2 Calendario 18–31/12 (programado)

Son 166 publicaciones: Instagram 62, Facebook 44, TikTok 30 y YouTube 30. El archivo es `data/social/semanas-18-12.json` y los medios están en el commit 931899d.

Los Relámpago r29–r42 prueban 4 ganchos (A/B):
- **A, «escondida»:** «Está escondido en la frase. ¿Lo ves?».
- **B, «trampa»:** «La primera idea es la equivocada».
- **C, «fácil»:** «Si lo sacás, comentá "fácil"».
- **D, «5 segundos»:** «Tenés 5 segundos. Ni uno más».

Además se programaron los videos Plus p11 (MARIPOSA) y p12 (SACAPUNTAS), y los crípticos diarios d60–d69. Después del 31/12 no hay nada programado. La medición de los ganchos se hace la primera semana de enero: se gana por mediana de vistas en TikTok y por tasa de salteo (skip rate) en Instagram.

### 8.3 Plan para crecer rápido (orgánico, sin pauta)

1. **Solo 8 s.** Desde enero, el espacio de 16 s de TikTok y Facebook (18:00) pasa a ser un segundo Relámpago o un «Nivel Plus». El de 16 s queda solo para la solución del día en historias.
2. **Dos «Nivel Plus» por semana en todas las redes.** Rinden como lo mejor y venden Plus.
3. **El gancho ganador de 8.2 pasa a ser la base de enero.** Se sigue rotando un gancho nuevo por semana, porque en TikTok los ganchos se gastan en 2 o 3 semanas.
4. **Imagen de las 09:00 en Instagram con un pedido de respuesta en comentarios.** Eso es lo que da alcance y seguidores, y además alimenta las respuestas automáticas.
5. **Compartir los reels buenos a historias** el mismo día. Es una tarea manual de juan.
6. **Desafío semanal entre seguidores** («¿quién lo saca primero?»), con el ganador nombrado en historias. Genera comentarios, que es lo que más empuja el alcance.

### 8.4 Plan para que compren Plus

Embudo del 2 al 9/12:
- 3.851 navegadores nuevos y 18 cuentas nuevas.
- 24 visitas a /plus y 1 prueba gratis iniciada.

El cuello de botella es que casi nadie llega a probar Plus. Lo que ya está hecho (PR #31, 9/12):
- La prueba de 7 días viene incluida al registrarse.
- Hay una barra de regalo para cuentas que nunca la probaron.
- Hay un aviso a los anónimos después del diario.

Lo que sigue:
1. **Medir el paso de prueba a pago entre el 16 y el 23/12** en el panel «Plus: suscriptores y embudo».
2. **Oferta de fundador**, que juan tiene que aprobar: un pago único (por ejemplo USD 15 de por vida) por tiempo limitado en Polar. Da urgencia real y le sirve a quien no quiere suscribirse.
3. **Protección de racha como beneficio de Plus.** La racha es lo que la gente más cuida, así que perderla es el momento de mayor intención de compra.
4. **Cada video «Nivel Plus» cierra con «probalo gratis 7 días»** en lugar de «probá uno gratis», y lleva a /es/plus con utm_campaign=plus.
5. **No hay proveedor de email,** así que el aviso de fin de prueba depende de la barra dentro del sitio. Sumar email (por ejemplo Resend) permitiría avisar el día 6 de la prueba.

## 9. Lanzamiento de Plus Fundador y racha protegida (desde que el producto esté activo en Polar)

Las piezas siguen el formato que mejor rindió, «Nivel Plus» de 8 s:
- **f1 y f2:** cierran con la oferta de Fundador.
- **s1 y s2:** cierran con la racha protegida.

El script es `scripts/social/relampago/plus-serie-4.json` y los videos quedan en `public/social/plus/`.

Textos (Instagram reel, Facebook reel, TikTok y YouTube Short). Los dos primeros son la oferta de Fundador; los dos últimos, la racha protegida:
- **f1:** «Nivel Plus 💎 ¿Lo sacás en 5 segundos? Dejá tu respuesta 👇 Lanzamos Plus Fundador: un solo pago y Plus para siempre. Solo 100 lugares, hasta el 15/1, en playcripticos.com/es/plus (link en el perfil)».
- **f2:** «¿Te salió? 👇 Quedan pocos lugares de Plus Fundador: pagás una vez y tenés los 10 crípticos difíciles por día, para siempre y sin anuncios. playcripticos.com/es/plus».
- **s1:** «¿Cuántos días seguidos llevás? 🔥 Contalo 👇 Con Plus tu racha no se corta: si un día no jugás, se cubre sola. Probalo 7 días gratis, sin tarjeta: playcripticos.com/es/plus».
- **s2:** «¿Se te cortó la racha? 🛡️ Con Plus la recuperás: hasta 2 días por mes protegidos. Probalo 7 días gratis en playcripticos.com/es/plus».

En la imagen de las 09:00 de Instagram, el llamado a Plus cambia a «Plus Fundador: un solo pago, para siempre (quedan pocos lugares)» hasta el 15/1.

## 10. Calendario 1–14/1 (programado el 11/12)

174 publicaciones en Metricool (Instagram 64, Facebook 46, TikTok 32, YouTube 32). Datos: `data/social/semanas-01-01.json`, generado con `scripts/social/relampago/calendario-4.py`; las piezas están en el commit 058e454.

- **Cambio por la medición de diciembre:** el video de las 18:00 pasa de 16 s a 8 s (`dNN/video8.mp4`). Con eso, todos los videos del calendario duran 8 s.
- **Horarios de cada día:**
  - 09:00: imagen en Instagram, con el llamado a Plus Fundador.
  - 09:30: imagen en Facebook.
  - Relámpago: TikTok y YouTube a las 10:00, Instagram a las 12:30 y Facebook a las 12:45.
  - 18:00: video de 8 s en TikTok.
  - 21:00: reel en Instagram y en YouTube. 21:05: historia con la solución. 21:15: reel en Facebook.
- **Fin de semana:** dos crípticos el sábado a las 12:00 y sus soluciones en historia el domingo a las 12:00.
- **Relámpago r43–r56:** rotan los cuatro ganchos A/B/C/D. El ganador se mide con los datos del 18–31/12.
- **Nivel Plus a las 16:00 en las cuatro redes:**
  - p13 (3/1) y p14 (7/1): Fundador.
  - p15 (10/1): racha protegida.
  - p16 (14/1): «Plus Fundador cierra mañana».
- **Pendiente:** no hay nada programado después del 14/1. La oferta Fundador termina el 15/1, así que el calendario del 15/1 en adelante tiene que usar el llamado a la prueba de 7 días o a la oferta que siga.

## 11. Calendario 15–31/1 (programado el 11 y el 14/12)

257 publicaciones en Metricool (Instagram 120, de las cuales 40 son reels de prueba; Facebook 57; TikTok 40; YouTube 40). Datos: `data/social/semanas-15-01.json`, generado con `scripts/social/relampago/calendario-5.py`; las piezas están en el commit 1d0c55d.

- **Piezas nuevas:** diarios d84–d100, Relámpago r57–r73 y Nivel Plus p17–p22. Los horarios son los mismos de la sección 10.
- **Fin de la oferta Fundador:** el 15/1 la imagen de las 09:00 y p17 dicen «Hoy es el último día de Plus Fundador». Desde el 16/1, el llamado pasa a «Probá Plus 7 días gratis, sin tarjeta: 10 crípticos extra por día, jugás sin límite y tu racha queda protegida».
- **Nivel Plus a las 16:00:**
  - p17 (15/1): cierre de Fundador.
  - p18 (18/1), p20 (25/1) y p22 (31/1): prueba de 7 días.
  - p19 (21/1) y p21 (28/1): racha protegida.
- **Reels de prueba (pedido de juan, 14/12):** cada reel del feed de Instagram sale también como reel de prueba, con el mismo video y texto y a la misma hora. Desde el 15/1 viene incluido en el calendario. El 15/12 se sumaron 71 reels de prueba a los reels del feed ya programados entre el 15/12 (desde la franja de las 12:30) y el 14/1, así que desde el 15/12 todos los reels del feed tienen su copia de prueba.
- **Pendiente:** no hay nada programado después del 31/1.
