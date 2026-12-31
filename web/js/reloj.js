// Lectura de entrenos del reloj (GPX, TCX y FIT, también comprimidos .gz) y detección de marcas.
// Flujo previsto: Huawei Salud sincroniza con Strava → se descarga el archivo de la actividad → se importa aquí.
// Actividad normalizada: { deporte: 'carrera'|'natacion'|'otro', dudoso (el archivo no lo aclara), inicio: Date|null, puntos: [{t, d}], vueltas: [{t, d}], largos: [{t, d}], piscina }
//   t en segundos, d en metros.

import { coma } from './graficas.js';

const R = 6371000;
function haversine(a, b) {
  const rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// null si no lo dice o no se sabe («Other», «Atletismo en pista»…)
function deporteDe(txt) {
  const s = String(txt || '').toLowerCase();
  if (/run|carrera|correr|^9$/.test(s)) return 'carrera';      // en los GPX de Strava, 9 es correr y 1, la bici
  if (/swim|nata|pool|^5$/.test(s)) return 'natacion';
  return /bik|cycl|ride|bici|cicl|walk|hik|camin|andar|sender|^\d+$/.test(s) ? 'otro' : null;
}

// ---------- GPX ----------
export function leerGPX(texto) {
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('El GPX no es válido');
  const pts = [...doc.getElementsByTagName('trkpt')].map(p => ({
    lat: Number(p.getAttribute('lat')), lon: Number(p.getAttribute('lon')),
    time: new Date(p.getElementsByTagName('time')[0]?.textContent || NaN),
  })).filter(p => !isNaN(p.time));
  if (pts.length < 2) throw new Error('El GPX no tiene puntos con hora');
  const t0 = pts[0].time;
  let d = 0;
  const puntos = pts.map((p, i) => { if (i) d += haversine(pts[i - 1], p); return { t: (p.time - t0) / 1000, d }; });
  const deporte = deporteDe(doc.getElementsByTagName('type')[0]?.textContent);
  return { deporte: deporte || (d > 300 ? 'carrera' : 'otro'), dudoso: !deporte, inicio: t0, puntos, vueltas: [], largos: [], piscina: null, formato: 'GPX' };
}

// ---------- TCX ----------
export function leerTCX(texto) {
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('El TCX no es válido');
  const act = doc.getElementsByTagName('Activity')[0];
  if (!act) throw new Error('El TCX no tiene actividad');
  const num = (el, tag) => Number(el.getElementsByTagName(tag)[0]?.textContent);
  const laps = [...act.getElementsByTagName('Lap')];
  let t0 = null;
  const puntos = [];
  for (const tp of act.getElementsByTagName('Trackpoint')) {
    const t = new Date(tp.getElementsByTagName('Time')[0]?.textContent || NaN);
    const d = num(tp, 'DistanceMeters');
    if (isNaN(t) || isNaN(d)) continue;
    if (!t0) t0 = t;
    puntos.push({ t: (t - t0) / 1000, d });
  }
  const vueltas = laps.map(l => ({ t: num(l, 'TotalTimeSeconds'), d: num(l, 'DistanceMeters') })).filter(v => v.t > 0 && v.d > 0);
  const hora = new Date(laps[0]?.getAttribute('StartTime') || NaN), inicio = isNaN(hora) ? t0 : hora;
  const deporte = deporteDe(act.getAttribute('Sport'));
  return { deporte: deporte || 'otro', dudoso: !deporte, inicio, puntos, vueltas, largos: [], piscina: null, formato: 'TCX' };
}

// ---------- FIT (formato binario de Garmin/Huawei) ----------
const FIT_EPOCH = 631065600;   // 31/12/1989 en segundos Unix
export function leerFIT(buffer) {
  const v = new DataView(buffer);
  const cab = v.getUint8(0);
  if (String.fromCharCode(v.getUint8(8), v.getUint8(9), v.getUint8(10), v.getUint8(11)) !== '.FIT') throw new Error('No es un archivo FIT');
  const fin = Math.min(buffer.byteLength, cab + v.getUint32(4, true));
  const defs = {};
  const msgs = { session: [], lap: [], record: [], length: [], sport: [] };
  let pos = cab, ultimoTs = 0;

  const leerCampo = (p, tam, base, le) => {
    const signo = base === 0x01 || base === 0x83 || base === 0x85;
    if (tam === 1) { const x = v.getUint8(p); return x === 0xFF ? null : (signo ? v.getInt8(p) : x); }
    if (tam === 2) { const x = v.getUint16(p, le); return x === 0xFFFF ? null : (signo ? v.getInt16(p, le) : x); }
    if (tam === 4) {
      if (base === 0x88) return v.getFloat32(p, le);
      const x = v.getUint32(p, le); return x === 0xFFFFFFFF ? null : (signo ? v.getInt32(p, le) : x);
    }
    return null;
  };

  while (pos < fin) {
    const h = v.getUint8(pos++);
    if (h & 0x80) {                      // cabecera de marca de tiempo comprimida
      const local = (h >> 5) & 0x3, off = h & 0x1F;
      let ts = (ultimoTs & ~0x1F) + off;
      if (off < (ultimoTs & 0x1F)) ts += 0x20;
      ultimoTs = ts;
      pos = leerDatos(defs[local], pos, ts);
      continue;
    }
    const local = h & 0x0F;
    if (h & 0x40) {                      // mensaje de definición
      const le = v.getUint8(pos + 1) === 0;
      const global = v.getUint16(pos + 2, le);
      const n = v.getUint8(pos + 4);
      const campos = [];
      for (let i = 0; i < n; i++) campos.push({ num: v.getUint8(pos + 5 + i * 3), tam: v.getUint8(pos + 6 + i * 3), base: v.getUint8(pos + 7 + i * 3) });
      pos += 5 + n * 3;
      let dev = 0;
      if (h & 0x20) { const nd = v.getUint8(pos++); for (let i = 0; i < nd; i++) dev += v.getUint8(pos + 1 + i * 3); pos += nd * 3; }
      defs[local] = { global, le, campos, dev };
    } else {
      pos = leerDatos(defs[local], pos, null);
    }
  }

  function leerDatos(def, p, tsComprimido) {
    if (!def) throw new Error('FIT dañado');
    const o = {};
    for (const c of def.campos) { o[c.num] = leerCampo(p, c.tam, c.base, def.le); p += c.tam; }
    p += def.dev;
    if (o[253] != null) ultimoTs = o[253];
    const ts = o[253] ?? tsComprimido;
    switch (def.global) {
      case 18: msgs.session.push({ sport: o[5], piscina: o[44] != null ? o[44] / 100 : null, inicio: o[2] }); break;
      case 19: msgs.lap.push({ inicio: o[2], t: (o[8] ?? o[7]) / 1000, d: o[9] != null ? o[9] / 100 : null, sport: o[25] }); break;
      case 20: if (ts != null && o[5] != null) msgs.record.push({ ts, d: o[5] / 100 }); break;
      case 101: msgs.length.push({ inicio: o[2], t: (o[4] ?? o[3]) / 1000, activo: o[12] !== 0 }); break;
      case 12: msgs.sport.push({ sport: o[0] }); break;
    }
    return p;
  }

  const ses = msgs.session[0] || {};
  const sport = ses.sport ?? msgs.sport[0]?.sport ?? msgs.lap[0]?.sport;
  const deporte = sport === 1 ? 'carrera' : sport === 5 ? 'natacion' : 'otro';
  const t0 = msgs.record[0]?.ts ?? ses.inicio ?? msgs.lap[0]?.inicio;
  const piscina = ses.piscina || null;
  return {
    deporte, dudoso: !sport, formato: 'FIT', piscina,
    inicio: t0 != null ? new Date((t0 + FIT_EPOCH) * 1000) : null,
    puntos: msgs.record.map(r => ({ t: r.ts - t0, d: r.d })),
    vueltas: msgs.lap.filter(l => l.t > 0 && l.d > 0).map(l => ({ t: l.t, d: l.d })),
    largos: piscina ? msgs.length.filter(l => l.t > 0).map(l => ({ t: l.t, d: piscina, activo: l.activo })) : [],
  };
}

// ---------- Lectura según extensión ----------
export async function leerArchivo(archivo) {
  let nombre = archivo.name.toLowerCase();
  let datos = await archivo.arrayBuffer();
  if (nombre.endsWith('.gz')) {
    const flujo = new Blob([datos]).stream().pipeThrough(new DecompressionStream('gzip'));
    datos = await new Response(flujo).arrayBuffer();
    nombre = nombre.slice(0, -3);
  }
  const bytes = new Uint8Array(datos.slice(0, 12));
  const esFit = bytes.length >= 12 && String.fromCharCode(...bytes.slice(8, 12)) === '.FIT';
  if (esFit || nombre.endsWith('.fit')) return leerFIT(datos);
  const texto = new TextDecoder().decode(datos);
  if (nombre.endsWith('.tcx') || /<TrainingCenterDatabase/i.test(texto)) return leerTCX(texto);
  if (nombre.endsWith('.gpx') || /<gpx/i.test(texto)) return leerGPX(texto);
  throw new Error('Formato no reconocido: usa un archivo .fit, .tcx o .gpx');
}

// ---------- Detección ----------
// Tramo más rápido de `dist` metros dentro de una serie de puntos {t, d}, interpolando
export function tramoMasRapido(puntos, dist) {
  if (puntos.length < 2 || puntos.at(-1).d - puntos[0].d < dist) return null;
  let mejor = null, j = 0;
  for (let i = 0; i < puntos.length; i++) {
    const objetivo = puntos[i].d + dist;
    while (j < puntos.length && puntos[j].d < objetivo) j++;
    if (j >= puntos.length) break;
    const a = puntos[j - 1], b = puntos[j];
    const tFin = b.d === a.d ? b.t : a.t + (objetivo - a.d) / (b.d - a.d) * (b.t - a.t);
    const t = tFin - puntos[i].t;
    if (t > 0 && (!mejor || t < mejor.t)) mejor = { t, desde: puntos[i].d };
  }
  return mejor;
}

// Devuelve propuestas de marcas: [{ prueba, valor, como, fiable }]
export function detectar(act) {
  const prop = [];
  const activos = act.largos.filter(l => l.activo !== false);
  const dist = Math.max(act.puntos.at(-1)?.d || 0, act.vueltas.reduce((s, v) => s + v.d, 0), activos.reduce((s, l) => s + l.d, 0));
  if (act.deporte === 'carrera' || act.dudoso) {      // en bici o andando no hay marca de 1.000 m que valga
    const vuelta = act.vueltas.filter(v => Math.abs(v.d - 1000) <= 30).sort((a, b) => a.t / a.d - b.t / b.d)[0];
    if (vuelta) prop.push({ prueba: 'p1000', valor: Math.round(vuelta.t * 1000 / vuelta.d * 10) / 10, como: `Vuelta de ${Math.round(vuelta.d)} m marcada en el reloj (ajustada a 1.000 m)`, fiable: true });
    const tramo = tramoMasRapido(act.puntos, 1000);
    if (tramo && tramo.t >= 120 && tramo.t <= 600) prop.push({ prueba: 'p1000', valor: Math.round(tramo.t * 10) / 10, como: `Los 1.000 m más rápidos dentro de ${(dist / 1000).toFixed(2).replace('.', ',')} km (GPS: puede variar unos segundos)`, fiable: false });
  }
  if (act.deporte !== 'carrera') {
    const largos = act.largos;
    if (largos.length) {
      const n = Math.max(1, Math.round(50 / largos[0].d));      // en piscinas de 20 o 33 m no salen 50 justos: no se propone nada
      let mejor = null;
      if (Math.abs(n * largos[0].d - 50) < 1) for (let i = 0; i + n <= largos.length; i++) {
        const tramo = largos.slice(i, i + n);
        if (tramo.some(l => l.activo === false)) continue;   // un descanso corta la serie
        const t = tramo.reduce((s, l) => s + l.t, 0);
        if (!mejor || t < mejor) mejor = t;
      }
      if (mejor) prop.push({ prueba: 'nado', valor: Math.round(mejor * 10) / 10, como: n > 1 ? `Los ${n} largos seguidos más rápidos (piscina de ${coma(largos[0].d, 2)} m)` : `El largo más rápido (piscina de ${coma(largos[0].d, 2)} m)`, fiable: true });
    }
    const v50 = act.vueltas.filter(v => Math.abs(v.d - 50) < 1).sort((a, b) => a.t - b.t)[0];
    if (v50 && !largos.length) prop.push({ prueba: 'nado', valor: Math.round(v50.t * 10) / 10, como: 'Serie de 50 m marcada en el reloj', fiable: true });
  }
  return { distancia: dist, duracion: act.puntos.at(-1)?.t || act.vueltas.reduce((s, v) => s + v.t, 0) || act.largos.reduce((s, l) => s + l.t, 0), propuestas: prop };
}
