# Paquetes de crípticos editoriales

Pedido del dueño (9/12/2026): sumar **5.000 crípticos nuevos, sobre todo difíciles y con más variedad de mecanismos**, a partir de lo que dijeron los jugadores en redes («¿no tienen para mayores de 5 años?», «el 90 % son anagramas», «la definición es demasiado literal»).

## Por qué un paquete y no el generador

- El 84 % del banco publicado son anagramas: es lo único que el léxico permite demostrar para muchas respuestas.
- El generador `bank-1.2` está agotado. Con el léxico actual solo puede probar unos 330 crípticos nuevos que no sean anagramas.
- El léxico tampoco cubre sentidos comunes: por ejemplo, no registra «toro» como animal.

Por eso los crípticos de un paquete los escribe el equipo editorial. Después pasan por el mismo validador que el banco.

## Criterio de publicación (decisión del dueño, 9/12/2026)

Un críptico de un paquete se publica solo si cumple todo esto:

- el validador comprueba el juego de palabras letra por letra y no encuentra **ningún error ni ninguna duda**. Revisa enumeración, indicadores, abreviaturas de la tabla, la definición en un extremo y que no haya palabras sin función;
- pasó la revisión editorial de quien escribió el paquete.

Además, **al menos el 10 %** de cada lote va a la muestra de auditoría humana (**Banco por idioma y dificultad → Auditar muestra**). Rige la misma regla del banco: si se rechaza más del 20 % de la muestra revisada, el lote completo vuelve a revisión.

Las sinonimias y las definiciones son afirmaciones del equipo editorial, no hechos del léxico. Por eso la muestra es más grande que la del generador (2 %).

## Formato

Los paquetes están en `data/packs/<nombre>/*.txt`, con una línea por críptico:

```
RESPUESTA | Pista completa (n) | definición | desglose | dificultad (opcional)
CARPA | Pez: el manto abraza al rey (5) | pez | ins(manto=CAPA, rey~R; "abraza")
```

La notación del desglose está documentada en `src/lib/pack/compile.js`:

- `palabra=VAL`: sinónimo.
- `palabra~VAL`: abreviatura.
- `palabra^VAL`: nombre de letra.
- Operaciones: `cat`, `ana`, `rev`, `ins`, `del`, `hid`, `ini`, `hom` y `dbl`.

La dificultad se calcula con las mismas ideas que el banco, sin pasar nunca dos niveles por encima de la estimación del validador.

## Cómo se carga

- `node scripts/pack.js check <nombre>` valida sin base de datos y muestra los errores con su número de línea.
- **GitHub Actions → «Cargar paquete de crípticos»** (`.github/workflows/pack.yml`) carga el paquete en producción. Corre solo cuando un cambio en `data/packs/` llega a `main`, y también a mano.
- La carga se puede repetir sin riesgo: aplica las reglas de duplicados del banco, así que lo ya cargado se descarta.
  - Mismo juego de palabras.
  - Misma pista.
  - Pista parecida para la misma respuesta.
  - Topes de 6 pistas por respuesta y 2 por mecanismo.
- Guarda un lote por dificultad, con `generator_version = pack-<nombre>`, y lo verifica releyendo la base.

## Ampliaciones del idioma que trajo el primer paquete

- Abreviaturas (`src/lib/lang/es.js`):
  - más números romanos (II, III, IV, VI, VII, IX, XI, XX, XL, LX);
  - unos 60 símbolos químicos más;
  - unidades: W, V, A, T, KM, CM, MM;
  - izquierda = I, derecha = D.
- Indicadores habituales nuevos. Por ejemplo, «casi» para quitar la última letra y «descorazonado» para quitar el centro.
- Palabras de enlace: su, sus, le, les, me, te, mi, nos, pero, cuando, si, tras, sobre.
