#!/usr/bin/env python3
"""Buscador de novedades de Oposición PL.

Lo ejecuta GitHub dos veces al día (.github/workflows/novedades.yml). Lee boletines y webs oficiales y deja dos archivos:

  novedades.json   lo que lee la app: convocatorias detectadas, noticias, leyes del temario que cambian y cómo ha ido cada fuente
  estado.json      su memoria: lo que ya ha leído, para no volver a pedirlo

Solo usa la biblioteca estándar de Python, sin claves ni contraseñas, y antes de entrar en una web mira si su robots.txt lo permite.
No usa inteligencia artificial: son reglas fijas, así que puede equivocarse o saltarse algo. Por eso todo lleva su enlace
oficial y la app lo marca como «detectada automáticamente».

Uso:  python robot/novedades.py --salida carpeta [--dias 120] [--solo boe,dogv] [--sin-red]
"""
import argparse
import concurrent.futures as cf
import datetime as dt
import glob
import html
import http.cookiejar
import json
import os
import re
import sys
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = 'Mozilla/5.0 (compatible; lector-novedades-oposicion/1.0)'
DIAS_PRIMERA_VEZ = 120      # cuánto mira hacia atrás la primera vez
DIAS_NOTICIAS = 90          # antigüedad máxima de las noticias
DIAS_MEMORIA = 540          # cuánto se recuerda un anuncio
MI_FICHA = 'opo-valencia-2026'      # la oposición que se prepara con la app


# ===================== Pedir páginas, sin agobiar a nadie =====================
class Fallo(Exception):
    """La fuente no ha respondido como se esperaba (el texto se enseña en la app)."""


class NoExiste(Fallo):
    pass


CAMBIADA = 'la página ha cambiado de forma'
PAUSA = {'www.boe.es': 0.15, 'avsre.gva.es': 1.5}   # segundos entre peticiones a la misma web (las demás, 0,4)
_turno, _reglas, _cerrojo = {}, {}, threading.RLock()


def _descargar(url, cuerpo=None, cabeceras=None, abridor=None, intentos=3):
    host = urllib.parse.urlsplit(url).hostname
    motivo = ''
    for i in range(intentos):
        with _cerrojo:
            ahora = time.monotonic()
            cuando = max(ahora, _turno.get(host, 0))
            _turno[host] = cuando + PAUSA.get(host, 0.4)
        time.sleep(max(0, cuando - ahora))
        try:
            pet = urllib.request.Request(url, data=cuerpo, headers={'User-Agent': UA, 'Accept-Language': 'es', **(cabeceras or {})})
            with (abridor.open if abridor else urllib.request.urlopen)(pet, timeout=40) as r:
                return r.read(), r.url
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                raise NoExiste('esa página no existe') from None
            if e.code in (401, 403, 451):
                raise Fallo(f'la web no deja entrar (error {e.code})') from None
            motivo = f'error {e.code} de la web'
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            motivo = 'fallo de su certificado de seguridad' if 'CERTIFICATE' in str(e) else 'la web no responde'
        time.sleep(2 * (i + 1))
    raise Fallo(motivo)


def leer_robots(t):
    """Reglas de un robots.txt para un programa cualquiera: {principio de ruta: ¿se puede?} y las que llevan comodines"""
    fijas, comodines, agentes, en_reglas = {}, [], set(), False
    for linea in t.splitlines():
        clave, _, valor = linea.split('#')[0].partition(':')
        clave, valor = clave.strip().lower(), valor.strip()
        if clave == 'user-agent':
            if en_reglas:
                agentes, en_reglas = set(), False
            agentes.add(valor.lower())
        elif clave in ('allow', 'disallow'):
            en_reglas = True
            if valor and agentes & {'*', 'lector-novedades-oposicion'}:
                if '*' in valor or valor.endswith('$'):
                    patron = re.escape(valor.rstrip('$')).replace(r'\*', '.*') + ('$' if valor.endswith('$') else '')
                    comodines.append((re.compile(patron), len(valor), clave == 'allow'))
                else:
                    fijas[valor] = clave == 'allow' or fijas.get(valor, False)
    return fijas, comodines


def permite(reglas, ruta):
    """Gana la regla más larga; si empatan, la que deja"""
    fijas, comodines = reglas
    casos = [(n, fijas[ruta[:n]]) for n in range(1, len(ruta) + 1) if ruta[:n] in fijas]
    casos += [(largo, deja) for patron, largo, deja in comodines if patron.match(ruta)]
    return max(casos, default=(0, True))[1]


def pedir(url, cuerpo=None, cabeceras=None, abridor=None):
    u = urllib.parse.urlsplit(url)
    with _cerrojo:
        if u.hostname not in _reglas:
            try:
                robots = _descargar(f'{u.scheme}://{u.netloc}/robots.txt')[0].decode('utf-8', 'replace')
            except NoExiste:
                robots = ''
            _reglas[u.hostname] = leer_robots('' if robots.lstrip()[:1] == '<' else robots)    # hay webs que contestan con su portada
    if not permite(_reglas[u.hostname], u.path + ('?' + u.query if u.query else '')):
        raise Fallo('la web ya no permite programas automáticos en esa página')
    return _descargar(url, cuerpo, cabeceras, abridor)


def pedir_texto(url):
    return pedir(url)[0].decode('utf-8', 'replace')


def pedir_json(url, cuerpo=None):
    cab = {'Accept': 'application/json'}
    if cuerpo is not None:
        cuerpo, cab['Content-Type'] = json.dumps(cuerpo).encode(), 'application/json'
    try:
        return json.loads(pedir(url, cuerpo, cab)[0])
    except json.JSONDecodeError:
        raise Fallo('ha contestado algo que no se entiende') from None


class Visita:
    """Una visita a una web con formularios: guarda sus cookies mientras dura"""

    def __init__(self, url):
        self.abridor = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.html = self._ir(url)

    def _ir(self, url, campos=None, cabeceras=None):
        cuerpo = urllib.parse.urlencode(campos).encode() if campos is not None else None
        b, self.url = pedir(url, cuerpo, cabeceras, self.abridor)
        return b.decode('utf-8', 'replace')

    def formulario(self, marca):
        """El formulario de la página donde está «marca»: su texto, a dónde se envía y los campos ya rellenos"""
        i = self.html.find(marca)
        if i < 0:
            raise Fallo(CAMBIADA)
        f = self.html[self.html.rfind('<form', 0, i):self.html.find('</form>', i)]
        campos = {}
        for x in re.findall(r'<input[^>]*>', f):
            nombre, valor = re.search(r'\bname="([^"]+)"', x), re.search(r'\bvalue="([^"]*)"', x)
            if nombre and 'type="checkbox"' not in x:
                campos[nombre.group(1)] = html.unescape(valor.group(1)) if valor else ''
        return f, urllib.parse.urljoin(self.url, html.unescape(re.search(r'\baction="([^"]+)"', f).group(1))), campos

    def enviar(self, a, campos):
        self.html = self._ir(a, campos)

    def pulsar(self, a, campos, boton, repinta, extra=None):
        """Lo que hace la web al pulsar un botón que solo cambia un trozo de la página. Devuelve ese trozo"""
        return self._ir(a, {**campos, 'javax.faces.partial.ajax': 'true', 'javax.faces.source': boton, 'javax.faces.partial.execute': '@all',
                            'javax.faces.partial.render': repinta, boton: boton, **(extra or {})},
                        {'Faces-Request': 'partial/ajax', 'X-Requested-With': 'XMLHttpRequest'})


# ===================== Texto, números y fechas =====================
MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']


def sin_tildes(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')


def plano(s):
    """minúsculas, sin tildes y con espacios simples: para comparar"""
    return re.sub(r'\s+', ' ', sin_tildes(s or '').lower().replace('’', "'").replace('´', "'")).strip()


# Los anuncios salen en castellano o en valenciano. Para compararlos basta con cambiar las palabras que usan las reglas
_VAL = dict(p.split('=') for p in (
    'agent=agente agents=agentes auxiliars=auxiliares placa=plaza places=plazas lloc=puesto llocs=puestos borsa=bolsa borses=bolsas torn=turno lliure=libre mobilitat=movilidad '
    'promocio=promocion oposicio=oposicion concurs=concurso estabilitzacio=estabilizacion consolidacio=consolidacion proces=proceso selectiu=selectivo seleccio=seleccion provisio=provision '
    'relacio=relacion llista=lista llistes=listas llistat=listado llistats=listados admesos=admitidos admeses=admitidas exclosos=excluidos excloses=excluidas persones=personas i=y '
    'organ=organo tecnic=tecnico nomenament=nombramiento nomenaments=nombramientos practiques=practicas funcionari=funcionario modificacio=modificacion rectificacio=rectificacion '
    'correccio=correccion data=fecha dates=fechas exercici=ejercicio exercicis=ejercicios prova=prueba proves=pruebas realitzacio=realizacion comissio=comision serveis=servicios reglament=reglamento '
    'conveni=convenio cessio=cesion sense=sin efecte=efecto intendent=intendente comissari=comisario termini=plazo presentacio=presentacion sol·licituds=solicitudes solicituds=solicitudes '
    'instancies=instancias inscripcio=inscripcion admissio=admision dies=dias habils=habiles naturals=naturales publicacio=publicacion butlleti=boletin estat=estado per=por dues=dos quatre=cuatro '
    'cinc=cinco sis=seis set=siete vuit=ocho nou=nueve deu=diez onze=once dotze=doce tretze=trece quinze=quince vint=veinte').split())
_VAL_RE = re.compile(r"\b(?:" + '|'.join(sorted(map(re.escape, _VAL), key=len, reverse=True)) + r")\b")


def llano(t):
    """Como plano(), y además pasa a castellano las palabras valencianas que miran las reglas"""
    return _VAL_RE.sub(lambda m: _VAL[m.group()], plano(t)).replace("boletin oficial de l'estado", 'boletin oficial del estado')


def limpio(h):
    """de HTML a texto seguido"""
    h = re.sub(r'(?is)<(script|style)\b.*?</\1>', ' ', h or '')
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', h))).strip()


def lista(x):
    return x if isinstance(x, list) else [] if x is None else [x]


def iso(d):
    return d.isoformat()


def de_iso(s):
    return dt.date.fromisoformat(s)


def corta(f):
    return f'{f[8:]}/{f[5:7]}/{f[:4]}' if f else 'sin fecha'


def larga(f):
    d = de_iso(f)
    return f'{d.day} de {MESES[d.month - 1]} de {d.year}'


def dias_entre(a, b):
    return abs((de_iso(a) - de_iso(b)).days)


def fecha_de(t):
    """La primera fecha de un texto: «18 de diciembre de 2026», «18-12-2026», «18/12/2026» o «18.12.2026»"""
    m = re.search(r'(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+(?:de\s+|del\s+)?(\d{4})', plano(t))
    if m and m.group(2) in MESES:
        d, mes, a = int(m.group(1)), MESES.index(m.group(2)) + 1, int(m.group(3))
    else:
        m = re.search(r'\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b', t or '')
        if not m:
            return None
        d, mes, a = map(int, m.groups())
    try:
        return iso(dt.date(a, mes, d))
    except ValueError:
        return None


_NUM = {n: i for i, n in enumerate('cero un dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho '
                                   'diecinueve veinte veintiun veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve'.split())}
_NUM.update(una=1, uno=1, veintiuna=21, veintiuno=21, treinta=30, cuarenta=40, cincuenta=50, sesenta=60, setenta=70, ochenta=80, noventa=90,
            cien=100, ciento=100, doscientas=200, doscientos=200, trescientas=300, trescientos=300)
_PAL = '|'.join(sorted(_NUM, key=len, reverse=True))
NUM = rf'(?:\d{{1,3}}|(?:{_PAL})(?:(?: y)? (?:{_PAL}))*)'      # un número en cifra o en letra


def numero(t):
    t = plano(t)
    if t.isdigit():
        return int(t)
    partes = [p for p in t.split() if p != 'y']
    return sum(_NUM[p] for p in partes) or None if partes and all(p in _NUM for p in partes) else None


# ---------- Plazos ----------
def _pascua(a):
    g, c = a % 19, a // 100
    h = (c - c // 4 - (8 * c + 13) // 25 + 19 * g + 15) % 30
    i = h - h // 28 * (1 - h // 28 * (29 // (h + 1)) * ((21 - g) // 11))
    d = i - (a + a // 4 + i + 2 - c + c // 4) % 7
    mes = 3 + (d + 40) // 44
    return dt.date(a, mes, d + 28 - 31 * (mes // 4))


def es_habil(d):
    """Solo cuenta como festivos los nacionales. Si hay uno autonómico o local de por medio, el plazo real acaba DESPUÉS:
    la fecha calculada peca de prudente, nunca de tardía."""
    fijos = {(1, 1), (1, 6), (5, 1), (8, 15), (10, 12), (11, 1), (12, 6), (12, 8), (12, 25)}
    return d.weekday() < 5 and (d.month, d.day) not in fijos and d != _pascua(d.year) - dt.timedelta(2)


def fin_plazo(publicado, dias, naturales=False):
    """Último día de un plazo que empieza al día siguiente de publicarse (Ley 39/2015, art. 30)"""
    d, un_dia = de_iso(publicado), dt.timedelta(1)
    if naturales:
        d += un_dia * dias
        while not es_habil(d):
            d += un_dia
    else:
        while dias:
            d += un_dia
            dias -= es_habil(d)
    return iso(d)


def leer_plazo(texto):
    """«El plazo de presentación de solicitudes será de diez días hábiles a contar desde el siguiente al de la publicación … en el BOE»"""
    p = llano(texto)
    dias = rf'\b({NUM}) ?(?:\([^)]*\) ?)?dias( habiles| naturales)?(?=(.{{0,260}}))'
    frases = [m for patron in (r'plazo (?:de|para)(?: la)? (?:presenta|inscrip|admision)[^.]{0,140}?', r'(?:solicitud(?:es)?|instancias?)[^.]{0,200}?plazo (?:maximo |improrrogable )?de ')
              for m in re.finditer(patron + dias, p)]
    # Los días para corregir la solicitud o para reclamar no son el plazo de inscripción
    m = next((m for m in frases if numero(m.group(1)) and not re.search(r'subsan|alegaci|reclamaci|recurso', m.group() + m.group(3)[:90])), None)
    if not m:
        return None
    donde = [(m.group(3).find(k), v) for k, v in (('boletin oficial del estado', 'BOE'), ('boe', 'BOE'), ('boletin oficial de la provincia', 'BOP'), ('bop', 'BOP'),
                                                   ('oficial de la generalitat', 'DOGV'), ('dogv', 'DOGV'), ('tablon', 'el tablón')) if k in m.group(3)]
    return {'dias': numero(m.group(1)), 'naturales': (m.group(2) or '').strip() == 'naturales', 'desde': min(donde)[1] if donde else None}


# ---------- Municipios ----------
# Nombres que cambian de un idioma a otro (cada boletín usa uno, otro o los dos)
ALIAS = {'alacant': 'alicante', 'castello de la plana': 'castellon de la plana', 'castello': 'castellon de la plana', 'castellon': 'castellon de la plana',
         'elx': 'elche', 'sagunt': 'sagunto', 'xativa': 'jativa', 'borriana': 'burriana', 'vila-real': 'villarreal', 'vila real': 'villarreal', 'alcoi': 'alcoy',
         'xabia': 'javea', 'xixona': 'jijona', 'monover': 'monovar', 'vila joiosa': 'villajoyosa', 'puig de santa maria': 'puig', 'calp': 'calpe', 'oriola': 'orihuela',
         'sant vicent del raspeig': 'san vicente del raspeig', 'xilxes': 'chilches', 'vinaros': 'vinaroz', 'orpesa': 'oropesa del mar', 'oropesa': 'oropesa del mar',
         'benicassim': 'benicasim', 'sant antoni de benaixeve': 'san antonio de benageber', 'riba-roja de turia': 'ribarroja del turia', 'montroi': 'montroy',
         'moixent': 'mogente', 'alboraia': 'alboraya', 'la nucia': 'nucia', 'sant joan d\'alacant': 'san juan de alicante', 'peniscola': 'peniscola'}
ARTICULO = r"(?:(?:el|la|los|las|els|les|lo)\s+|l')"


def municipio(org):
    """«Ayuntamiento de Eliana, l'», «Ajuntament de L’Eliana»… → {'eliana'}; con nombre doble devuelve los dos"""
    p = re.sub(r'\(.*?\)', ' ', plano(org))
    claves = set()
    for parte in re.split(r'/|, (?=ajuntament|ayuntamiento)', p):
        parte = re.sub(r"^\W*(?:excmo\.? |ilmo\.? )?(?:ajuntament|ayuntamiento) (?:de(?=l )|de |d')?", '', parte.strip())
        parte = re.sub(r"^l (?=\w)", 'el ', parte)                                   # «del Genovés» → «el genovés»
        parte = re.sub(r",\s*(?:el|la|los|las|els|les|lo|l')\s*$", '', parte)
        parte = re.sub('^' + ARTICULO, '', parte.strip())
        parte = re.sub(r'\s+', ' ', re.sub(r"[^a-z' \-]", ' ', parte)).strip(" '-")
        if parte:
            claves.add(ALIAS.get(parte, parte))
    return claves


def nombre_bonito(org):
    """«Ayuntamiento de Eliana, l'» → «Ayuntamiento de L'Eliana»; «AJUNTAMENT D'ONDA» → «Ajuntament d'Onda»"""
    org = re.split(r', (?=Ajuntament|Ayuntamiento)', re.sub(r'\s+', ' ', org).strip(' .').replace('’', "'"))[0]
    if org.isupper():
        menores = {'De', 'Del', 'La', 'El', 'Els', 'Les', 'Los', 'Las', 'I', 'Y', 'Lo'}
        org = ' '.join(w.lower() if i and w in menores else w for i, w in enumerate(re.sub(r"\b([DL])'(\w)", lambda m: m.group(1).lower() + "'" + m.group(2).upper(), org.title()).split()))
    m = re.match(r"^(Ajuntament|Ayuntamiento) de (.+?),\s*(el|la|los|las|els|les|l')$", org, re.I)
    if m:
        org = f"{m.group(1)} de {m.group(3).capitalize()}{'' if m.group(3).endswith(chr(39)) else ' '}{m.group(2)}"
    return org


PROVINCIAS = {'valencia': 'Valencia', 'alicante': 'Alicante', 'alacant': 'Alicante', 'castellon': 'Castellón', 'castello': 'Castellón'}


def provincia(t):
    m = re.search(r'\b(valencia|alicante|alacant|castellon|castello)\b', plano(t))
    return PROVINCIAS[m.group(1)] if m else None


# ---------- Qué dice un anuncio ----------
def puesto_policial(t):
    """'agente', 'auxiliar', 'mando' (oficial, inspector…) o None si no es de Policía Local"""
    p = llano(t)
    if not re.search(r'polici\w* (?:local|municipal)|guardia local|\b(?:agentes?|auxiliar(?:es)?) (?:de )?(?:la )?policia\b', p):
        return None
    if re.search(r'\bauxiliar(?:es)? (?:de|de la) polici', p):
        return 'auxiliar'
    if re.search(r'\bagentes?\b|escala basica', p):
        return 'agente'
    if re.search(r'\binspector|\boficial(?:a|as|es)?\b(?! de la (?:provincia|generalitat))|intendente|comisari|\bmandos?\b|escala (?:ejecutiva|tecnica|superior)', p):
        return 'mando'
    # «una plaza de Policía Local», «oposición Policía Local»: sin más detalle, es la categoría de entrada
    return 'agente' if re.search(r'(?:\bplazas?|\bpuestos?|\bbolsa(?: de (?:trabajo|empleo))?(?: temporal)?|\boposicion(?: libre)?|\bproceso selectivo|\bseleccion|\baspirantes|^) ?(?:de |para |a )?(?:la |el |un |una )?polici\w* local', p) else None


def turno_de(t):
    p = llano(t)
    if 'promocion interna' in p and 'libre' not in p:
        return 'interna'
    if 'movilidad' in p and 'libre' not in p:
        return 'movilidad'
    return 'estabilizacion' if re.search(r'estabilizacion|consolidacion', p) else 'libre'


def sistema_de(t):
    """El del turno libre: si el anuncio junta los dos turnos, el concurso suele ser el de movilidad"""
    p = llano(t)
    hay = [(m.start(), m.end(), m.group()) for m in re.finditer(r'\b(?:concurso[- ]oposicion|oposicion|concurso)\b', p)]
    if hay and 'movilidad' in p:            # el que se nombra más cerca de «libre», sin «movilidad» por medio
        # «oposición para el turno libre y concurso para el turno de movilidad»: ese concurso no cuenta
        hay = [h for h in hay if not re.match(r'(?: de meritos)?,? (?:para|por|de|en) (?:el |las? )?(?:plazas? reservadas? a |turno |sistema )?(?:de |por )?movilidad', p[h[1]:])]
        cerca = []
        for m in re.finditer(r'\blibre\b', p):
            for a, b, s in hay:
                entre = p[b:m.start()] if b <= m.start() else p[m.end():a]
                if len(entre) <= 60 and 'movilidad' not in entre:
                    cerca.append((len(entre), a, b, s))
        hay = [min(cerca)[1:]] if cerca else [h for h in hay if h[2] != 'concurso']
    return {'oposicion': 'oposición', 'concurso': 'concurso'}.get(hay[0][2], 'concurso-oposición') if hay else None


def bop_de(t):
    """«Boletín Oficial de la Provincia de Valencia» número 94, de 20 de mayo de 2026 → provincia, número y fecha"""
    m = re.search(r'boletin oficial de la provincia (?:de )?(\w+)\W{1,4}(?:num(?:ero|\.)?|n\.?\s?[ºo°]?\.?|nº)\s*(\d+)(.{0,60})', llano(t))
    return {'prov': PROVINCIAS.get(m.group(1)), 'num': int(m.group(2)), 'fecha': fecha_de(m.group(3))} if m else None


def turnos_de(t):
    """«(6 por el turno libre y 5 por movilidad)», «tres por turno libre y tres por movilidad»… → {'libre': 6, 'mov': 5}"""
    p, sal = llano(t), {}
    for k, patron in (('libre', r'(?:turno (?:de )?(?:acceso )?|oposicion |acceso )libre'), ('mov', r'(?:turno (?:de )?)?movilidad')):
        m = re.search(rf'\b({NUM}) (?:plazas? (?:de (?:agentes?(?: de (?:la )?policia local)?|policia local) )?|de ellas |vacantes? )?(?:por|en|de|mediante|para|al?|reservadas? a|corresponden? a?l?)(?: el| la)?(?: sistema de)? {patron}', p)
        if m and numero(m.group(1)):
            sal[k] = numero(m.group(1))
    return sal


# Lo que anuncia un título lo dice lo primero que nombra («la relación de personas admitidas, el tribunal y la fecha…» es una lista)
CLASES = (('bases', r'\bbases\b'),
          ('lista', r'\b(?:relacion|listas?|listados?) (?:provisional|definitiv|inicial|de (?:personas |aspirantes )*(?:admitid|aprobad))|personas (?:aspirantes )?admitidas|admitid\w+(?:/\w+)? ?(?:y|/) ?excluid'),
          ('tribunal', r'organo tecnico|tribunal|personal colaborador|asesor'),
          ('examen', r'\bfechas? (?:de|del|para|y)\b(?! \d)|primer(?:a)? (?:prueba|ejercicio)|segund[ao] (?:prueba|ejercicio)|pruebas? (?:de aptitud|fisicas?|psicotecnicas?)|inicio de la fase|realizacion (?:de )?(?:la |las |los |el |del )?(?:pruebas?|ejercicios?)'),
          ('nombramiento', r'nombramientos? (?:como|de|en|y) |en practicas|toma de posesion|nombra\w* (?:a|como|personal)'))
# Anuncios que no sirven a quien quiere entrar: puestos para quien ya es policía, reglamentos, convenios…
AJENO = r'comision(?:es)? de servicio|reglamento|convenio|cesion|condecoracion|normas reguladoras|subvencion|libre designacion|puestos? (?:n\.|n\.?º|num)|permuta|retribuci|gratificaci|relacion de puestos|videovigilancia'


def leer_titulo(t):
    """Clase de anuncio, puesto, turno, plazas y si es una bolsa. None si no interesa"""
    p, puesto = llano(t), puesto_policial(t)
    bolsa = bool(re.search(r'\bbolsas?\b', p))
    if puesto not in ('agente', 'auxiliar') or re.search(AJENO, p):
        return None
    # Los concursos y puestos de trabajo sin «plazas» ni turno libre son para quien ya es policía del ayuntamiento
    if not bolsa and re.search(r'puestos? de trabajo|\bconcurso\b', p) and not re.search(r'\bplazas?\b|\blibre\b|oposicion|propiedad|estabilizacion|consolidacion|nombramiento|carrera', p):
        return None
    turno = turno_de(t)
    if turno in ('interna', 'movilidad'):
        return None
    vistos = [(m.start(), c) for c, patron in CLASES for m in [re.search(patron, p)] if m]
    clase = min(vistos)[1] if vistos else 'bases' if re.search(r'convocatoria|proceso|selectiv|seleccion|provision|cobertura|ingreso|acceso|cubrir|proveer|bolsa', p) else None
    if not clase:
        return None
    if re.search(r'sin efecto|\banula|\bdesist', p):
        clase = 'correccion' if 'parcialmente' in p else 'anulacion'
    elif clase == 'bases' and (re.search(r'modific|rectific|correccion|ampliacion', p[:min(vistos)[0] if vistos else 200])
                               or re.search(r'acumulacion|adicionar|adicc?ion de|(?:ampliacion|incremento|aumento) (?:de |del )?(?:numero de )?plazas|reserva de (?:plazas para )?mujeres', p)):
        clase = 'correccion'
    m = re.search(rf'\btotal de ({NUM}) plazas\b', p) or re.search(rf'\b({NUM}) (?:nuev[ao]s? )?(?:plazas?|agentes?|puestos?)\b', p)
    n = numero(m.group(1)) if m else None
    # Es solo una bolsa si no dice cuántas plazas hay y lo primero que nombra es la bolsa
    return {'clase': clase, 'puesto': puesto, 'bolsa': bolsa, 'solo_bolsa': bolsa and not n and not re.search(r'\bplazas?\b', p[:p.find('bolsa')]), 'n': n,
            'estabilizacion': turno == 'estabilizacion', 'sistema': sistema_de(t), 'examen': bool(re.search(r'(?:fecha|realizacion)[^.]{0,70}(?:ejercicio|prueba|examen|oposicion)', p)), **turnos_de(t)}


def leer_a_secas(t):
    """«27 plazas de agente, oferta de 2024…», sin decir de qué: solo valdrá si ese ayuntamiento tiene una convocatoria de Policía Local en marcha"""
    p = llano(t)
    if 'polici' in p or not re.search(r'\bplazas de agentes?(?= ?(?:[,.;)]|$|incluid|correspond|vacante|mediante |por |en |pertenec|de la (?:escala|plantilla|oferta)))', p):
        return None
    datos = leer_titulo(re.sub(r'(?i)(plazas de agentes?)', r'\1 de la Policía Local', t))
    return datos and {**datos, 'dudoso': True}


# ===================== Fuentes =====================
# Cada una guarda en est[su nombre] lo que ha leído, ya resumido. Lo de después (juntar, ordenar) se rehace entero cada vez.

def desde_cuando(e, hoy, dias, repaso):
    """Primer día que hay que mirar: donde se quedó, con unos días de repaso por si algo se publicó tarde"""
    return min(hoy, de_iso(e['hasta']) - dt.timedelta(repaso) if e.get('hasta') else hoy - dt.timedelta(dias))


# ---------- BOE: apertura de plazos (datos abiertos) ----------
def fuente_boe(est, hoy, dias):
    e = est.setdefault('boe', {'hasta': None, 'anuncios': {}})
    d = desde_cuando(e, hoy, dias, 0)
    fechas = [d + dt.timedelta(i) for i in range((hoy - d).days + 1)]

    def sumario(f):
        try:
            return f, pedir_json(f'https://www.boe.es/datosabiertos/api/boe/sumario/{f:%Y%m%d}')
        except NoExiste:
            return f, None     # ese día no hubo BOE (o el de hoy aún no ha salido)

    with cf.ThreadPoolExecutor(6) as ex:
        sumarios = list(ex.map(sumario, fechas))
        ids = [i for _, s in sumarios if s for i in de_aqui(s) if i not in e['anuncios']]
        for i, r in zip(ids, ex.map(lambda i: leer_boe(pedir_texto(f'https://www.boe.es/diario_boe/txt.php?id={i}')), ids)):
            if r:
                e['anuncios'][i] = r
    e['hasta'] = iso(max([f for f, s in sumarios if s] or [d]))
    return f'{len(ids)} anuncios de ayuntamientos valencianos mirados'


def ayuntamiento_boe(titulo):
    """«…, del Ayuntamiento de L'Eliana (Valencia/València), referente a…» → nombre y provincia, si es de la Comunitat Valenciana"""
    m = re.search(r"\b(?:del|el) (?:Ayuntamiento|Ajuntament) (de |d'|del )([^(,]+?)\s*(?:\(([^)]*)\))?\s*,", titulo)
    if not m:
        return None
    nombre = ('El ' if m.group(1) == 'del ' else '') + m.group(2)
    if m.group(3):
        prov = provincia(m.group(3))
    else:       # las capitales van sin provincia detrás
        prov = {'valencia': 'Valencia', 'alicante': 'Alicante', 'castellon de la plana': 'Castellón'}.get(next(iter(municipio(nombre)), ''))
    return (f'Ayuntamiento de {nombre}', prov) if prov else None


def de_aqui(s):
    """Anuncios de oposiciones de ayuntamientos valencianos en el sumario de un día"""
    for dia in lista(s['data']['sumario'].get('diario')):
        for sec in lista(dia.get('seccion')):
            for dep in lista(sec.get('departamento')) if sec.get('codigo') == '2B' else []:
                if 'administracion local' in plano(dep.get('nombre')):
                    for it in lista(dep.get('item')) + [i for ep in lista(dep.get('epigrafe')) for i in lista(ep.get('item'))]:
                        if re.match(r'BOE-A-\d{4}-\d+$', it.get('identificador', '')) and ayuntamiento_boe(it.get('titulo', '')):
                            yield it['identificador']


def leer_boe(h):
    tit = re.search(r'(?s)class="documento-tit"[^>]*>(.*?)</h3>', h)
    pub = re.search(r'(?s)<dt>Publicado en:</dt>\s*<dd>(.*?)</dd>', h)
    cuerpo = re.search(r'(?s)<div id="textoxslt">(.*?)</div>', h)
    if not (tit and pub and cuerpo):
        raise Fallo(CAMBIADA)
    titulo, publicado = limpio(tit.group(1)), limpio(pub.group(1))
    parrafos = [limpio(p) for p in re.findall(r'(?s)<p[^>]*>(.*?)</p>', cuerpo.group(1))]
    texto = ' '.join(parrafos)
    org, prov = ayuntamiento_boe(titulo) or ('', None)
    comun = {'fecha': fecha_de(publicado), 'num': int(re.search(r'núm\.\s*(\d+)', publicado).group(1)), 'org': org, 'prov': prov, 'titulo': titulo, 'plazo': leer_plazo(texto)}
    if not puesto_policial(texto):
        # «Se abre un nuevo plazo para las plazas objeto de la rectificación…», sin decir cuáles: se sabrá por los boletines que cita
        return {**comun, 'clase': 'reapertura', 'citas': sorted(set(filter(None, map(fecha_de, re.findall(r'\d{1,2} de [a-z]+ de \d{4}', plano(texto))))))} if 'nuevo plazo' in plano(texto) else None
    puestos = []
    for p in parrafos:
        for m in re.finditer(rf'(?i)\b({NUM}) plazas? (?:de|del) (.+?)(?=[.;:] ?{NUM} plazas? (?:de|del) |$)', sin_tildes(p)):
            nombre = re.split(r',| pertenecient| vacante| de la plantilla| correspondient', m.group(2))[0]
            clase = puesto_policial(nombre) or (puesto_policial(m.group(2)) if re.match(r'(?i)agente', nombre) else None)
            if clase:
                puestos.append({'clase': clase, 'n': numero(m.group(1)), 'turno': turno_de(m.group(2)), 'sistema': sistema_de(m.group(2))})
    if not puestos:   # redacción distinta: al menos el puesto, sin inventar cuántas plazas son (los «puestos», sin plazas, son para quien ya es policía)
        if not re.search(r'\bplazas?\b', plano(texto)):
            return None
        puestos = [{'clase': puesto_policial(texto), 'n': None, 'turno': turno_de(texto), 'sistema': sistema_de(texto)}]
    p = plano(titulo)
    return {**comun, 'clase': 'correccion' if re.search(r'parcialmente|corrige|correccion|rectifica|modifica', p) else 'anulacion' if re.search(r'sin efecto|se anula|desist', p) else 'plazo',
            'puestos': puestos, 'bop': bop_de(texto)}


# ---------- DOGV: bases y otros anuncios de los ayuntamientos, y normas sobre policías locales ----------
DOGV = 'https://dogv.gva.es/dogv-portal'


def fuente_dogv(est, hoy, dias):
    e = est.setdefault('dogv', {'hasta': None, 'anuncios': {}})
    desde, nuevos = desde_cuando(e, hoy, dias, 7), []
    for texto in ('policía local', 'policías locales'):
        pagina, paginas = 0, 1
        while pagina < min(paginas, 20):
            r = pedir_json(f'{DOGV}/dogv/search?' + urllib.parse.urlencode({'lang': 'es_es', 'page': pagina, 'size': 100, 'sort': 'fechaPublicacion,desc'}),
                           {'texto': texto, 'soloTitulo': True, 'fechaInicioPublicacion': f'{desde:%d-%m-%Y}', 'fechaFinPublicacion': f'{hoy:%d-%m-%Y}'})
            if 'content' not in r:
                raise Fallo('ha contestado algo que no se entiende')
            nuevos += [x for x in r['content'] if str(x['id']) not in e['anuncios'] and re.search(r'polici\w* local', plano(x['titulo']))]
            pagina, paginas = pagina + 1, r.get('totalPages') or 1
    for x in nuevos:
        e['anuncios'][str(x['id'])] = leer_dogv(x, lambda i: limpio(pedir_json(f'{DOGV}/disposicion/{i}?lang=es_es').get('texto')))
    e['hasta'] = iso(hoy)
    return f'{len(nuevos)} anuncios nuevos'


def leer_dogv(x, texto_de):
    a = {'fecha': fecha_de(x['fechaPublicacion']), 'num': x.get('numeroDogv'), 'org': x.get('organismo') or '', 'titulo': re.sub(r'\s+', ' ', x['titulo']).strip(), 'sig': x.get('codigoInsercion')}
    if not re.match(r'(?:ayuntamiento|ajuntament|mancomuni|consorci|entidad local|diputaci)', plano(a['org'])):
        return a                # Generalitat: normas, cursos, distinciones…
    a.update(local=True, **(leer_titulo(a['titulo']) or {}))
    if a.get('clase') in ('bases', 'correccion'):
        ampliar(a, texto_de(x['id']))
    return a


def ampliar(a, texto):
    """Con el texto del anuncio delante se sabe más: plazo, turnos, bolsa…"""
    a.update(plazo=leer_plazo(texto), bop=bop_de(texto), **{k: v for k, v in turnos_de(texto).items() if k not in a})
    a['sistema'] = a.get('sistema') or sistema_de(texto)
    if a['clase'] == 'correccion':          # «…quedando el proceso, tras esta ampliación, en 6 plazas para el turno libre y 3 para el de movilidad»
        p = llano(texto)
        for m in re.finditer(r'\b(?:quedando|quedan|resultando)\b', p):
            final = turnos_de(p[m.start():m.start() + 250])
            if len(final) == 2:
                a.update(final, n=sum(final.values()))
    a['bolsa'] = a['bolsa'] or bool(re.search(r'(?:constitu\w+|forma\w+|crea\w+) (?:de )?(?:una )?bolsa', llano(texto)))


# ---------- Boletín de la provincia de València: bases, bolsas, listas, tribunales, fechas de examen… ----------
BOPV = 'https://bop.dival.es/bop/xhtml/portal.xhtml?lang=es'


def fuente_bopv(est, hoy, dias):
    e = est.setdefault('bopv', {'hasta': None, 'anuncios': {}})
    desde, nuevos = desde_cuando(e, hoy, dias, 5), 0
    for palabra in ('policia local', 'agente'):
        web = Visita(BOPV)
        _, a, campos = web.formulario('id="filtroCalendarioIni')
        campos.update({'filtroCalendarioIni_input': f'{desde:%d/%m/%Y}', 'filtroCalendarioFin_input': f'{hoy:%d/%m/%Y}', 'buscador': palabra, 'buscarBtn': ''})
        web.enviar(a, campos)
        f, a, campos = web.formulario('id="list_content"')
        if 'class="sumario"' not in f and re.search(r'>\s*No se han encontrado resultados', f):
            continue
        total, vistos = re.search(r'Mostrando del \d+ al \d+ de (\d+)', web.html), 0
        for primero in range(0, int(total.group(1)) if total else 1, 100):
            h = web.html
            if total:       # más de una página: se piden de cien en cien
                h = web.pulsar(a, campos, 'list', 'list', {'javax.faces.partial.execute': 'list', 'list_pagination': 'true', 'list_first': primero, 'list_rows': 100,
                                                           'list_encodeFeature': 'true', 'list_rppDD': 100})
            for x in leer_bopv(h):
                vistos += 1
                datos = leer_titulo(x['titulo']) if palabra != 'agente' else leer_a_secas(x['titulo'])
                if x['reg'] in e['anuncios'] or not datos:
                    continue
                nuevos += 1
                an = {'fecha': x['fecha'], 'num': x['num'], 'org': x['org'], 'titulo': x['titulo'], **datos}
                if an['clase'] in ('bases', 'correccion') and x['boton']:
                    texto = limpio(web.pulsar(a, campos, x['boton'], 'dlgHTML'))      # la web solo sabe enseñar los anuncios de la página en la que está
                    if x['reg'] in texto:
                        ampliar(an, texto)
                e['anuncios'][x['reg']] = an
        if not vistos:
            raise Fallo(CAMBIADA)
    e['hasta'] = iso(hoy)
    return f'{nuevos} anuncios nuevos'


def leer_bopv(h):
    sal = []
    for c in re.split(r'class="sumario"', h)[1:]:
        tit = re.search(r'(?s)<a [^>]*>(.*?)</a>', c)
        reg = re.search(r'registr[eo]: </span>\s*(\d{4}/\d+)', c)
        num = re.search(r'title="Bolet[ií]n completo">\s*(\d+)\s*</a>', c)
        if not (tit and reg):
            continue
        titulo = limpio(tit.group(1))
        org = re.search(r"(?i)\bdel? (?:la )?(ayuntamiento|ajuntament) (de |d'|del )(.+?) (?:sobre|relativ|por (?:el|la) que|referente|de (?:la )?(?:aprobacion|convocatoria))", titulo)
        boton = re.search(r'<a id="([^"]+)"[^>]*title="Ver HTML"', c)
        if org:
            sal.append({'reg': reg.group(1), 'titulo': titulo, 'fecha': fecha_de(limpio(c[reg.end():reg.end() + 2500])), 'num': int(num.group(1)) if num else None,
                        'org': f"Ayuntamiento de {'El ' if org.group(2).lower() == 'del ' else ''}{org.group(3)}", 'boton': boton.group(1) if boton else None})
    return sal


# ---------- Boletín de la provincia de Castellón: su portada enseña los últimos 30 (su buscador pide identificarse) ----------
BOPC = 'https://bop.dipcas.es/PortalBOP/'


def fuente_bopc(est, hoy, dias):
    e = est.setdefault('bopc', {'leidos': [], 'anuncios': {}})
    web = Visita(BOPC)
    f, a, campos = web.formulario('class="ui-carousel-item"')
    numeros = [(boton, f"{num}/{limpio(resto)[-4:]}") for boton, num, resto in re.findall(r'(?s)<a id="([^"]+)" href="#"[^>]*><table.*?Nº (\d+)</span>(.*?)</table>', f)]
    if not numeros:
        raise Fallo(CAMBIADA)
    nuevos, limite = 0, iso(hoy - dt.timedelta(dias))
    for i, (boton, clave) in enumerate(numeros):
        if clave in e['leidos']:
            continue
        fecha, num, anuncios = leer_bopc(f if i == 0 else web.pulsar(a, campos, boton, 'busquedaBoletinesForm'))
        if f"{num}/{fecha[:4]}" != clave:
            raise Fallo(CAMBIADA)
        if fecha < limite:
            break
        for x in anuncios:
            datos = leer_titulo(x['titulo'])
            if datos:
                nuevos += 1
                e['anuncios'][x['cod']] = {'fecha': fecha, 'num': num, 'org': x['org'], 'titulo': x['titulo'], **datos}
        e['leidos'].append(clave)
    e['leidos'] = e['leidos'][-60:]
    return f'{nuevos} anuncios nuevos'


def leer_bopc(h):
    cab = re.search(r'(?s)Sumario BOP Nº (\d+)</label>.*?>(\d\d/\d\d/\d{4})</label>', h)
    if not cab:
        raise Fallo(CAMBIADA)
    sal, org, cod = [], '', ''
    for m in re.finditer(r'(?s)class="titulo3">(.*?)</span>|descargarAnuncio/es/(\w+)"|class="titulo4">(.*?)</span>', h):
        if m.group(1) is not None:
            org = nombre_bonito(limpio(m.group(1)))
        elif m.group(2):
            cod = m.group(2)
        elif cod:
            sal.append({'cod': cod, 'org': org, 'titulo': limpio(m.group(3))})
    return fecha_de(cab.group(2)), int(cab.group(1)), sal


# ---------- Ajuntament de València: la ficha de la oposición que se prepara ----------
_P = 'FrontOposiciones_INSTANCE_2eirpTaJ4QHi'
FICHA = (f'https://www.valencia.es/cas/tramites/seguimiento-de-oposiciones?p_p_id={_P}&p_p_lifecycle=0&p_p_state=normal&p_p_mode=view'
         f'&_{_P}_esConcurso=false&_{_P}_jspPage=%2Ffront_ver_ficha_oposicion.jsp&_{_P}_valueVolver=%2Ffront_oposiciones.jsp&_{_P}_oposicion=328&_{_P}_oposicionTipo=O')


def fuente_ficha(est, hoy, dias):
    e = est.setdefault('ficha', {'ficheros': {}, 'campos': {}, 'cambios': []})
    ficheros, campos = leer_ficha(pedir_texto(FICHA))
    primera = not e['campos']
    for clave, f in ficheros.items():
        e['ficheros'].setdefault(clave, {**f, 'visto': iso(hoy), 'inicial': primera})
    if not primera:
        e['cambios'] += [{'campo': k, 'antes': e['campos'].get(k), 'ahora': v, 'visto': iso(hoy)} for k, v in campos.items() if e['campos'].get(k) != v]
    e['campos'] = {**e['campos'], **campos}
    return f'{len(ficheros)} documentos publicados'


def leer_ficha(h):
    ini = h.find('Nombre:')
    if ini < 0 or 'olic' not in h[ini:ini + 400]:
        raise Fallo('la ficha ha cambiado de forma')
    trozo = h[ini:]
    fin = trozo.find('Lugar de presentación')
    trozo = trozo[:fin if fin > 0 else 12000]
    campos = {}
    for etiqueta, nombre in (('BOP', 'BOP'), ('DOCV', 'DOGV'), ('BOE', 'BOE'), ('Instancias', 'Instancias'), ('Total', 'Plazas')):
        m = re.search(etiqueta + r':\s*(?:<[^>]+>\s*)*([^<]{1,80})', trozo)
        if m and limpio(m.group(1)):
            campos[nombre] = limpio(m.group(1))
    ficheros = {}
    for url, txt in re.findall(r'(?s)<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', trozo[trozo.find('Ficheros adjuntos'):] if 'Ficheros adjuntos' in trozo else ''):
        url, txt = urllib.parse.urljoin('https://www.valencia.es/', html.unescape(url)), limpio(txt)
        if txt and '/documents/' in url and 'ordenanza' not in plano(txt):
            if '/documents/d/guest/' in url and 'emplazamiento' in plano(txt):
                continue                           # citaciones de juicios de otros procesos
            clave = re.search(r'/([0-9a-f]{8}-[0-9a-f-]{27})', url)
            titulo = re.sub(r'(?i)\s*\((?:pdf)[^)]*\)|\.pdf\s*$', '', txt).strip()
            ficheros[clave.group(1) if clave else url] = {'titulo': 'Bases de la convocatoria' if plano(titulo) == 'descargar bases' else titulo, 'enlace': url,
                                                         'general': '/documents/d/guest/' in url}       # avisos para todas las oposiciones del Ayuntamiento
    return ficheros, campos


# ---------- Leyes del temario ----------
def leyes_del_temario():
    """{ley del BOE: [(tema, fecha en que se revisó ese tema)]}, sacado de los propios temas de la app"""
    leyes = {}
    for f in sorted(glob.glob(os.path.join(RAIZ, 'web', 'contenido', 'tema-*.md'))):
        with open(f, encoding='utf-8') as a:
            t = a.read()
        rev = re.search(r'Revisado:\s*(\d{4}-\d\d-\d\d)', t)
        for i in sorted(set(re.findall(r'BOE-A-\d{4}-\d+', t))):
            leyes.setdefault(i, []).append((int(re.search(r'tema-(\d+)', f).group(1)), rev.group(1) if rev else '2026-01-01'))
    return leyes


def importa(relacion, texto):
    """¿Este apunte del BOE cambia lo que hay que estudiar?"""
    p = plano(texto)
    if relacion.startswith('SE DECLARA'):
        return bool(re.search(r'inconstitucional|nulidad', p)) and 'desestim' not in p
    return relacion.upper().startswith(('SE MODIFICA', 'SE DEROGA', 'SE AÑADE', 'SE SUPRIME', 'SE SUSTITUYE', 'SE DEJA SIN EFECTO', 'SE SUSPENDE', 'SE ACTUALIZA',
                                        'CORRECCIÓN', 'SE CORRIGE')) or 'suspension' in p


def fuente_leyes(est, hoy, dias):
    e = est.setdefault('leyes', {'normas': {}, 'fechas': {}})
    leyes = leyes_del_temario()

    def mira(i):
        base, previa = f'https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/{i}', e['normas'].get(i)
        try:
            meta = lista(pedir_json(base + '/metadatos').get('data'))
            if not meta:
                return i, None
            if previa and previa['actualizada'] == meta[0].get('fecha_actualizacion') and dias_entre(previa['mirada'], iso(hoy)) < 3:
                return i, previa            # sin cambios: no hace falta pedir lo demás
            return i, {'titulo': meta[0]['titulo'].strip(' .'), 'actualizada': meta[0].get('fecha_actualizacion'), 'mirada': iso(hoy),
                       'cambios': posteriores(pedir_json(base + '/analisis'), min(r for _, r in leyes[i]))}
        except NoExiste:
            return i, None                  # el BOE no la tiene consolidada
        except Fallo:
            if previa:
                return i, previa            # una ley que falla hoy se vuelve a mirar mañana
            raise

    with cf.ThreadPoolExecutor(6) as ex:
        e['normas'] = {i: n for i, n in ex.map(mira, leyes) if n}
    for i in sorted({c['norma'] for n in e['normas'].values() for c in n['cambios']} - set(e['fechas'])):
        m = re.search(r'(?s)<dt>Publicado en:</dt>\s*<dd>(.*?)</dd>', pedir_texto(f'https://www.boe.es/diario_boe/txt.php?id={i}'))
        e['fechas'][i] = fecha_de(limpio(m.group(1))) if m else None
    return f"{len(e['normas'])} leyes vigiladas"


def posteriores(analisis, revisado):
    """Normas posteriores que tocan esta ley, desde el año en que se revisó el tema (la fecha exacta se mira después)"""
    sal = []

    def anda(x):
        if isinstance(x, dict):
            if 'id_norma' in x:
                sal.append(x)
            else:
                for v in x.values():
                    anda(v)
        elif isinstance(x, list):
            for v in x:
                anda(v)
    for d in lista(analisis.get('data')):
        ref = d.get('referencias')
        anda(ref.get('posteriores') if isinstance(ref, dict) else None)
    return [{'norma': p['id_norma'], 'rel': p['relacion']['texto'], 'texto': re.sub(r'\s+', ' ', p.get('texto') or '').strip()} for p in sal
            if re.match(r'BOE-A-\d{4}-\d+$', p['id_norma']) and p['id_norma'].split('-')[2] >= revisado[:4] and importa(p['relacion']['texto'], p.get('texto') or '')]


# ---------- Noticias: Ajuntament de València, IVASPE y sindicato (solo titular, fecha y enlace) ----------
def fuente_noticias(ident, url, leer, util=None):
    def funcion(est, hoy, dias):
        items = leer(pedir_texto(url))
        if not items:
            raise Fallo(CAMBIADA)
        e = est.setdefault(ident, {})
        primera, nuevas = not e, 0
        for n in items:
            if n['fecha'] and n['enlace'] not in e and (not util or re.search(util, plano(n['titulo']))):
                e[n['enlace']] = {'titulo': n['titulo'], 'fecha': n['fecha'], 'inicial': primera}
                nuevas += 1
        return f'{nuevas} noticias nuevas'
    return funcion


def leer_portal(patron, sobra=None):
    """Portales en los que cada noticia es un enlace con su titular y, detrás, la fecha"""
    def leer(h):
        sal, vistas, ultima = [], set(), None
        for m in re.finditer(rf'(?s)<a\b[^>]*href="({patron}[^"?#]+)[^"]*"[^>]*>(.*?)</a>|\b(\d{{2}}/\d{{2}}/\d{{4}})\b', h):
            if m.group(1):
                txt = re.sub(sobra, '', limpio(m.group(2))).strip() if sobra else limpio(m.group(2))
                if len(txt) > 15 and not (ultima and ultima['enlace'] == m.group(1)):
                    ultima = {'titulo': txt, 'enlace': m.group(1)}
            elif ultima:
                if ultima['enlace'] not in vistas:
                    vistas.add(ultima['enlace'])
                    sal.append({**ultima, 'enlace': urllib.parse.urljoin('https://www.valencia.es/', html.unescape(ultima['enlace'])), 'fecha': fecha_de(m.group(3))})
                ultima = None
        return sal
    return leer


leer_ajuntament = leer_portal(r'(?:https://www\.valencia\.es)?/cas/actualidad/-/content/')
leer_ivaspe = leer_portal(r'https://avsre\.gva\.es/es/web/ivaspe/-/', r'^\+?\s*info\s*(?:Acerca de)?')


def leer_sindicato(h):
    sal = {}
    for f, url, txt in re.findall(r'(?s)(\d{1,2} [a-zA-Z]+ 20\d\d).{0,900}?href="(https://spplb\.org/noticia/[^"]+)"[^>]*>(.{0,300}?)</a>', h):
        txt = limpio(txt)
        if url not in sal and len(txt) > 8 and plano(txt) != 'leer mas':
            sal[url] = {'titulo': txt, 'enlace': url, 'fecha': fecha_de(f)}
    return list(sal.values())


FUENTES = [
    ('boe', 'BOE: apertura de plazos', 'https://www.boe.es/', fuente_boe),
    ('dogv', 'DOGV: bases y normas', 'https://dogv.gva.es/es/', fuente_dogv),
    ('bopv', 'Boletín de la provincia de València', 'https://bop.dival.es/bop/', fuente_bopv),
    ('bopc', 'Boletín de la provincia de Castellón', BOPC, fuente_bopc),
    ('ficha', 'Ajuntament de València: ficha de tu oposición', FICHA, fuente_ficha),
    ('leyes', 'BOE: leyes del temario', 'https://www.boe.es/legislacion/', fuente_leyes),
    ('ajuntament', 'Ajuntament de València: noticias', 'https://www.valencia.es/cas/actualidad',
     fuente_noticias('ajuntament', 'https://www.valencia.es/cas/actualidad/-/categories/159013', leer_ajuntament, r'polici|agentes?\b|oposicion|plazas')),
    ('ivaspe', 'IVASPE (escuela de policía): noticias', 'https://avsre.gva.es/es/web/ivaspe/actualidad',
     fuente_noticias('ivaspe', 'https://avsre.gva.es/es/web/ivaspe/actualidad', leer_ivaspe, r'polici|curso basico|selecci|aspirante|oposici')),
    ('spplb', 'SPPLB (sindicato de policías locales)', 'https://spplb.org/actualidad', fuente_noticias('spplb', 'https://spplb.org/actualidad/POLICIA%20LOCAL', leer_sindicato)),
]


# ===================== De anuncios sueltos a convocatorias =====================
def eventos(est):
    """Cada anuncio que interesa, venga de donde venga, con la misma forma"""
    vacio = {'libre': None, 'mov': None, 'total': None, 'sistema': None, 'estabilizacion': False, 'plazo': None, 'bop': None, 'bolsa': False, 'examen': False, 'prov': None, 'dudoso': False}
    for i, a in est.get('boe', {}).get('anuncios', {}).items():
        mios = [p for p in a.get('puestos', []) if p['clase'] in ('agente', 'auxiliar')]
        abiertos = [p for p in mios if p['turno'] in ('libre', 'estabilizacion')]
        if abiertos:
            suma = lambda ps: sum(p['n'] for p in ps) if ps and all(p['n'] for p in ps) else None      # noqa: E731
            yield {**vacio, 'clave': i, 'org': a['org'], 'prov': a['prov'], 'tipo': 'oposicion', 'clase': a['clase'], 'fecha': a['fecha'], 'fuente': 'BOE', 'titulo': a['titulo'],
                   'boletin': f"BOE núm. {a['num']}, {corta(a['fecha'])}", 'enlace': f'https://www.boe.es/diario_boe/txt.php?id={i}', 'puesto': abiertos[0]['clase'],
                   'libre': suma(abiertos), 'mov': suma([p for p in mios if p['turno'] == 'movilidad']), 'total': suma(mios), 'sistema': abiertos[0]['sistema'],
                   'estabilizacion': all(p['turno'] == 'estabilizacion' for p in abiertos), 'plazo': a['plazo'], 'bop': a['bop']}
    for fuente, nombre, enlace in (('dogv', 'DOGV', None), ('bopv', 'BOP Valencia', 'https://bop.dival.es/bop/downloads?anuncioNumReg={}&lang=es'),
                                   ('bopc', 'BOP Castellón', 'https://bop.dipcas.es/PortalBOP/api/descargarAnuncio/es/{}')):
        for i, a in est.get(fuente, {}).get('anuncios', {}).items():
            if a.get('clase'):
                prov = {'bopv': 'Valencia', 'bopc': 'Castellón'}.get(fuente)
                yield {**vacio, **{k: a[k] for k in vacio if a.get(k)}, 'clave': f'{fuente}:{i}', 'org': nombre_bonito(a['org']), 'titulo': a['titulo'],
                       'tipo': 'bolsa' if a['solo_bolsa'] else 'oposicion', 'clase': a['clase'], 'fecha': a['fecha'], 'fuente': nombre, 'puesto': a['puesto'], 'total': a['n'],
                       'boletin': f"{nombre} núm. {a['num']}, {corta(a['fecha'])}", 'prov': prov or (a.get('bop') or {}).get('prov'),
                       'enlace': enlace.format(i) if enlace else f"https://dogv.gva.es/es/resultat-dogv?signatura={a['sig']}",
                       'bop': {'prov': prov, 'num': a['num'], 'fecha': a['fecha']} if prov else a.get('bop')}


def reaperturas(est, evs):
    """Anuncios del BOE que reabren un plazo sin nombrar el puesto: valen si citan un boletín en el que ese ayuntamiento sacó algo de Policía Local"""
    for i, a in est.get('boe', {}).get('anuncios', {}).items():
        if a['clase'] == 'reapertura':
            suyo = next((e for e in evs if e['fecha'] in a['citas'] and municipio(e['org']) & municipio(a['org'])), None)
            if suyo:
                yield {**suyo, 'clave': i, 'clase': 'plazo', 'fecha': a['fecha'], 'fuente': 'BOE', 'titulo': a['titulo'], 'boletin': f"BOE núm. {a['num']}, {corta(a['fecha'])}",
                       'enlace': f'https://www.boe.es/diario_boe/txt.php?id={i}', 'plazo': a['plazo'], 'prov': a['prov'], 'libre': None, 'mov': None, 'total': None, 'reabre': True}


def tamanos(e):
    """Los números de plazas con los que se puede nombrar la misma convocatoria: todas o solo las del turno libre"""
    return {n for n in (e['total'], e['libre'], (e['libre'] or 0) + (e['mov'] or 0)) if n}


def que_proceso(ev, procesos):
    """A qué convocatoria de las que ya se conocen pertenece un anuncio (o None si es una nueva)"""
    cand = [p for p in procesos if p['tipo'] == ev['tipo'] and p['mun'] & ev['mun'] and not p['fin'] and dias_entre(p['eventos'][-1]['fecha'], ev['fecha']) <= 500]
    f, clase = ev['fecha'], ev['clase']
    if clase in ('bases', 'plazo'):
        # La cita al boletín donde salieron las bases es la mejor pista
        ligados = [p for p in cand if ev['bop'] and ev['bop']['fecha'] and ev['bop']['fecha'] in p['bops']]
        if ligados:
            return ligados[-1]
        cand = [p for p in cand if not p['avanzado'] and (not tamanos(ev) or not p['tam'] or tamanos(ev) & p['tam'] or clase == 'plazo')]
    if clase == 'bases':
        # El DOGV repite, semanas después, las bases que ya salieron en el BOP; en un mismo boletín, unas bases nuevas son otra convocatoria
        cand = [p for p in cand if dias_entre(p['plazo'] or p['bases'] or p['eventos'][-1]['fecha'], f) <= (200 if ev['fuente'] == 'DOGV' or p['tipo'] == 'oposicion' and not p['plazo'] else 45)]
    elif clase == 'plazo':
        cand = [p for p in cand if not p['plazo'] or dias_entre(p['plazo'], f) <= 20]
    elif clase == 'nombramiento':
        # Cierran la más antigua que haya tenido tiempo de acabar: si se ha visto empezar y aún no sus listas, tiene que haber pasado mucho más (las listas de Alicante no se ven)
        margen = lambda p: 75 if p['avanzado'] or p['tipo'] == 'bolsa' or not (p['bases'] or p['plazo']) else 100 if ev['prov'] == 'Alicante' else 240      # noqa: E731
        cand = [p for p in cand if dias_entre(p['plazo'] or p['eventos'][0]['fecha'], f) >= margen(p)]
        return next((p for p in cand if tamanos(ev) & p['tam']), cand[0] if cand else None)
    elif clase in ('lista', 'tribunal', 'examen'):
        # Sin plazo abierto aún no puede haber listas: serán de otra convocatoria (salvo que coincidan las plazas)
        cand = [p for p in cand if p['plazo'] or not p['bases'] or p['tipo'] == 'bolsa' or tamanos(ev) & p['tam']]
    return max(cand, key=lambda p: (bool(tamanos(ev) & p['tam']), p['eventos'][-1]['fecha']), default=None)


def juntar_procesos(evs, est, revisadas, hoy):
    """Un proceso = los anuncios de una misma convocatoria de un mismo ayuntamiento"""
    procesos, corte = [], iso(hoy - dt.timedelta(DIAS_MEMORIA))
    evs = [{**e, 'mun': municipio(e['org'])} for e in evs if e['fecha'] and e['fecha'] >= corte]
    prov_de = {m: e['prov'] for e in evs if e['prov'] for m in e['mun']}
    for ev in sorted((e for e in evs if e['mun']), key=lambda e: (e['fecha'], e['fuente'] == 'BOE', e['clave'])):
        ev['prov'] = ev['prov'] or next((prov_de[m] for m in ev['mun'] if m in prov_de), None)
        p = que_proceso(ev, procesos)
        if not p:
            if ev['clase'] in ('nombramiento', 'anulacion') or ev.get('dudoso'):
                continue        # el final de algo que empezó antes de lo que se recuerda, o agentes que quizá no son de Policía Local
            p = {'tipo': ev['tipo'], 'mun': set(), 'eventos': [], 'tam': set(), 'bops': set(), 'bases': None, 'plazo': None, 'avanzado': False, 'fin': None}
            procesos.append(p)
        p['eventos'].append(ev)
        p['mun'] |= ev['mun']
        p['tam'] |= tamanos(ev)
        if ev['bop'] and ev['bop']['fecha'] and ev['clase'] in ('bases', 'plazo'):
            p['bops'].add(ev['bop']['fecha'])
        if ev['clase'] in ('bases', 'plazo'):
            p[ev['clase']] = ev['fecha']
        p['avanzado'] = p['avanzado'] or ev['clase'] in ('lista', 'tribunal', 'examen')
        if ev['clase'] in ('nombramiento', 'anulacion'):
            p['fin'] = ev['fecha']
    # Identificador fijo: lo lleva cada anuncio, así que no cambia aunque después aparezcan otros
    ids = est.setdefault('ids', {})
    usados = set()
    for p in procesos:
        p['id'] = next((ids[e['clave']] for e in p['eventos'] if ids.get(e['clave']) not in usados | {None}), None)
        if not p['id']:
            base = f"auto-{re.sub(r'[^a-z]+', '-', min(p['mun'])).strip('-')}-{'bolsa' if p['tipo'] == 'bolsa' else 'opo'}-{p['eventos'][0]['fecha'][:4]}"
            ocupados = usados | set(ids.values())
            p['id'] = next(x for x in [base] + [f'{base}-{k}' for k in range(2, 99)] if x not in ocupados)
        usados.add(p['id'])
        for e in p['eventos']:
            ids[e['clave']] = p['id']
    est['ids'] = {e['clave']: ids[e['clave']] for p in procesos for e in p['eventos']}
    # ¿Cuáles son de las que la app ya trae revisadas a mano?
    pares = sorted(((parecido(p, c), p['id'], c['id']) for p in procesos for c in revisadas), reverse=True)
    fichas = {}
    for puntos, proceso, ficha in pares:
        if puntos and proceso not in fichas and ficha not in fichas.values():
            fichas[proceso] = ficha
    for p in procesos:
        p['ficha'] = fichas.get(p['id'])
    return procesos


def parecido(p, c):
    """Cuánto se parece un proceso detectado a una ficha revisada: fechas de boletines que coinciden y, si no, cercanía"""
    if c['id'].startswith('marco-') or c['tipo'] != p['tipo'] or not municipio(c['organismo']) & p['mun']:
        return 0
    f = c.get('fechas') or {}
    suyas = {x for x in [f.get('bases'), f.get('inscripcionDesde'), f.get('inscripcionHasta')] + [o.get('fecha') for o in f.get('otras') or []] if x}
    mias = {e['fecha'] for e in p['eventos']} | p['bops']
    cerca = min((dias_entre(a, b) for a in suyas for b in mias), default=999)
    return 10 * len(suyas & mias) + (cerca <= 120)


NOMBRE_CLASE = {'bases': 'Bases publicadas', 'plazo': 'Se abre el plazo de inscripción', 'correccion': 'Cambios en la convocatoria', 'lista': 'Listas de admitidos',
                'tribunal': 'Tribunal', 'examen': 'Fechas de examen', 'nombramiento': 'Nombramientos', 'anulacion': 'Convocatoria sin efecto'}


def paso(e):
    if e['tipo'] == 'bolsa' and e['clase'] == 'bases':
        return 'Bases y plazo de la bolsa'
    if e.get('reabre'):
        return 'Se abre un nuevo plazo de inscripción'
    return NOMBRE_CLASE[e['clase']] + (' y fecha de examen' if e['examen'] and e['clase'] in ('lista', 'tribunal') else '')


def convocatoria(p, hoy):
    evs, es_bolsa = p['eventos'], p['tipo'] == 'bolsa'
    # Se prefiere el BOE (desglosa los turnos), luego el BOP y luego el DOGV; de cada uno, lo último
    orden = sorted(evs, key=lambda e: e['fecha'], reverse=True)
    orden.sort(key=lambda e: ('BOE', 'BOP Valencia', 'BOP Castellón', 'DOGV').index(e['fuente']))
    dato = lambda campo: next((e[campo] for e in orden if e[campo]), None)       # noqa: E731
    libre, mov, total = dato('libre'), dato('mov'), dato('total')
    if libre is None and total and mov and mov < total:
        libre = total - mov
    for e in evs:                           # si después se amplía y dicen cuántas quedan de cada turno, manda eso
        if e['clase'] == 'correccion' and e['libre'] and e['mov'] and e['libre'] >= (libre or 0) and e['mov'] >= (mov or 0):
            libre, mov = e['libre'], e['mov']
    bases = next((e for e in evs if e['clase'] == 'bases'), None)
    apertura = next((e for e in reversed(evs) if e['clase'] == ('bases' if es_bolsa else 'plazo')), None)
    bop = next((e['bop'] for e in ([apertura] if apertura else []) + evs if e['bop'] and e['bop']['fecha'] and e['clase'] in ('bases', 'plazo')), None)
    fechas = {'bases': (bop or bases or {}).get('fecha'), 'inscripcionDesde': None, 'inscripcionHasta': None, 'examen': None}
    plazo, estado = None, 'anunciada' if p['bases'] and not p['avanzado'] else 'en curso'
    if apertura:
        boletin = apertura['fuente'].split()[0]
        plazo = apertura['plazo'] or (next((e['plazo'] for e in evs if e['plazo']), None) if not es_bolsa else None)
        estado = 'en curso'                 # la app mira las fechas: mientras no pasen, sale como abierta
        cuenta = apertura                   # el anuncio desde el que se cuenta: casi siempre el que abre el plazo, pero a veces mandan al DOGV
        if plazo and plazo['desde'] not in (None, boletin):
            cuenta = next((e for e in reversed(evs) if e['fuente'].startswith(plazo['desde']) and e['clase'] in ('bases', 'plazo') and dias_entre(e['fecha'], apertura['fecha']) <= 45), None)
        fechas['inscripcionDesde'] = iso(de_iso((cuenta or apertura)['fecha']) + dt.timedelta(1))
        if plazo and cuenta:
            fechas['inscripcionHasta'] = fin_plazo(cuenta['fecha'], plazo['dias'], plazo['naturales'])
        elif dias_entre(apertura['fecha'], iso(hoy)) <= 30 and not p['avanzado']:
            estado = 'mirar'                # se ha abierto, pero no se sabe hasta cuándo
    if p['fin']:
        estado = 'resuelta'
    principal = apertura or bases or evs[-1]
    notas = []
    if dato('estabilizacion'):
        notas.append('Es un proceso de estabilización: cuentan mucho los méritos de quien ya ha trabajado como interino.')
    if dato('bolsa') and not es_bolsa:
        notas.append('Quien apruebe sin plaza puede pasar a una bolsa de trabajo de interinos.')
    if evs[-1]['clase'] == 'anulacion':
        notas.append('El último anuncio la deja sin efecto: mira el enlace.')
    boletines = []
    if bop and bop.get('num') and not any(e['fecha'] == bop['fecha'] for e in evs):
        boletines.append(f"BOP {bop['prov'] or ''} núm. {bop['num']}, {corta(bop['fecha'])}".replace('  ', ' '))
    boletines += [e['boletin'] for e in evs if e['clase'] in ('bases', 'plazo', 'correccion') and e['boletin'] not in boletines]
    puesto = 'Auxiliar de Policía Local' if principal['puesto'] == 'auxiliar' else 'Agente de Policía Local'
    return {'id': p['id'], 'ficha': p['ficha'], 'tipo': p['tipo'], 'organismo': next(e['org'] for e in orden if e['org']), 'provincia': dato('prov'),
            'titulo': f'Bolsa de interinos: {puesto[0].lower() + puesto[1:]}' if es_bolsa else puesto, 'plazas': libre or total, 'movilidad': mov,
            'reparto': bool(libre), 'sistema': dato('sistema'), 'estado': estado, 'fechas': fechas,
            'plazo': f"{plazo['dias']} días {'naturales' if plazo['naturales'] else 'hábiles'}" + (f" desde el día siguiente al anuncio en {'el ' if len(plazo['desde']) == 3 else ''}{plazo['desde']}" if plazo['desde'] else '') if plazo else None,
            'boletin': '; '.join(boletines) or None, 'enlace': principal['enlace'], 'notas': ' '.join(notas),
            'hitos': [{'fecha': e['fecha'], 'que': paso(e), 'boletin': e['boletin'], 'enlace': e['enlace'], 'titulo': recorta(e['titulo'], 330)} for e in evs]}


# ===================== Noticias =====================
def recorta(t, n):
    return t if len(t) <= n else t[:n - 1].rsplit(' ', 1)[0].rstrip(' ,;:') + '…'


def noticias_proceso(p, c):
    """Una noticia por cada paso de la convocatoria (aunque salga en varios boletines, solo se cuenta la primera vez)"""
    sal, hechas = [], set()
    donde = re.sub(r"^(?:Ajuntament|Ayuntamiento) (?:de |del |d')", '', c['organismo'])
    mia, es_bolsa = p['ficha'] == MI_FICHA, p['tipo'] == 'bolsa'
    puesto = 'auxiliar' if 'uxiliar' in c['titulo'] else 'agente'
    n, hasta = c['plazas'], c['fechas']['inscripcionHasta']
    cuantas = f"{n} plaza{'' if n == 1 else 's'} de {puesto}{' por turno libre' if c['reparto'] and c['movilidad'] else ''}" if n else ''
    for e in p['eventos']:
        clase = e['clase']
        if clase in hechas and clase in ('bases', 'plazo'):
            continue
        hechas.add(clase)
        texto = recorta(re.sub(r"^Anuncio del Ayuntamiento .{2,40}? sobre (?:la |el |las |los )?(\w)", lambda m: m.group(1).upper(), e['titulo']), 240)
        if es_bolsa and clase == 'bases':
            titulo = f'{donde} abre bolsa de interinos de {puesto} de Policía Local'
            texto = f'Hasta el {larga(hasta)} (fecha calculada).' if hasta else 'Mira las bases: el plazo suele ser corto.'
        elif clase == 'plazo':
            titulo = f"{donde} abre {'un nuevo' if e.get('reabre') else 'el'} plazo de inscripción"
            texto = '. '.join(x for x in (cuantas, f'Hasta el {larga(hasta)} (fecha calculada)' if hasta else 'Mira en el boletín hasta cuándo') if x) + '.'
        elif clase == 'bases':
            abierta = any(x['clase'] == 'plazo' and x['fecha'] >= e['fecha'] for x in p['eventos'])
            titulo, texto = f'{donde} publica las bases', ''.join(x + '. ' for x in (cuantas, '' if abierta else 'Para inscribirte hay que esperar al anuncio en el BOE') if x).strip()
        else:
            titulo = f'{donde}: {minuscula(paso(e))}'
        if mia:
            titulo = {'bases': 'Se publican las bases de tu oposición', 'plazo': f"Se abre {'un nuevo' if e.get('reabre') else 'el'} plazo de tu oposición", 'correccion': 'Cambia la convocatoria de tu oposición',
                      'nombramiento': 'Nombramientos de tu oposición', 'anulacion': 'Tu convocatoria queda sin efecto'}.get(clase, f'Tu oposición: {minuscula(paso(e))}')
        noticia = {'id': f"c-{e['clave']}", 'cat': 'mia' if mia else 'conv', 'fecha': e['fecha'], 'titulo': titulo, 'texto': texto, 'fuente': e['boletin'], 'enlace': e['enlace'],
                   'conv': p['ficha'] or p['id']}
        if not mia and clase not in ('bases', 'plazo', 'anulacion'):
            noticia['solo'] = True          # la app solo la enseña si sigues esa convocatoria
        sal.append(noticia)
    return sal


def minuscula(t):
    return t[:1].lower() + t[1:]


def noticias_ficha(est):
    e = est.get('ficha', {})
    base = {'cat': 'mia', 'fuente': 'Ficha oficial del Ajuntament de València', 'conv': MI_FICHA}
    return [{**base, 'id': f'f-{k}', 'fecha': f['visto'], 'titulo': 'Aviso para todas las oposiciones del Ajuntament' if f['general'] else 'Nuevo documento en tu oposición',
             'texto': f"{f['titulo'].rstrip('.')}.", 'enlace': f['enlace']}
            for k, f in e.get('ficheros', {}).items() if not f['inicial']] + \
           [{**base, 'id': f"f-{plano(x['campo'])}-{x['visto']}", 'fecha': x['visto'], 'titulo': f"Cambia un dato en la ficha de tu oposición: {x['campo']}",
             'texto': f"Antes: {x['antes'] or 'nada'}. Ahora: {x['ahora']}.", 'enlace': FICHA} for x in e.get('cambios', [])]


def nombre_ley(t):
    """«Ley 17/2017, de 13 de diciembre, de coordinación de policías locales…» → con su artículo, sin la fecha y sin alargarse"""
    t = re.sub(r', de \d{1,2} de [a-zñ]+(?: de \d{4})?,', ',', t, count=1)
    t = re.sub(r', por (?:el|la) que se aprueba (?:el texto refundido de la|el|la) ', ', ', t)
    return ('el ' if re.match(r'(?:Real )?Decreto|Reglamento|Texto|Convenio|Acuerdo', t) else 'la ') + recorta(t, 120)


def texto_ley(c):
    """La nota del BOE, más fácil de leer («Recurso 7784/2026, planteado en relación con el art. 33.2.b), en la redacción dada por…, con suspensión…»)"""
    t = re.sub(r'\s+,', ',', f"{c['rel']} {c['texto']}".strip(' .'))
    m = re.match(r'Recurso (\d+[/-]\d+), planteado en relación con (.+?)(?:, en la redacción dada por .*?\b((?:Ley|Decreto|Real Decreto)[^,;]*? \d+/\d{4})[^;]*?)?, con suspensión', t)
    if m:
        return f"Afecta {'al ' + m.group(2)[3:] if m.group(2).startswith('el ') else 'a ' + m.group(2)}. {'El cambio que hizo la ' + m.group(3) + ' queda' if m.group(3) else 'Queda'} sin aplicar " \
               f'mientras el Tribunal Constitucional resuelve el recurso {m.group(1)}.'
    t = re.sub(r'^(?:SE [A-ZÑ]+(?:,| y)? ?)+determinados preceptos', 'Cambian varios artículos', t)
    t = re.sub(r'\bSE ([A-ZÑ]+)( (?=(?:los|las|determinad[oa]s)\b))?', lambda m: f"se {m.group(1).lower()}{'n ' if m.group(2) else ''}", t)      # «SE MODIFICA los arts.» → «se modifican los arts.»
    return recorta(t[0].upper() + t[1:], 420) + '.'


def noticias_leyes(est, leyes):
    e, sal = est.get('leyes', {}), []
    for i, n in e.get('normas', {}).items():
        for c in n['cambios']:
            fecha = e['fechas'].get(c['norma'])
            temas = sorted({t for t, rev in leyes.get(i, []) if fecha and fecha > rev})
            if not temas:
                continue        # el tema se revisó después: ya lo recoge
            p, ley = plano(c['texto']), nombre_ley(n['titulo'])
            de_la = 'del ' + ley[3:] if ley.startswith('el ') else 'de ' + ley
            titulo = f'En suspenso parte {de_la}' if 'suspension' in p and 'levanta' not in p else f'El Tribunal Constitucional anula parte {de_la}' if c['rel'].startswith('SE DECLARA') \
                else f'Corrección de errores {de_la}' if c['rel'].upper().startswith(('CORRECCIÓN', 'SE CORRIGE')) else f'Cambia {ley}'
            sal.append({'id': f"l-{i}-{c['norma']}", 'cat': 'leyes', 'fecha': fecha, 'titulo': titulo, 'texto': texto_ley(c),
                        'fuente': f'BOE, {corta(fecha)}', 'enlace': f"https://www.boe.es/diario_boe/txt.php?id={c['norma']}", 'ley': f'https://www.boe.es/buscar/act.php?id={i}', 'temas': temas})
    return sal


def noticias_dogv(est):
    """Normas y actos de la Generalitat sobre policías locales (las convocatorias de los ayuntamientos van aparte)"""
    return [{'id': f'd-{i}', 'cat': 'sector', 'fecha': a['fecha'], 'titulo': recorta(re.sub(r'^([A-ZÁÉÍÓÚÑ]{4,})\b', lambda m: m.group(1).capitalize(), a['titulo']).rstrip('. '), 260), 'texto': '',
             'fuente': f"DOGV núm. {a['num']}", 'enlace': f"https://dogv.gva.es/es/resultat-dogv?signatura={a['sig']}"}
            for i, a in est.get('dogv', {}).get('anuncios', {}).items()
            if not a.get('local') and not re.search(r'subvencion|encomienda de gestion|gasto plurianual|contrat|convenio', plano(a['titulo']))]


def noticias_prensa(est):
    return [{'id': f"p-{re.sub(r'[^a-z0-9]+', '-', plano(urllib.parse.unquote(url)))[-90:]}", 'cat': cat, 'fecha': n['fecha'], 'titulo': n['titulo'], 'texto': '', 'fuente': nombre, 'enlace': url,
             'inicial': n.get('inicial')}
            for ident, cat, nombre in (('ajuntament', 'valencia', 'Ajuntament de València'), ('ivaspe', 'sector', 'IVASPE'), ('spplb', 'sector', 'SPPLB (sindicato)'))
            for url, n in est.get(ident, {}).items()]


# ===================== Arranque =====================
def montar(est, revisadas, leyes, hoy, ahora):
    """De lo leído (est) a lo que enseña la app. No pide nada a internet: con los mismos datos sale siempre lo mismo."""
    evs = list(eventos(est))
    procesos = juntar_procesos(evs + list(reaperturas(est, evs)), est, revisadas, hoy)
    conv = [(p, convocatoria(p, hoy)) for p in procesos]
    de_leyes = noticias_leyes(est, leyes)
    noticias = [n for p, c in conv for n in noticias_proceso(p, c)] + noticias_ficha(est) + de_leyes + noticias_dogv(est) + noticias_prensa(est)
    limite, vistas, unicas = iso(hoy - dt.timedelta(DIAS_NOTICIAS)), est.setdefault('vistas', {}), {}
    primera = not vistas
    for n in noticias:
        if n['fecha'] and limite <= n['fecha'] <= iso(hoy) and n['enlace'].startswith('https://'):
            # «visto»: cuándo la encontró el buscador; así la app sabe si es nueva para ti (lo de la primera lectura de una web no lo es)
            n['visto'] = vistas.setdefault(n['id'], n['fecha'] + 'T07:00:00Z' if n.pop('inicial', None) or primera else ahora)
            unicas[n['id']] = n
    est['vistas'] = {k: v for k, v in vistas.items() if k in unicas}
    ficha = est.get('ficha', {})
    # Lo que acabó hace más de dos meses, o se quedó parado hace más de un año, ya no se enseña
    vivas = [c for p, c in conv if (dias_entre(p['fin'], iso(hoy)) <= 60 if p['fin'] else dias_entre(p['eventos'][-1]['fecha'], iso(hoy)) <= (120 if p['tipo'] == 'bolsa' else 400))]
    return {'version': 1, 'actualizado': ahora, 'fuentes': est.get('fuentes', []),
            'miOposicion': {'ficha': MI_FICHA, 'enlace': FICHA, 'campos': ficha.get('campos', {}), 'documentos': [{'titulo': f['titulo'], 'enlace': f['enlace']} for f in ficha.get('ficheros', {}).values() if not f['general']]},
            'convocatorias': sorted(vivas, key=lambda c: c['id']),
            'leyes': [{k: n[k] for k in ('id', 'fecha', 'titulo', 'texto', 'enlace', 'temas')} for n in de_leyes],      # hasta que se revise el tema, aunque ya no sea noticia
            'noticias': sorted(unicas.values(), key=lambda n: (n['fecha'], n['visto'], len(n.get('temas', [])), n['id']), reverse=True)}        # las leyes que tocan más temas, antes


def podar(est, hoy):
    """Que la memoria no crezca sin fin"""
    corte = iso(hoy - dt.timedelta(DIAS_MEMORIA + 30))
    for f in ('boe', 'dogv', 'bopv', 'bopc'):
        if f in est:
            est[f]['anuncios'] = {k: a for k, a in est[f]['anuncios'].items() if (a['fecha'] or '9') >= corte}
    for f in ('ajuntament', 'ivaspe', 'spplb'):
        if f in est:
            est[f] = {k: a for k, a in est[f].items() if a['fecha'] >= corte}


def hoy_en_espana():
    try:
        from zoneinfo import ZoneInfo
        return dt.datetime.now(ZoneInfo('Europe/Madrid')).date()
    except Exception:                       # Windows sin la base de zonas horarias
        return dt.date.today()


def leer_json(ruta, defecto):
    if not os.path.exists(ruta):
        return defecto
    with open(ruta, encoding='utf-8') as f:
        return json.load(f)


def escribir_json(ruta, datos, compacto):
    with open(ruta + '.tmp', 'w', encoding='utf-8', newline='\n') as f:
        json.dump(datos, f, ensure_ascii=False, **({'separators': (',', ':')} if compacto else {'indent': 1, 'sort_keys': True}))
    os.replace(ruta + '.tmp', ruta)


def main():
    a = argparse.ArgumentParser(description='Busca novedades y escribe novedades.json')
    a.add_argument('--salida', required=True, help='carpeta de novedades.json y estado.json')
    a.add_argument('--dias', type=int, default=DIAS_PRIMERA_VEZ, help='días hacia atrás la primera vez')
    a.add_argument('--solo', help='solo estas fuentes, separadas por comas')
    a.add_argument('--sin-red', action='store_true', help='no pide nada: vuelve a montar novedades.json con lo ya leído')
    op = a.parse_args()
    os.makedirs(op.salida, exist_ok=True)
    ruta = os.path.join(op.salida, 'estado.json')
    est, hoy = leer_json(ruta, {}), hoy_en_espana()
    ahora = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    elegidas = [] if op.sin_red else [f for f in FUENTES if not op.solo or f[0] in op.solo.split(',')]
    previas = {f['id']: f for f in est.get('fuentes', [])}

    def una(f):
        ident, nombre, enlace, funcion = f
        t0, copia = time.monotonic(), json.dumps(est.get(ident))
        try:
            detalle, error = funcion(est, hoy, op.dias), None
        except Exception as e:                               # un fallo en una fuente no debe parar las demás
            detalle, error = '', str(e) if isinstance(e, Fallo) else f'fallo del buscador ({type(e).__name__}: {e})'
            est[ident] = json.loads(copia)                   # se queda como estaba
            if est[ident] is None:
                del est[ident]
        print(f"{'FALLA' if error else 'ok   '} {nombre}: {error or detalle} [{time.monotonic() - t0:.1f} s]", flush=True)
        return ident, {'id': ident, 'nombre': nombre, 'enlace': enlace, 'ok': not error, 'error': error, 'fecha': previas.get(ident, {}).get('fecha') if error else ahora}

    with cf.ThreadPoolExecutor(len(FUENTES)) as ex:
        previas.update(ex.map(una, elegidas))
    est['fuentes'] = [previas[f[0]] for f in FUENTES if f[0] in previas]
    podar(est, hoy)
    datos = montar(est, leer_json(os.path.join(RAIZ, 'web', 'contenido', 'convocatorias.json'), []), leyes_del_temario(), hoy, ahora)
    escribir_json(ruta, est, False)
    escribir_json(os.path.join(op.salida, 'novedades.json'), datos, True)
    print(f"{len(datos['convocatorias'])} convocatorias y {len(datos['noticias'])} noticias")
    if elegidas and not any(previas[f[0]]['ok'] for f in elegidas):
        sys.exit('No ha respondido ninguna fuente')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
