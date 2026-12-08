#!/usr/bin/env python3
"""Writes assets/chatterbox/demo.bin, the conditioning of Chatterbox Turbo's `chatterbox:demo` voice (docs/adr/0055).

The voice is the demo Space's sample clip (MIT), run once through the full-precision speech encoder of
ResembleAI/chatterbox-turbo-ONNX at the pinned revision. The four outputs are written one after another, little-endian,
in the order and with the dtypes and shapes this prints; shared/chatterbox.json records them with the file's sha256.

    python3 -m venv .venv && .venv/bin/pip install onnxruntime==1.23.2 numpy scipy soundfile huggingface_hub
    .venv/bin/python scripts/chatterbox-voice.py <2.wav> assets/chatterbox/demo.bin
"""
import hashlib, json, sys
import numpy as np, onnxruntime as ort, soundfile as sf
from huggingface_hub import hf_hub_download
from scipy.signal import resample_poly

REPO, REVISION = 'ResembleAI/chatterbox-turbo-ONNX', 'd21799bd0354adb85e348b8a0442a8405110a2cf'
SOURCE_SHA256 = '3895b2eaef4f24e0d056ca0f9d2853541dabd8af9c59e458b1ec4da5dc55a230'
RATE = 24000

src, out = sys.argv[1], sys.argv[2]
data = open(src, 'rb').read()
got = hashlib.sha256(data).hexdigest()
if got != SOURCE_SHA256:
    sys.exit(f'{src}: sha256 {got}, expected {SOURCE_SHA256}')
audio, rate = sf.read(src, dtype='float32')
if audio.ndim > 1:
    audio = audio.mean(axis=1)
if rate != RATE:
    audio = resample_poly(audio, RATE, rate).astype(np.float32)
graph = hf_hub_download(REPO, 'speech_encoder.onnx', subfolder='onnx', revision=REVISION)
hf_hub_download(REPO, 'speech_encoder.onnx_data', subfolder='onnx', revision=REVISION)
session = ort.InferenceSession(graph, providers=['CPUExecutionProvider'])
outputs = session.run(None, {'audio_values': audio[np.newaxis, :]})
names = [o.name for o in session.get_outputs()]
arrays = []
with open(out, 'wb') as f:
    for name, value in zip(names, outputs):
        value = np.ascontiguousarray(value)
        dtype = {np.dtype('float32'): 'f32', np.dtype('int64'): 'i64'}[value.dtype]
        f.write(value.astype(value.dtype.newbyteorder('<')).tobytes())
        arrays.append({'name': name, 'dtype': dtype, 'shape': list(value.shape)})
print(json.dumps({'arrays': arrays, 'sha256': hashlib.sha256(open(out, 'rb').read()).hexdigest(),
                  'bytes': len(open(out, 'rb').read())}, indent=2))
