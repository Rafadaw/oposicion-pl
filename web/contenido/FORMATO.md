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
