// Pruebas físicas de agente, turno libre (Decreto 179/2021, anexo V; DOGV núm. 9218, 18/11/2021).
// Marcas verificadas el 14/12/2026. Para agente no hay tramos de edad.
// tipo 'tiempo': menos es mejor (valor en segundos). tipo 'distancia': más es mejor (valor en metros).

export const PRUEBAS = [
  {
    id: 'p60', nombre: '60 metros', corto: '60 m', tipo: 'tiempo', formato: 'seg',
    minima: { H: 10.0, M: 12.0 },
    mide: 'Velocidad explosiva',
    intentos: 'Dos intentos.',
    reglas: [
      'Pista de atletismo; salida de pie detrás de la línea, a la voz de «listos - ya» o señal sonora.',
      'Se para el tiempo cuando el pecho rebasa la línea de meta.',
      'Nulo: salir antes de la señal. Dos nulos eliminan.',
      'Elimina: obstaculizar o empujar, abandonar la pista, usar calzado con clavos o material que dé ventaja.',
    ],
    tecnica: [
      'Practica la salida de pie: pie adelantado, peso delante, reacción a la voz.',
      'Aceleraciones de 20–30 m y series de 60–80 m con recuperación completa.',
      'Entrena con zapatillas sin clavos, como en el examen.',
    ],
  },
  {
    id: 'balon', nombre: 'Lanzamiento de balón medicinal', corto: 'Balón', tipo: 'distancia', formato: 'm',
    minima: { H: 5.90, M: 5.90 }, peso: { H: '4 kg', M: '3 kg' },
    mide: 'Fuerza explosiva',
    intentos: 'Un intento; segundo solo si el primero es nulo.',
    reglas: [
      'Hacia delante y por encima de la cabeza, con las dos manos de forma simétrica.',
      'Pies paralelos, separados a la anchura de los hombros y con las puntas a la misma distancia de la línea.',
      'Nulo: pisar la línea o tocar el suelo por delante, adelantar un pie, saltar o despegar un pie, lanzar con una mano o de forma asimétrica, caer fuera del sector.',
      'Elimina: dos nulos, guantes o productos que cambien el agarre.',
      'Se mide en metros con dos decimales hasta la marca más cercana en el foso de arena.',
    ],
    tecnica: [
      'Lanzamientos técnicos con el peso del examen y algo más ligero.',
      'Core, press por encima de la cabeza y pull-over.',
      'Cuida no despegar los pies: se permite elevar los talones.',
    ],
  },
  {
    id: 'p1000', nombre: '1.000 metros', corto: '1.000 m', tipo: 'tiempo', formato: 'min',
    minima: { H: 230, M: 250 },
    mide: 'Resistencia',
    intentos: 'Un intento; segundo solo si la salida es nula.',
    reglas: [
      'Pista de atletismo; salida de pie a la voz de «listos - ya» o señal sonora; calle libre.',
      'Nulo: salir antes de la señal. Dos nulos eliminan.',
      'Elimina: obstaculizar o empujar, abandonar la pista, calzado con clavos.',
    ],
    tecnica: [
      'Series de 200–400 m a ritmo de examen o algo más rápido.',
      'Test de 1.000 m cada 2–3 semanas para ver la evolución.',
      'Reparte el esfuerzo: parciales parecidos en cada vuelta.',
    ],
  },
  {
    id: 'nado', nombre: '50 metros nado libre', corto: '50 m nado', tipo: 'tiempo', formato: 'seg',
    minima: { H: 55.0, M: 58.0 },
    mide: 'Capacidad natatoria',
    intentos: 'Un intento; segundo solo si el primero es nulo (al final de todas las series).',
    reglas: [
      'Piscina de 25 o 50 m; salida desde la plataforma o dentro del agua tocando la pared.',
      'En piscina de 25 m hay que tocar la pared en el viraje.',
      'Gorro obligatorio; gafas permitidas.',
      'Nulo: apoyarse en corcheras, bordes o fondo; más de la mitad en inmersión; cambiar de calle; salir antes; perder las gafas.',
      'Elimina: dos nulos, palas, aletas, neopreno o cualquier ayuda.',
    ],
    tecnica: [
      'Técnica de crol y respiración; series de 25 y 50 m.',
      'Practica el viraje tocando la pared y la salida que vayas a usar.',
      'Ajusta bien las gafas: perderlas es nulo.',
    ],
  },
];

export const pruebaPorId = id => PRUEBAS.find(p => p.id === id);

// Convierte el texto que escribe el usuario a número (NaN si no se entiende): «10,3», «10.3», «3:55», «3'55» o «3'55''». En las pruebas con
// minutos, «3,55» también son 3 minutos y 55 segundos (el teclado de números del móvil no trae «:»). «3,5» no vale: podrían ser 5 o 50.
export function parsearMarca(prueba, texto) {
  const s = String(texto ?? '').trim().replace(/[´`’‘′]/g, "'").replace(/''|["“”″]/g, '').replace(/,/g, '.').replace(/\s*[sm]$/i, '')
    .replace("'", prueba.formato === 'm' ? '.' : "'");      // «6'10» en el balón son 6,10 m
  const m = /^(\d+)\s*[:']\s*(\d{1,2}(?:\.\d+)?)$/.exec(s) || (prueba.formato === 'min' ? /^(\d{1,2})\.(\d{2})$/.exec(s) : null);
  if (m) return Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  const v = Number(s);
  return prueba.formato !== 'min' || v >= 20 ? v : Number.isInteger(v) ? v * 60 : NaN;
}
// Lo que se acepta al apuntar una marca, para descartar lo mal tecleado
export const limitesDe = p => ({ m: [1, 30], min: [120, 900], seg: [4, 300] }[p.formato]);
export const marcaValida = (p, v) => v >= limitesDe(p)[0] && v <= limitesDe(p)[1];

export function formatearMarca(prueba, v) {
  if (v == null || isNaN(v)) return '—';
  if (prueba.formato === 'min') {
    const d = Math.round(v * 10), s = (d % 600) / 10;      // en décimas: que 3'59,96 no salga como 3'60
    return `${Math.floor(d / 600)}'${s < 10 ? '0' : ''}${s.toFixed(s % 1 ? 1 : 0).replace('.', ',')}''`;
  }
  if (prueba.tipo === 'distancia') return v.toFixed(2).replace('.', ',') + ' m';
  const dec = Math.abs(v * 10 - Math.round(v * 10)) < 1e-6 ? 1 : 2;
  return v.toFixed(dec).replace('.', ',') + ' s';
}

// ¿Supera la mínima? y estado del semáforo: 'bad' (no llega), 'warn' (llega con poco margen), 'good'.
export function estadoMarca(prueba, v, minima, margenPct) {
  if (v == null || isNaN(v)) return 'none';
  const pasa = prueba.tipo === 'tiempo' ? v <= minima : v >= minima;
  if (!pasa) return 'bad';
  const margen = prueba.tipo === 'tiempo' ? (minima - v) / minima : (v - minima) / minima;
  return margen * 100 < margenPct ? 'warn' : 'good';
}

// Diferencia entre dos marcas escrita para leer: «0,15 s», «8 s», «1'05''», «0,20 m»
export function textoDiferencia(prueba, dif) {
  dif = Math.abs(dif);
  if (prueba.tipo === 'distancia') return dif.toFixed(2).replace('.', ',') + ' m';
  if (prueba.formato === 'min' && dif >= 60) return formatearMarca(prueba, dif);
  return dif.toLocaleString('es-ES', { maximumFractionDigits: prueba.formato === 'min' ? 1 : 2 }) + ' s';
}
// Lo que falta para la mínima (null si ya se pasa o no hay marca)
export function faltaPara(prueba, v, minima) {
  if (v == null || isNaN(v)) return null;
  const falta = prueba.tipo === 'tiempo' ? v - minima : minima - v;
  return falta > 0 ? falta : null;
}

export const mejorDe = (prueba, valores) =>
  valores.length ? (prueba.tipo === 'tiempo' ? Math.min(...valores) : Math.max(...valores)) : null;
