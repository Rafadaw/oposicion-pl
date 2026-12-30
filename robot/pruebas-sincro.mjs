// Pruebas de la sincronización PC ↔ móvil, sin navegador ni internet.   node robot/pruebas-sincro.mjs
import { ALMACENES, AJUSTES_DEFECTO, nuevoId, fechado, separar, enTexto } from '../web/js/db.js';
import { fusionar, paraViajar } from '../web/js/sincro.js';

let fallos = 0;
function igual(que, sale, debe) {
  if (JSON.stringify(sale) === JSON.stringify(debe)) return;
  fallos++;
  console.log(`MAL  ${que}\n     sale: ${JSON.stringify(sale)}\n     debe: ${JSON.stringify(debe)}`);
}

// ---------- Un aparato de mentira: los mismos almacenes, en memoria ----------
const aparato = () => ({ ...Object.fromEntries(ALMACENES.map(n => [n, []])), ajustes: [{ clave: 'general', valor: {}, _uid: 'ajustes:general', _mod: 0, _fechas: {} }] });
const general = d => d.ajustes.find(o => o.clave === 'general');
const ajustes = d => ({ ...AJUSTES_DEFECTO, ...general(d).valor });
const tema = (d, n) => d.temas.find(o => o.n === n) || { n };
const poner = (d, cambios, t) => { const r = general(d); Object.assign(r, fechado(r, { ...r, valor: { ...r.valor, ...cambios } }, t), { _mod: t }); };
const ponerTema = (d, n, cambios, t) => {
  const r = tema(d, n);
  d.temas = [...d.temas.filter(o => o.n !== n), { ...fechado(r, { ...r, estado: 'sin', apuntes: '', enlaces: [], ...separar(r), ...cambios }, t), _uid: 'temas:' + n, _mod: t }];
};
const borrar = (d, almacen, uid, t) => {
  d[almacen] = d[almacen].filter(o => o._uid !== uid);
  const antes = d.ajustes.find(o => o.clave === 'borrados')?.valor;
  d.ajustes = [...d.ajustes.filter(o => o.clave !== 'borrados'), { clave: 'borrados', valor: { ...antes, [uid]: t }, _uid: 'borrados', _mod: t }];
};
// Lo que se guardaba antes de la versión 15: todos los ajustes juntos, también los vacíos, con una sola fecha
const antiguo = (cambios, t) => { const d = aparato(); d.ajustes = [{ clave: 'general', valor: { ...AJUSTES_DEFECTO, configurado: true, ...cambios }, _uid: 'ajustes:general', _mod: t }]; return d; };
// El archivo que va a la nube, y lo que hace un aparato al leerlo
const archivo = d => JSON.parse(JSON.stringify({ app: 'oposicion-pl', ...d, ajustes: d.ajustes.map(o => o.clave === 'general' ? paraViajar(o) : o) }));
const traer = (d, otro) => { const r = fusionar(archivo(d), otro); Object.assign(d, fusionar(d, r.datos).datos); return r.cambiosDeOtro; };
const sincronizar = (a, b) => { traer(a, archivo(b)); traer(b, archivo(a)); };
const PLAN = { id: 'base3', inicio: '2026-12-14', dias: [1, 3, 5] };
const LLENO = { fechaExamen: '2027-05-15', horasSemana: 12, sexo: 'M', plan: PLAN, salud: { ritmo: 0.25, actividad: 'alta', atletico: true, altura: 170 }, objetivos: { p60: 8.5 }, seguidas: ['a', 'b'], corregidos: ['13-29-1'] };
const quitar = (o, ...ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)));

// ---------- Los números de lo que se guarda no se repiten ----------
const nums = Array.from({ length: 5000 }, nuevoId);
igual('5.000 números seguidos: cada uno mayor que el anterior', nums.every((x, i) => !i || x > nums[i - 1]) && Number.isSafeInteger(nums.at(-1)), true);
{ // Dos aparatos con los mismos números para cosas distintas (así guardaban las primeras versiones)
  const a = aparato(), b = aparato(), N = 300;
  for (let i = 1; i <= N; i++) for (const [d, x] of [[a, 'a'], [b, 'b']]) d.marcas.push({ id: i, _uid: x + i, _mod: 1 });
  b.entrenos.push({ id: 1, _uid: 'e1', _mod: 1, marcas: [1, 2, N] });
  traer(a, archivo(b));
  igual('mismos números en los dos aparatos: no se pierde nada', new Set(a.marcas.map(o => o.id)).size, 2 * N);
  igual('y el entreno sigue apuntando a sus marcas', a.entrenos[0].marcas.map(id => a.marcas.find(o => o.id === id)._uid), ['b1', 'b2', 'b' + N]);
}

// ---------- Un aparato recién instalado no borra nada en el otro ----------
for (const [caso, pc, movil] of [
  ['nuevos los dos', (() => { const d = aparato(); poner(d, { ...LLENO, configurado: true }, 100); return d; })(), (() => { const d = aparato(); poner(d, { fechaExamen: '', horasSemana: 10, nombre: '', configurado: true }, 200); return d; })()],
  ['los dos con datos de antes de la versión 15', antiguo(LLENO, 100), antiguo({}, 200)],
]) {
  igual(`${caso}: el PC no recibe cambios`, traer(pc, archivo(movil)), 0);
  for (const k in LLENO) igual(`${caso}: el PC conserva ${k}`, ajustes(pc)[k], LLENO[k]);
  traer(movil, archivo(pc));
  for (const k in LLENO) igual(`${caso}: el móvil recibe ${k}`, ajustes(movil)[k], LLENO[k]);
}

// ---------- Cada cosa por su lado ----------
{
  const pc = aparato(), movil = aparato();
  poner(pc, LLENO, 100); sincronizar(pc, movil);
  poner(pc, { fechaExamen: '2027-06-01', tamano: 115 }, 200);
  poner(movil, { horasSemana: 8 }, 300);
  poner(movil, { objetivos: { p60: 8.5, m1000: 200 }, salud: { ...ajustes(movil).salud, pesoObjetivo: 65 } }, 310);
  poner(pc, { objetivos: { p60: 8.2 }, salud: { ...ajustes(pc).salud, altura: 171 } }, 320);
  poner(pc, { seguidas: ['a', 'b', 'c'], corregidos: [] }, 330);
  poner(movil, { seguidas: ['b', 'd'], ejerciciosPropios: [{ id: 'propio-1', nombre: 'Plancha' }] }, 340);
  sincronizar(pc, movil);
  for (const [cual, d] of [['PC', pc], ['móvil', movil]]) {
    const a = ajustes(d);
    igual(`${cual}: fecha del PC y horas del móvil`, [a.fechaExamen, a.horasSemana], ['2027-06-01', 8]);
    igual(`${cual}: un objetivo de cada uno`, [a.objetivos.p60, a.objetivos.m1000], [8.2, 200]);
    igual(`${cual}: un dato de salud de cada uno`, [a.salud.altura, a.salud.pesoObjetivo, a.salud.ritmo], [171, 65, 0.25]);
    igual(`${cual}: se siguen las de los dos, menos la que se dejó de seguir`, [...a.seguidas].sort(), ['b', 'c', 'd']);
    igual(`${cual}: lo desmarcado como corregido`, a.corregidos || [], []);
    igual(`${cual}: ejercicio propio`, a.ejerciciosPropios, [{ id: 'propio-1', nombre: 'Plancha' }]);
  }
  igual('el tamaño del texto es de cada aparato', [ajustes(pc).tamano, ajustes(movil).tamano], [115, 100]);
  igual('repetir no trae nada', [traer(pc, archivo(movil)), traer(movil, archivo(pc))], [0, 0]);
  // Vaciar algo a propósito sí pasa al otro aparato
  poner(movil, { plan: null, fechaExamen: '', objetivos: {}, seguidas: [] }, 400);
  sincronizar(pc, movil);
  const a = ajustes(pc);
  igual('lo que quitas en un aparato se quita en el otro', [a.plan, a.fechaExamen, a.objetivos, a.seguidas], [null, '', {}, []]);
  // Un archivo viejo que siga en la carpeta no lo devuelve
  const viejo = aparato(); poner(viejo, LLENO, 100);
  traer(pc, archivo(viejo));
  igual('un archivo viejo de la carpeta no resucita lo quitado', [ajustes(pc).plan, ajustes(pc).seguidas], [null, []]);
}

// ---------- Un aparato con el reloj adelantado no deja un ajuste bloqueado ----------
{
  const pc = aparato(), movil = aparato();
  poner(movil, { fechaExamen: '2027-05-15' }, 9e12); sincronizar(pc, movil);
  poner(pc, { fechaExamen: '2027-06-01' }, 500); sincronizar(pc, movil);
  igual('el cambio posterior vale en los dos', [ajustes(pc).fechaExamen, ajustes(movil).fechaExamen], ['2027-06-01', '2027-06-01']);
}

// ---------- Copia de seguridad dentro de la carpeta: lleva también la apariencia del otro aparato ----------
{
  const pc = aparato(), copia = antiguo({ ...LLENO, tamano: 130, fondo: 'oscuro' }, 100);
  poner(pc, { configurado: true, color: 'menta' }, 200);
  traer(pc, { app: 'oposicion-pl', ...copia });
  igual('una copia de seguridad no cambia la apariencia', [ajustes(pc).tamano, ajustes(pc).fondo, ajustes(pc).color], [100, '', 'menta']);
  igual('pero sí trae lo demás', ajustes(pc).plan, PLAN);
}

// ---------- Datos de antes de la versión 15 ----------
{
  const pc = antiguo({ fechaExamen: '2027-05-15', nombre: 'Ana', horasSemana: 12 }, 100), movil = antiguo({ nombre: 'Ani', seguidas: ['a'] }, 200);
  poner(pc, { tamano: 115 }, 300);
  igual('cambiar una cosa no pone fecha nueva a las demás', general(pc)._fechas.nombre, 100);
  sincronizar(pc, movil);
  igual('de lo antiguo con dos valores vale el del registro más reciente', [ajustes(pc).nombre, ajustes(movil).nombre], ['Ani', 'Ani']);
  igual('y lo que solo está en uno se queda', [ajustes(movil).fechaExamen, ajustes(movil).horasSemana, ajustes(pc).seguidas], ['2027-05-15', 12, ['a']]);
  // Con la misma fecha y valores distintos, los dos se quedan con el mismo aunque lean a la vez el archivo del otro
  const uno = antiguo({ nombre: 'Ana' }, 0), otro = antiguo({ nombre: 'Ani' }, 0), [deUno, deOtro] = [archivo(uno), archivo(otro)];
  traer(uno, deOtro); traer(otro, deUno);
  igual('empate: acaban iguales', ajustes(uno).nombre, ajustes(otro).nombre);
  // Un aparato que aún tenga la versión 14 pone encima de lo suyo todo lo que traiga el archivo: lo no tocado no puede ir
  const nuevo = aparato(); poner(nuevo, { fechaExamen: '', horasSemana: 10, configurado: true, tamano: 115 }, 100);
  igual('lo que no has tocado no va en el archivo', general(archivo(nuevo)).valor, { configurado: true });
}

// ---------- Temas: estado, apuntes y enlaces ----------
{
  const pc = aparato(), movil = aparato();
  ponerTema(pc, 5, { apuntes: 'Mis apuntes' }, 100);
  ponerTema(movil, 5, { estado: 'repasado' }, 200);
  sincronizar(pc, movil);
  for (const d of [pc, movil]) igual('apuntes en el PC y estado en el móvil', [tema(d, 5).apuntes, tema(d, 5).estado, tema(d, 5).enlaces], ['Mis apuntes', 'repasado', []]);
  ponerTema(movil, 5, { apuntes: '' }, 300); sincronizar(pc, movil);
  igual('borrar los apuntes también viaja', tema(pc, 5).apuntes, '');
  const viejoPC = aparato(), viejoMovil = aparato();
  viejoPC.temas = [{ n: 5, estado: 'sin', apuntes: 'Del PC', enlaces: [], _uid: 'temas:5', _mod: 100 }];
  viejoMovil.temas = [{ n: 5, estado: 'dominado', apuntes: '', enlaces: [], _uid: 'temas:5', _mod: 200 }];
  sincronizar(viejoPC, viejoMovil);
  igual('temas guardados antes de la versión 15', [tema(viejoPC, 5).apuntes, tema(viejoPC, 5).estado, tema(viejoMovil, 5).apuntes], ['Del PC', 'dominado', 'Del PC']);
}

// ---------- Preguntas que trae la app ----------
{
  const deLaApp = (n, t, x = {}) => ({ id: 5e14 + n, _uid: 'app:' + n, app: String(n), enunciado: 'De la app', revisada: false, _mod: t, ...x });
  const pc = aparato(), movil = aparato();
  pc.preguntas = [deLaApp(1, 50, { revisada: true, enunciado: 'Corregida por mí', _mod: 100 }), deLaApp(2, 50), deLaApp(3, 50)];
  borrar(pc, 'preguntas', 'app:2', 110);
  borrar(pc, 'preguntas', 'app:3', 120); pc.preguntas.push(deLaApp(3, 121, { recuperada: true }));   // borrada y deshecho al momento
  movil.preguntas = [1, 2, 3].map(n => deLaApp(n, 200));   // recién instalada
  sincronizar(pc, movil);
  for (const [cual, d] of [['PC', pc], ['móvil', movil]]) {
    igual(`${cual}: la pregunta revisada se conserva`, d.preguntas.find(p => p.app === '1')?.enunciado, 'Corregida por mí');
    igual(`${cual}: la borrada no vuelve y la recuperada sigue`, d.preguntas.map(p => p.app).sort(), ['1', '3']);
  }
}

// ---------- Lo demás sigue igual: se juntan los registros, gana el más reciente y lo borrado no vuelve ----------
{
  const pc = aparato(), movil = aparato();
  pc.marcas = [{ id: 1, _uid: 'm1', valor: 8.4, _mod: 100 }, { id: 2, _uid: 'm2', valor: 8.3, _mod: 100 }];
  sincronizar(pc, movil);
  movil.marcas = movil.marcas.map(m => m._uid === 'm1' ? { ...m, valor: 8.1, _mod: 200 } : m);
  movil.marcas.push({ id: 3, _uid: 'm3', valor: 7.9, _mod: 210 });
  borrar(pc, 'marcas', 'm2', 220);
  sincronizar(pc, movil);
  for (const d of [pc, movil]) igual('marcas', d.marcas.map(m => [m._uid, m.valor]).sort(), [['m1', 8.1], ['m3', 7.9]]);
  const viejo = aparato(); viejo.marcas = [{ id: 2, _uid: 'm2', valor: 8.3, _mod: 100 }];
  igual('lo borrado que siga en un archivo de la carpeta no cuenta como cambio', traer(pc, archivo(viejo)), 0);
  viejo.marcas.push({ id: 9, _uid: 'm9', valor: 8, _mod: 90 });
  igual('traer lo borrado en el otro sí cuenta, una vez', [traer(viejo, archivo(pc)) > 0, viejo.marcas.map(m => m._uid).sort(), traer(viejo, archivo(pc))], [true, ['m1', 'm3', 'm9'], 0]);
}

// ---------- Historias al azar entre tres aparatos: al final los tres tienen lo último que se cambió de cada cosa ----------
let semilla = 20261230;
const azar = n => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return Math.floor(semilla / 2147483648 * n); };
const uno = l => l[azar(l.length)];
// Todo lo de un aparato en texto, cosa a cosa, y cómo está cada una si no se ha tocado
const sinTocar = r => enTexto({}, r.replace(/^tema\d\//, ''));
const textos = d => ({
  ...Object.fromEntries(Object.keys(separar(general(d))).map(r => [r, enTexto(separar(general(d)), r)])),
  ...Object.fromEntries([1, 2].flatMap(n => ['estado', 'apuntes'].map(k => [`tema${n}/${k}`, enTexto(separar(tema(d, n)), k)]))),
});
const tocado = x => Object.fromEntries(Object.keys(x).filter(r => x[r] !== sinTocar(r)).sort().map(r => [r, x[r]]));
for (let h = 0; h < 1000; h++) {
  const ds = [aparato(), aparato(), aparato()], ultimo = {};
  for (let t = 1; t <= 40; t++) {
    const d = uno(ds), a = ajustes(d);
    if (azar(4) === 0) { traer(d, archivo(uno(ds))); continue; }
    const alternar = (l, x) => l.includes(x) ? l.filter(y => y !== x) : [...l, x];
    const antes = textos(d);
    [
      () => poner(d, { fechaExamen: uno(['', '2027-05-15', '2027-06-01']) }, t),
      () => poner(d, { horasSemana: uno([8, 10, 12]), tamano: uno([100, 115]) }, t),
      () => poner(d, { plan: uno([null, PLAN, { ...PLAN, dias: [2, 4, 6] }]) }, t),
      () => poner(d, { seguidas: alternar(a.seguidas, uno(['a', 'b', 'c'])) }, t),
      () => poner(d, { objetivos: { ...a.objetivos, [uno(['p60', 'm1000'])]: uno([undefined, 8.1, 8.2]) } }, t),
      () => poner(d, { salud: { ritmo: 0.5, actividad: 'media', atletico: false, ...a.salud, [uno(['altura', 'pesoObjetivo'])]: uno([null, 70, 171]) } }, t),
      () => ponerTema(d, uno([1, 2]), { [uno(['estado', 'apuntes'])]: uno(['dominado', 'primera']) }, t),
    ][azar(7)]();
    const ahora = textos(d);
    for (const r in { ...antes, ...ahora }) { const x = ahora[r] ?? sinTocar(r); if (x !== (antes[r] ?? sinTocar(r))) ultimo[r] = x; }
  }
  for (let v = 0; v < 2; v++) for (const a of ds) for (const b of ds) if (a !== b) traer(a, archivo(b));
  const debe = tocado(ultimo), salen = ds.map(d => tocado(textos(d)));
  if (salen.some(s => JSON.stringify(s) !== JSON.stringify(debe))) { igual(`historia ${h}`, salen, [debe, debe, debe]); break; }
}

console.log(fallos ? `${fallos} fallos` : 'Todo bien');
process.exitCode = fallos ? 1 : 0;
