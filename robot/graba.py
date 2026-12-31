"""Graba los temas en MP3 con una voz de ordenador libre y gratis (Supertonic), para escucharlos.

  python robot/graba.py 20 --salida grabado

De cada tema salen tema-20.mp3 y tema-20.json (duración, en qué segundo empieza cada apartado y qué frases han quedado con dudas).
El texto que se lee lo prepara voz.py. Cada frase se escucha recién grabada (oido.py) y se repite si se ha comido o cambiado algo.
Lo usa GitHub (.github/workflows/voz.yml). Necesita supertonic, soundfile, imageio-ffmpeg y faster-whisper."""
import argparse
import json
import re
import subprocess
import time
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import soundfile as sf

from audios import huella
from oido import abre_oido, fallos
from voz import guion, titulo_tema

VOCES = {'hombre': 'M1', 'mujer': 'F1'}
# Segundos de silencio antes de cada cosa, para que se note de oído dónde acaba una y empieza otra
PAUSAS = {'portada': 0.6, 'apartado': 1.4, 'subapartado': 1.0, 'parrafo': 0.7, 'fila': 0.6, 'cierre': 1.4}
PUNTO = {1: 0.65, 2: 0.45, 3: 0.35}
TRAS_TITULO, ENTRE_FRASES, ENTRE_TROZOS = 0.7, 0.38, 0.22
LARGA, CORTA = 240, 40  # letras: en las frases más largas la voz corre y se come palabras, y se leen en trozos no más cortos que eso
VUELTAS, PASABLE = 5, 1  # veces que se intenta cada frase y letras distintas que se dan por buenas (al segundo intento)


def abre_voz(nombre):
    """Devuelve una función que lee un texto y las muestras por segundo"""
    from supertonic import TTS
    tts = TTS(auto_download=True)
    estilo = tts.get_voice_style(voice_name=VOCES[nombre])

    def habla(t):
        x, _ = tts.synthesize(text=t, voice_style=estilo, total_steps=8, speed=1.05, lang='es')
        return recorta(x, tts.sample_rate)
    return habla, tts.sample_rate


def recorta(x, sr, margen=0.04):
    """Quita el silencio de los extremos: las pausas las pone este programa"""
    x = np.asarray(x, dtype=np.float32).reshape(-1)
    hay = np.flatnonzero(np.abs(x) > max(0.004, 0.012 * np.abs(x).max(initial=0)))
    m = int(margen * sr)
    return x[max(0, hay[0] - m):hay[-1] + m] if len(hay) else x[:0]


def trocea(t):
    """Una frase muy larga, partida por el «;» o los dos puntos más cercanos a la mitad y, si no hay, por una coma"""
    if len(t) <= LARGA:
        return [t]
    for signo in ('[;:]', ','):
        cortes = [m.end() for m in re.finditer(signo + r'(?=\s)', t) if CORTA <= m.end() <= len(t) - CORTA]
        if cortes:
            c = min(cortes, key=lambda c: abs(c - len(t) / 2))
            return [*trocea(t[:c]), *trocea(t[c:].strip())]
    return [t]


def frases(partes):
    """Cada frase (o trozo) con el silencio que lleva delante y, si empieza un apartado, su título"""
    sale, antes = [], ''
    for p in partes:
        pausa = PUNTO.get(p['nivel'], 0.35) if p['tipo'] == 'punto' else PAUSAS[p['tipo']]
        if antes in ('apartado', 'subapartado'):
            pausa = TRAS_TITULO
        for i, t in enumerate(re.split(r'(?<=[.;?!])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])', p['texto'])):
            titulo = '' if i else p['titulo'] if p['tipo'] == 'apartado' else 'Título del tema' if p['tipo'] == 'portada' and not sale else ''
            for k, x in enumerate(trocea(t)):
                sale.append({'texto': x, 'pausa': ENTRE_TROZOS if k else ENTRE_FRASES if i else pausa, 'titulo': '' if k else titulo})
        antes = p['tipo']
    return sale


def lee(textos, habla, sr, oye):
    """Graba cada frase, la escucha y repite las que no se entienden enteras. Se queda con la mejor de cada una y dice cuáles siguen con dudas."""
    mejor, toca = [(9999, None)] * len(textos), list(range(len(textos)))
    hueco = np.zeros(int(0.5 * sr), dtype=np.float32)
    for vuelta in range(1, VUELTAS + 1):
        t0 = time.time()
        nuevas = {i: habla(textos[i]) for i in toca}
        t1 = time.time()
        grupos = [[]]  # se escuchan de medio minuto en medio minuto, que es lo que oye de una vez
        for i in toca:
            if grupos[-1] and sum(len(nuevas[k]) + len(hueco) for k in [*grupos[-1], i]) > 28 * sr:
                grupos.append([])
            grupos[-1].append(i)
        for g in grupos:
            junto = np.concatenate([y for i in g for y in (nuevas[i], hueco)])
            oido = oye(['-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-'], junto.tobytes())
            for i, n in zip(g, fallos([textos[i] for i in g], oido)):
                if n < mejor[i][0]:
                    mejor[i] = (n, nuevas[i])
        toca = [i for i in toca if mejor[i][0] > (PASABLE if vuelta > 1 else 0)]
        print(f'Vuelta {vuelta}: quedan {len(toca)} de {len(textos)} frases por entender del todo ({t1 - t0:.0f} s leyendo y {time.time() - t1:.0f} escuchando)', flush=True)
        if not toca:
            break
    for i in toca:
        print(f'  Con dudas ({mejor[i][0]} letras): {textos[i]}')
    return [x for _, x in mejor], [[mejor[i][0], textos[i]] for i in toca]


def monta(frs, sonidos, sr):
    """Junta las frases con sus pausas. Devuelve el sonido y en qué segundo empieza cada apartado."""
    sonido, largo, marcas = [], 0, []
    for f, x in zip(frs, sonidos):
        hueco = np.zeros(int(f['pausa'] * sr), dtype=np.float32)
        if f['titulo']:
            marcas.append({'t': round((largo + len(hueco)) / sr, 1) if marcas else 0, 'titulo': f['titulo']})
        sonido += [hueco, x]
        largo += len(hueco) + len(x)
    return np.concatenate(sonido + [np.zeros(int(0.8 * sr), dtype=np.float32)]), marcas


def a_mp3(x, sr, archivo, titulo):
    """Mismo volumen en todos los temas (-17 LUFS) y MP3 de 48 kbps, que en voz se oye bien y ocupa poco"""
    ffmpeg, wav = imageio_ffmpeg.get_ffmpeg_exe(), Path(archivo).with_suffix('.wav')
    sf.write(wav, x / max(1e-6, np.abs(x).max()) * 0.9, sr, subtype='PCM_16')
    norma = 'loudnorm=I=-17:TP=-1.5:LRA=11'
    r = subprocess.run([ffmpeg, '-hide_banner', '-i', str(wav), '-af', norma + ':print_format=json', '-f', 'null', '-'], capture_output=True, text=True, check=True)
    m = json.loads(r.stderr[r.stderr.rindex('{'):r.stderr.rindex('}') + 1])
    fina = (f"{norma}:linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
            f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}")
    subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', '-i', str(wav), '-af', fina, '-ac', '1', '-ar', '24000',
                    '-c:a', 'libmp3lame', '-b:a', '48k', '-metadata', f'title={titulo}', '-metadata', 'artist=Oposición PL',
                    '-metadata', 'comment=Voz generada por ordenador (Supertonic 3)', str(archivo)], check=True)
    wav.unlink()


def main():
    a = argparse.ArgumentParser()
    a.add_argument('temas', nargs='*', type=int, help='sin ninguno, solo descarga la voz y el programa que escucha')
    a.add_argument('--voz', choices=VOCES, default='hombre')
    a.add_argument('--salida', default='grabado')
    a.add_argument('--toma', type=int, default=0, help='otro número da otra lectura del mismo texto')
    a = a.parse_args()
    (habla, sr), oye, sale = abre_voz(a.voz), abre_oido(), Path(a.salida)
    sale.mkdir(parents=True, exist_ok=True)
    for n in a.temas:
        np.random.seed(n + 100 * a.toma)
        frs = frases(guion(n))
        sonidos, dudas = lee([f['texto'] for f in frs], habla, sr, oye)
        x, marcas = monta(frs, sonidos, sr)
        f = sale / f'tema-{n:02d}.mp3'
        a_mp3(x, sr, f, f"Tema {n}: {titulo_tema(n)['corto']}")
        f.with_suffix('.json').write_text(json.dumps({'tema': n, 'huella': huella(n), 'segundos': round(len(x) / sr, 1), 'apartados': marcas, 'dudas': dudas},
                                                     ensure_ascii=False, indent=1), encoding='utf-8')
        print(f'{f.name}: {len(x) / sr / 60:.1f} minutos, {f.stat().st_size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
