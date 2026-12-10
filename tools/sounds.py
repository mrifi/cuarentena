# Normaliza y recorta los efectos de sonido para que el golpe suene justo al impactar.
# uso: python3 tools/sounds.py <carpeta con s_<nombre>.mp3 originales>
# Necesita ffmpeg y numpy. Escribe en public/snd/.
import subprocess, numpy as np, os, sys, wave, tempfile
SR = 44100
SRC = sys.argv[1].rstrip('/') + '/'
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'snd') + '/'
TMP = tempfile.gettempdir() + '/'

def load(p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True).stdout
    a = np.frombuffer(raw, np.float32).astype(np.float64)
    return a - a.mean()

def env(a, w=441):
    n = len(a) // w
    return 20 * np.log10(np.sqrt((a[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-12)

def trim(a, on_db=20, off_db=34, pre=.004, tail=.05):
    e = env(a); pk = e.max(); w = 441
    s = max(0, np.argmax(e > pk - on_db) * w - int(pre * SR))
    idx = np.where(e > pk - off_db)[0]; end = min(len(a), (idx[-1] + 1) * w + int(tail * SR))
    b = a[s:end].copy(); fo = min(len(b) // 3, int(.06 * SR)); b[-fo:] *= np.linspace(1, 0, fo) ** 2
    fi = int(.002 * SR); b[:fi] *= np.linspace(0, 1, fi)
    return b

def save(n, a, peak_db=-1.0):
    a = a / np.abs(a).max() * 10 ** (peak_db / 20)
    w = (np.clip(a, -1, 1) * 32767).astype(np.int16)
    with wave.open(TMP + n + '.wav', 'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes(w.tobytes())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', TMP + n + '.wav', '-codec:a', 'libmp3lame', '-b:a', '96k', OUT + n + '.mp3'], check=True)

for n in ['bang', 'chop', 'doorclose', 'drink', 'fall', 'glass', 'groan', 'growl', 'hammer', 'hurt', 'saw', 'search', 'sting', 'swing', 'hitblunt']:
    b = trim(load(SRC + 's_' + n + '.mp3'), off_db=40 if n in ('groan', 'growl', 'sting', 'search') else 34)
    save(n, b, -1 if n not in ('search', 'saw') else -3)
for n in ['dooropen', 'eat', 'pickup']:
    save(n, trim(load(SRC + 's_' + n + '.mp3'), on_db=14, off_db=26), -6)
# golpe con filo: impacto contundente + ráfaga de ruido agudo (corte)
hb = trim(load(SRC + 's_hitblunt.mp3'))
rng = np.random.default_rng(3); L = int(.22 * SR); nz = rng.standard_normal(L)
nz = np.diff(np.concatenate([[0], np.diff(np.concatenate([[0], nz]))]))
nz *= np.exp(-np.arange(L) / SR * 22)
out = np.zeros(max(len(hb), L)); out[:len(hb)] += hb / np.abs(hb).max() * .8; out[:L] += nz / np.abs(nz).max() * .55
save('hitblade', out, -1)
