// Sincronización PC ↔ móvil sin servidor, con archivos en una carpeta de la nube que ya uses (Google Drive, OneDrive…).
// - PC con Chrome/Edge: eliges la carpeta una vez; la app lee todos los oposicion-pl*.json que haya, los fusiona
//   con lo suyo y escribe oposicion-pl-sincro.json. Lo hace al abrir, al cambiar algo y al cerrar.
// - Móvil (o navegadores sin acceso a carpetas): «Traer» abre el archivo de la carpeta y lo fusiona;
//   «Enviar» guarda un oposicion-pl-movil-….json que el PC recoge la próxima vez.
// La fusión une los registros, se queda con el último cambio de cada cosa y respeta lo borrado.
import { db, ALMACENES, AUTONUM, nuevoUid, nuevoId, separar, juntar, enTexto, fechasDe } from './db.js';
import { cargarAjustes, estado, hoyISO } from './util.js';

const ARCHIVO_PC = 'oposicion-pl-sincro.json';
const PATRON = /^oposicion-pl.*\.json$/i;
// Almacenes con clave natural (la misma cosa tiene la misma clave en todos los aparatos)
const CLAVE_NATURAL = { ajustes: 'clave', temas: 'n', casos: 'id', convocatorias: 'id' };

export const hayCarpetas = () => 'showDirectoryPicker' in window;

// ---------- Datos del aparato (no se sincronizan): carpeta elegida y última sincronización ----------
// v2: fotos de progreso (pesan mucho: se quedan en el aparato)
export function dbLocal() {
  return new Promise((ok, mal) => {
    const r = indexedDB.open('oposicion-pl-aparato', 2);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv');
      if (!r.result.objectStoreNames.contains('fotos')) r.result.createObjectStore('fotos', { keyPath: 'id', autoIncrement: true });
    };
    r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
  });
}
async function local(clave, valor) {
  const d = await dbLocal();
  return new Promise((ok, mal) => {
    const tx = d.transaction('kv', valor === undefined ? 'readonly' : 'readwrite');
    const s = tx.objectStore('kv');
    const r = valor === undefined ? s.get(clave) : valor === null ? s.delete(clave) : s.put(valor, clave);
    r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
  });
}
export const carpeta = () => local('carpeta');
export const ultimaSincro = () => local('ultima');

// ---------- Instantánea de todos los datos ----------
export async function instantanea() {
  const datos = { app: 'oposicion-pl', tipo: 'sincro', version: 1, fecha: new Date().toISOString(), aparato: navigator.userAgentData?.mobile || /Android|iPhone|iPad/.test(navigator.userAgent) ? 'móvil' : 'PC' };
  for (const n of ALMACENES) {
    const lista = await db.todos(n);
    // Registros antiguos (de antes de la sincronización): se les da identificador una vez
    const sinUid = lista.filter(o => !o._uid);
    if (sinUid.length) {
      sinUid.forEach(o => { o._uid = CLAVE_NATURAL[n] ? `${n}:${o[CLAVE_NATURAL[n]]}` : nuevoUid(); o._mod = o._mod || 0; });
      await db.guardarVarios(n, sinUid, { crudo: true });
    }
    datos[n] = n === 'ajustes' ? lista.map(o => o.clave === 'general' ? paraViajar(o) : o) : lista;
  }
  return datos;
}
// Los ajustes que viajan: sin los propios del aparato y sin los que no has tocado
export function paraViajar(reg) {
  const _fechas = fechasDe(reg), partes = separar(reg);
  for (const r in partes) if (!_fechas[r]) delete partes[r];
  return { ...juntar({ ...reg, valor: {} }, partes), _fechas };
}

// ---------- Fusión ----------
// Los ajustes y los temas juntan varias cosas: de cada una vale el último cambio. Devuelve el registro y cuántas cosas cambian por b
function fusionarRegistro(a, b) {
  const pa = separar(a), pb = separar(b), _fechas = fechasDe(a), fb = fechasDe(b);
  let deB = 0;
  for (const r in fb) {
    const ta = enTexto(pa, r), tb = enTexto(pb, r), mia = _fechas[r] || 0;
    // Con la misma fecha (datos de antes de la versión 15) se elige igual en los dos aparatos, para que acaben con lo mismo
    if (fb[r] < mia || (fb[r] === mia && tb <= ta)) continue;
    _fechas[r] = fb[r];
    if (ta === tb) continue;
    if (r in pb) pa[r] = pb[r]; else delete pa[r];
    deB++;
  }
  return [{ ...juntar(a, pa), _fechas, _mod: Math.max(a._mod || 0, b._mod || 0) }, deB];
}
// Las preguntas de la app que no has tocado no cuentan como cambio: en un aparato recién instalado son las más nuevas, y pisarían
// las que ya hayas revisado, corregido o borrado en el otro
const fechaDe = (n, o) => n === 'preguntas' && o.app && !o.revisada && !o.recuperada ? 0 : o._mod || 0;

// a: datos de este aparato; b: datos de otro. Devuelve los datos fusionados y cuántos registros cambian por b.
export function fusionar(a, b) {
  const borrados = { ...(valorDe(a, 'borrados') || {}) };
  for (const [k, t] of Object.entries(valorDe(b, 'borrados') || {})) borrados[k] = Math.max(borrados[k] || 0, t);
  const res = { app: 'oposicion-pl', tipo: 'sincro', version: 1, fecha: new Date().toISOString() };
  const remaps = {}, borrado = (n, o) => o._uid && borrados[o._uid] && fechaDe(n, o) <= borrados[o._uid];
  let deB = 0;
  for (const n of ALMACENES) {
    const la = (Array.isArray(a[n]) ? a[n] : []).filter(o => !(n === 'ajustes' && o.clave === 'borrados'));
    const lb = (Array.isArray(b[n]) ? b[n] : []).filter(o => !(n === 'ajustes' && o.clave === 'borrados'));
    const clave = CLAVE_NATURAL[n];
    const idDe = o => clave ? `${n}:${o[clave]}` : o._uid;
    const mapa = new Map(la.map(o => [idDe(o), o]));
    // En los almacenes autonuméricos, la misma cosa puede tener otra clave en el otro aparato:
    // se conserva la de aquí y, si una de b choca con otra cosa de aquí, se le da una nueva.
    const remap = remaps[n] = new Map();
    const usadas = new Set(la.map(o => o.id));
    for (const o of lb) {
      const k = idDe(o), ya = mapa.get(k);
      let nuevo = o;
      if (AUTONUM.includes(n)) {
        const id = ya ? ya.id : usadas.has(o.id) ? nuevoId() : o.id;
        if (id !== o.id) { remap.set(o.id, id); nuevo = { ...o, id }; }
        usadas.add(id);
      }
      if (!ya) { mapa.set(k, nuevo); if (!borrado(n, o)) deB++; continue; }
      if (n === 'temas' || k === 'ajustes:general') {
        const [junto, cambios] = fusionarRegistro(ya, o);
        mapa.set(k, junto); deB += cambios;
      } else if (fechaDe(n, o) > fechaDe(n, ya)) { mapa.set(k, nuevo); deB++; }
    }
    res[n] = [...mapa.values()].filter(o => !borrado(n, o));
    if (la.some(o => borrado(n, o))) deB++;
  }
  // Los entrenos de b apuntan a las marcas con las claves de b
  const rm = remaps.marcas;
  if (rm.size) {
    const deOtro = new Set((b.entrenos || []).map(o => o._uid));
    res.entrenos = res.entrenos.map(o => deOtro.has(o._uid) && (b.entrenos.find(x => x._uid === o._uid)?._mod || 0) >= (o._mod || 0) && o.marcas?.some(id => rm.has(id))
      ? { ...o, marcas: o.marcas.map(id => rm.get(id) ?? id) } : o);
  }
  res.ajustes.push({ clave: 'borrados', valor: borrados, _uid: 'borrados', _mod: Date.now() });
  return { datos: res, cambiosDeOtro: deB };
}
const valorDe = (d, clave) => (Array.isArray(d.ajustes) ? d.ajustes : []).find(o => o.clave === clave)?.valor;

// Escribe en este aparato los datos fusionados. Se fusionan otra vez con lo que haya ahora, por si has guardado algo mientras se
// leían los archivos (los de la nube pueden tardar)
async function aplicar(datos) {
  await db.rehacer(hay => fusionar(hay, datos).datos);
  await cargarAjustes();
}

const leerJSON = async archivo => {
  const d = JSON.parse(await archivo.text());
  if (d?.app !== 'oposicion-pl') throw new Error(`${archivo.name} no es un archivo de esta app`);
  return d;
};

// ---------- PC: carpeta ----------
export async function elegirCarpeta() {
  const h = await window.showDirectoryPicker({ id: 'oposicion-pl', mode: 'readwrite' });
  await local('carpeta', h);
  return sincronizarCarpeta({ pedirPermiso: true });
}
export async function olvidarCarpeta() { await local('carpeta', null); }
// Al borrar todo, este aparato vuelve a ser como uno nuevo
export async function olvidarTodo() { await olvidarCarpeta(); await local('ultima', null); }

export async function permisoCarpeta(pedir = false) {
  const h = await carpeta();
  if (!h) return 'sin-carpeta';
  const opc = { mode: 'readwrite' };
  let p = await h.queryPermission(opc);
  if (p === 'prompt' && pedir) p = await h.requestPermission(opc);
  return p;
}

let enMarcha = null;
export function sincronizarCarpeta({ pedirPermiso = false } = {}) {
  if (enMarcha) return enMarcha;
  enMarcha = (async () => {
    const h = await carpeta();
    if (!h) return { estado: 'sin-carpeta' };
    if (await permisoCarpeta(pedirPermiso) !== 'granted') return { estado: 'sin-permiso', carpeta: h.name };
    let datos = await instantanea();
    let traidos = 0, leidos = 0;
    for await (const [nombre, ent] of h.entries()) {
      if (ent.kind !== 'file' || !PATRON.test(nombre)) continue;
      try {
        const otro = await leerJSON(await ent.getFile());
        const r = fusionar(datos, otro);
        datos = r.datos; traidos += r.cambiosDeOtro; leidos++;
      } catch (e) { console.warn('Sincronización: no se pudo leer', nombre, e); }
    }
    if (traidos) await aplicar(datos);
    const salida = traidos ? await instantanea() : datos;
    const f = await h.getFileHandle(ARCHIVO_PC, { create: true });
    const w = await f.createWritable();
    await w.write(JSON.stringify(salida));
    await w.close();
    const info = { fecha: new Date().toISOString(), modo: 'carpeta', traidos, leidos };
    await local('ultima', info);
    return { estado: 'ok', carpeta: h.name, ...info };
  })().finally(() => { enMarcha = null; });
  return enMarcha;
}

// ---------- Móvil: traer y enviar ----------
export async function traerArchivo(archivo) {
  const otro = await leerJSON(archivo);
  const r = fusionar(await instantanea(), otro);
  if (r.cambiosDeOtro) await aplicar(r.datos);
  const info = { fecha: new Date().toISOString(), modo: 'traer', traidos: r.cambiosDeOtro, archivo: archivo.name, del: otro.fecha };
  await local('ultima', info);
  return info;
}

export async function enviarArchivo() {
  const nombre = `oposicion-pl-${/Android|iPhone|iPad/.test(navigator.userAgent) ? 'movil' : 'otro'}-${hoyISO()}.json`;
  const texto = JSON.stringify(await instantanea());
  const file = new File([texto], nombre, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Oposición PL: sincronización' }); return { nombre, compartido: true }; }
    catch (e) { if (e.name === 'AbortError') return null; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  await local('ultima', { ...(await ultimaSincro() || {}), enviado: new Date().toISOString() });
  return { nombre, compartido: false };
}

// ---------- Automática en el PC ----------
export function arrancarAutomatica(alTerminar) {
  if (!hayCarpetas()) return;
  const lanzar = async () => {
    if (!estado.ajustes?.configurado) return;      // aún está en la bienvenida
    try {
      const r = await sincronizarCarpeta();
      if (r.estado === 'ok') alTerminar?.(r);
    } catch (e) { console.warn('Sincronización automática', e); }
  };
  carpeta().catch(() => {});      // crea ya la base de datos del aparato: si se crea al irse de la página, la siguiente se queda esperándola
  lanzar();
  let pausa = null;
  window.addEventListener('datos-cambiados', () => { clearTimeout(pausa); pausa = setTimeout(lanzar, 20000); });
  document.addEventListener('visibilitychange', lanzar);
}

