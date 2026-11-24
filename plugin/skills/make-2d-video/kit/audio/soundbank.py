"""Compact built-in Ogg audio library for offline aiTrends 2D Studio.

The packaged clips in soundbank/ are original synthesized/baked foley,
NOT downloaded CC0 recordings. No network access, login or sound-generation
service is required to use them. Existing procedural SFX remain available.

    python audio/soundbank.py --list
    python audio/soundbank.py --make door_close --out build/door_close.wav
"""
import argparse
import functools
import json
import os
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'tools'))
from common import load_audio
from dsp import SR, as_stereo, fade, write_wav
import sfx as procedural

BANK = Path(__file__).resolve().parent / 'soundbank'

@functools.lru_cache(maxsize=1)
def catalog():
    with (BANK / 'manifest.json').open(encoding='utf-8') as f:
        return json.load(f)['clips']


def has(name):
    return name in catalog()


@functools.lru_cache(maxsize=32)
def _decoded(name):
    record = catalog()[name]
    candidate = BANK / record['file']
    if candidate.parent.resolve() != BANK.resolve() or not candidate.is_file():
        raise FileNotFoundError('missing embedded audio sample: ' + name)
    return as_stereo(load_audio(str(candidate), SR, mono=False)).astype(np.float32)


def make(name, *, dur=None, seed=None, pitch=None, mode='hybrid'):
    """Return sample or original procedural effect; resolve without online calls.

    Prefix `sample:` forces a packaged clip; `procedural:` forces the legacy
    generator. Optional duration truncates packaged samples, never repeats them.
    """
    if not isinstance(name, str) or not name:
        raise ValueError('sound name must be a nonempty string')
    if name.startswith('sample:'):
        mode = 'sample'; name = name.split(':', 1)[1]
    elif name.startswith('procedural:'):
        mode = 'procedural'; name = name.split(':', 1)[1]
    if mode not in {'hybrid', 'sample', 'procedural'}:
        raise ValueError('audio mode must be hybrid, sample or procedural')
    if mode != 'procedural' and has(name):
        audio = _decoded(name).copy()
        # Small deterministic playback-speed variation avoids identical footsteps.
        if pitch is not None and 0.75 <= float(pitch) <= 1.25 and abs(float(pitch) - 1) > 0.0001:
            from scipy.signal import resample_poly
            from fractions import Fraction
            r = Fraction(float(pitch)).limit_denominator(200)
            audio = resample_poly(audio, r.denominator, r.numerator, axis=0).astype(np.float32)
        if dur is not None and float(dur) > 0:
            count = int(round(SR * float(dur)))
            if count < len(audio):
                audio = fade(audio[:count], 0, min(.016, count / SR / 3))
        return audio
    if mode == 'sample':
        raise KeyError('packaged sample not found: ' + name)
    return procedural.make(name, dur=dur, seed=seed, pitch=pitch)


def effect_names():
    return sorted(set(catalog()) | set(procedural.LIB))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--make')
    ap.add_argument('--out', default='sample.wav')
    ap.add_argument('--mode', choices=['hybrid', 'sample', 'procedural'], default='hybrid')
    args = ap.parse_args()
    if args.list or not args.make:
        print('PACKAGED BANK (already included in the .plugin):')
        for key, meta in sorted(catalog().items()):
            print(f"  {key:20s} {meta['duration']:>5.2f}s  {meta['description']}")
        print(f'\nPROCEDURAL FALLBACK: {len(procedural.LIB)} legacy effects')
    if args.make:
        os.makedirs(os.path.dirname(args.out) or '.', exist_ok=True)
        write_wav(args.out, make(args.make, mode=args.mode))
        print('wrote', args.out)


if __name__ == '__main__':
    main()
