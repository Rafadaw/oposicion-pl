// Cálculo de las semanas del plan con los cambios del usuario:
//  - plan.asignaciones: [{ desde: semana, dias: { A: 1, B: 3, … } }]  día fijo de cada sesión (0 = domingo)
//  - plan.cambios: { [semana]: { [sesión]: { fecha?, saltada? } } }   cambios solo de esa semana
//  - plan.personal: { [sesión]: [{ desde: semana, items | null }] }  sesión personalizada desde una semana (items «base», sin progresión)
//  - plan.personalSemana: { [semana]: { [sesión]: items | null } }   sesión personalizada solo esa semana (null: la original)
import { deISO, sumarDias, hoyISO } from './util.js';
import { planPorId, semanaDePlan, cargaDe, esSemanaTest } from './ejercicios.js';

export const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const ORDEN_SEMANA = [1, 2, 3, 4, 5, 6, 0];

export function lunesDe(iso) { const d = deISO(iso); return sumarDias(iso, -((d.getDay() + 6) % 7)); }
export function semanaActual(plan, iso = hoyISO()) {
  const d = Math.round((deISO(iso) - deISO(plan.inicio)) / 86400000);
  return Math.max(1, Math.floor(d / 7) + 1);
}
export const lunesDeSemana = (plan, n) => sumarDias(lunesDe(plan.inicio), (n - 1) * 7);
// Semana del plan en la que cuenta un entreno (0 si es de otro plan o de antes de que empiece este). Cada entreno lleva la fecha de inicio
// que tenía el plan al hacerlo: si luego se vuelve a empezar, lo de la vez anterior se queda en sus días y no sale hecho otra vez.
// Los planes de 3 y de 4 días comparten las sesiones A, B y C: al pasar de uno a otro, lo hecho sigue contando.
export function semanaDeEntreno(plan, e) {
  if (!e.sesion || !planPorId(e.plan)) return 0;
  const desdeInicio = iso => Math.round((deISO(lunesDe(iso)) - deISO(lunesDe(plan.inicio))) / 604800000);      // en semanas
  if (e.inicioPlan) return Math.max(0, e.semana + desdeInicio(e.inicioPlan));
  // Los de la versión 20 y anteriores no la llevan. Si el plan se ha puesto después, cuentan en la semana en que se hicieron
  if (plan.conInicio) return Math.max(0, 1 + desdeInicio(e.fecha));
  // Si es el que ya había, en la que dicen; menos los que son de mucho antes, de cuando el plan empezó otra vez
  return e.fecha >= sumarDias(lunesDeSemana(plan, e.semana), -7) ? e.semana : 0;
}
const fechaDeDia = (lunes, dia) => sumarDias(lunes, (dia + 6) % 7);

// ---------- Día de cada sesión ----------
export function idsDeSesiones(plan) { return ['A', 'B', 'C', 'D'].slice(0, planPorId(plan.id).dias); }
export function diasDeSesiones(plan, n) {
  const ids = idsDeSesiones(plan);
  const ord = [...plan.dias].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  let asig = Object.fromEntries(ids.map((id, i) => [id, ord[i] ?? ord.at(-1)]));
  for (const a of [...(plan.asignaciones || [])].filter(a => a.desde <= n).sort((x, y) => x.desde - y.desde)) asig = { ...asig, ...a.dias };
  return Object.fromEntries(ids.map(id => [id, asig[id]]));      // al pasar de 4 días a 3 queda guardado el de la D
}

// ---------- Progresión de los números ----------
// El campo que sube y baja con la carga de la semana
export function campoVolumen(it) {
  if (it.series && it.reps) return 'reps';
  if (it.series && it.seg) return 'seg';
  if (it.reps) return 'reps';
  if (it.min) return 'min';
  if (it.seg) return 'seg';
  return null;
}
export const NOMBRE_CAMPO = { reps: 'repeticiones', seg: 'segundos', min: 'minutos' };
function escalar(it, c) {
  const r = { ...it };
  const k = campoVolumen(it);
  if (k && !it.fijo) r[k] = Math.max(1, Math.round(it[k] * c));
  return r;
}
// Convierte los números de una semana concreta en valores «base» para guardarlos
export function aBase(items, n) {
  const c = cargaDe(n);
  return items.map(it => {
    const r = { ...it };
    const k = campoVolumen(it);
    if (k && !it.fijo) r[k] = Math.round(it[k] / c * 100) / 100;
    return r;
  });
}

// Los ejercicios con los que está personalizada «desde una semana en adelante», si lo está en la semana n
export const personalDesde = (plan, n, id) => (plan.personal?.[id] || []).filter(x => x.desde <= n).sort((a, b) => b.desde - a.desde)[0]?.items;
function personalizacion(plan, n, id) {
  const semanal = plan.personalSemana?.[n]?.[id];
  if (semanal === null) return null;
  if (semanal) return { items: semanal.map(x => ({ ...x })), tipo: 'semana' };
  if (esSemanaTest(n)) return null;   // las semanas de test mantienen su sesión de test
  const items = personalDesde(plan, n, id);
  return items ? { items: items.map(it => escalar(it, cargaDe(n))), tipo: 'siempre' } : null;
}

// ---------- Semana completa ----------
export function sesionesDeSemana(plan, n) {
  const sem = semanaDePlan(planPorId(plan.id), n);
  const lunes = lunesDeSemana(plan, n);
  const asig = diasDeSesiones(plan, n);
  const cambios = plan.cambios?.[n] || {};
  const sesiones = sem.sesiones.map(s => {
    const fechaPlan = fechaDeDia(lunes, asig[s.id]);
    const c = cambios[s.id] || {};
    const per = personalizacion(plan, n, s.id);
    return {
      ...s, original: s.items, items: per ? per.items : s.items, personal: per?.tipo || null,
      fechaPlan, fecha: c.fecha || fechaPlan, movida: !!c.fecha && c.fecha !== fechaPlan, saltada: !!c.saltada,
    };
  }).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
  return { ...sem, lunes, sesiones };
}
export const diasDeLaSemana = lunes => ORDEN_SEMANA.map(d => fechaDeDia(lunes, d));

// ---------- Avisos (no bloquean) ----------
const intensa = (s, n) => s.id === 'A' || s.id === 'B' || (esSemanaTest(n) && s.id !== 'D');
// lista: [{ id, nombre, fecha }] (sin las saltadas)
export function avisosDe(lista, n) {
  const av = [];
  const porFecha = {};
  for (const s of lista) (porFecha[s.fecha] ||= []).push(s);
  for (const [f, ss] of Object.entries(porFecha)) if (ss.length > 1) av.push(`${ss.map(s => s.nombre).join(' y ')} caen el mismo día (${DIAS_LARGOS[deISO(f).getDay()]}).`);
  const ints = lista.filter(s => intensa(s, n)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (let i = 1; i < ints.length; i++) {
    if (sumarDias(ints[i - 1].fecha, 1) === ints[i].fecha) {
      av.push(esSemanaTest(n)
        ? `${ints[i - 1].nombre} y ${ints[i].nombre} quedan en días seguidos: para los tests conviene llegar descansado.`
        : `${ints[i - 1].nombre} y ${ints[i].nombre} son sesiones duras y quedan en días seguidos: mejor dejar un día entre ellas.`);
    }
  }
  return av;
}
export const avisosDeSemana = sem => avisosDe(sem.sesiones.filter(s => !s.saltada), sem.n);

// Al personalizar una sesión del plan original: marca como «fijo» lo que en el plan no cambia de semana a semana
export function marcarFijosOriginales(plan, n, id, items) {
  if (esSemanaTest(n)) return items;
  const otras = [-6, -4, -2, 2, 4, 6].map(d => n + d).filter(m => m >= 1 && !esSemanaTest(m) && cargaDe(m) !== cargaDe(n));
  const refs = otras.map(m => semanaDePlan(planPorId(plan.id), m).sesiones.find(x => x.id === id)?.items || []);
  if (!refs.length) return items;
  return items.map(it => {
    const k = campoVolumen(it);
    if (!k) return it;
    const pares = refs.map(r => r.find(x => x.ej === it.ej)).filter(Boolean);
    return pares.length && pares.every(p => p[k] === it[k]) ? { ...it, fijo: true } : it;
  });
}
