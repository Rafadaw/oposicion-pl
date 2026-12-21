// Ajustes y primer arranque
import { borrarFotos } from '../salud.js';
import { db, exportarTodo, importarTodo, AJUSTES_DEFECTO, ALMACENES } from '../db.js';
import * as sincro from '../sincro.js';
import { esc, estado, cambiarAjustes, avisar, confirmar, descargar, elegirArchivo, hoyISO, fechaCorta, cargarAjustes, aplicarApariencia, temaDe } from '../util.js';
import { PRUEBAS, formatearMarca, parsearMarca } from '../pruebas.js';
import { ico } from '../iconos.js';
import { fila } from './portadas.js';
import { misDatos } from './salud.js';
import * as S from '../salud.js';

const TAMANOS = [[90, 'Pequeño'], [100, 'Normal'], [115, 'Grande'], [130, 'Muy grande']];
const MODOS = [['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro'], ['contraste', 'Alto contraste']];
// Combinaciones de color: [id, nombre, cabecera, fondo, colores de muestra]
const TEMAS_COLOR = [
  ['noche', 'Azul noche', '#0C447C', '#F4F6F9', ['#534AB7', '#A3441F', '#3B6D11']],
  ['menta', 'Menta', '#173B4A', '#E9F6F1', ['#5DCAA5', '#9FE1CB', '#0F6E56']],
  ['violeta', 'Violeta', '#3C3489', '#F5F4FB', ['#AFA9EC', '#F4C0D1', '#534AB7']],
  ['atardecer', 'Atardecer', '#7A2E14', '#FBF6F3', ['#F0997B', '#FAC775', '#A3441F']],
  ['bosque', 'Bosque', '#27500A', '#F4F7EF', ['#97C459', '#FAC775', '#3B6D11']],
  ['sobrio', 'Sobrio', '#FFFFFF', '#F6F7F9', ['#1F5FBF', '#D3D8DE', '#5B6470']],
];
export const nombreTema = id => (TEMAS_COLOR.find(t => t[0] === id) || TEMAS_COLOR[0])[1];

function bloqueApariencia(a) {
  const i = TAMANOS.findIndex(t => t[0] === a.tamano);
  return `
    <h3>Tamaño del texto</h3>
    <div class="fila">
      <button class="btn" id="menos" aria-label="Reducir tamaño" ${i <= 0 ? 'disabled' : ''}>A−</button>
      <strong style="min-width:9rem;text-align:center" aria-live="polite">${TAMANOS[i]?.[1] || 'Normal'} · ${a.tamano} %</strong>
      <button class="btn" id="mas" aria-label="Aumentar tamaño" ${i >= TAMANOS.length - 1 ? 'disabled' : ''}>A+</button>
    </div>
    <p class="peq">También respeta el tamaño de letra del sistema y el zoom del navegador (Ctrl + / Ctrl −).</p>
    <h3>Combinación de colores</h3>
    <div class="temas" role="group" aria-label="Combinación de colores">${TEMAS_COLOR.map(([k, v, cab, fondo, cs]) => `<button type="button" data-tema="${k}" aria-pressed="${temaDe(a) === k}">
      <div class="muestra" style="background:${fondo}"><div style="flex:1;align-self:stretch;border-radius:.45rem;background:${cab};${k === 'sobrio' ? 'border:1px solid #D3D8DE' : ''}"></div>${cs.map(c => `<i style="background:${c}"></i>`).join('')}</div>
      <span>${v}</span></button>`).join('')}</div>
    <h3>Modo</h3>
    <div class="chips" role="group" aria-label="Modo claro u oscuro">${MODOS.map(([k, v]) => `<button class="chip" data-modo="${k}" aria-pressed="${a.modo === k}">${v}</button>`).join('')}</div>
    <p class="peq">«Automático» se pone oscuro cuando el móvil o el PC están en modo oscuro. Cada combinación de colores tiene su versión oscura.</p>
    <label class="fila" style="margin-top:.8rem"><input type="checkbox" id="anim" ${a.reducirAnimaciones ? 'checked' : ''}> Reducir animaciones</label>
    <div class="tarjeta" style="margin-top:.8rem;background:var(--fondo)" aria-label="Vista previa">
      <p class="peq" style="margin-top:0">Vista previa</p>
      <div class="cabecera" style="margin:0 0 .7rem;border-radius:.9rem;padding:.7rem .9rem"><strong>115 días</strong> <span class="suave">para el examen</span></div>
      <div class="mosaico" style="margin-bottom:.6rem">
        <span class="tesela s-estudiar" style="min-height:4.5rem">${ico('libro')}<strong>Estudiar</strong></span>
        <span class="tesela s-fisico" style="min-height:4.5rem">${ico('pesa')}<strong>Físico</strong></span></div>
      <div class="fila"><span class="sema good" aria-hidden="true"></span><strong>60 m</strong> · 9,6 s <span class="espacio"></span><button class="btn principal chico" tabindex="-1">Botón</button></div>
    </div>`;
}

function enlazarApariencia(cont, repintar) {
  const a = estado.ajustes;
  const i = TAMANOS.findIndex(t => t[0] === a.tamano);
  cont.querySelector('#menos').onclick = async () => { await cambiarAjustes({ tamano: TAMANOS[Math.max(0, i - 1)][0] }); repintar(); };
  cont.querySelector('#mas').onclick = async () => { await cambiarAjustes({ tamano: TAMANOS[Math.min(TAMANOS.length - 1, i + 1)][0] }); repintar(); };
  cont.querySelectorAll('[data-modo]').forEach(b => b.onclick = async () => { await cambiarAjustes({ modo: b.dataset.modo }); repintar(); });
  cont.querySelectorAll('[data-tema]').forEach(b => b.onclick = async () => { await cambiarAjustes({ tema: b.dataset.tema }); repintar(); });
  cont.querySelector('#anim').onchange = async e => { await cambiarAjustes({ reducirAnimaciones: e.target.checked }); };
}

// ======================= Primer arranque =======================
export async function bienvenida(main) {
  const a = estado.ajustes;
  main.innerHTML = `
    <h1>Bienvenido</h1>
    <p class="sub">Tres datos para empezar. Todo se guarda solo en este dispositivo y se puede cambiar luego en Ajustes.</p>
    <section class="tarjeta">
      <h2 style="margin-top:0">1. Marcas mínimas</h2>
      <p>Las marcas de las pruebas físicas cambian según el sexo:</p>
      <div class="chips" role="group" aria-label="Marcas de">
        <button class="chip" data-sexo="H" aria-pressed="${a.sexo === 'H'}">Hombres</button>
        <button class="chip" data-sexo="M" aria-pressed="${a.sexo === 'M'}">Mujeres</button></div>
      <p class="peq" id="resumen-min"></p>
    </section>
    <section class="tarjeta">
      <h2 style="margin-top:0">2. Fecha del examen</h2>
      <label class="campo"><span>Fecha aproximada (la cambiarás cuando se publique)</span><input type="date" id="fecha" value="${a.fechaExamen}" min="${hoyISO()}"></label>
      <label class="campo"><span>Horas de estudio a la semana</span><input type="number" id="horas" min="1" max="60" value="${a.horasSemana}"></label>
    </section>
    <section class="tarjeta">
      <h2 style="margin-top:0">3. Cómo quieres verla</h2>
      <div id="apariencia"></div>
    </section>
    <button class="btn principal ancho" id="empezar">Empezar</button>
    <p class="peq" style="text-align:center;margin-top:1rem">¿Ya la usabas en otro dispositivo? <button class="btn-txt" id="restaurar">Restaurar una copia</button></p>`;

  const pintarMin = () => {
    main.querySelector('#resumen-min').textContent = PRUEBAS.map(p => `${p.corto}: ${formatearMarca(p, p.minima[estado.ajustes.sexo])}`).join(' · ');
    main.querySelectorAll('[data-sexo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sexo === estado.ajustes.sexo));
  };
  const pintarAp = () => { const c = main.querySelector('#apariencia'); c.innerHTML = bloqueApariencia(estado.ajustes); enlazarApariencia(c, pintarAp); };
  pintarMin(); pintarAp();
  main.querySelectorAll('[data-sexo]').forEach(b => b.onclick = async () => { await cambiarAjustes({ sexo: b.dataset.sexo }); pintarMin(); });
  main.querySelector('#empezar').onclick = async () => {
    await cambiarAjustes({ fechaExamen: main.querySelector('#fecha').value, horasSemana: Number(main.querySelector('#horas').value) || 10, configurado: true });
    location.hash = '#hoy';
  };
  main.querySelector('#restaurar').onclick = restaurar;
}

// ======================= Ajustes =======================
const APARTADOS = {
  datos: 'Mis datos', apariencia: 'Apariencia', pruebas: 'Pruebas físicas',
  sincro: 'Sincronizar PC y móvil', copia: 'Copia de seguridad', version: 'Versión de la app',
};
let apartado = '';   // se conserva al repintar desde dentro (pantalla(main) sin parámetros)

export async function pantalla(main, params) {
  if (params) apartado = APARTADOS[params[0]] ? params[0] : '';
  if (!apartado) return portada(main);
  const a = estado.ajustes;
  const n = { marcas: (await db.todos('marcas')).length, preguntas: (await db.todos('preguntas')).length, intentos: (await db.todos('intentos')).length, bloques: (await db.todos('bloques')).length };
  main.innerHTML = `
    <p class="volver"><a href="#ajustes">‹ Ajustes</a></p>
    <h1>${APARTADOS[apartado]}</h1>
    <section class="tarjeta" data-sub="datos">
      <h2 style="margin-top:0">Examen y estudio</h2>
      <span class="peq">Marcas mínimas de</span>
      <div class="chips" role="group" aria-label="Marcas de" style="margin:.3rem 0">
        <button class="chip" data-sexo="H" aria-pressed="${a.sexo === 'H'}">Hombres</button>
        <button class="chip" data-sexo="M" aria-pressed="${a.sexo === 'M'}">Mujeres</button></div>
      <div class="fila">
        <label class="campo" style="flex:1 1 12rem"><span>Fecha del examen</span><input type="date" id="fecha" value="${a.fechaExamen}"></label>
        <label class="campo" style="flex:1 1 9rem"><span>Horas de estudio a la semana</span><input type="number" id="horas" min="1" max="60" value="${a.horasSemana}"></label>
      </div>
    </section>
    <section class="tarjeta" data-sub="datos">
      <div class="fila entre"><h2 style="margin:0">Datos de salud</h2><button class="btn chico" id="cambiar-salud">Cambiar</button></div>
      ${datosSaludHTML()}
      <p class="peq">Con la altura se calcula el peso que admite el reconocimiento médico, y con el resto, las calorías de la dieta. Para corregir o borrar una pesada: <a href="#peso">Peso y medidas</a> → Historial → Editar.</p>
    </section>
    <section class="tarjeta" data-sub="pruebas">
      <h2 style="margin-top:0">Semáforo y marcas mínimas</h2>
      <label class="campo"><span>Semáforo ámbar si pasas la mínima por menos de</span>
        <div class="fila"><input type="number" id="margen" min="0" max="30" value="${a.margenSemaforo}" style="max-width:6rem"> %</div></label>
      <details><summary style="cursor:pointer">Marcas mínimas (por si cambian en una convocatoria)</summary>
        <table class="tabla" style="margin-top:.5rem"><thead><tr><th>Prueba</th><th>Hombres</th><th>Mujeres</th></tr></thead><tbody>
        ${PRUEBAS.map(p => { const m = (a.minimas && a.minimas[p.id]) || p.minima; return `<tr><td>${esc(p.corto)}</td>
          <td><input data-min="${p.id}" data-s="H" value="${esc(formatearMarca(p, m.H).replace(/ (s|m)$/, ''))}" inputmode="decimal"></td>
          <td><input data-min="${p.id}" data-s="M" value="${esc(formatearMarca(p, m.M).replace(/ (s|m)$/, ''))}" inputmode="decimal"></td></tr>`; }).join('')}
        </tbody></table>
        <div class="fila" style="margin-top:.5rem"><button class="btn" id="guardar-min">Guardar mínimas</button><button class="btn-txt" id="oficiales">Volver a las oficiales</button></div>
        <p class="peq">Oficiales: Decreto 179/2021, anexo V, verificadas con las bases de València (BOP núm. 204, 23/10/2026).</p>
      </details>
    </section>
    <section class="tarjeta" data-sub="apariencia">
      <div id="apariencia"></div>
    </section>
    <section class="tarjeta" id="sincro" data-sub="sincro"></section>
    <section class="tarjeta" data-sub="copia">
      <h2 style="margin-top:0">Copia de seguridad</h2>
      <p>${n.marcas} marcas · ${n.preguntas} preguntas · ${n.intentos} tests · ${n.bloques} bloques de calendario.</p>
      <p class="peq">${a.ultimaCopia ? `Última copia: ${a.ultimaCopia}.` : 'Aún no has hecho ninguna copia.'} Restaurar una copia sustituye todo lo de este aparato; para tener los mismos datos en el PC y el móvil usa «Sincronizar PC y móvil».</p>
      <div class="fila"><button class="btn principal" id="exportar">Hacer copia</button><button class="btn" id="restaurar">Restaurar copia</button></div>
    </section>
    <section class="tarjeta" data-sub="copia">
      <h2 style="margin-top:0">Zona de peligro</h2>
      <button class="btn peligro" id="borrar-todo">Borrar todos los datos</button>
    </section>
    <section class="tarjeta" data-sub="version">
      <h2 style="margin-top:0">Versión de la app</h2>
      <p id="version-txt">Comprobando…</p>
      <div class="fila"><button class="btn" id="buscar-act">Buscar actualización</button></div>
      <p class="peq">Con internet, la app se actualiza sola al abrirla; tus datos no se tocan. Los datos oficiales se revisaron el 14/12/2026.</p>
    </section>`;

  main.querySelectorAll('[data-sub]').forEach(x => x.classList.toggle('oculto', x.dataset.sub !== apartado));
  main.querySelector('#cambiar-salud').onclick = async () => { if (await misDatos()) pantalla(main); };
  pintarSincro(main.querySelector('#sincro'));
  pintarVersion(main);
  const pintarAp = () => { const c = main.querySelector('#apariencia'); c.innerHTML = bloqueApariencia(estado.ajustes); enlazarApariencia(c, pintarAp); };
  pintarAp();
  main.querySelectorAll('[data-sexo]').forEach(b => b.onclick = async () => { await cambiarAjustes({ sexo: b.dataset.sexo }); avisar('Guardado'); pantalla(main); });
  main.querySelector('#fecha').onchange = async e => { await cambiarAjustes({ fechaExamen: e.target.value }); avisar('Fecha guardada'); };
  main.querySelector('#horas').onchange = async e => { await cambiarAjustes({ horasSemana: Number(e.target.value) || 10 }); avisar('Guardado'); };
  main.querySelector('#margen').onchange = async e => { await cambiarAjustes({ margenSemaforo: Math.max(0, Number(e.target.value) || 0) }); avisar('Guardado'); };
  main.querySelector('#guardar-min').onclick = async () => {
    const minimas = {};
    for (const p of PRUEBAS) {
      const v = s => parsearMarca(p, main.querySelector(`[data-min="${p.id}"][data-s="${s}"]`).value);
      const H = v('H'), M = v('M');
      if (isNaN(H) || isNaN(M)) { avisar(`Revisa la marca de ${p.corto}`); return; }
      minimas[p.id] = { H, M };
    }
    await cambiarAjustes({ minimas }); avisar('Marcas mínimas guardadas');
  };
  main.querySelector('#oficiales').onclick = async () => { await cambiarAjustes({ minimas: null }); avisar('Marcas oficiales restauradas'); pantalla(main); };
  main.querySelector('#exportar').onclick = async () => {
    const datos = await exportarTodo();
    descargar(`oposicion-pl-copia-${hoyISO()}.json`, JSON.stringify(datos, null, 1));
    await cambiarAjustes({ ultimaCopia: fechaCorta(hoyISO()) });
    avisar('Copia descargada'); pantalla(main);
  };
  main.querySelector('#restaurar').onclick = restaurar;
  main.querySelector('#borrar-todo').onclick = async () => {
    if (!(await confirmar('Se borrarán todas las marcas, apuntes, preguntas, tests, entrenos, pesos, dieta, fotos y el calendario de este dispositivo. No se puede deshacer. Haz antes una copia si la necesitas. Si sincronizabas con una carpeta, este aparato deja de hacerlo (el archivo de la carpeta no se toca).', 'Borrar todo'))) return;
    for (const s of ALMACENES) await db.vaciar(s);
    await sincro.olvidarCarpeta();
    await borrarFotos().catch(() => {});
    estado.ajustes = { ...AJUSTES_DEFECTO };
    aplicarApariencia();
    location.hash = '#bienvenida';
  };
}

function datosSaludHTML() {
  const s = S.datosSalud();
  const act = S.ACTIVIDAD.find(x => x.id === s.actividad);
  const filas = [['Altura', s.altura ? `${s.altura} cm` : ''], ['Año de nacimiento', s.nacimiento || ''], ['Actividad', act ? act.nombre : ''],
    ['Peso objetivo', s.pesoObjetivo ? `${String(s.pesoObjetivo).replace('.', ',')} kg` : ''], ['Complexión atlética', s.atletico ? 'Sí' : 'No'],
    ['Calorías al día', s.kcalManual ? `${s.kcalManual} kcal (puestas a mano)` : 'Las calcula la app']];
  return `<table class="tabla" style="margin-top:.5rem"><tbody>${filas.map(([k, v]) => `<tr><th>${k}</th><td>${v ? esc(String(v)) : '<span class="peq">Sin poner</span>'}</td></tr>`).join('')}</tbody></table>`;
}

async function portada(main) {
  const a = estado.ajustes;
  main.innerHTML = `
    <header class="cabecera s-ajustes">
      <div class="cab-sup"><h1>Ajustes</h1></div>
      <p class="suave" style="margin:.2rem 0 0">Todo se guarda solo en tus aparatos. No hay cuentas ni contraseñas.</p>
    </header>
    <ul class="subs dos">
      ${fila({ href: '#ajustes/datos', i: 'usuario', titulo: 'Mis datos', desc: 'Fecha del examen, sexo, altura, peso objetivo…', s: 'ajustes' })}
      ${fila({ href: '#ajustes/apariencia', i: 'paleta', titulo: 'Apariencia', desc: 'Colores, modo oscuro y tamaño de letra', dato: nombreTema(temaDe(a)), s: 'ajustes' })}
      ${fila({ href: '#ajustes/pruebas', i: 'pesa', titulo: 'Pruebas físicas', desc: 'Semáforo y marcas mínimas', s: 'ajustes' })}
      ${fila({ href: '#ajustes/sincro', i: 'sincro', titulo: 'Sincronizar PC y móvil', desc: 'Los mismos datos en los dos aparatos', s: 'ajustes' })}
      ${fila({ href: '#ajustes/copia', i: 'escudo', titulo: 'Copia de seguridad', desc: 'Guardar o restaurar todos tus datos', dato: a.ultimaCopia || '', s: 'ajustes' })}
      ${fila({ href: '#ajustes/version', i: 'info', titulo: 'Versión de la app', desc: 'Ver la versión y buscar actualización', s: 'ajustes' })}
    </ul>`;
}

async function restaurar() {
  const f = await elegirArchivo('.json,application/json');
  if (!f) return;
  let datos;
  try { datos = JSON.parse(await f.text()); } catch { avisar('El archivo no es una copia válida'); return; }
  if (datos.app !== 'oposicion-pl') { avisar('El archivo no es una copia de esta app'); return; }
  const fecha = datos.fecha ? fechaCorta(datos.fecha.slice(0, 10)) : '¿?';
  if (!(await confirmar(`Copia del ${fecha}: ${datos.marcas?.length || 0} marcas, ${datos.preguntas?.length || 0} preguntas, ${datos.intentos?.length || 0} tests. Sustituirá TODO lo que hay ahora en este dispositivo.`, 'Restaurar'))) return;
  try {
    await importarTodo(datos);
    await cargarAjustes();
    if (!estado.ajustes.configurado) await cambiarAjustes({ configurado: true });
    aplicarApariencia();
    avisar('Copia restaurada');
    location.hash = '#hoy';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } catch (e) { avisar('No se ha podido restaurar: ' + e.message); }
}

// ---------- Sincronizar PC y móvil ----------
const cuando = iso => { if (!iso) return ''; const d = new Date(iso); return `${fechaCorta(iso.slice(0, 10))} a las ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

async function pintarSincro(el) {
  if (!el) return;
  const ult = await sincro.ultimaSincro();
  const h = sincro.hayCarpetas() ? await sincro.carpeta() : null;
  const permiso = h ? await sincro.permisoCarpeta() : null;
  el.innerHTML = `
    <h2 style="margin-top:0">Sincronizar PC y móvil</h2>
    <p class="peq">Sin servidor: los datos viajan en archivos dentro de una carpeta de tu nube (Google Drive, OneDrive…). Al juntar, no se pierde nada: gana el cambio más reciente y lo borrado sigue borrado. La forma de la pantalla (tamaño, colores) es de cada aparato.</p>
    ${sincro.hayCarpetas() ? `
      <h3>En este ordenador: automática</h3>
      ${h ? `<p>Carpeta: <strong>${esc(h.name)}</strong>${permiso === 'granted' ? ' · se sincroniza al abrir la app, al cambiar algo y al salir.' : ''}</p>
        ${permiso !== 'granted' ? '<div class="aviso-caja">El navegador pide permiso de nuevo para usar la carpeta. Pulsa «Sincronizar ahora».</div>' : ''}
        <div class="fila"><button class="btn principal" id="s-ahora">Sincronizar ahora</button><button class="btn" id="s-elegir">Cambiar carpeta</button><button class="btn-txt" id="s-olvidar">Dejar de sincronizar</button></div>`
      : `<p>Elige una carpeta que tu nube sincronice en este PC, por ejemplo <em>Google Drive\\Oposicion</em> u <em>OneDrive\\Oposicion</em>. La app guardará ahí <strong>oposicion-pl-sincro.json</strong> y leerá lo que dejes desde el móvil.</p>
        <button class="btn principal" id="s-elegir">Elegir carpeta</button>`}
      <details style="margin-top:.6rem"><summary style="cursor:pointer">Hacerlo a mano (como en el móvil)</summary>${manual()}</details>`
    : `<h3>En este aparato: con dos botones</h3>${manual()}`}
    <p class="peq" id="s-estado">${ult ? `Última sincronización: ${cuando(ult.fecha)}${ult.traidos ? ` · ${ult.traidos} cambios recibidos` : ' · sin cambios nuevos'}.` : 'Aún no has sincronizado.'}${ult?.enviado ? ` Último envío: ${cuando(ult.enviado)}.` : ''}</p>`;

  const est = el.querySelector('#s-estado');
  const hecho = r => {
    avisar(r.traidos ? `Sincronizado: ${r.traidos} cambios recibidos` : 'Sincronizado: no había cambios nuevos');
    if (r.traidos) window.dispatchEvent(new HashChangeEvent('hashchange')); else pintarSincro(el);
  };
  const fallo = e => { if (e?.name !== 'AbortError') { est.textContent = 'No se ha podido sincronizar: ' + (e?.message || e); avisar('No se ha podido sincronizar'); } };
  el.querySelector('#s-elegir')?.addEventListener('click', async () => {
    try { const r = await sincro.elegirCarpeta(); if (r.estado === 'ok') hecho(r); else pintarSincro(el); } catch (e) { fallo(e); }
  });
  el.querySelector('#s-ahora')?.addEventListener('click', async () => {
    est.textContent = 'Sincronizando…';
    try { const r = await sincro.sincronizarCarpeta({ pedirPermiso: true }); if (r.estado === 'ok') hecho(r); else { est.textContent = 'Sin permiso para usar la carpeta.'; } } catch (e) { fallo(e); }
  });
  el.querySelector('#s-olvidar')?.addEventListener('click', async () => {
    if (!await confirmar('Este ordenador dejará de sincronizar. No se borra nada, ni aquí ni en la carpeta.', 'Dejar de sincronizar')) return;
    await sincro.olvidarCarpeta(); pintarSincro(el);
  });
  el.querySelector('#s-traer')?.addEventListener('click', async () => {
    const f = await elegirArchivo('.json,application/json');
    if (!f) return;
    est.textContent = 'Juntando…';
    try { const r = await sincro.traerArchivo(f); hecho(r); } catch (e) { fallo(e); }
  });
  el.querySelector('#s-enviar')?.addEventListener('click', async () => {
    try {
      const r = await sincro.enviarArchivo();
      if (r) avisar(r.compartido ? 'Elige tu nube y guárdalo en la carpeta de la oposición' : `Descargado ${r.nombre}: muévelo a la carpeta de la oposición`);
      pintarSincro(el);
    } catch (e) { fallo(e); }
  });
}

const manual = () => `
  <ol class="peq" style="padding-left:1.2rem">
    <li><strong>Traer:</strong> abre el archivo <em>oposicion-pl-sincro.json</em> de la carpeta (en el selector, entra en Drive o OneDrive). Lo de ese archivo se junta con lo de aquí.</li>
    <li><strong>Enviar:</strong> crea un archivo con lo de aquí; guárdalo en la misma carpeta (Compartir → Drive/OneDrive). El PC lo recoge la próxima vez que se abra.</li>
  </ol>
  <p class="peq">Haz «Traer» al empezar a usar este aparato y «Enviar» al terminar.</p>
  <div class="fila"><button class="btn principal" id="s-traer">Traer</button><button class="btn" id="s-enviar">Enviar</button></div>`;

// ---------- Versión: la instalada es el nombre de la caché del service worker (p. ej. «v6-2026-12-15») ----------
const leerVersion = v => { const m = /^v(\d+)-(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? { n: Number(m[1]), txt: `Versión ${m[1]} · ${m[4]}/${m[3]}/${m[2]}` } : null; };
async function versionInstalada() {
  if (!('caches' in window)) return null;
  return leerVersion((await caches.keys()).filter(k => /^v\d+-/.test(k)).sort((a, b) => leerVersion(b).n - leerVersion(a).n)[0]);
}
async function versionPublicada() {
  const txt = await fetch('sw.js', { cache: 'no-store' }).then(r => r.ok ? r.text() : '');
  return leerVersion(/const VERSION = '([^']+)'/.exec(txt)?.[1]);
}
async function pintarVersion(main) {
  const el = main.querySelector('#version-txt'), boton = main.querySelector('#buscar-act');
  const inst = await versionInstalada().catch(() => null);
  el.innerHTML = inst ? `Tienes la <strong>${esc(inst.txt)}</strong>.` : 'Versión sin instalar en este aparato (se instala al abrirla desde internet).';
  boton.onclick = async () => {
    boton.disabled = true; boton.textContent = 'Buscando…';
    try {
      const pub = await versionPublicada();
      if (!pub) throw new Error();
      if (inst && pub.n <= inst.n) { avisar('Ya tienes la última versión'); boton.disabled = false; boton.textContent = 'Buscar actualización'; return; }
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) {
        await reg.update();
        // el service worker nuevo se activa solo; se recarga cuando toma el control (o a los 4 s como mucho)
        await new Promise(ok => { navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }); setTimeout(ok, 4000); });
      }
      avisar(`Actualizando a la ${pub.txt}…`);
      setTimeout(() => location.reload(), 600);
    } catch {
      avisar('Sin conexión: no se puede comprobar ahora'); boton.disabled = false; boton.textContent = 'Buscar actualización';
    }
  };
}
