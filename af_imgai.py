"""AssetFlow picture AI (local, no accounts): 4x upscale (Real-ESRGAN x4plus, the model Upscayl uses) and background removal
(ISNet general use, the model rembg / many "remove background" sites use). Both run with onnxruntime (graphics card when there is one).

The upscaler ships as PyTorch weights (.pth) on GitHub; this rebuilds the network as an ONNX file once (no PyTorch needed),
so the exact same file runs everywhere."""
import os, io, zipfile, pickle, math
import numpy as np

ESRGAN_URL = "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth"
ISNET_URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx"

# ---------- read a PyTorch .pth without PyTorch ----------
def load_pth(path):
    z = zipfile.ZipFile(path); names = z.namelist(); root = names[0].split("/")[0]
    pkl = [n for n in names if n.endswith("data.pkl")][0]
    DT = {"FloatStorage": np.float32, "HalfStorage": np.float16, "DoubleStorage": np.float64, "LongStorage": np.int64, "IntStorage": np.int32}
    class Storage:
        def __init__(self, kind, key): self.kind, self.key = kind, key
    def rebuild(storage, offset, size, stride, *a):
        dt = DT.get(storage.kind, np.float32); raw = z.read(root + "/data/" + storage.key)
        arr = np.frombuffer(raw, dtype=dt); n = int(np.prod(size)) if len(size) else 1
        if not len(size): return arr[offset].copy()
        st = np.lib.stride_tricks.as_strided(arr[offset:], shape=tuple(size), strides=tuple(s * arr.itemsize for s in stride))
        return np.array(st, dtype=np.float32)
    class U(pickle.Unpickler):
        def find_class(self, mod, name):
            if name == "_rebuild_tensor_v2": return rebuild
            if name == "OrderedDict": import collections; return collections.OrderedDict
            if mod.startswith("torch") and name.endswith("Storage"): return name
            if name == "_rebuild_parameter": return lambda data, *a: data
            return super().find_class(mod, name)
        def persistent_load(self, pid):
            # ('storage', storage_type, key, location, numel)
            kind = pid[1] if isinstance(pid[1], str) else getattr(pid[1], "__name__", "FloatStorage"); return Storage(kind, pid[2])
    d = U(io.BytesIO(z.read(pkl))).load()
    for k in ("params_ema", "params", "state_dict"):
        if isinstance(d, dict) and k in d: d = d[k]; break
    return {k: np.asarray(v, np.float32) for k, v in d.items()}

# ---------- a tiny ONNX writer (protobuf by hand: no "onnx" package needed) ----------
def _vint(n):
    n &= (1 << 64) - 1; o = bytearray()
    while True:
        b = n & 0x7F; n >>= 7
        if n: o.append(b | 0x80)
        else: o.append(b); return bytes(o)
def _key(f, wt): return _vint((f << 3) | wt)
def _bytes(f, b): return _key(f, 2) + _vint(len(b)) + b
def _str(f, s): return _bytes(f, s.encode())
def _int(f, v): return _key(f, 0) + _vint(int(v))
def _flt(f, v): import struct; return _key(f, 5) + struct.pack("<f", float(v))
def _attr(name, v):
    b = _str(1, name)
    if isinstance(v, float): return b + _flt(2, v) + _int(20, 1)
    if isinstance(v, int): return b + _int(3, v) + _int(20, 2)
    if isinstance(v, str): return b + _bytes(4, v.encode()) + _int(20, 3)
    if isinstance(v, (list, tuple)): return b + b"".join(_int(8, x) for x in v) + _int(20, 7)
    raise TypeError(v)
def _node(op, ins, outs, **at): return _bytes(1, b"".join(_str(1, i) for i in ins) + b"".join(_str(2, o) for o in outs) + _str(4, op) + b"".join(_bytes(5, _attr(k, v)) for k, v in at.items()))
def _tensor(name, arr):
    arr = np.ascontiguousarray(arr, np.float32)
    return b"".join(_int(1, d) for d in arr.shape) + _int(2, 1) + _str(8, name) + _bytes(9, arr.tobytes())
def _vinfo(name, dims):
    dd = b"".join(_bytes(1, _int(1, d) if isinstance(d, int) else _str(2, d)) for d in dims)
    return _str(1, name) + _bytes(2, _bytes(1, _int(1, 1) + _bytes(2, dd)))

# ---------- Real-ESRGAN (RRDBNet, 23 blocks) as ONNX ----------
def build_esrgan_onnx(sd, out):
    nodes, inits, cnt = [], [], [0]
    def nm(p): cnt[0] += 1; return "%s_%d" % (p, cnt[0])
    def conv(x, key):
        wn, bn = key + ".w", key + ".b"; inits.append(_tensor(wn, sd[key + ".weight"])); inits.append(_tensor(bn, sd[key + ".bias"]))
        o = nm("conv"); nodes.append(_node("Conv", [x, wn, bn], [o], kernel_shape=[3, 3], pads=[1, 1, 1, 1])); return o
    def lrelu(x): o = nm("lr"); nodes.append(_node("LeakyRelu", [x], [o], alpha=0.2)); return o
    def cat(xs): o = nm("cat"); nodes.append(_node("Concat", xs, [o], axis=1)); return o
    def add(a, b): o = nm("add"); nodes.append(_node("Add", [a, b], [o])); return o
    inits.append(_tensor("k02", np.array(0.2, np.float32)))
    def mul02(a): o = nm("mul"); nodes.append(_node("Mul", [a, "k02"], [o])); return o
    def rdb(x, p):
        x1 = lrelu(conv(x, p + ".conv1")); x2 = lrelu(conv(cat([x, x1]), p + ".conv2")); x3 = lrelu(conv(cat([x, x1, x2]), p + ".conv3"))
        x4 = lrelu(conv(cat([x, x1, x2, x3]), p + ".conv4")); x5 = conv(cat([x, x1, x2, x3, x4]), p + ".conv5"); return add(mul02(x5), x)
    inits.append(_tensor("noroi", np.zeros((0,), np.float32))); inits.append(_tensor("sc2", np.array([1, 1, 2, 2], np.float32)))
    def up2(x): o = nm("up"); nodes.append(_node("Resize", [x, "noroi", "sc2"], [o], mode="nearest", coordinate_transformation_mode="asymmetric", nearest_mode="floor")); return o
    nb = 1 + max(int(k.split(".")[1]) for k in sd if k.startswith("body."))
    f = conv("input", "conv_first"); h = f
    for i in range(nb):
        p = "body.%d" % i; y = rdb(rdb(rdb(h, p + ".rdb1"), p + ".rdb2"), p + ".rdb3"); h = add(mul02(y), h)
    f = add(f, conv(h, "conv_body"))
    f = lrelu(conv(up2(f), "conv_up1")); f = lrelu(conv(up2(f), "conv_up2"))
    o = conv(lrelu(conv(f, "conv_hr")), "conv_last")
    inits.append(_tensor("c0", np.array(0.0, np.float32))); inits.append(_tensor("c1", np.array(1.0, np.float32)))
    nodes.append(_node("Clip", [o, "c0", "c1"], ["output"]))
    graph = b"".join(nodes) + _str(2, "realesrgan_x4plus") + b"".join(_bytes(5, t) for t in inits) + _bytes(11, _vinfo("input", [1, 3, "h", "w"])) + _bytes(12, _vinfo("output", [1, 3, "H", "W"]))
    model = _int(1, 8) + _str(2, "AssetFlow") + _bytes(7, graph) + _bytes(8, _str(1, "") + _int(2, 13))
    with open(out + ".part", "wb") as fh: fh.write(model)
    os.replace(out + ".part", out)

def session(path, gpu=True):
    import onnxruntime as ort
    prov = [p for p in (["CUDAExecutionProvider"] if gpu else []) if p in ort.get_available_providers()] + ["CPUExecutionProvider"]
    so = ort.SessionOptions(); so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    return ort.InferenceSession(path, so, providers=prov)

def upscale(sess, rgb, tile=192, pad=12, prog=None):
    """rgb uint8 HxWx3 -> uint8 (4H)x(4W)x3, in overlapping tiles so any size fits in memory"""
    h, w = rgb.shape[:2]; x = rgb.astype(np.float32) / 255.0; out = np.zeros((h * 4, w * 4, 3), np.float32)
    ty, tx = math.ceil(h / tile), math.ceil(w / tile); n = 0
    for i in range(ty):
        for j in range(tx):
            y0, x0 = i * tile, j * tile; y1, x1 = min(h, y0 + tile), min(w, x0 + tile)
            Y0, X0, Y1, X1 = max(0, y0 - pad), max(0, x0 - pad), min(h, y1 + pad), min(w, x1 + pad)
            inp = x[Y0:Y1, X0:X1].transpose(2, 0, 1)[None]
            r = sess.run(None, {"input": inp})[0][0].transpose(1, 2, 0)
            out[y0 * 4:y1 * 4, x0 * 4:x1 * 4] = r[(y0 - Y0) * 4:(y0 - Y0) * 4 + (y1 - y0) * 4, (x0 - X0) * 4:(x0 - X0) * 4 + (x1 - x0) * 4]
            n += 1
            if prog: prog(n / (ty * tx))
    return (np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)

def upscale_rgba(sess, rgba, prog=None):
    """pictures with see-through parts: the colour goes through the AI, the transparency is enlarged smoothly"""
    import cv2
    rgb = upscale(sess, rgba[..., :3], prog=prog)
    if rgba.shape[2] < 4: return rgb
    a = cv2.resize(rgba[..., 3], (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_CUBIC)
    return np.dstack([rgb, a])

def cutout(sess, rgb, size=1024):
    """rgb uint8 -> alpha uint8 (same size). ISNet: 1024x1024 in, mean 0.5 std 1"""
    import cv2
    h, w = rgb.shape[:2]; x = cv2.resize(rgb, (size, size), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255.0
    x = (x - 0.5) / 1.0; inp = x.transpose(2, 0, 1)[None].astype(np.float32)
    name = sess.get_inputs()[0].name; m = sess.run(None, {name: inp})[0][0, 0]
    lo, hi = float(m.min()), float(m.max()); m = (m - lo) / max(1e-6, hi - lo)
    a = cv2.resize(m, (w, h), interpolation=cv2.INTER_LINEAR)
    # crisp but not jagged edges: push the soft middle a little towards in/out
    a = np.clip((a - 0.5) * 1.6 + 0.5, 0, 1)
    return (a * 255 + 0.5).astype(np.uint8)
