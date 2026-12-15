# Oposición PL

App para preparar la oposición a **agente de Policía Local de València** (convocatoria 2026: BOP núm. 204,
23/10/2026). Funciona en el PC y en el móvil, también sin conexión. Es una web instalable (PWA): no
necesita servidor, ni cuentas, ni contraseñas. Los datos se guardan solo en el navegador de cada dispositivo.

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

## Copia de seguridad y paso PC ↔ móvil
Ajustes → **Hacer copia** descarga un archivo `.json`. En el otro dispositivo, Ajustes → **Restaurar copia**.
Restaurar sustituye todo lo que haya en ese dispositivo.

## Formato del CSV de preguntas
```
tema;enunciado;a;b;c;d;correcta;explicacion;fuente
28;¿Qué ley orgánica regula las FCS?;LO 2/1986;LO 4/2015;LO 3/2007;LO 6/1985;a;LO 2/1986, de 13 de marzo.;LO 2/1986
```
`tema` es el número (1–40) y `correcta` la letra. Las preguntas con un enunciado que ya existe se saltan.

## Para desarrollo
- `web/` es la app: `index.html`, `css/app.css`, `js/` (módulos ES), `sw.js` (sin conexión), `manifest.webmanifest`.
- Datos oficiales en `js/temario.js` (Decreto 179/2021, anexo III) y `js/pruebas.js` (anexo V).
- Al cambiar archivos, sube `VERSION` en `web/sw.js` para que los dispositivos instalados se actualicen.
