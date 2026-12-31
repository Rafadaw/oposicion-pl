"""Pasa los temas a texto para leer en voz alta: «art. 17.1 CE» → «artículo diecisiete punto uno de la Constitución».

  python robot/voz.py 20        Enseña cómo se leería el tema 20
  python robot/voz.py probar    Comprueba las reglas y dice qué temas tienen aún cifras, signos o siglas sin traducir

Lo usa robot/graba.py, que hace los audios en GitHub. Solo usa Python, sin instalar nada."""
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

# ---------- Números ----------
SUELTOS = ('cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho '
           'diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve').split()
DECENAS = 'treinta cuarenta cincuenta sesenta setenta ochenta noventa'.split()
CIENTOS = 'ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos'.split()
ORDINALES = ('primero segundo tercero cuarto quinto sexto séptimo octavo noveno décimo undécimo duodécimo decimotercero decimocuarto '
             'decimoquinto decimosexto decimoséptimo decimoctavo decimonoveno vigésimo').split()
FRACCIONES = {2: 'medio', 3: 'tercio', 4: 'cuarto', 5: 'quinto', 6: 'sexto', 7: 'séptimo', 8: 'octavo', 9: 'noveno', 10: 'décimo'}
MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()
LETRAS = dict(a='a', b='be', c='ce', d='de', e='e', f='efe', g='ge', h='hache', i='i', j='jota', k='ka', l='ele', m='eme', n='ene',
              ñ='eñe', o='o', p='pe', q='cu', r='erre', s='ese', t='te', u='u', v='uve', w='uve doble', x='equis', y='i griega', z='zeta')
# Femeninas que no acaban en -a, -as, -ción, -dad…, y masculinas que sí
FEMENINAS = set('veces vez leyes ley mujeres partes parte clases clase fases fase órdenes orden calles calle noches noche'.split())
MASCULINAS = set('día días programa programas problema problemas sistema sistemas tema temas idioma idiomas mapa mapas juristas '
                 'especialistas policía policías guardia guardias'.split())


def cifra(n, delante=''):
    """21 → «veintiuno»; con delante='m', «veintiún» (días); con delante='f', «veintiuna» (horas)"""
    if n >= 1_000_000:
        m, r = divmod(n, 1_000_000)
        return ('un millón' if m == 1 else cifra(m, 'm') + ' millones') + (' ' + cifra(r, delante) if r else '')
    if n >= 1000:
        m, r = divmod(n, 1000)
        return ('mil' if m == 1 else cifra(m, delante or 'm') + ' mil') + (' ' + cifra(r, delante) if r else '')
    if n == 100:
        return 'cien'
    if n > 100:
        c, r = divmod(n, 100)
        t = CIENTOS[c - 1]
        return (t[:-2] + 'as' if delante == 'f' and c > 1 else t) + (' ' + cifra(r, delante) if r else '')
    if n < 30:
        t = SUELTOS[n]
    else:
        d, u = divmod(n, 10)
        t = DECENAS[d - 3] + (' y ' + SUELTOS[u] if u else '')
    if t.endswith('uno'):
        t = t[:-1] + 'a' if delante == 'f' else ('veintiún' if n == 21 else t[:-1]) if delante == 'm' else t
    return t


def ordinal(n, femenino=False):
    t = ORDINALES[n - 1] if n <= len(ORDINALES) else cifra(n)
    return t[:-1] + 'a' if femenino and n <= len(ORDINALES) else t


def romano(t):
    v = dict(I=1, V=5, X=10, L=50, C=100)
    return sum(-v[a] if v[a] < v.get(b, 0) else v[a] for a, b in zip(t, t[1:] + ' '))


def genero(palabra):
    p = palabra.lower()
    if p in FEMENINAS:
        return 'f'
    if p in MASCULINAS:
        return 'm'
    return 'f' if re.search(r'(as?|ción|ciones|sión|siones|dad|dades|tud|tudes)$', p) else 'm' if re.search(r'[a-záéíóúñ]{2}$', p) else ''


# ---------- Siglas ----------
# sigla: (cómo se dice la primera vez en cada tema, cómo se dice después, con qué se enlaza tras un artículo: «art. 17 CE» → «artículo 17 de la Constitución»)
SIGLAS = {
    # Leyes
    'CE': ('Constitución', '', 'de la'),
    'CP': ('Código Penal', '', 'del'),
    'CC': ('Código Civil', '', 'del'),
    'LO': ('Ley Orgánica', '', 'de la'),
    'RD': ('Real Decreto', '', 'del'),
    'RDLeg': ('Real Decreto Legislativo', '', 'del'),
    'LECrim': ('Ley de Enjuiciamiento Criminal, o Lecrim,', 'Lecrim', 'de la'),
    'LBRL': ('Ley de Bases del Régimen Local', 'Ley de Bases', 'de la'),
    'LTSV': ('Ley de Tráfico', '', 'de la'),
    'RGC': ('Reglamento General de Circulación', 'Reglamento de Circulación', 'del'),
    'RGCond': ('Reglamento General de Conductores', '', 'del'),
    'RGV': ('Reglamento General de Vehículos', '', 'del'),
    'TREBEP': ('Estatuto Básico del Empleado Público', 'Estatuto Básico', 'del'),
    'TUE': ('Tratado de la Unión Europea', 'Tratado de la Unión', 'del'),
    'TFUE': ('Tratado de Funcionamiento de la Unión Europea', 'Tratado de Funcionamiento', 'del'),
    'LOPJ': ('Ley Orgánica del Poder Judicial', '', 'de la'),
    'LOTC': ('Ley Orgánica del Tribunal Constitucional', '', 'de la'),
    'LOREG': ('Ley Orgánica del Régimen Electoral General', 'Ley Electoral', 'de la'),
    'RGPD': ('Reglamento General de Protección de Datos', '', 'del'),
    'LOPDGDD': ('Ley Orgánica de Protección de Datos', '', 'de la'),
    'LOTT': ('Ley de Ordenación de los Transportes Terrestres', 'Ley de Transportes', 'de la'),
    'ROTT': ('Reglamento de Transportes', '', 'del'),
    'LPACAP': ('Ley del Procedimiento Administrativo Común', '', 'de la'),
    'LRJSP': ('Ley de Régimen Jurídico del Sector Público', '', 'de la'),
    'LJCA': ('Ley de la Jurisdicción Contencioso-administrativa', '', 'de la'),
    'LOPSC': ('Ley de Seguridad Ciudadana', '', 'de la'),
    'LOFCS': ('Ley de Fuerzas y Cuerpos de Seguridad', '', 'de la'),
    'LORPM': ('Ley de Responsabilidad Penal de los Menores', 'Ley del Menor', 'de la'),
    'TRLOTUP': ('Ley de Ordenación del Territorio', '', 'de la'),
    'LOE': ('Ley Orgánica de Educación', '', 'de la'),
    'CEDH': ('Convenio Europeo de Derechos Humanos', '', 'del'),
    'STC': ('sentencia del Tribunal Constitucional', '', 'de la'),
    'DA': ('disposición adicional', '', 'de la'),
    'DF': ('disposición final', '', 'de la'),
    # Boletines
    'BOE': ('Boletín Oficial del Estado', 'Boe', 'del'),
    'BOP': ('Boletín Oficial de la Provincia', '', 'del'),
    'DOGV': ('Diario Oficial de la Generalitat Valenciana', '', 'del'),
    # Instituciones y cuerpos
    'TC': ('Tribunal Constitucional', '', 'del'),
    'TS': ('Tribunal Supremo', '', 'del'),
    'AN': ('Audiencia Nacional', '', 'de la'),
    'TSJ': ('Tribunal Superior de Justicia', '', 'del'),
    'TSJCV': ('Tribunal Superior de Justicia de la Comunitat Valenciana', '', 'del'),
    'TJUE': ('Tribunal de Justicia de la Unión Europea', '', 'del'),
    'CGPJ': ('Consejo General del Poder Judicial', '', 'del'),
    'UE': ('Unión Europea', '', 'de la'),
    'BCE': ('Banco Central Europeo', '', 'del'),
    'EEE': ('Espacio Económico Europeo', '', 'del'),
    'ONU': ('Onu', '', 'de la'),
    'CEPE': ('Cepe', '', 'de la'),
    'AGE': ('Administración General del Estado', '', 'de la'),
    'CA': ('comunidad autónoma', '', 'de la'),
    'CCAA': ('comunidades autónomas', '', ''),
    'CV': ('Comunitat Valenciana', '', 'de la'),
    'AVL': ('Acadèmia Valenciana de la Llengua', 'Acadèmia', 'de la'),
    'FVMP': ('Federación Valenciana de Municipios y Provincias', '', 'de la'),
    'JGL': ('Junta de Gobierno Local', '', 'de la'),
    'AEPD': ('Agencia Española de Protección de Datos', '', 'de la'),
    'FCS': ('Fuerzas y Cuerpos de Seguridad', '', ''),
    'FCSE': ('Fuerzas y Cuerpos de Seguridad del Estado', '', ''),
    'FAS': ('Fuerzas Armadas', '', ''),
    'FFAA': ('Fuerzas Armadas', '', ''),
    'CNP': ('Cuerpo Nacional de Policía', '', 'del'),
    'IVASPE': ('Ivaspe', '', 'del'),
    'AVSRE': ('Agencia Valenciana de Seguridad y Respuesta a las Emergencias', 'Agencia Valenciana de Seguridad', 'de la'),
    'SPEIS': ('servicios de prevención, extinción de incendios y salvamento', '', ''),
    'CIE': ('centros de internamiento de extranjeros', '', ''),
    # Lo demás
    'TBC': ('trabajos en beneficio de la comunidad', '', ''),
    'MMA': ('masa máxima autorizada', '', 'de la'),
    'ADR': ('acuerdo a de erre', 'a de erre', 'del'),
    'AAI': ('autorización ambiental integrada', '', 'de la'),
    'RPT': ('relación de puestos de trabajo', '', 'de la'),
    'SMI': ('salario mínimo interprofesional', '', 'del'),
    'TIC': ('tecnologías de la información y la comunicación', '', ''),
    'VMP': ('vehículos de movilidad personal', '', ''),
    'ITV': ('i te uve', '', 'de la'),
    'CAP': ('cap', '', 'del'),
    'AM': ('a eme', '', 'del'),
    'ADN': ('a de ene', '', 'del'),
    'DVD': ('de uve de', '', 'del'),
    'GPS': ('ge pe ese', '', 'del'),
}
ABREVIADO = [(r'\bp\. ?ej\.', 'por ejemplo'), (r'\bCap\. (?=[IVX])', 'Capítulo '), (r'\bL\. (?=\d)', 'Ley '), (r'\bRes\. (?=\d)', 'Resolución '),
             (r'\bnúm\. (?=\d)', 'número '), (r'\bpárr\. (?=\d)', 'párrafo '), (r'\bOrden INT/', 'Orden de Interior '), (r'\bCosta/ENEL\b', 'Costa contra Enel'), (r'\bCEPE/ONU\b', 'Cepe Onu'),
             (r'\blas DA\b', 'las disposiciones adicionales'), (r'\bTBC(?= (?:de )?\d)', 'TBC,'), (r'\b(al|el|teléfono) 112\b', r'\1 uno uno dos'),
             (r'\by/o\b', 'y o'), (r'\bReglamento \(?UE\b\)?', 'Reglamento europeo'), (r'\bDirectiva \(?UE\b\)?', 'Directiva europea'),
             (r'\betc\.(?=\s+[A-ZÁÉÍÓÚÑ])', 'etcétera.'), (r'\betc\.', 'etcétera'), (r'\by ss\.(?=\s+[A-ZÁÉÍÓÚÑ])', 'y siguientes.'), (r'\by ss\.', 'y siguientes'),
             (r'\bn\.º ?(?=\d)', 'número '), (r'\bL\.O\.?(?= \d)', 'LO'), (r'\bS\. M\. ', 'Su Majestad '), (r'\bC\. Valenciana\b', 'Comunitat Valenciana'),
             (r'\b1 (?=Diputad|Senador|Concejal)', 'un '), (r'\bno UE\b', 'de fuera de la UE'),
             (r'\bI\+D\+[Ii]\b', 'investigación, desarrollo e innovación'), (r'(?<=[:,y] )([A-D])\. (?=[A-ZÁÉÍÓÚÑ])', r'\1, '),  # «A. Ética, B. Estatuto y C. Guerra»
             (r'\b(bis|ter|quater|quinquies)\.(?=\d)', r'\1 punto '), (r'\b(?:Recomendación )?Rec\((\d{4})\)(\d+)', r'Recomendación \1, número \2'), (r"\bD'Hondt\b", 'Dont'), (r'\b60/40\b', 'sesenta cuarenta')]
UNIDADES = {'h': ('hora', 'horas'), 'min': ('minuto', 'minutos'), 'kg': ('kilo', 'kilos'), 'km': ('kilómetro', 'kilómetros'),
            'm': ('metro', 'metros'), 'cm': ('centímetro', 'centímetros'), 'cm³': ('centímetro cúbico', 'centímetros cúbicos'),
            't': ('tonelada', 'toneladas'), '€': ('euro', 'euros'), '%': ('por ciento', 'por ciento'), 'hab': ('habitante', 'habitantes'),
            'km/h': ('kilómetro por hora', 'kilómetros por hora'), 'mg/l': ('miligramo por litro', 'miligramos por litro'),
            'g/l': ('gramo por litro', 'gramos por litro'), 'W': ('vatio', 'vatios'), 'kW': ('kilovatio', 'kilovatios'),
            'kW/kg': ('kilovatio por kilo', 'kilovatios por kilo')}
# Palabras que la voz acentúa mal si se dejan como están
COMO_SUENA = [(r'\b([Hh])abeas\b', r'\1ábeas')]


# ---------- Una línea ----------
ROMANO = r'(?:X{1,3}(?:IX|IV|V?I{0,3})|IX|IV|V?I{1,3}|V)'
ENLACES = {'Ley': 'de la', 'Orden': 'de la', 'Directiva': 'de la', 'Decreto': 'del', 'Real Decreto': 'del', 'Reglamento': 'del', 'Código': 'del', 'Estatuto': 'del'}
TRAS_ARTICULO = (r'\b[Aa]rtículos?\b[^;:()]{0,70}?(\d|[ºª]|\bbis|\bter|\bquater|letras? (?:\w+ y )?(' + '|'.join(LETRAS.values()) + r'))\)? $'
                 r'|\b([Tt]ítulo|[Cc]apítulo|[Ll]ibro|[Ss]ección|[Aa]nexo)s?((,| y| a)? [IVX]+)+ $')
NUMERO = r'\d{1,3}(?:\.\d{3})+(?:,\d+)?(?![\d.]\d)|\d+(?:,\d+)?'
UNIDAD = '|'.join(map(re.escape, sorted(UNIDADES, key=len, reverse=True)))


def limpiar(t):
    t = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', t)
    t = re.sub(r'\*+|`|[«»“”"]', '', t)
    return re.sub(r'\s+', ' ', t).strip()


def deletrea(t):
    return ' '.join(LETRAS[c] for c in t.lower())


def decir(t, vistas=None):
    """Una línea del tema tal como se lee. «vistas» son las siglas que ya han salido en ese tema."""
    vistas = set() if vistas is None else vistas
    t = limpiar(t)
    for viejo, nuevo in ABREVIADO:
        t = re.sub(viejo, nuevo, t)
    t = re.sub(r'(?<=[A-Z]{2}) (?=arts?\.)', ', ', t)
    t = re.sub(r'\b([Aa])rts\.\s*', r'\1rtículos ', t)
    t = re.sub(r'\b([Aa])rt\.\s*', r'\1rtículo ', t)
    t = letras(t)
    t = re.sub(r'\b(' + '|'.join(sorted(SIGLAS, key=len, reverse=True)) + r')\b', lambda m: sigla(m, vistas), t)
    t = re.sub(r' ?\(\)', '', re.sub(r'\(, ', '(', t))
    t = re.sub(rf'(?<=[\w)] )(?=({"|".join(ENLACES)})\b)', lambda m: ENLACES[m[1]] + ' ' if re.search(TRAS_ARTICULO, m.string[:m.start()]) else '', t)
    t = romanos(t)
    t = fechas_y_leyes(t)

    # Signos que van delante de una cifra o separan dos cosas
    for signo, dicho in (('≤', 'hasta'), ('≥', 'desde'), ('>', 'más de'), ('<', 'menos de')):
        t = re.sub(rf'{signo}\s*(?=\d)', dicho + ' ', t)
    t = re.sub(r'(^|[\s(])\+(?=\d)', r'\1más de ', t)  # «+60 km/h», pero no «30 + 30»
    t = '; '.join(re.sub(r'\s*→\s*', ', ' if c.count('→') > 1 else ': ', c) for c in t.split('; '))
    t = re.sub(r'\s*=\s*', ': ', t)
    t = re.sub(r'\s+[–—/]\s+', ', ', t)
    t = re.sub(r'(?<=[\w%€])\s?[–-]\s?(?=\d)|(?<=\w)–(?=\w)', ' a ', t)

    # Cantidades con su unidad, apartados y números sueltos
    t = re.sub(r'(millón|millones) ?€', r'\1 de euros', t)
    t = re.sub(rf'({NUMERO})\s?({UNIDAD})(?![\w/³])\.?(?=(\s[a-záéíóúñ(])?)', lambda m: con_unidad(m[1], m[2]) + ('' if m[3] or m[0][-1] != '.' else '.'), t)
    t = re.sub(r'(?<!\d)(?<!\d[.,])(\d{1,3}(?:\.\d{3})+|\d+)((?:\.\d{1,2})+)?(,\d+)?(?:(\s+)([a-záéíóúñ]+))?',
               lambda m: (apartado(m[1] + m[2]) if m[2] else cantidad(m[1] + (m[3] or ''), m[5] or '')) + (m[4] or '') + (m[5] or ''), t)

    # Lo demás
    t = re.sub(r'(?<=\w)/(?=\w)', ' o ', t)
    t = re.sub(rf'\b(letra (?:{"|".join(LETRAS.values())})|letras \w+ y \w+) (?=del? )', r'\1, ', t)
    t = re.sub(r'\s*\+\s*', ' más ', t)
    t = re.sub(r'\s*…', ', etcétera', t)
    for _ in range(3):
        t = re.sub(r'\s*\(([^()]*)\)(,(?! [yeo] ))?', lambda m: f', {m[1]}' + (';' if m[2] else ','), t)  # «mensual (>20.000), bimestral (…)»: el «;» separa
    t = re.sub(r'\s+([,.;:?!])', r'\1', t)
    t = re.sub(r'[,\s]*,(?=[.;:?!,])', '', t)
    t = re.sub(r'([;:]),', r'\1', t)
    t = re.sub(r'\.(?=:)|(?<=\.),(?= [A-ZÁÉÍÓÚÑ])', '', t)
    t = re.sub(r'^[\s,]+|[\s,]+$', '', t)
    for viejo, nuevo in COMO_SUENA:
        t = re.sub(viejo, nuevo, t)
    t = re.sub(r'\s+', ' ', t)
    t = re.sub(r'(^|[.?!] )([a-záéíóúñ])', lambda m: m[1] + m[2].upper(), t)
    return t if not t or t[-1] in '.;:?!' else t + '.'


def letras(t):
    """«a) guardar silencio», «art. 3.d», «de la letra a) a la j)», «letras a–q» y clases como «C1+E» o «L1e»"""
    t = re.sub(r'^([a-zñ])\)\s+', lambda m: f'Letra {LETRAS[m[1]]}: ', t)
    t = re.sub(r'(?<=\d)[. ]([a-zñ])(\)?) y ([a-zñ])\2(?=[ ,;.)])', lambda m: f', letras {LETRAS[m[1]]} y {LETRAS[m[3]]}', t)  # «art. 77 c y d»
    t = re.sub(r'(?<=\d) (?=[a-zñ]\), [a-zñ]\))', ', letras ', t)
    t = re.sub(r' ?\(([a-zñ])\)', lambda m: f', letra {LETRAS[m[1]]},', t)
    t = re.sub(r'(?<=\d)\.([a-zñ])\b(\))?', lambda m: f', letra {LETRAS[m[1]]}' + suyo(m, 2), t)
    t = re.sub(r'\b(letras |(?<=\())([a-zñ])(?:–| a )([a-zñ]{1,2})\b', lambda m: f'letras de la {LETRAS[m[2]]} a la {deletrea(m[3])}', t)
    t = re.sub(r'(?<![\w/])([a-zñ])(\))(?=(\s+a\b)?)', lambda m: m[0] if es_unidad(m) else LETRAS[m[1]] + suyo(m, 2) + (',' if m[3] else ''), t)
    t = re.sub(r'\b([A-Z]{1,2})(\d)([a-z]?)(?:-([A-Z]))?(?![\w/])', lambda m: ('categoría ' if m[1] == 'O' else '') + ' '.join(x for x in (deletrea(m[1]), cifra(int(m[2])), deletrea(m[3]), deletrea(m[4] or '')) if x), t)
    t = re.sub(r'\b([A-Z]{1,2})-(\d{1,3})\b', lambda m: f'{deletrea(m[1])} {cifra(int(m[2]))}', t)  # señales: «S-3»
    return re.sub(r'(?<![\w./-])(?<!\d )([B-DF-HJ-NP-TWZ])(?![\w/)\']|\.\w)', lambda m: LETRAS[m[1].lower()], t)


def es_unidad(m):
    """El «h)» de «(24 h)» son horas; el de «art. 520.2 h)», una letra"""
    antes = m.string[:m.start()]
    return m[1] in UNIDADES and bool(re.search(r'\d\s?$', antes)) and not re.search(r'\b[Aa]rtículos?\s[\d.,\sy]+$', antes)


def suyo(m, g):
    """El «)» de «art. 520.2.a)» es de la letra y no se lee; el de «(art. 3.d)» cierra el paréntesis y hay que dejarlo"""
    antes, despues = m.string[:m.start()], m.string[m.end():]
    return ')' if m[g] and antes.count('(') > antes.count(')') and not despues.startswith(')') else ''


def sigla(m, vistas):
    larga, corta, enlace = SIGLAS[m[0]]
    antes, despues = m.string[:m.start()], m.string[m.end():]
    explicada = antes.endswith('(') and despues[:1] in (')', ',')  # «Ley de Bases del Régimen Local (LBRL)»
    dicho = corta if corta and (explicada or m[0] in vistas) else larga
    vistas.add(m[0])
    palabras = set(re.findall(r'\w{4,}', dicho.lower()))
    if explicada and palabras and palabras <= set(re.findall(r'\w+', antes[-150:].lower())):
        return ''  # se acaba de decir entero: «Poder Judicial (LOPJ)»
    return (enlace + ' ' if enlace and re.search(TRAS_ARTICULO, antes) else '') + dicho


def romanos(t):
    """Títulos, capítulos y anexos: «Títulos IV y V» → «Títulos cuarto y quinto»; de once en adelante, y los anexos, con el número"""
    def dice(r, fem=False, numero=False):
        n = romano(r)
        return cifra(n) if numero or n > 10 else ordinal(n, fem)
    t = re.sub(r'\((I{1,3}|IV|V)\)', lambda m: f', {dice(m[1], True)} parte,', t)
    t = re.sub(rf'\b({ROMANO})\.([A-Z])\b', lambda m: f'{m[1]}, letra {deletrea(m[2])},', t)
    t = re.sub(rf'\b(([Tt]ítulo|[Cc]apítulo|[Ll]ibro|[Aa]nexo|[Pp]arte)s?|[Ss]ecci(?:ón|ones)|[Vv]icepresidencia)((?:(?:,| y| o| a| ni|, letra \w+,)*\s{ROMANO}\b)+)',
               lambda m: m[1] + re.sub(rf'\b{ROMANO}\b', lambda r: dice(r[0], m[1][0] in 'SsVv', m[1][0] in 'Aa'), m[3]), t)
    t = re.sub(rf'(^|[:;.] )({ROMANO})(?=,| \()', lambda m: m[1] + dice(m[2]).capitalize(), t)
    return re.sub(r'\b(?=[IVX]{2})' + ROMANO + r'\b', lambda m: dice(m[0]), t)


def fechas_y_leyes(t):
    t = re.sub(r'\b(\d{1,2}):(\d{2})\b(?: horas| h\b)?', lambda m: f'{cifra(int(m[1]), "f")} horas' if m[2] == '00' else f'{cifra(int(m[1]), "f")} y {cifra(int(m[2]))}', t)
    t = re.sub(r'\b(\d{1,2})([/-])(\d{1,2})\2(\d{4})\b', lambda m: f'{cifra(int(m[1]))} de {MESES[int(m[3]) - 1]} de {cifra(int(m[4]))}', t)
    t = re.sub(r'\b(\d+)/(\d{4})\b', lambda m: f'{cifra(int(m[1]))} de {cifra(int(m[2]))}', t)
    t = re.sub(r'\b(\d)/(\d{1,2})\b(?!/)', lambda m: fraccion(int(m[1]), int(m[2])) or m[0], t)
    t = re.sub(r'\b(\d+)/(\d{2,3})\b(?!/)', lambda m: f'{cifra(int(m[1]))} barra {cifra(int(m[2]))}', t)
    t = re.sub(r'(?<=\d)\.(\d{1,2})\.?([ºª])', lambda m: ', ' + ordinal(int(m[1]), m[2] == 'ª'), t)
    t = re.sub(r'\b(\d{1,2})\.?([ºª])', lambda m: ordinal(int(m[1]), m[2] == 'ª'), t)
    return re.sub(r'(?<![\d.,])0(\d)\b(?![.,]\d)', lambda m: 'cero ' + cifra(int(m[1])), t)


def con_unidad(n, ud):
    una = UNIDADES[ud][n != '1']
    return cantidad(n, una.split()[0]) + ' ' + una


def fraccion(a, b):
    if not (0 < a < b and b in FRACCIONES):
        return None
    return f'{cifra(a, "m")} {FRACCIONES[b]}{"s" if a > 1 else ""}'


def apartado(t):
    """17.1 → «diecisiete punto uno»"""
    return ' punto '.join(cifra(int(x)) for x in t.split('.'))


NO_NOMBRE = set('a al ante bajo con de del desde e el en entre es hasta la las lo los ni no o para pero por que se según si sin sobre su sus '
                'tras u un una y bis ter ambos como cada más salvo punto letra'.split())


def cantidad(t, siguiente=''):
    entero, _, dec = t.replace('.', '').partition(',')
    if dec:
        return cifra(int(entero)) + ' coma ' + ' '.join(['cero'] * (len(dec) - len(dec.lstrip('0'))) + ([cifra(int(dec))] if int(dec) else []))
    nombre = siguiente if siguiente not in NO_NOMBRE else ''
    return cifra(int(entero), genero(nombre) if nombre and nombre != 'por ciento' else '')


# ---------- Un tema ----------
def titulo_tema(n):
    js = (RAIZ / 'web/js/temario.js').read_text(encoding='utf-8')
    temas = json.loads(re.search(r'(?s)export const TEMAS = (\[.*?\n\]);', js)[1])
    return next(t for t in temas if t['n'] == n)


def escrito(n):
    """El tema tal como está escrito, sin las notas ocultas ni la lista de fuentes del final (el tema 9 tiene otro apartado «Fuentes…»)"""
    md = (RAIZ / f'web/contenido/tema-{n:02d}.md').read_text(encoding='utf-8').replace('\r', '')
    return re.split(r'(?m)^## Fuentes *$', re.sub(r'(?s)<!--.*?-->', '', md))[0]


def guion(n):
    """Lo que se lee de un tema: [{'tipo', 'nivel', 'texto'}…]"""
    md = escrito(n)
    vistas, sale = set(), []

    def pon(tipo, texto, nivel=0):
        sale.append({'tipo': tipo, 'nivel': nivel, 'texto': texto})
    tema = titulo_tema(n)
    pon('portada', f'Tema {cifra(n)}.')
    pon('portada', decir(tema['titulo'], vistas))
    cabecera = []
    for linea in md.split('\n'):
        if not linea.strip():
            cabecera = []
        elif m := re.match(r'(#{2,3})\s+(.*)', linea):
            pon('apartado' if len(m[1]) == 2 else 'subapartado', decir(m[2], vistas))
            sale[-1]['titulo'] = limpiar(m[2])
        elif re.match(r'\s*\|[\s:|-]+\|\s*$', linea):
            continue
        elif m := re.match(r'\s*\|(.*)\|\s*$', linea):
            celdas = [c.strip() for c in m[1].split('|')]
            if not cabecera:
                cabecera = celdas
                continue
            celdas = [re.sub(r'^(\W*)([a-z]\))(\W*)$', r'letra \2', c) for c in celdas]
            if len(celdas) == 2 and re.fullmatch(r'\*{0,2}\d+\*{0,2}', celdas[1]):
                celdas[1] += ' ' + cabecera[1].lower()  # «Puntos | 6» → «seis puntos»
            resto = [c if len(celdas) == 2 else f'{h}: {c}' for h, c in zip(cabecera[1:], celdas[1:]) if c not in ('', '—')]
            # «C1» se entiende mejor como «Clase C1»
            clase = cabecera[0] + ' ' if re.match(r'(AM|[A-Z]\d?e?(\+E)?|\d(\.\d)?)(?=$|,| \()', celdas[0]) and re.match('Clase|Categor|Vehíc', cabecera[0]) else ''
            pon('fila', decir(f'{clase}{celdas[0]}: ' + '; '.join(resto), vistas), 1)
        elif m := re.match(r'(\s*)(-|\d+\.)\s+(.*)', linea):
            nivel = len(m[1]) // 2 + 1
            texto = m[3] if m[2] == '-' else f'{ordinal(int(m[2][:-1])).capitalize()}: {m[3]}'
            pon('punto', decir(texto, vistas), nivel)
        else:
            pon('parrafo', decir(re.sub(r'^>\s*', '', linea), vistas))
    pon('cierre', f'Fin del tema {cifra(n)}.')
    return sale


def sin_traducir(texto):
    return re.findall(r'\d[\d.,/]*|[^\w\s.,;:¿?¡!\'-]|\b[A-ZÁÉÍÓÚÑ]{2,}\b|\b\w*[a-z][A-Z]\w*\b|\b[A-Za-z]{1,4}\.(?=\s[a-z])', texto)


# ---------- Pruebas ----------
CASOS = [
    ('nadie puede ser privado de libertad (art. 17.1 CE)', 'Nadie puede ser privado de libertad, artículo diecisiete punto uno de la Constitución.'),
    ('**Detención por particulares (art. 490)**: cualquier persona **puede** detener:', 'Detención por particulares, artículo cuatrocientos noventa: cualquier persona puede detener:'),
    ('«De la detención» (arts. 489-501), y capítulo IV', 'De la detención, artículos cuatrocientos ochenta y nueve a quinientos uno, y capítulo cuarto.'),
    ('**LO 6/1984, de 24 de mayo**.', 'Ley Orgánica seis de mil novecientos ochenta y cuatro, de veinticuatro de mayo.'),
    ('a) **guardar silencio**, no contestar;', 'Letra a: guardar silencio, no contestar;'),
    ('Los derechos del art. 520.2 van de la letra **a) a la j)**.', 'Los derechos del artículo quinientos veinte punto dos van de la letra a, a la jota.'),
    ('como legitimado (art. 3.d).', 'Como legitimado, artículo tres, letra de.'),
    ('72 h + prórroga de **48 h**, resuelta en 24 h (art. 520 bis).', 'Setenta y dos horas más prórroga de cuarenta y ocho horas, resuelta en veinticuatro horas, artículo quinientos veinte bis.'),
    ('Adaptación (art. 520.2 bis): se adapta', 'Adaptación, artículo quinientos veinte punto dos bis: se adapta.'),
    ('máximo **5 + 5 días**, menores de 16 años', 'Máximo cinco más cinco días, menores de dieciséis años.'),
    ('(art. 17.2 CE y art. 520.1 LECrim).', 'Artículo diecisiete punto dos de la Constitución y artículo quinientos veinte punto uno de la Ley de Enjuiciamiento Criminal, o Lecrim.'),
    ('21 días, 21 horas, 1 hora, 1 mes, 200 personas, 500 euros', 'Veintiún días, veintiuna horas, una hora, un mes, doscientas personas, quinientos euros.'),
    ('multa de 1.500 € y 0,25 mg/l', 'Multa de mil quinientos euros y cero coma veinticinco miligramos por litro.'),
    ('mayoría de 3/5; si no, 2/3', 'Mayoría de tres quintos; si no, dos tercios.'),
    ('Libro II, Título XVII, Título VI', 'Libro segundo, Título diecisiete, Título sexto.'),
    ('designar abogado (letra c) y otras (art. 520.2.c)); lo del art. 520.6.d)', 'Designar abogado, letra ce, y otras, artículo quinientos veinte punto dos, letra ce; lo del artículo quinientos veinte punto seis, letra de.'),
    ('Ley de enjuiciamiento criminal (II). Detención.', 'Ley de enjuiciamiento criminal, segunda parte. Detención.'),
    ('**250 W**, 125 cm³, 0,2 kW/kg y >45 km/h', 'Doscientos cincuenta vatios, ciento veinticinco centímetros cúbicos, cero coma dos kilovatios por kilo y más de cuarenta y cinco kilómetros por hora.'),
    ('mensual (>20.000), bimestral (5.001 a 20.000)', 'Mensual, más de veinte mil; bimestral, cinco mil uno a veinte mil.'),
    ('Reglamento (UE) 2016/679, art. 22.4.ª CP', 'Reglamento europeo dos mil dieciséis barra seiscientos setenta y nueve, artículo veintidós, cuarta del Código Penal.'),
    ('línea anterior → grado → varón; art. 99 → investidura', 'Línea anterior, grado, varón; artículo noventa y nueve: investidura.'),
    ('Se señaliza con S-3; el B y el C1+E', 'Se señaliza con ese tres; el be y el ce uno más E.'),
    ('a las 15:00 horas, en el Boletín Oficial del Estado (BOE) del 19-05-2026', 'A las quince horas, en el Boletín Oficial del Estado, Boe, del diecinueve de mayo de dos mil veintiséis.'),
    ('hermanos, etc. Pena del art. 172 ter.5 (arts. 326 y ss.). Rec(2001)10', 'Hermanos, etcétera. Pena del artículo ciento setenta y dos ter punto cinco, artículos trescientos veintiséis y siguientes. Recomendación dos mil uno, número diez.'),
    ('competencias propias (art. 25.2.f y g LBRL)', 'Competencias propias, artículo veinticinco punto dos, letras efe y ge, de la Ley de Bases del Régimen Local.'),
    ('En la C. Valenciana, permiso B. Muy graves del art. 77 a), c) e i). Falsear informes (i).', 'En la Comunitat Valenciana, permiso be. Muy graves del artículo setenta y siete, letras a, ce e i. Falsear informes, letra i.'),
    ('> 5.000 hab.: además, 1 Diputado y un extranjero no UE', 'Más de cinco mil habitantes: además, un Diputado y un extranjero de fuera de la Unión Europea.'),
    ('la masa máxima autorizada (MMA) del camión', 'La masa máxima autorizada del camión.'),
    ('Particulares: **pueden** detener (art. 490). Agentes: no', 'Particulares: pueden detener, artículo cuatrocientos noventa. Agentes: no.'),
]


def probar():
    mal = 0
    for t, esperado in CASOS:
        if (r := decir(t)) != esperado:
            mal += 1
            print(f'✗ {t}\n   sale:     {r}\n   esperado: {esperado}')
    print(f'{len(CASOS) - mal} de {len(CASOS)} reglas bien')
    for n in range(1, 41):
        partes, leido = guion(n), escrito(n)
        falta = [a for a in re.findall(r'(?m)^##+ +(.*)', leido) if limpiar(a) not in [p.get('titulo') for p in partes]]
        if falta or sum(len(p['texto']) for p in partes) < 0.85 * len(leido):
            mal += 1
            print(f'✗ Tema {n}: no se lee entero', falta)
        restos = [x for p in guion(n) for x in sin_traducir(p['texto'])]
        if restos:
            print(f'Tema {n}: {len(restos)} cosas sin traducir: ' + ', '.join(sorted(set(restos))[:14]))
    return mal


if __name__ == '__main__':
    if sys.argv[1:] == ['probar']:
        sys.exit(1 if probar() else 0)
    for p in guion(int(sys.argv[1])):
        print(('\n## ' if p['tipo'] == 'apartado' else '  ' * p['nivel']) + p['texto'])
