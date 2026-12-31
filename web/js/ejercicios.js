// Biblioteca de ejercicios y planes semanales para las 4 pruebas físicas.
// Orientativo: no sustituye a un entrenador. Ante dolor o lesión, para y consulta.
import { estado } from './util.js';

export const TIPOS_EJ = {
  calentamiento: 'Calentamiento', tecnica: 'Técnica', series: 'Series', fuerza: 'Fuerza',
  core: 'Core', piscina: 'Piscina', test: 'Test', vuelta: 'Vuelta a la calma',
};

export const EJERCICIOS = [
  // ---- Generales ----
  { id: 'cal-carrera', nombre: 'Calentamiento en carrera', tipo: 'calentamiento', pruebas: ['p60', 'p1000', 'balon'],
    desc: '10 min de trote suave y movilidad.',
    como: ['8–10 min de trote muy suave.', 'Movilidad: tobillos, cadera, hombros (10 repeticiones de cada).', 'Skipping, talones al glúteo y zancadas: 2 × 20 m de cada.', '2 progresivos de 60 m acabando rápido.'] },
  { id: 'cal-agua', nombre: 'Calentamiento en el agua', tipo: 'calentamiento', pruebas: ['nado'],
    desc: '200–300 m suaves cambiando de estilo.',
    como: ['200 m crol suave respirando cada 3 brazadas.', '4 × 25 m de técnica (brazo extendido, «pillar» el agua).', '2 × 25 m progresivos.'] },
  { id: 'vuelta-calma', nombre: 'Vuelta a la calma y estiramientos', tipo: 'vuelta', pruebas: ['p60', 'p1000', 'balon', 'nado'],
    desc: '5–10 min de trote o nado suave y estiramientos.',
    como: ['5 min muy suave.', 'Estira gemelos, isquios, cuádriceps, glúteo, pecho y dorsal: 20–30 s cada uno, sin rebotes.'] },

  // ---- 60 m ----
  { id: 'salida-pie', nombre: 'Salidas de pie a la voz', tipo: 'tecnica', pruebas: ['p60'],
    desc: 'Reacción y primeros metros con la salida del examen.',
    como: ['Pie fuerte adelantado, peso delante, brazos contrarios a las piernas.', 'Alguien dice «listos – ya» con tiempos distintos (o usa una app de señal sonora).', 'Sal explosivo y corre 15–20 m.', 'Vuelve andando: recuperación completa.'],
    ojo: 'En el examen, dos salidas nulas eliminan: no te anticipes.' },
  { id: 'aceleraciones', nombre: 'Aceleraciones', tipo: 'series', pruebas: ['p60'],
    desc: '20–30 m a máxima velocidad.', como: ['Desde parado, acelera al máximo 20–30 m.', 'Mantén zancada amplia y brazos activos.', 'Recupera andando 1,5–2 min.'] },
  { id: 'series-60', nombre: 'Series de 60–80 m', tipo: 'series', pruebas: ['p60'],
    desc: 'La distancia del examen, rápida y con técnica.', como: ['Salida de pie.', 'Corre a tope sin perder la técnica.', 'Recuperación completa (3 min): la calidad importa más que el cansancio.'] },
  { id: 'multisaltos', nombre: 'Multisaltos', tipo: 'fuerza', pruebas: ['p60', 'balon'],
    desc: 'Saltos horizontales para la potencia de piernas.', como: ['Saltos a pies juntos encadenados (5 saltos).', 'Zancadas saltadas (alternando piernas) 20 m.', 'Aterriza suave, sobre la parte delantera del pie.'],
    ojo: 'Superficie blanda (césped o tartán). Evítalo si te molestan tobillos o rodillas.' },
  { id: 'sentadilla', nombre: 'Sentadilla', tipo: 'fuerza', pruebas: ['p60', 'balon', 'p1000'],
    desc: 'Fuerza básica de piernas.', como: ['Pies a la anchura de hombros, espalda neutra.', 'Baja hasta muslos paralelos al suelo y sube rápido.', 'Con peso corporal o con carga moderada.'] },

  // ---- Balón medicinal ----
  { id: 'lanz-tecnico', nombre: 'Lanzamientos técnicos', tipo: 'tecnica', pruebas: ['balon'],
    desc: 'Con el peso del examen (4 kg hombres, 3 kg mujeres).',
    como: ['Pies paralelos a la anchura de los hombros, puntas a la misma distancia de la línea.', 'Balón por detrás de la cabeza con las dos manos, arquea el cuerpo.', 'Lanza hacia delante y arriba (unos 40°) de forma simétrica.', 'Puedes elevar los talones, pero sin despegar ni adelantar los pies.'],
    ojo: 'Nulo si pisas la línea, adelantas un pie o lanzas con una mano.' },
  { id: 'lanz-ligero', nombre: 'Lanzamientos con balón ligero', tipo: 'series', pruebas: ['balon'],
    desc: '1 kg menos que el del examen, para velocidad de brazo.', como: ['Mismo gesto que en el examen.', 'Busca la máxima velocidad de salida.'] },
  { id: 'press-hombro', nombre: 'Press por encima de la cabeza', tipo: 'fuerza', pruebas: ['balon'],
    desc: 'Fuerza de hombros y tríceps.', como: ['De pie, mancuernas o barra a la altura de los hombros.', 'Empuja arriba sin arquear la zona lumbar.'] },
  { id: 'pullover', nombre: 'Pull-over', tipo: 'fuerza', pruebas: ['balon'],
    desc: 'El gesto del lanzamiento, tumbado.', como: ['Tumbado en un banco, mancuerna con las dos manos sobre el pecho.', 'Bájala por detrás de la cabeza con los brazos casi rectos y vuelve.'] },
  { id: 'plancha', nombre: 'Plancha', tipo: 'core', pruebas: ['balon', 'p60', 'p1000', 'nado'],
    desc: 'Estabilidad del tronco.', como: ['Antebrazos y puntas de los pies, cuerpo recto.', 'Aprieta abdomen y glúteos, respira con normalidad.'] },
  { id: 'abdominal-balon', nombre: 'Abdominales con balón', tipo: 'core', pruebas: ['balon'],
    desc: 'Encogimientos sujetando el balón por encima de la cabeza.', como: ['Tumbado, balón con los brazos extendidos.', 'Sube el tronco llevando el balón hacia delante, sin tirar del cuello.'] },

  // ---- 1.000 m ----
  { id: 'rodaje', nombre: 'Rodaje suave', tipo: 'series', pruebas: ['p1000'],
    desc: 'Carrera continua a ritmo cómodo: puedes hablar mientras corres.', como: ['Ritmo en el que podrías mantener una conversación.', 'Base aeróbica para aguantar el ritmo del 1.000.'] },
  { id: 'series-400', nombre: 'Series de 400 m', tipo: 'series', pruebas: ['p1000'],
    desc: 'A ritmo de examen o algo más rápido.', como: ['Corre 400 m al ritmo indicado.', 'Recupera trotando o andando el tiempo indicado.', 'Intenta que todas salgan parecidas.'] },
  { id: 'series-200', nombre: 'Series de 200 m', tipo: 'series', pruebas: ['p1000', 'p60'],
    desc: 'Más rápidas que el ritmo de examen.', como: ['Corre 200 m rápido y relajado.', 'Recupera 200 m andando o trotando.'] },
  { id: 'series-600', nombre: 'Series de 600 m', tipo: 'series', pruebas: ['p1000'],
    desc: 'Para acostumbrarte a sostener el ritmo.', como: ['Corre 600 m al ritmo indicado.', 'Recupera 2–3 min.'] },
  { id: 'fartlek', nombre: 'Fartlek', tipo: 'series', pruebas: ['p1000'],
    desc: 'Cambios de ritmo dentro de un rodaje.', como: ['1 min rápido + 1 min suave, repetido.', 'Sin parar entre cambios.'] },

  // ---- 50 m nado ----
  { id: 'tecnica-crol', nombre: 'Técnica de crol', tipo: 'tecnica', pruebas: ['nado'],
    desc: 'Ejercicios para nadar más eficiente.', como: ['25 m con tabla solo piernas.', '25 m un brazo (el otro extendido delante).', '25 m respirando cada 3 brazadas.'] },
  { id: 'series-25', nombre: 'Series de 25 m', tipo: 'piscina', pruebas: ['nado'],
    desc: 'Rápidas, cuidando la técnica.', como: ['25 m rápido.', 'Descansa en la pared el tiempo indicado.'] },
  { id: 'series-50', nombre: 'Series de 50 m', tipo: 'piscina', pruebas: ['nado'],
    desc: 'La distancia del examen.', como: ['Sal como en el examen (desde el borde o dentro del agua tocando la pared).', 'En piscina de 25 m, toca la pared en el viraje.', 'Descansa el tiempo indicado.'],
    ojo: 'En el examen es nulo apoyarse en corcheras o fondo, nadar más de la mitad buceando o perder las gafas.' },
  { id: 'virajes', nombre: 'Virajes y salidas', tipo: 'tecnica', pruebas: ['nado'],
    desc: 'Ganar tiempo en la pared.', como: ['Llega a la pared, toca, gira y empuja fuerte en posición hidrodinámica.', 'Practica la salida que vayas a usar en el examen.'] },
  { id: 'nado-continuo', nombre: 'Nado continuo', tipo: 'piscina', pruebas: ['nado'],
    desc: 'Resistencia en el agua a ritmo cómodo.', como: ['Nada sin parar al ritmo indicado.', 'Respiración relajada.'] },

  // ---- Tests ----
  { id: 'test-60', nombre: 'Test de 60 m', tipo: 'test', pruebas: ['p60'], prueba: 'p60', desc: 'Como el examen: salida de pie, sin clavos. Dos intentos.', como: ['Calienta bien.', 'Dos intentos con recuperación completa; apunta el mejor.'] },
  { id: 'test-balon', nombre: 'Test de balón medicinal', tipo: 'test', pruebas: ['balon'], prueba: 'balon', desc: 'Con el peso del examen. Apunta el mejor de 3.', como: ['3 lanzamientos válidos; apunta el mejor.'] },
  { id: 'test-1000', nombre: 'Test de 1.000 m', tipo: 'test', pruebas: ['p1000'], prueba: 'p1000', desc: 'A tope, con parciales parecidos.', como: ['Calienta bien.', 'Corre los 1.000 m a tope y apunta el tiempo.'] },
  { id: 'test-nado', nombre: 'Test de 50 m nado', tipo: 'test', pruebas: ['nado'], prueba: 'nado', desc: 'Como el examen, con gorro.', como: ['Calienta en el agua.', 'Nada 50 m a tope y apunta el tiempo.'] },
];

// Ejercicios creados por el usuario (se guardan en los ajustes). Los que se borran llevan «borrado»: salen de la biblioteca, pero las
// sesiones que ya los tenían siguen sabiendo cómo se llaman
const propios = () => estado.ajustes?.ejerciciosPropios || [];
export const ejerciciosPropios = () => propios().filter(e => !e.borrado);
export const todosEjercicios = () => [...EJERCICIOS, ...ejerciciosPropios()];
export const ejercicioPorId = id => EJERCICIOS.find(e => e.id === id) || propios().find(e => e.id === id)
  || { id, nombre: 'Ejercicio borrado', tipo: 'series', pruebas: [], desc: 'Este ejercicio ya no está en la biblioteca.', como: [], borrado: true };

// Valores de partida al añadir un ejercicio a una sesión
export function valoresIniciales(e) {
  const m = e.medida;
  if (m === 'dist') return { reps: 4, dist: 100, descanso: 90 };
  if (m === 'tiempo') return { series: 3, seg: 30, descanso: 30 };
  if (m === 'min') return { min: 20 };
  if (m === 'reps') return { series: 3, reps: 10, descanso: 60 };
  switch (e.tipo) {
    case 'tecnica': return { reps: 4, descanso: 60 };
    case 'series': return e.id === 'rodaje' ? { min: 20 } : { reps: 4, dist: e.pruebas.includes('p60') && !e.pruebas.includes('p1000') ? 60 : 200, descanso: 90 };
    case 'piscina': return { reps: 4, dist: 25, descanso: 30 };
    case 'fuerza': return { series: 3, reps: 10, descanso: 60 };
    case 'core': return { series: 3, seg: 30, descanso: 30 };
    default: return {};
  }
}

// Elemento de sesión: { ej, series?, reps?, dist? (m), min?, seg?, descanso? (s), ritmo?: { prueba, dist, factor } , nota? }
const E = (ej, extra = {}) => ({ ej, ...extra });

// Progresión de 8 semanas; la 4 es de descarga y la 8 de test. Luego se repite.
export const cargaDe = n => [1, 1.15, 1.3, 0.8, 1.2, 1.35, 1.5, 0.7][(n - 1) % 8];
export const esSemanaTest = n => n % 8 === 0;
function semana(n, dias) {
  const carga = cargaDe(n);
  const s = x => Math.max(1, Math.round(x * carga));
  const semanaTest = n % 8 === 0;
  const descarga = n % 8 === 4;
  const sesiones = [];

  // A: velocidad + balón
  sesiones.push({ id: 'A', nombre: semanaTest ? 'Test: 60 m y balón' : 'Velocidad y balón', items: semanaTest ? [
    E('cal-carrera'), E('salida-pie', { reps: 3, descanso: 90 }), E('test-60'), E('lanz-tecnico', { reps: 4, descanso: 60 }), E('test-balon'), E('vuelta-calma'),
  ] : [
    E('cal-carrera'), E('salida-pie', { reps: s(5), descanso: 90 }), E('aceleraciones', { reps: s(4), dist: 30, descanso: 120 }),
    E('series-60', { reps: descarga ? 2 : s(3), dist: 60, descanso: 180 }),
    E('lanz-tecnico', { reps: s(8), descanso: 60 }), E('lanz-ligero', { reps: s(6), descanso: 45 }),
    E('multisaltos', { series: s(3), reps: 5, descanso: 90 }), E('vuelta-calma'),
  ] });

  // B: resistencia (1.000 m) + core
  sesiones.push({ id: 'B', nombre: semanaTest ? 'Test: 1.000 m' : 'Resistencia 1.000 m', items: semanaTest ? [
    E('cal-carrera'), E('series-200', { reps: 2, dist: 200, descanso: 120, ritmo: { prueba: 'p1000', dist: 200, factor: 1.0 } }), E('test-1000'), E('vuelta-calma'),
  ] : n % 2 ? [
    E('cal-carrera'), E('series-400', { reps: s(5), dist: 400, descanso: 90, ritmo: { prueba: 'p1000', dist: 400, factor: 0.98 } }),
    E('plancha', { series: 3, seg: s(30), descanso: 30 }), E('vuelta-calma'),
  ] : [
    E('cal-carrera'), E('series-600', { reps: s(3), dist: 600, descanso: 150, ritmo: { prueba: 'p1000', dist: 600, factor: 1.0 } }),
    E('series-200', { reps: s(4), dist: 200, descanso: 90, ritmo: { prueba: 'p1000', dist: 200, factor: 0.94 } }),
    E('plancha', { series: 3, seg: s(30), descanso: 30 }), E('vuelta-calma'),
  ] });

  // C: piscina + fuerza
  sesiones.push({ id: 'C', nombre: semanaTest ? 'Test: 50 m nado' : 'Piscina y fuerza', items: semanaTest ? [
    E('cal-agua'), E('series-25', { reps: 2, dist: 25, descanso: 60 }), E('test-nado'), E('vuelta-calma'),
  ] : [
    E('cal-agua'), E('tecnica-crol', { reps: s(4), dist: 25, descanso: 20 }), E('virajes', { reps: 4, descanso: 30 }),
    E('series-25', { reps: s(6), dist: 25, descanso: 40 }), E('series-50', { reps: descarga ? 2 : s(3), dist: 50, descanso: 90, ritmo: { prueba: 'nado', dist: 50, factor: 0.97 } }),
    E('sentadilla', { series: 3, reps: s(10), descanso: 60 }), E('press-hombro', { series: 3, reps: s(8), descanso: 60 }),
    E('pullover', { series: 3, reps: s(10), descanso: 60 }), E('vuelta-calma'),
  ] });

  // D (solo plan de 4 días): rodaje + core + técnica
  if (dias >= 4) sesiones.push({ id: 'D', nombre: semanaTest ? 'Descanso activo' : 'Rodaje y core', items: semanaTest ? [
    E('rodaje', { min: 20 }), E('vuelta-calma'),
  ] : [
    E('rodaje', { min: s(25) }), E('fartlek', { reps: s(6), seg: 60, descanso: 60 }),
    E('plancha', { series: 3, seg: s(40), descanso: 30 }), E('abdominal-balon', { series: 3, reps: s(15), descanso: 30 }), E('vuelta-calma'),
  ] });

  return { n, nota: semanaTest ? 'Semana de test: registra tus marcas.' : descarga ? 'Semana de descarga: menos volumen para asimilar.' : '', sesiones };
}

export const PLANES = [
  { id: 'base3', nombre: '3 días por semana', dias: 3, diasDefecto: [1, 3, 5], desc: 'Velocidad y balón, resistencia, piscina y fuerza. Ciclos de 8 semanas: la 4.ª de descarga y la 8.ª de test.' },
  { id: 'base4', nombre: '4 días por semana', dias: 4, diasDefecto: [1, 2, 4, 6], desc: 'Igual que el de 3 días más un rodaje con core. Para quien ya entrena con regularidad.' },
];
export const planPorId = id => PLANES.find(p => p.id === id);
export const semanaDePlan = (plan, n) => semana(n, plan.dias);
