# Oposición PL

App para preparar la oposición a **agente de Policía Local de València** (convocatoria 2026: BOP núm. 204,
23/10/2026). Funciona en el PC y en el móvil, también sin conexión. Es una web instalable (PWA): no
necesita servidor, ni cuentas, ni contraseñas. Los datos se guardan solo en el navegador de cada dispositivo.
Las convocatorias y las noticias las busca un programa que se ejecuta gratis en GitHub (ver «Buscador automático»).

## Abrir en el PC
Doble clic en **`Abrir Oposicion PL.bat`**. Se abre en el navegador, en `http://localhost:8790` (hasta el 15/12/2026 era `8765`, que también usa Gestor Jasper).
Para instalarla como aplicación, en Chrome o Edge usa el icono de «Instalar» de la barra de direcciones.
Solo necesita Python (librería estándar).

## Abrir en el móvil
Está publicada en **https://rafadaw.github.io/oposicion-pl/** (GitHub Pages, repositorio
https://github.com/Rafadaw/oposicion-pl). En Chrome para Android: abre la dirección → menú ⋮ →
«Instalar aplicación». Los datos de cada dispositivo son independientes: usa la copia de seguridad para pasarlos.

## Publicar cambios
Cada `git push` a la rama `main` vuelve a publicar la carpeta `web/` (acción `.github/workflows/pages.yml`).
Antes, sube `VERSION` en `web/sw.js` para que los móviles con la app instalada descarguen la nueva versión.

## Qué tiene (versión 1)
- **Hoy**: días que faltan, semáforo de las 4 pruebas, lo que toca estudiar hoy y el último test.
- **Físico**: 60 m, balón medicinal, 1.000 m y 50 m nado con las mínimas oficiales de agente según el sexo.
  Registro de marcas, gráfica, mejor marca, media, tendencia, objetivo y ficha de cada prueba con sus reglas.
  Semáforo: ✕ rojo no llega · ! ámbar pasa por menos del 5 % · ✓ verde pasa con margen.
- **Teoría**: los 40 temas oficiales en 7 grupos, con estado, apuntes y enlaces de cada tema.
- **Calendario**: mes con bloques de estudio, repaso o entreno; al programar el estudio de un tema puede
  añadir los repasos a 1, 7 y 30 días.
- **Banco de preguntas**: dos pestañas, *Generadas con IA* (entran como «sin revisar») e *Importadas*.
  Se cargan desde CSV (separado por `;`) o JSON. Plantilla y ejemplo en `web/ejemplos/`.
- **Tests**: a medida (temas, número, con o sin tiempo) o en formato examen (50 preguntas repartidas por
  grupos, 60 min). Corrección real: acierto +1, error −1/3, en blanco 0; nota sobre 50, se aprueba con 25.
  Teclado: 1–4 o A–D, Intro, ← →, M (duda).
- **Ajustes**: sexo, fecha del examen, margen del semáforo, mínimas editables, tamaño del texto
  (90–130 %), modo de color (automático, claro, oscuro, alto contraste), color principal y copia de seguridad.

## Versión 2 (fase 2)
- **Plan de entrenamiento** (Físico): planes de 3 o 4 días en ciclos de 8 semanas, sesión guiada paso a paso
  con cuenta atrás en los descansos, biblioteca de 27 ejercicios.
- **Asistente de estudio** (Calendario): reparte los temas hasta el examen, con segunda vuelta, repasos y
  semanas finales de simulacros.
- **Simulacro oficial**: 50 preguntas + 10 de reserva en 60 minutos. **Estadísticas** de los tests.
- **Importar del reloj** (Físico): archivos .fit, .tcx o .gpx exportados de Strava; detecta 1.000 m y 50 m de
  piscina. En el móvil también desde «Compartir → Oposición PL».

## Buscador automático de convocatorias y noticias (versión 12)
Dos veces al día (hacia las 8:37 y las 16:37; una hora más tarde en verano, y a veces con retraso) GitHub ejecuta
`robot/novedades.py` (acción `.github/workflows/novedades.yml`). Es gratis, no usa claves ni IA, y solo necesita Python.
- **Qué lee**: BOE (apertura de plazos y leyes del temario), DOGV, boletines de las provincias de València y Castellón, la ficha
  oficial de la oposición y las noticias del Ajuntament de València, IVASPE y SPPLB. Antes de leer una web comprueba su `robots.txt`.
- **Qué guarda**: en la rama `novedades`, `estado.json` (su memoria) y `novedades.json` (lo que enseña la app). Después vuelve a
  publicar la web, que lo lleva en `contenido/novedades.json`. La app del PC lo descarga de la web publicada.
- **Sin esperar a su hora**: el botón «Actualizar todo» de la app (`web/js/actualizar.js`) descarga lo último, mira si hay versión
  nueva, sincroniza la carpeta y pide otra búsqueda. En el PC la lanza `servidor.py` con el programa `gh` y la sesión de GitHub que
  ya haya en ese ordenador; en el móvil se abre la página del buscador en GitHub y se pulsa «Run workflow» con tu cuenta. La app no
  guarda ninguna clave.
- **Qué no ve**: el boletín de la provincia de Alicante no admite programas, así que faltan las bolsas de sus ayuntamientos (las
  oposiciones sí salen, por el BOE y el DOGV). Tampoco ve lo que un ayuntamiento anuncia solo en su web.
- **Fichas revisadas a mano** (`web/contenido/convocatorias.json`): mandan sobre lo detectado; el buscador solo les añade lo nuevo.
- **Leyes**: avisa si cambia una ley citada en un tema después de la fecha «Revisado» de ese tema. Al revisar el tema y cambiar
  esa fecha, el aviso desaparece.
- **Pararlo o ponerlo en marcha**: en GitHub, pestaña Actions → «Buscar novedades» → menú ··· → Disable / Enable workflow.
  GitHub lo para solo si el repositorio pasa 60 días sin cambios; la app avisa si lleva tres días sin traer nada.
  Para lanzarlo en el momento, «Run workflow».
- **Probarlo en el PC**: `python robot/pruebas.py` comprueba las reglas sin internet; `python robot/novedades.py --salida carpeta`
  busca de verdad (`--solo boe,dogv` limita las fuentes).

## Cambios en los temas (versión 13)
«Cambios en los temas» (Estudiar) enseña, por versiones, qué ha cambiado en los temas desde que se publicaron el 15/12/2026, para
corregir los que estén impresos: qué se tacha, qué se escribe, dónde y por qué. Avisa en Inicio hasta que se marca como corregido y
se puede imprimir. Sale de `web/contenido/cambios.json`; cómo se apunta un cambio, en `web/contenido/FORMATO.md`.
`robot/cambios.py` comprueba que no falta ninguno: al deshacer los cambios apuntados, cada tema tiene que quedar como en su primera
versión (`robot/temas-impresos.json`). Si falta algo, GitHub no publica la app.

## Copia de seguridad y paso PC ↔ móvil
Ajustes → **Hacer copia** descarga un archivo `.json`. En el otro dispositivo, Ajustes → **Restaurar copia**.
Restaurar sustituye todo lo que haya en ese dispositivo.

## Sincronizar PC y móvil
Ajustes → **Sincronizar PC y móvil**. Sin servidor: `web/js/sincro.js` junta los archivos `oposicion-pl*.json` de una carpeta de la
nube con lo que hay en el aparato. De cada cosa vale el último cambio, y lo borrado sigue borrado.
- Los ajustes y cada tema juntan varias cosas en un registro. Desde la versión 15, `_fechas` apunta cuándo cambió cada una
  (`web/js/db.js`): lo que no se ha tocado no tiene fecha y no pisa lo del otro aparato.
- Un ajuste nuevo se sincroniza sin hacer nada. Si es propio de cada aparato, va en `LOCALES`; si lleva dentro varias cosas que se
  cambian por separado, en `CON_DATOS` o en `LISTAS`.
- Las preguntas de la app que no se han revisado no cuentan como cambio: en un aparato recién instalado son las más nuevas.
- Al cambiar `db.js` o `sincro.js`, pasa `node robot/pruebas-sincro.mjs` (no necesita navegador ni internet).

## Formato del CSV de preguntas
```
tema;enunciado;a;b;c;d;correcta;explicacion;fuente
28;¿Qué ley orgánica regula las FCS?;LO 2/1986;LO 4/2015;LO 3/2007;LO 6/1985;a;LO 2/1986, de 13 de marzo.;LO 2/1986
```
`tema` es el número (1–40) y `correcta` la letra. Las preguntas con un enunciado que ya existe se saltan.
Vale en UTF-8 o tal como lo guarda Excel (`textoDe` en `web/js/util.js`).

## Lo que queda a medias y las pantallas que se ponen al día solas (versión 22)
- Un test, un supuesto, una sesión guiada o un simulacro físico sin acabar se guardan en el `localStorage` de ese aparato y no se
  sincronizan. Si se siguen en otra ventana de la app, la primera los suelta.
- Si cambian los datos en otra ventana, al sincronizar o al cambiar el día, la pantalla se repinta sola (`datosNuevos` y `mirarDia`
  en `web/js/app.js`), salvo que `ocupada()` vea algo a medias: un ejercicio, un diálogo abierto o un campo escrito sin guardar.
  Los campos que se guardan solos llevan `data-solo`.
- En las convocatorias corregidas a mano, `cambiada` es la lista de lo que se ha tocado; el resto sigue al día con la ficha de la app.

## Los temas en audio (versión 23)
- Se graban en GitHub, con «Grabar temas» (`.github/workflows/voz.yml`). Se pone en marcha solo cuando se sube a `main` un tema o las
  reglas de lectura, y graba únicamente los temas en los que cambia lo que se lee. Es gratis y no usa claves.
- Cuatro programas, en `robot/`: `voz.py` pasa el tema a texto para leer («art. 17.1 CE» → «artículo diecisiete punto uno de la
  Constitución»), `graba.py` lo lee, `oido.py` lo escucha y repite las frases que no se entienden, y `audios.py` lleva la cuenta.
- `python robot/voz.py 20` enseña cómo se leerá el tema 20. Si la voz dice mal una sigla o una palabra, se cambia en `SIGLAS`,
  `ABREVIADO` o `COMO_SUENA`, en `voz.py`. Antes de subirlo, `python robot/voz.py probar`.
- Para repetir un tema sin cambiarlo: en GitHub, Actions → «Grabar temas» → Run workflow, con su número.
- Los MP3 están en la rama `audio`, con un índice (`indice.json`), y al publicar se copian en `audio/`, junto a la app. La app del PC no
  los lleva: los pide a la web publicada.
- En la app: `web/js/escuchar.js` (lo que suena, por dónde va y las descargas) y `web/js/pantallas/escuchar.js` (lo que se ve). Las
  descargas van en una base de datos aparte (`oposicion-pl-audio`), y por dónde va cada tema, en el `localStorage`: son de cada aparato y
  no se sincronizan ni entran en la copia de seguridad.
- La voz es Supertonic 3, de Supertone, con licencia OpenRAIL-M, que obliga a avisar de que es de ordenador.

## Para desarrollo
- `web/` es la app: `index.html`, `css/app.css`, `js/` (módulos ES), `sw.js` (sin conexión), `manifest.webmanifest`.
- `robot/` es el buscador automático: `novedades.py` y sus comprobaciones, `pruebas.py`. También guarda las comprobaciones de los
  cambios en los temas (`cambios.py`) y de la sincronización (`pruebas-sincro.mjs`), y los programas que graban los temas.
- Datos oficiales en `js/temario.js` (Decreto 179/2021, anexo III) y `js/pruebas.js` (anexo V).
- Al cambiar archivos, sube `VERSION` en `web/sw.js` para que los dispositivos instalados se actualicen.
