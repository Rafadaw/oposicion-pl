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
const nuevoId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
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
// Avisa (sin bloquear) de que hay cambios, para que la sincronización automática los recoja
let temporizador = null;
const aviso = () => { clearTimeout(temporizador); temporizador = setTimeout(() => window.dispatchEvent(new Event('datos-cambiados')), 1500); };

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
  async vaciar(nombre) { return peticion((await almacen(nombre, 'readwrite')).clear()); },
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
  salud: null,              // { altura, nacimiento, actividad, pesoObjetivo, ritmo, atletico, kcalManual }
  seguidas: [],             // ids de convocatorias marcadas con «Me interesa»
};

export async function leerAjustes() {
  const fila = await db.uno('ajustes', 'general');
  return { ...AJUSTES_DEFECTO, ...(fila ? fila.valor : {}) };
}

export async function guardarAjustes(a) {
  await db.guardar('ajustes', { clave: 'general', valor: a });
}

// Copia de seguridad completa
export async function exportarTodo() {
  const datos = { app: 'oposicion-pl', version: 1, fecha: new Date().toISOString() };
  for (const n of ALMACENES) datos[n] = await db.todos(n);
  return datos;
}

export async function importarTodo(datos) {
  if (!datos || datos.app !== 'oposicion-pl') throw new Error('El archivo no es una copia de esta app.');
  for (const n of ALMACENES) {
    if (!Array.isArray(datos[n])) continue;
    await db.vaciar(n);
    await db.guardarVarios(n, datos[n], { crudo: true });
  }
}
