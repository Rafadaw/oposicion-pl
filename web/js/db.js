// Almacenamiento local en el navegador (IndexedDB). Nada sale del dispositivo.
const NOMBRE = 'oposicion-pl';
const VERSION = 5;
export const ALMACENES = ['ajustes', 'marcas', 'temas', 'bloques', 'preguntas', 'intentos', 'entrenos', 'casos', 'practicas', 'medidas', 'comidas', 'alimentos', 'convocatorias'];

let dbPromesa = null;

function abrir() {
  if (dbPromesa) return dbPromesa;
  dbPromesa = new Promise((ok, mal) => {
    const req = indexedDB.open(NOMBRE, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('ajustes')) db.createObjectStore('ajustes', { keyPath: 'clave' });
      if (!db.objectStoreNames.contains('marcas')) {
        const s = db.createObjectStore('marcas', { keyPath: 'id', autoIncrement: true });
        s.createIndex('prueba', 'prueba');
      }
      if (!db.objectStoreNames.contains('temas')) db.createObjectStore('temas', { keyPath: 'n' });
      if (!db.objectStoreNames.contains('bloques')) {
        const s = db.createObjectStore('bloques', { keyPath: 'id', autoIncrement: true });
        s.createIndex('fecha', 'fecha');
      }
      if (!db.objectStoreNames.contains('preguntas')) db.createObjectStore('preguntas', { keyPath: 'id', autoIncrement: true });
      if (!db.objectStoreNames.contains('intentos')) db.createObjectStore('intentos', { keyPath: 'id', autoIncrement: true });
      // v2: sesiones de entrenamiento hechas (plan, sesión, ejercicios completados)
      if (!db.objectStoreNames.contains('entrenos')) db.createObjectStore('entrenos', { keyPath: 'id', autoIncrement: true });
      // v3: supuestos prácticos y ejercicios de valenciano importados, e intentos de ambos
      if (!db.objectStoreNames.contains('casos')) db.createObjectStore('casos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('practicas')) db.createObjectStore('practicas', { keyPath: 'id', autoIncrement: true });
      // v4: salud y dieta: pesos y medidas, lo que se come cada día y alimentos propios
      for (const n of ['medidas', 'comidas', 'alimentos'])
        if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: 'id', autoIncrement: true });
      // v5: convocatorias propias o corregidas por el usuario (misma clave que las de la app para sustituirlas)
      if (!db.objectStoreNames.contains('convocatorias')) db.createObjectStore('convocatorias', { keyPath: 'id' });
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => mal(req.error);
  });
  return dbPromesa;
}

function peticion(req) {
  return new Promise((ok, mal) => { req.onsuccess = () => ok(req.result); req.onerror = () => mal(req.error); });
}

async function almacen(nombre, modo = 'readonly') {
  const db = await abrir();
  return db.transaction(nombre, modo).objectStore(nombre);
}

// Para sincronizar entre aparatos sin servidor, cada registro lleva:
//  _uid: identificador único (el mismo en el PC y en el móvil), _mod: cuándo se cambió por última vez.
// Las claves autonuméricas nuevas se generan grandes y al azar para no chocar entre aparatos.
export const AUTONUM = ['marcas', 'bloques', 'preguntas', 'intentos', 'entrenos', 'practicas', 'medidas', 'comidas', 'alimentos'];
export const nuevoUid = () => (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
// Cada una es mayor que la anterior: aunque se guarden muchas cosas en el mismo instante, ninguna repite la de otra (la borraría)
let ultimoId = 0;
export const nuevoId = () => (ultimoId = Math.max(ultimoId + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000)));
// En los almacenes con clave natural, el _uid sale de la clave: es el mismo en todos los aparatos
// (así, lo que se borra en uno se borra también en el otro al sincronizar)
const NATURAL = { ajustes: 'clave', temas: 'n', casos: 'id', convocatorias: 'id' };
function sellar(nombre, obj) {
  if (AUTONUM.includes(nombre) && obj.id == null) obj.id = nuevoId();
  if (!obj._uid) obj._uid = NATURAL[nombre] ? `${nombre}:${obj[NATURAL[nombre]]}` : nuevoUid();
  obj._mod = Date.now();
  aviso();
  return obj;
}
// Avisa (sin bloquear) de que hay cambios: a la sincronización automática («datos-cambiados») y a las demás ventanas de la app que haya
// abiertas, que lo reciben como «datos-de-otra-ventana»
const canal = globalThis.window?.BroadcastChannel ? new BroadcastChannel('oposicion-pl') : null;      // robot/pruebas-sincro.mjs lo usa sin navegador
if (canal) canal.onmessage = () => window.dispatchEvent(new Event('datos-de-otra-ventana'));
let temporizador = null;
const aviso = () => { clearTimeout(temporizador); temporizador = setTimeout(() => { window.dispatchEvent(new Event('datos-cambiados')); canal?.postMessage(1); }, 1500); };

export const db = {
  async todos(nombre) { return peticion((await almacen(nombre)).getAll()); },
  async uno(nombre, clave) { return peticion((await almacen(nombre)).get(clave)); },
  async guardar(nombre, obj) { return peticion((await almacen(nombre, 'readwrite')).put(sellar(nombre, obj))); },
  async borrar(nombre, clave) {
    const previo = await db.uno(nombre, clave);
    if (previo) await anotarBorrado(nombre, previo._uid || `${nombre}:${clave}`);
    aviso();
    return peticion((await almacen(nombre, 'readwrite')).delete(clave));
  },
  async vaciar(nombre) { aviso(); return peticion((await almacen(nombre, 'readwrite')).clear()); },
  // crudo: guarda tal cual (restaurar copia, sincronizar), sin tocar _uid ni _mod
  async guardarVarios(nombre, lista, { crudo = false } = {}) {
    if (!crudo) lista.forEach(o => sellar(nombre, o));
    const d = await abrir();
    return new Promise((ok, mal) => {
      const tx = d.transaction(nombre, 'readwrite');
      const s = tx.objectStore(nombre);
      lista.forEach(o => s.put(o));
      tx.oncomplete = () => ok(lista.length);
      tx.onerror = () => mal(tx.error);
    });
  },
  // Lee todo, calcula y escribe en una sola operación: lo que se guarde mientras tanto espera su turno, y si algo falla no cambia nada
  async rehacer(calcular) {
    const d = await abrir();
    return new Promise((ok, mal) => {
      const tx = d.transaction(ALMACENES, 'readwrite'), hay = {};
      tx.oncomplete = () => { canal?.postMessage(1); ok(); };
      tx.onerror = tx.onabort = () => mal(tx.error);
      let faltan = ALMACENES.length;
      for (const n of ALMACENES) tx.objectStore(n).getAll().onsuccess = e => {
        hay[n] = e.target.result;
        if (--faltan) return;
        try {
          const nuevo = calcular(hay);
          for (const m of ALMACENES) { const s = tx.objectStore(m); s.clear(); nuevo[m].forEach(o => s.put(o)); }
        } catch (error) { mal(error); tx.abort(); }
      };
    });
  },
};

// Registro de borrados (para que la sincronización no los resucite). Se guardan 180 días.
export async function leerBorrados() { return (await db.uno('ajustes', 'borrados'))?.valor || {}; }
async function anotarBorrado(nombre, uid) {
  const b = await leerBorrados();
  b[uid] = Date.now();
  const limite = Date.now() - 180 * 864e5;
  for (const k of Object.keys(b)) if (b[k] < limite) delete b[k];
  await peticion((await almacen('ajustes', 'readwrite')).put({ clave: 'borrados', valor: b, _uid: 'borrados', _mod: Date.now() }));
}

// Ajustes con valores por defecto
export const AJUSTES_DEFECTO = {
  configurado: false,
  sexo: 'H',               // H o M: decide la marca mínima de cada prueba
  fechaExamen: '',          // AAAA-MM-DD (estimada hasta que salga la lista definitiva)
  horasSemana: 10,
  margenSemaforo: 5,        // % de margen por debajo del cual el semáforo se pone ámbar
  objetivos: {},            // por prueba
  minimas: null,            // si el usuario corrige las marcas mínimas: { p60: {H, M}, ... }
  tamano: 100,              // 90, 100, 115, 130
  fondo: '',                // auto, crema, noche (noche pastel), oscuro, clasico (azul noche) ('' = según el antiguo «modo»)
  color: '',                // color de acento: lavanda, menta, melocoton, cielo, rosa ('' = según la antigua combinación)
  letra: 'redonda',         // redonda (Nunito, va dentro de la app) o clasica (la del sistema)
  contraste: null,          // alto contraste (null = según el antiguo «modo»)
  nombre: '',               // para el saludo de Inicio (opcional)
  modo: 'auto',             // (versión 10 y anteriores) auto, claro, oscuro, contraste
  acento: 'azul',           // (versión 9 y anteriores)
  tema: '',                 // (versión 10) noche, menta, violeta, atardecer, bosque, sobrio
  reducirAnimaciones: false,
  ultimaCopia: '',
  plan: null,               // { id, inicio: 'AAAA-MM-DD', dias: [1,3,5] } plan físico activo
  asistente: null,          // última configuración del asistente de estudio
  salud: null,              // { altura, nacimiento, actividad, pesoObjetivo, objetivoDesde, ritmo, atletico, kcalManual }
  seguidas: [],             // ids de convocatorias marcadas con «Me interesa»
};
export const SALUD_DEFECTO = { ritmo: 0.5, actividad: 'media', atletico: false };

export async function leerAjustes() {
  const fila = await db.uno('ajustes', 'general');
  return { ...AJUSTES_DEFECTO, ...(fila ? fila.valor : {}) };
}

// ---------- Registros que juntan varias cosas: los ajustes y cada tema (estado, apuntes y enlaces) ----------
// Cada cosa se cambia por su lado, así que «_fechas» apunta cuándo cambió cada una. Al sincronizar vale el último cambio de
// cada cosa, y lo que no has tocado en un aparato (no tiene fecha) no pisa lo que haya en el otro.

// Propios de cada aparato: ni viajan ni llevan fecha
const LOCALES = ['tamano', 'modo', 'acento', 'tema', 'fondo', 'color', 'letra', 'contraste', 'reducirAnimaciones', 'ultimaCopia'];
// Ajustes que llevan dentro varias cosas: datos sueltos, o una lista de ids o de fichas con id. El plan físico va entero.
const CON_DATOS = ['salud', 'objetivos'], LISTAS = ['seguidas', 'corregidos', 'ejerciciosPropios'];
const SIN_TOCAR = { ...AJUSTES_DEFECTO, ...Object.fromEntries(Object.entries(SALUD_DEFECTO).map(([k, v]) => ['salud/' + k, v])), estado: 'sin', apuntes: '', enlaces: [] };

// El registro, cosa a cosa: { fechaExamen: '2027-05-15', 'salud/altura': 180, 'seguidas/opo-valencia-2026': … }
export function separar(reg) {
  if (reg.clave !== 'general') return Object.fromEntries(['estado', 'apuntes', 'enlaces'].filter(k => k in reg).map(k => [k, reg[k]]));
  const partes = {};
  for (const [k, v] of Object.entries(reg.valor)) {
    if (LOCALES.includes(k)) continue;
    if (CON_DATOS.includes(k)) for (const c in v) partes[`${k}/${c}`] = v[c];
    else if (LISTAS.includes(k)) for (const x of v || []) partes[`${k}/${x.id ?? x}`] = x;
    else partes[k] = v;
  }
  return partes;
}
// Lo contrario: el mismo registro con esas cosas (y con los ajustes propios del aparato que ya tuviera)
export function juntar(reg, partes) {
  if (reg.clave !== 'general') return { ...reg, ...partes };
  const valor = Object.fromEntries(Object.entries(reg.valor).filter(([k]) => LOCALES.includes(k)));
  for (const [ruta, x] of Object.entries(partes)) {
    const i = ruta.indexOf('/'), k = ruta.slice(0, i);
    if (i < 0) valor[ruta] = x;
    else if (LISTAS.includes(k)) (valor[k] ||= []).push(x);
    else (valor[k] ||= {})[ruta.slice(i + 1)] = x;
  }
  return { ...reg, valor };
}
// Para comparar: vacío, sin poner y «como venía» son lo mismo
export const enTexto = (partes, ruta) => { const x = partes[ruta] ?? SIN_TOCAR[ruta]; return x == null || x === '' ? '' : JSON.stringify(x); };
// Cuándo cambió cada cosa. Lo guardado antes de la versión 15 no lo dice: lo que tiene algo puesto toma la fecha del registro
export function fechasDe(reg) {
  const fechas = { ...reg._fechas }, partes = separar(reg);
  for (const r in partes) if (!fechas[r] && enTexto(partes, r) !== enTexto({}, r)) fechas[r] = reg._mod || 1;
  return fechas;
}
// El registro ya cambiado, con la fecha de lo que ha quedado distinto (siempre posterior a la que tenía, aunque algún reloj vaya mal)
export function fechado(antes, ahora, cuando = Date.now()) {
  const _fechas = fechasDe(antes), a = separar(antes), b = separar(ahora);
  for (const r in { ...a, ...b }) if (enTexto(a, r) !== enTexto(b, r)) _fechas[r] = Math.max(cuando, (_fechas[r] || 0) + 1);
  return { ...ahora, _fechas };
}
// Se cambia sobre lo que haya guardado en ese momento, para no pisar lo que haya puesto otra ventana de la app
async function cambiarRegistro(nombre, vacio, cambiar) {
  const s = await almacen(nombre, 'readwrite');
  const antes = await peticion(s.get(vacio[NATURAL[nombre]])) || vacio;
  return peticion(s.put(sellar(nombre, fechado(antes, cambiar(antes)))));
}
// cambios: los ajustes que cambian o, si salen de lo que ya hay (listas, fichas), una función que los calcula con lo guardado
export const guardarAjustes = cambios => cambiarRegistro('ajustes', { clave: 'general', valor: {} },
  r => ({ ...r, valor: { ...r.valor, ...(typeof cambios === 'function' ? cambios({ ...AJUSTES_DEFECTO, ...r.valor }) : cambios) } }));
// Solo lo que se le da: { n, estado }, { n, apuntes } o { n, enlaces }
export const guardarTema = ({ n, ...cambios }) => cambiarRegistro('temas', { n }, r => ({ ...r, ...cambios }));

// Copia de seguridad completa
export async function exportarTodo() {
  const datos = { app: 'oposicion-pl', version: 1, fecha: new Date().toISOString() };
  for (const n of ALMACENES) datos[n] = await db.todos(n);
  return datos;
}

// Pone la copia en lugar de lo que hay, de una vez: si algo falla, no cambia nada. Lo que la copia no trae se queda vacío.
// manda: este aparato se sincroniza con otro. La copia es más antigua que lo que hay en los dos y, tal cual, se desharía sola al
// sincronizar: por eso lo que cambia lleva la fecha de ahora, y lo que quita se apunta como borrado.
export async function importarTodo(datos, { manda = false } = {}) {
  const copia = Object.fromEntries(ALMACENES.map(n => [n, Array.isArray(datos?.[n]) ? datos[n] : []]));
  if (datos?.app !== 'oposicion-pl' || ALMACENES.some(n => copia[n].some(o => !o || typeof o !== 'object'))) throw new Error('no es una copia de esta app o está dañada');
  await db.rehacer(hay => manda ? conFechaDeAhora(hay, copia) : copia);
  aviso();
}
function conFechaDeAhora(hay, copia) {
  const ahora = Date.now(), res = {}, borradosDe = d => d.ajustes.find(o => o.clave === 'borrados')?.valor || {};
  const yaBorrados = borradosDe(copia), borrados = { ...yaBorrados, ...borradosDe(hay) };
  for (const n of ALMACENES) {
    const uidDe = o => o._uid || (NATURAL[n] ? `${n}:${o[NATURAL[n]]}` : '');
    const quedan = new Map(hay[n].map(o => [uidDe(o), o])), porId = new Map(hay[n].map(o => [o.id, o]));
    res[n] = [];
    for (const o of copia[n]) {
      if (n === 'ajustes' && o.clave === 'borrados') continue;
      const mismo = quedan.get(uidDe(o)) || (o._uid ? null : porId.get(o.id));      // las copias muy antiguas no llevan _uid
      const _uid = uidDe(o) || mismo?._uid || nuevoUid(), quitado = borrados[_uid];
      quedan.delete(_uid); delete borrados[_uid];
      if (n === 'temas' || o.clave === 'general') res[n].push({ ...fechado(mismo || (n === 'temas' ? { n: o.n } : { clave: 'general', valor: {} }), o, ahora), _uid, _mod: ahora });
      else if (mismo && mismo._mod === o._mod) res[n].push({ ...o, _uid });
      // «recuperada»: para que una pregunta de la app sin tocar valga más que haberla borrado o corregido (ver fechaDe en sincro.js)
      else res[n].push({ ...o, _uid, _mod: ahora, ...(o.app && !o.revisada && (quitado || mismo?.revisada) ? { recuperada: true } : {}) });
    }
    for (const [uid, o] of quedan) {
      if (o.clave === 'general') res[n].push(o);
      else if (uid && uid !== 'borrados' && !(o.app && !yaBorrados[uid])) borrados[uid] = ahora;      // las preguntas de la app más nuevas que la copia se reponen
    }
  }
  res.ajustes.push({ clave: 'borrados', valor: borrados, _uid: 'borrados', _mod: ahora });
  return res;
}
