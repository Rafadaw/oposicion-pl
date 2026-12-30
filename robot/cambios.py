"""Registro de cambios de los temas (web/contenido/cambios.json), para corregir a mano los que estén impresos.

  python robot/cambios.py          Comprueba que no falta nada: si se deshacen los cambios apuntados, cada tema tiene que quedar
                                   igual que el que se publicó el 15/12/2026. GitHub lo pasa antes de publicar la app.
  python robot/cambios.py anotar   Apunta en la versión que diga web/sw.js lo que ha cambiado en los temas y aún no está en el
                                   registro. Después hay que escribir a mano el título, el motivo y la fuente de cada cambio.

robot/temas-impresos.json guarda la huella de aquellos 40 temas y dónde empieza cada página del PDF que los llevaba todos.
Solo usa Python, sin instalar nada."""
import difflib
import hashlib
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
REGISTRO = RAIZ / 'web/contenido/cambios.json'
BASE = json.loads((RAIZ / 'robot/temas-impresos.json').read_text(encoding='utf-8'))
POR_ESCRIBIR = ('titulo', 'motivo', 'fuente', 'enlace')


def archivo(n):
    return f'web/contenido/tema-{n:02d}.md'


def cuerpo(md):
    """El texto del tema, sin el comentario de cabecera (fecha de revisión y normas)"""
    return re.sub(r'(?s)<!--.*?-->', '', md.replace('\r', '')).strip()


def huella(texto):
    return hashlib.sha256(texto.encode()).hexdigest()[:16]


def leer(n):
    """Texto del tema y su fecha «Revisado»"""
    md = (RAIZ / archivo(n)).read_text(encoding='utf-8')
    return cuerpo(md), re.search(r'Revisado:\s*(\d{4}-\d\d-\d\d)', md).group(1)


def version_app():
    m = re.search(r"VERSION = 'v(\d+)-(\d{4}-\d\d-\d\d)'", (RAIZ / 'web/sw.js').read_text(encoding='utf-8'))
    return int(m.group(1)), m.group(2)


def del_tema(reg, n):
    """Los cambios de un tema, del más nuevo al más antiguo"""
    return [c for v in reg['versiones'] for c in reversed(v['temas']) if c['tema'] == n]


# ---------- Dónde está un cambio ----------
def iguales_delante(a, b):
    k = 0
    while k < min(len(a), len(b)) and a[k] == b[k]:
        k += 1
    return k


def apartado(texto, pos):
    """Títulos (## y ###) bajo los que queda una posición del texto"""
    sal = []
    for m in re.finditer(r'(?m)^(#{2,3})\s+(.+)$', texto[:pos]):
        sal = [m.group(2)] if m.group(1) == '##' else sal[:1] + [m.group(2)]
    return sal


def pagina(n, original, c):
    """Página del PDF de los 40 temas en la que hay que hacer la corrección (None si esa línea ya había cambiado antes)"""
    pos = original.find(c['antes'])
    if pos < 0:
        return None
    t = original[:pos + max(1, iguales_delante(c['antes'], c['ahora']))]
    t = re.sub(r'(?m)^\|\s*:?-{3,}.*$|^\s*\d+\.\s+', '', t)                       # rayas de las tablas y números de las listas
    t = re.sub(r'\[([^\]]+)\]\(https?://[^)\s]*\)?', r'\1', t)                     # de los enlaces, solo el texto
    letras = sum(x.isalnum() for x in unicodedata.normalize('NFKC', t))
    b = BASE['temas'][str(n)]
    return b['pagina'] + sum(corte < letras for corte in b['cortes'])


# ---------- Comprobar ----------
def comprobar(reg):
    fallos, ids = [], set()
    num, fecha = version_app()
    vs = reg['versiones']
    if not vs or (vs[0]['version'], vs[0]['fecha']) != (num, fecha):
        fallos.append(f'La app es la versión {num} ({fecha}) y no tiene su apartado en el registro: apúntala, aunque no cambie ningún tema')
    if [v['version'] for v in vs] != sorted({v['version'] for v in vs}, reverse=True):
        fallos.append('Las versiones tienen que ir de la más nueva a la más antigua, sin repetir')
    for v in vs:
        if not v['temas'] and not v.get('app'):
            fallos.append(f"Versión {v['version']}: está vacía")
        if v.get('iguales') and not (v['iguales'].get('temas') and v['iguales'].get('motivo')):
            fallos.append(f"Versión {v['version']}: a «iguales» le faltan los temas o el motivo")
        for c in v['temas']:
            falta = [k for k in POR_ESCRIBIR if not c.get(k)]
            if falta:
                fallos.append(f"Cambio {c['id']}: falta por escribir {', '.join(falta)}")
            if c.get('enlace') and not c['enlace'].startswith('https://'):
                fallos.append(f"Cambio {c['id']}: el enlace tiene que empezar por https://")
            if c['id'] in ids:
                fallos.append(f"Cambio {c['id']}: el identificador está repetido")
            ids.add(c['id'])
    for n in range(1, 41):
        texto, revisado = leer(n)
        entero = True
        for c in del_tema(reg, n):
            if c['antes'] == c['ahora'] or texto.count(c['ahora']) != 1:
                fallos.append(f"Tema {n}, cambio {c['id']}: lo que pone en «ahora» no está tal cual en el tema (o está repetido)")
                entero = False
                break
            pos = texto.index(c['ahora']) + iguales_delante(c['antes'], c['ahora'])
            if c['donde'] != apartado(texto, pos):
                fallos.append(f"Tema {n}, cambio {c['id']}: está en {apartado(texto, pos)}")
            texto = texto.replace(c['ahora'], c['antes'])
        if entero and huella(texto) != BASE['temas'][str(n)]['huella']:
            fallos.append(f'Tema {n}: ha cambiado y no está apuntado. Pasa «python robot/cambios.py anotar»')
        elif entero:
            fallos += [f"Tema {n}, cambio {c['id']}: es la página {p}" for c in del_tema(reg, n) if (p := pagina(n, texto, c)) and p != c.get('pagina')]
        debe = next((v['fecha'] for v in vs if any(c['tema'] == n for c in v['temas']) or n in v.get('iguales', {}).get('temas', [])), BASE['revisado'])
        if revisado != debe:
            fallos.append(f'Tema {n}: pone «Revisado: {revisado}» y según el registro es {debe}')
    return fallos


# ---------- Anotar ----------
def anotar(reg):
    num, fecha = version_app()
    if not reg['versiones'] or reg['versiones'][0]['version'] != num:
        reg['versiones'].insert(0, {'version': num, 'fecha': fecha, 'temas': [], 'app': []})
    version, nuevos = reg['versiones'][0], []
    for n in range(1, 41):
        original = cuerpo(subprocess.run(['git', 'show', f"{BASE['commit']}:{archivo(n)}"], cwd=RAIZ, capture_output=True, check=True).stdout.decode('utf-8'))
        viejo = original                            # el tema como lo conoce el registro
        for c in reversed(del_tema(reg, n)):
            viejo = viejo.replace(c['antes'], c['ahora'])
        nuevo = leer(n)[0]
        a, b = viejo.split('\n'), nuevo.split('\n')
        for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
            if op == 'equal':
                continue
            pares = zip(range(i1, i2), range(j1, j2)) if i2 - i1 == j2 - j1 else None        # líneas que cambian una a una: un cambio cada una
            for i, i_, j, j_ in ([(x, x + 1, y, y + 1) for x, y in pares] if pares else [(i1, i2, j1, j2)]):
                antes, ahora = '\n'.join(a[i:i_]), '\n'.join(b[j:j_])
                # Lo que solo se añade o se quita lleva también la línea anterior, para saber dónde va
                while not (antes.strip() and ahora.strip() and viejo.count(antes) == 1 and nuevo.count(ahora) == 1):
                    if i and j:
                        i, j = i - 1, j - 1
                    else:
                        i_, j_ = i_ + 1, j_ + 1
                    antes, ahora = '\n'.join(a[i:i_]), '\n'.join(b[j:j_])
                if antes == ahora:
                    continue
                c = {'id': f"{num}-{n}-{1 + sum(x['tema'] == n for x in version['temas'])}", 'tema': n, 'titulo': '',
                     'donde': apartado(nuevo, nuevo.index(ahora) + iguales_delante(antes, ahora)), 'antes': antes, 'ahora': ahora, 'motivo': '', 'fuente': '', 'enlace': ''}
                # Si esa línea ya cambió antes, está en la misma página que entonces
                if p := pagina(n, original, c) or next((x.get('pagina') for x in del_tema(reg, n) if x['ahora'] in antes or antes in x['ahora']), None):
                    c['pagina'] = p
                version['temas'].append(c)
                nuevos.append(c['id'])
    REGISTRO.write_text(json.dumps(reg, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    return nuevos


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    registro = json.loads(REGISTRO.read_text(encoding='utf-8')) if REGISTRO.exists() else {'desde': BASE['fecha'], 'paginas': BASE['paginas'], 'versiones': []}
    if sys.argv[1:] == ['anotar']:
        hechos = anotar(registro)
        print(f"Apuntados: {', '.join(hechos)}. Escribe su título, motivo, fuente y enlace en web/contenido/cambios.json" if hechos else 'No hay nada nuevo que apuntar')
    problemas = comprobar(registro)
    print('\n'.join(problemas) if problemas else f"Registro de cambios completo: {sum(len(v['temas']) for v in registro['versiones'])} en los temas desde el 15/12/2026")
    sys.exit(bool(problemas))
