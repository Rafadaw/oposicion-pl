# Formato de los archivos de contenido (tema-NN.md)

Un archivo por tema: `tema-01.md` … `tema-40.md`, UTF-8, en español.
La app solo entiende este subconjunto de Markdown:

- `## Título` y `### Subtítulo` (nada de `#` de primer nivel: el título del tema ya lo pone la app)
- párrafos separados por una línea en blanco
- listas con `- ` (un nivel; se permite un segundo nivel con dos espacios + `- `)
- listas numeradas `1. `
- `**negrita**` y `*cursiva*`
- enlaces `[texto](https://...)`
- tablas sencillas con `|` y fila de separación `| --- | --- |`
- una línea que empiece por `> ` es un recuadro de aviso

Estructura obligatoria:

```
<!-- Revisado: AAAA-MM-DD. Normas: lista corta de las normas usadas -->

## Idea general
2–4 frases: de qué va el tema y qué normas lo regulan.

## <Un apartado por cada epígrafe del título oficial, en su orden>
Contenido…

## Datos que suelen preguntar
- 10–20 viñetas con cifras, plazos, mayorías, artículos, órganos… lo típico de test.

## Fuentes
- [Nombre de la norma, texto consolidado](https://www.boe.es/...)
```

## Al cambiar un tema

Hay copias impresas de los temas, así que cada cambio se apunta en `cambios.json` (lo enseña «Cambios en los temas»):

1. Cambia el texto y pon en «Revisado» la fecha de la versión nueva. A los temas revisados que no cambian, también.
2. Sube `VERSION` en `web/sw.js`.
3. `python robot/cambios.py anotar` apunta qué se quita, qué se pone, en qué apartado y en qué página del PDF de los 40 temas.
4. En `cambios.json`, escribe el título, el motivo, la fuente y el enlace de cada cambio. En `iguales` van los temas revisados
   que no cambian, con el porqué; en `app`, las novedades de la app en esa versión.
5. `python robot/cambios.py` tiene que decir «Registro de cambios completo». GitHub lo pasa antes de publicar: si falta algo, no publica.
