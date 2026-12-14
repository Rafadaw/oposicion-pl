// Almacenamiento local en el navegador (IndexedDB). Nada sale del dispositivo.
const NOMBRE = 'oposicion-pl';
const VERSION = 2;
export const ALMACENES = ['ajustes', 'marcas', 'temas', 'bloques', 'preguntas', 'intentos', 'entrenos'];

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

export const db = {
  async todos(nombre) { return peticion((await almacen(nombre)).getAll()); },
  async uno(nombre, clave) { return peticion((await almacen(nombre)).get(clave)); },
  async guardar(nombre, obj) { return peticion((await almacen(nombre, 'readwrite')).put(obj)); },
  async borrar(nombre, clave) { return peticion((await almacen(nombre, 'readwrite')).delete(clave)); },
  async vaciar(nombre) { return peticion((await almacen(nombre, 'readwrite')).clear()); },
  async guardarVarios(nombre, lista) {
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
  modo: 'auto',             // auto, claro, oscuro, contraste
  acento: 'azul',           // azul, verde, granate, naranja
  reducirAnimaciones: false,
  ultimaCopia: '',
  plan: null,               // { id, inicio: 'AAAA-MM-DD', dias: [1,3,5] } plan físico activo
  asistente: null,          // última configuración del asistente de estudio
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
    await db.guardarVarios(n, datos[n]);
  }
}
