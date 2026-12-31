// Avisos en el calendario del móvil: archivo .ics con las sesiones del plan, los bloques de estudio y la fecha del examen.
// Se añade al calendario (Google, Apple, Outlook) y es el calendario quien avisa, también con la app cerrada.
import { db } from './db.js';
import { estado, hoyISO, sumarDias } from './util.js';
import { TEMAS } from './temario.js';
import { semanaActual, semanaDeEntreno, sesionesDeSemana } from './planificacion.js';

const TIPO_BLOQUE = { estudio: 'Estudio', repaso: 'Repaso', fisico: 'Entreno' };
const limpio = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const fecha = iso => iso.replace(/-/g, '');
const hora = h => h.replace(':', '') + '00';
// Las líneas de más de 75 octetos se parten (RFC 5545)
function plegar(linea) {
  const bytes = new TextEncoder().encode(linea);
  if (bytes.length <= 75) return linea;
  const partes = []; let actual = '', tam = 0;
  for (const c of linea) {
    const t = new TextEncoder().encode(c).length;
    if (tam + t > (partes.length ? 74 : 75)) { partes.push(actual); actual = ''; tam = 0; }
    actual += c; tam += t;
  }
  partes.push(actual);
  return partes.join('\r\n ');
}
const enMin = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const enHora = t => `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
const sumarMin = (h, m) => enHora(enMin(h) + m);

// opc: { hasta: 'AAAA-MM-DD', plan: bool, horaPlan: 'HH:MM', estudio: bool, horaEstudio: 'HH:MM', examen: bool, aviso: minutos }
export async function eventos(opc) {
  const hoy = hoyISO(), ev = [];
  const a = estado.ajustes;
  // Lo del mismo día va seguido: cada cosa empieza donde acaba la anterior (los entrenos, a su hora)
  const ocupado = new Map();
  const hueco = (dia, desde, min, clase) => { const k = clase + dia, ini = Math.max(enMin(desde), Math.min(ocupado.get(k) ?? 0, 23 * 60)); ocupado.set(k, ini + min); return enHora(ini); };
  if (opc.plan && a.plan) {
    const hechas = new Set((await db.todos('entrenos')).map(e => `${semanaDeEntreno(a.plan, e)} ${e.sesion}`));
    for (let n = Math.max(1, semanaActual(a.plan)); ; n++) {
      const sem = sesionesDeSemana(a.plan, n);
      if (sem.lunes > opc.hasta) break;
      for (const s of sem.sesiones) {
        if (s.saltada || s.fecha < hoy || s.fecha > opc.hasta || hechas.has(`${n} ${s.id}`)) continue;
        ev.push({ uid: `plan-${a.plan.id}-${a.plan.inicio}-${n}-${s.id}`, dia: s.fecha, inicio: hueco(s.fecha, opc.horaPlan, 75, 'fisico'), min: 75,
          titulo: `Entreno: ${s.nombre}`, desc: `Semana ${n} del plan. Ábrelo en la app: Físico → Plan de entrenamiento.`, aviso: opc.aviso });
      }
      if (n > 200) break;
    }
  }
  if (opc.estudio) {
    for (const b of await db.todos('bloques')) {
      if (b.hecho || b.fecha < hoy || b.fecha > opc.hasta) continue;
      const t = b.tema ? TEMAS.find(x => x.n === b.tema) : null, min = b.minutos || 60, fisico = b.tipo === 'fisico';
      ev.push({ uid: `bloque-${b._uid || b.id}`, dia: b.fecha, inicio: hueco(b.fecha, fisico ? opc.horaPlan : opc.horaEstudio, min, fisico ? 'fisico' : 'estudio'), min,
        titulo: `${TIPO_BLOQUE[b.tipo] || 'Estudio'}${t ? `: tema ${t.n} ${t.corto}` : ''}`, desc: b.nota || '', aviso: opc.aviso });
    }
  }
  if (opc.examen && a.fechaExamen && a.fechaExamen >= hoy) {
    ev.push({ uid: 'examen', dia: a.fechaExamen, todoElDia: true, titulo: 'Examen Policía Local: primer ejercicio',
      desc: 'Fecha que tienes en la app (cámbiala cuando se publique la oficial).', aviso: 15 * 60 });      // la víspera a las 9 de la mañana
  }
  return ev.sort((x, y) => x.dia.localeCompare(y.dia) || (x.inicio || '').localeCompare(y.inicio || ''));
}

export function aICS(lista) {
  const sello = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Oposicion PL//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Oposición PL',
    'BEGIN:VTIMEZONE', 'TZID:Europe/Madrid',
    'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
    'END:VTIMEZONE'];
  for (const e of lista) {
    l.push('BEGIN:VEVENT', `UID:${e.uid}@oposicion-pl`, `DTSTAMP:${sello}`);
    if (e.todoElDia) l.push(`DTSTART;VALUE=DATE:${fecha(e.dia)}`, `DTEND;VALUE=DATE:${fecha(sumarDias(e.dia, 1))}`);
    else {
      const fin = sumarMin(e.inicio, e.min), diaFin = fin < e.inicio ? sumarDias(e.dia, 1) : e.dia;
      l.push(`DTSTART;TZID=Europe/Madrid:${fecha(e.dia)}T${hora(e.inicio)}`, `DTEND;TZID=Europe/Madrid:${fecha(diaFin)}T${hora(fin)}`);
    }
    l.push(`SUMMARY:${limpio(e.titulo)}`);
    if (e.desc) l.push(`DESCRIPTION:${limpio(e.desc)}`);
    if (e.aviso != null) l.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${limpio(e.titulo)}`, `TRIGGER:${e.aviso < 0 ? '' : '-'}PT${Math.abs(e.aviso)}M`, 'END:VALARM');
    l.push('END:VEVENT');
  }
  l.push('END:VCALENDAR');
  return l.map(plegar).join('\r\n') + '\r\n';
}
