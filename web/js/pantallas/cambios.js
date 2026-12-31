// Cambios en los temas: lista por versiones, con lo que hay que tachar o escribir en los temas impresos, y hoja para imprimirla
import { esc, fechaCorta, hoyISO, avisar } from '../util.js';
import { cabecera, pastilla } from '../vista.js';
import { registro, cambios, corregido, marcarCorregido, comparar } from '../cambios.js';
import { leyesSinRecoger } from '../novedades.js';

const enLista = ns => ns.length > 1 ? `temas ${ns.slice(0, -1).join(', ')} y ${ns.at(-1)}` : `tema ${ns[0]}`;
const fuente = c => `<a href="${esc(c.enlace)}" target="_blank" rel="noopener">${esc(c.fuente)}</a>`;

// Las piezas que comparten la pantalla y la hoja
const queHacer = d => d.quita && d.pone ? 'Cambia lo tachado por lo subrayado:' : d.pone ? 'Añade lo subrayado:' : 'Quita lo tachado:';
const texto = d => [esc(d.delante), d.quita && `<del>${esc(d.quita)}</del>`, d.pone && `<ins>${esc(d.pone)}</ins>`, esc(d.detras)].filter(Boolean).join(' ');
const donde = (c, r) => `${c.pagina ? `<strong>Página ${c.pagina}</strong> del PDF con los 40 temas (${r.paginas} páginas) · ` : ''}${c.donde.map(esc).join(' › ')}`;
const sinCambios = v => v.iguales ? `<p><strong>Revisados y sin cambios:</strong> ${enLista(v.iguales.temas)}. ${esc(v.iguales.motivo)}</p>` : '';

const ficha = (c, r, abrir) => {
  const d = comparar(c.antes, c.ahora), hecho = corregido(c);
  return `<details class="tarjeta cambio" data-tema="${c.tema}" ${abrir ? 'open' : ''}>
    <summary><span class="fila"><span class="chip-serie"><i></i>Tema ${c.tema}</span><span class="estado-mini ${hecho ? 'good' : 'warn'}">${hecho ? 'Corregido' : 'Por corregir'}</span></span>
      <h2>${esc(c.titulo)}</h2></summary>
    <p class="peq">${donde(c, r)}</p>
    <p><strong>${queHacer(d)}</strong></p>
    <blockquote>${texto(d)}</blockquote>
    <p>${esc(c.motivo)} ${fuente(c)}</p>
    <label class="fila"><input type="checkbox" data-id="${esc(c.id)}" ${hecho ? 'checked' : ''}> <span>Ya lo he corregido en mis temas impresos</span></label>
    <p class="fila"><a class="btn chico" href="#tema/${c.tema}">Ver el tema</a><a class="btn chico" href="#imprimir/${c.tema}/completo/sin-apuntes">Imprimir el tema corregido</a></p>
  </details>`;
};

export async function pantalla(main, params = [], anterior = '', nueva = true) {
  const r = await registro();
  const leyes = leyesSinRecoger();
  main.innerHTML = `
    ${cabecera({ titulo: 'Cambios en los temas', sub: `Desde los que se publicaron el ${fechaCorta(r.desde || hoyISO())}`, volver: '#estudiar', textoVolver: 'Volver a Estudiar',
      accion: cambios().length ? pastilla({ href: '#imprimir/cambios', i: 'documento', texto: 'Imprimir' }) : '', s: 'estudiar' })}
    <p>Para corregir los temas que tengas impresos. Si tu copia no lleva fecha arriba, le faltan todos estos cambios. Si la lleva, solo los posteriores.</p>
    ${leyes.length ? `<div class="aviso-caja"><strong>Leyes que han cambiado y aún no están en los temas.</strong> Tenlo en cuenta al estudiarlos:
      <ul>${leyes.map(x => `<li><a href="${esc(x.enlace)}" target="_blank" rel="noopener">${esc(x.titulo)}</a> (${fechaCorta(x.fecha)}, ${enLista(x.temas)}). ${esc(x.texto)}</li>`).join('')}</ul></div>` : ''}
    ${r.versiones.map(v => `<p class="titulo-grupo">Versión ${v.version} · ${fechaCorta(v.fecha)}</p>
      ${v.temas.map(c => ficha(c, r, !corregido(c) || c.tema === Number(params[0]))).join('')}
      <section class="tarjeta cambio">${v.temas.length || v.iguales ? '' : '<p>Los temas no cambian.</p>'}${sinCambios(v)}
        ${v.app?.length ? `<p><strong>En la app:</strong></p><ul>${v.app.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</section>`).join('')
      || '<p class="vacio">No se ha podido cargar la lista de cambios. Comprueba la conexión.</p>'}
    ${r.versiones.length ? `<p class="peq">Antes de la versión ${r.versiones.at(-1).version}, los 40 temas estaban como se publicaron el ${fechaCorta(r.desde)}.</p>` : ''}`;

  main.querySelectorAll('[data-id]').forEach(x => x.onchange = async () => {
    await marcarCorregido(x.dataset.id, x.checked);
    const p = x.closest('details').querySelector('.estado-mini');
    p.textContent = x.checked ? 'Corregido' : 'Por corregir';
    p.className = `estado-mini ${x.checked ? 'good' : 'warn'}`;
    avisar(x.checked ? 'Marcado como corregido' : 'Marcado como pendiente');
  });
  if (params[0] && nueva) main.querySelector(`[data-tema="${Number(params[0])}"]`)?.scrollIntoView();
}

// Hoja para guardar con los temas impresos: todos los cambios, con una casilla para ir marcándolos a mano
export async function hoja(main) {
  const r = await registro();
  if (!main.isConnected) return;
  document.title = 'Cambios en los temas - Oposición PL';
  main.innerHTML = `
    <div class="no-imprimir">
      <p class="volver"><a href="#cambios">‹ Volver</a></p>
      <section class="tarjeta">
        <h1 style="font-size:1.3rem;margin-top:0">Hoja de cambios</h1>
        <p class="peq">Se abre la ventana de imprimir: elige tu impresora, o «Guardar como PDF».</p>
        <button class="btn principal" id="imprimir">Imprimir</button>
      </section>
      <p class="peq">Vista previa:</p>
    </div>
    <div class="imp">
      <p class="imp-gris">Oposición a agente de Policía Local · hoja del ${fechaCorta(hoyISO())}</p>
      <h1>Cambios en los temas</h1>
      <p>Respecto a los temas publicados el ${fechaCorta(r.desde || hoyISO())}. Los impresos después llevan su fecha arriba: les faltan solo los cambios posteriores.</p>
      ${cambios().map(c => {
        const d = comparar(c.antes, c.ahora);
        return `<article class="imp-cambio"><h3>☐ Tema ${c.tema}. ${esc(c.titulo)}</h3>
          <p class="imp-gris">${donde(c, r)}</p>
          <p><strong>${queHacer(d)}</strong> ${texto(d)}</p>
          <p>${esc(c.motivo)} (${esc(c.fuente)}. Apuntado el ${fechaCorta(c.fecha)}, versión ${c.version})</p></article>`;
      }).join('')}
      ${r.versiones.map(sinCambios).join('')}
    </div>`;
  main.querySelector('#imprimir').onclick = () => window.print();
}
