"""AssetFlow 3D photo: a still becomes a short clip with a real-feeling camera move (near things move more than far things).
depth: 0 = far .. 1 = near (Depth Anything gives this kind of relative depth)."""
import math
import numpy as np

MOVES = {   # name: (zoom in, sideways, up, turn) at full strength; parallax comes from depth
    "push":  (0.16, 0.0, -0.015, 0.0),
    "pull":  (-0.13, 0.0, 0.015, 0.0),
    "orbit": (0.05, 0.075, 0.0, 0.0),
    "rise":  (0.05, 0.0, -0.07, 0.0),
    "drift": (0.07, 0.04, -0.025, 0.0),
}

def ease(u): return u * u * (3 - 2 * u)   # gentle start and stop

def prep_depth(cv2, D, w, h):
    D = cv2.resize(D.astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    lo, hi = np.percentile(D, 2), np.percentile(D, 98); D = np.clip((D - lo) / max(1e-6, hi - lo), 0, 1)
    D = cv2.medianBlur((D * 255).astype(np.uint8), 5).astype(np.float32) / 255
    k = max(3, int(round(min(w, h) * 0.006)) | 1)
    D = cv2.dilate(D, np.ones((k, k), np.uint8))           # near things grow a hair over their edges: no torn outlines
    return cv2.GaussianBlur(D, (0, 0), max(1.0, min(w, h) * 0.004))

def render(cv2, img_rgb, depth, W, H, fps, dur, move="push", strength=1.0, write=None, prog=None):
    """img_rgb: the picture (any size), depth: same aspect. Calls write(frame_bgr) per frame. Fills W x H (cropped like 'cover')."""
    z0, sx, sy, _ = MOVES.get(move, MOVES["push"]); z0 *= strength; sx *= strength; sy *= strength
    margin = 1.0 + abs(sx) * 1.2 + abs(sy) * 1.2 + max(0.0, -z0) * 1.1 + 0.02   # room so edges never show
    ih, iw = img_rgb.shape[:2]; sc = max(W * margin / iw, H * margin / ih)
    w, h = int(math.ceil(iw * sc)), int(math.ceil(ih * sc))
    src = cv2.resize(img_rgb, (w, h), interpolation=cv2.INTER_AREA if sc < 1 else cv2.INTER_CUBIC)
    D = prep_depth(cv2, depth, w, h)
    cx, cy = w / 2.0, h / 2.0
    gx, gy = np.meshgrid(np.arange(W, dtype=np.float32) - W / 2.0, np.arange(H, dtype=np.float32) - H / 2.0)
    n = max(2, int(round(dur * fps)))
    for k in range(n):
        e = ease(k / (n - 1))
        z = z0 * e; dx = sx * (e - 0.5) * 2 * W; dy = sy * (e - 0.5) * 2 * H
        X, Y = gx + cx, gy + cy                                    # first guess: no parallax
        for _ in range(3):                                          # find where each output pixel comes from (depth there)
            d = cv2.remap(D, X, Y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            s = 1.0 + z * (0.35 + 0.65 * d)                         # near things grow faster
            par = (d - 0.5)                                         # near moves one way, far the other
            X = cx + (gx - dx * par) / s; Y = cy + (gy - dy * par) / s
        fr = cv2.remap(src, X, Y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        write(cv2.cvtColor(fr, cv2.COLOR_RGB2BGR))
        if prog and k % 8 == 0: prog((k + 1) / n)
    return n
