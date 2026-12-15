# Formato de los supuestos prácticos y del ejercicio de valenciano

Dos archivos JSON (UTF-8) que la app carga sin conexión:

- `contenido/supuestos.json`: supuestos prácticos (cuarto ejercicio).
- `contenido/valenciano.json`: ejercicios de traducción (quinto ejercicio).

Las mismas estructuras sirven para importar más desde la app (Teoría → Supuestos prácticos / Valenciano → Importar).

## Cómo es el examen (bases de València, BOP núm. 204, 23/10/2026)

- **Cuarto ejercicio, práctico:** contestar una serie de preguntas sobre el planteamiento de un caso del temario. Una hora. De 0 a 50 puntos; hacen falta 25. Se valora sobre todo conocer la normativa aplicable y relacionar el caso con la teoría.
- **Quinto ejercicio, valenciano:** traducir un texto del valenciano al castellano y otro del castellano al valenciano en 30 minutos como máximo. Hasta 4 puntos, 2 por traducción. Obligatorio, no eliminatorio.

## supuestos.json

```json
[
  {
    "id": "s01",
    "titulo": "Control de alcoholemia tras un accidente",
    "temas": [32, 33, 34],
    "caso": "Texto del caso en markdown (2-4 párrafos: hechos, lugar, hora, personas).",
    "preguntas": [
      {
        "texto": "¿Qué pruebas puede practicar la patrulla y con qué requisitos?",
        "puntos": 10,
        "pauta": [
          "Idea concreta que el corrector busca en la respuesta (con su artículo)",
          "Otra idea clave"
        ],
        "respuesta": "Respuesta modelo en markdown, con los artículos aplicables."
      }
    ]
  }
]
```

Reglas:

- `id`: `s` y dos cifras; en importados la app pone el suyo.
- `temas`: números del 1 al 40 del temario oficial relacionados con el caso.
- Entre 4 y 6 preguntas. Los `puntos` suman exactamente 50.
- `pauta`: 3 a 6 ideas comprobables. La app reparte los puntos de la pregunta entre ellas al autoevaluarse.
- La respuesta modelo cita norma y artículo (LO 4/2015, LTSV, RGC, CP, LECrim, Ley 17/2017…). Nada inventado: si no se está seguro de un número de artículo, se describe la norma sin número.
- Personas y lugares ficticios; nada de datos reales.

## valenciano.json

```json
[
  {
    "id": "v01",
    "titulo": "Ordenanza de terrazas",
    "valCas": {
      "texto": "Text en valencià (80-130 paraules).",
      "solucion": "Traducción de referencia al castellano.",
      "claves": [["veïnat", "vecindario"], ["vorera", "acera"]]
    },
    "casVal": {
      "texto": "Texto en castellano (80-130 palabras).",
      "solucion": "Traducció de referència al valencià.",
      "claves": [["acera", "vorera"], ["multa", "multa / sanció"]]
    }
  }
]
```

Reglas:

- Valenciano normativo de la Acadèmia Valenciana de la Llengua (formas valencianas: «este», «servici», «huit», «eixir», etc.).
- Temas cercanos a la policía local y al ayuntamiento: ordenanzas, tráfico, avisos municipales, notas de prensa, atención ciudadana.
- `claves`: 4 a 8 palabras o giros donde suele fallar la traducción, con su traducción correcta.

## Importar con CSV

Para quien prefiera hoja de cálculo, separado por punto y coma, con cabecera:

- Supuestos, una fila por pregunta (las filas con el mismo `caso_id` forman un supuesto): `caso_id;titulo;temas;caso;pregunta;puntos;pauta;respuesta`. `temas` y `pauta` separan sus elementos con `|`.
- Valenciano, una fila por ejercicio: `titulo;texto_val;solucion_cas;claves_val;texto_cas;solucion_val;claves_cas`. Las claves se escriben `palabra=traducción|palabra=traducción`.
