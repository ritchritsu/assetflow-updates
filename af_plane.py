"""Plane tracking for AssetFlow "Stick it in the game": follows a flat surface (ground, wall, banner) through a shot
and returns its 4 corners on every frame, perspective included.

How: frame-to-frame homography from corner points around the surface (forward-backward checked, RANSAC), plus a
re-anchor to the first frame every few frames (SIFT matches straight from the clicked frame), so it doesn't slowly drift.
Points on things that don't move with the ground (HUD, webcam, units walking) are thrown out by RANSAC; static screen
overlays are also masked out explicitly (anything that stays pixel-identical while the ground moves)."""
import math
import numpy as np

def _poly_mask(cv2, w, h, pts, grow=1.0):
    c = pts.mean(axis=0); q = c + (pts - c) * grow
    m = np.zeros((h, w), np.uint8); cv2.fillConvexPoly(m, np.round(q).astype(np.int32), 255); return m

def _valid(q, w, h):
    """the 4 corners still make a sane shape (convex, not collapsed, not absurdly far off screen)"""
    if not np.all(np.isfinite(q)): return False
    a = 0.0; s = []
    for i in range(4):
        x0, y0 = q[i]; x1, y1 = q[(i + 1) % 4]; x2, y2 = q[(i + 2) % 4]; a += x0 * y1 - x1 * y0
        s.append((x1 - x0) * (y2 - y1) - (y1 - y0) * (x2 - x1))
    if abs(a) / 2 < 25: return False
    if not (all(v > 0 for v in s) or all(v < 0 for v in s)): return False
    return np.all(np.abs(q) < 6 * max(w, h))

class PlaneTracker:
    def __init__(self, cv2, ref_rgb, quad, grow=1.8, every=6):
        """quad: 4x2 pixel corners on ref frame (UL, UR, LR, LL)"""
        self.cv2 = cv2; self.h, self.w = ref_rgb.shape[:2]; self.q0 = np.asarray(quad, np.float64)
        self.grow = grow; self.every = every; self.H = np.eye(3); self.i = 0
        g = cv2.cvtColor(ref_rgb, cv2.COLOR_RGB2GRAY); self.ref_g = g; self.prev_g = g; self.static = None; self.ref_marks = self._marker_mask(ref_rgb)
        self.sift = cv2.SIFT_create(nfeatures=2500, contrastThreshold=0.02)
        m = cv2.bitwise_and(_poly_mask(cv2, self.w, self.h, self.q0, max(grow, 2.2)), self.ref_marks)
        self.kr, self.dr = self.sift.detectAndCompute(g, m)
        self.bf = cv2.BFMatcher(cv2.NORM_L2)
        self.lost = 0

    def _static_mask(self, g):
        """pixels that didn't change at all between frames while the camera moved: HUD / webcam / UI. 0 there, 255 elsewhere"""
        cv2 = self.cv2; d = cv2.absdiff(g, self.prev_g); still = (d < 2).astype(np.uint8)
        self.static = still if self.static is None else np.minimum(255, self.static.astype(np.uint16) + still).astype(np.uint8) * still
        # a pixel is "screen overlay" once it has stayed still for 8+ frames in a row
        return np.where(cv2.dilate((self.static >= 8).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0, 0, 255).astype(np.uint8)

    def _marker_mask(self, rgb):
        """game markers that move with units, not the ground: bright saturated green (your army) and red (enemies). 0 there"""
        cv2 = self.cv2; hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV); H, S, V = hsv[..., 0], hsv[..., 1], hsv[..., 2]
        m = ((H >= 35) & (H <= 90) & (S > 140) & (V > 100)) | (((H <= 6) | (H >= 172)) & (S > 170) & (V > 110))
        return np.where(cv2.dilate(m.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0, 0, 255).astype(np.uint8)

    def step(self, rgb):
        """next frame -> (4x2 corners, ok)"""
        cv2 = self.cv2; g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY); self.i += 1
        if np.array_equal(g, self.prev_g): return self.corners(), True
        smask = cv2.bitwise_and(self._static_mask(g), self._marker_mask(rgb)); self.pred = None
        q = self.corners(); m = cv2.bitwise_and(_poly_mask(cv2, self.w, self.h, q, self.grow), smask)
        ok = False
        p0 = cv2.goodFeaturesToTrack(self.prev_g, maxCorners=900, qualityLevel=0.003, minDistance=6, blockSize=5, mask=m)
        if p0 is not None and len(p0) >= 12:
            p1, st, _ = cv2.calcOpticalFlowPyrLK(self.prev_g, g, p0, None, winSize=(21, 21), maxLevel=4, criteria=(3, 40, 0.005))
            pb, st2, _ = cv2.calcOpticalFlowPyrLK(g, self.prev_g, p1, None, winSize=(21, 21), maxLevel=4, criteria=(3, 40, 0.005))
            fb = np.linalg.norm((p0 - pb).reshape(-1, 2), axis=1)
            good = (st.reshape(-1) == 1) & (st2.reshape(-1) == 1) & (fb < 0.8)
            a, b = p0[good].reshape(-1, 2), p1[good].reshape(-1, 2)
            if len(a) >= 12:
                # points near the surface count more (game terrain isn't flat far away from it)
                cq = q.mean(axis=0); rq = max(8.0, np.linalg.norm(q - cq, axis=1).max())
                near = np.linalg.norm(a - cq, axis=1) < rq * 1.25
                if near.sum() >= 24: a, b = a[near], b[near]
                Hs = self._step_model(a, b, q)
                if Hs is not None:
                    Hn = Hs @ self.H
                    if _valid(self._apply(Hn), self.w, self.h): self.H = Hn; ok = True; self.pred = True
        r = self._refine(g, smask)
        if r: ok = True
        elif self.i % self.every == 0 or not ok: ok = self._reanchor(g, smask) or ok
        self.lost = 0 if ok else self.lost + 1
        self.prev_g = g
        return self.corners(), ok

    def _step_model(self, a, b, q):
        """frame-to-frame motion: full perspective only when it clearly fits better and doesn't bend the surface wildly;
        otherwise an affine (pan / zoom / turn / tilt-ish), which never explodes"""
        cv2 = self.cv2
        A, ia = cv2.estimateAffine2D(a, b, method=cv2.RANSAC, ransacReprojThreshold=1.5, maxIters=3000, confidence=0.999)
        if A is None or ia is None or ia.sum() < 8: return None
        HA = np.vstack([A, [0, 0, 1]])
        Hs, ih = cv2.findHomography(a, b, cv2.RANSAC, 1.5, maxIters=3000, confidence=0.999)
        if Hs is None or ih is None or ih.sum() < max(12, ia.sum() * 1.05): return HA
        qa = cv2.perspectiveTransform(q.reshape(-1, 1, 2), HA).reshape(-1, 2); qh = cv2.perspectiveTransform(q.reshape(-1, 1, 2), Hs).reshape(-1, 2)
        size = max(10.0, np.linalg.norm(q - q.mean(axis=0), axis=1).max())
        return Hs if np.abs(qh - qa).max() < 0.02 * size + 0.6 else HA

    def _reanchor(self, g, smask):
        """match the clicked frame straight to this one (kills slow drift). Only accepted if it agrees with where we think it is"""
        cv2 = self.cv2; self.tries = getattr(self, "tries", 0) + 1
        if self.dr is None or len(self.kr) < 20: return False
        q = self.corners(); m = cv2.bitwise_and(_poly_mask(cv2, self.w, self.h, q, max(self.grow, 2.2)), smask)
        kc, dc = self.sift.detectAndCompute(g, m)
        if dc is None or len(kc) < 20: return False
        M = self.bf.knnMatch(self.dr, dc, k=2); good = [x[0] for x in M if len(x) == 2 and x[0].distance < 0.75 * x[1].distance]
        if len(good) < 20: return False
        a = np.float32([self.kr[x.queryIdx].pt for x in good]); b = np.float32([kc[x.trainIdx].pt for x in good])
        pa = cv2.perspectiveTransform(a.reshape(-1, 1, 2), self.H).reshape(-1, 2); near = np.linalg.norm(pa - b, axis=1) < max(12.0, 0.03 * self.w)
        if near.sum() < 16: return False
        Hd = self._step_model(a[near], b[near], self.q0)
        if Hd is None: return False
        qd = self._apply(Hd)
        if not _valid(qd, self.w, self.h): return False
        if np.abs(qd - q).max() > max(25.0, 0.06 * self.w): return False
        self.H = Hd; self.hits = getattr(self, "hits", 0) + 1; return True

    def _refine(self, g, smask):
        """line the whole surface up against how it looked on the clicked frame (every pixel, not just a few points):
        no drift as long as the surface still looks like itself. Works on crops around the surface, half size, coarse to fine."""
        cv2 = self.cv2
        if not hasattr(self, "tpl"):
            m = cv2.bitwise_and(_poly_mask(cv2, self.w, self.h, self.q0, 1.15), self.ref_marks); ys, xs = np.nonzero(_poly_mask(cv2, self.w, self.h, self.q0, 1.15))
            if len(xs) < 400: self.tpl = None; return False
            x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1; self.tbox = (x0, y0)
            T = cv2.GaussianBlur(self.ref_g, (0, 0), 1.0)[y0:y1, x0:x1].astype(np.float32); M = m[y0:y1, x0:x1]
            self.tpl = [(cv2.resize(T, (max(8, T.shape[1] // k), max(8, T.shape[0] // k)), interpolation=cv2.INTER_AREA), cv2.resize(M, (max(8, M.shape[1] // k), max(8, M.shape[0] // k)), interpolation=cv2.INTER_NEAREST), k) for k in (4, 2)]
        if self.tpl is None: return False
        q = self.corners(); c = q.mean(axis=0); qq = c + (q - c) * 1.5
        X0, Y0 = int(max(0, np.floor(qq[:, 0].min()))), int(max(0, np.floor(qq[:, 1].min()))); X1, Y1 = int(min(self.w, np.ceil(qq[:, 0].max()))), int(min(self.h, np.ceil(qq[:, 1].max())))
        if X1 - X0 < 16 or Y1 - Y0 < 16: return False
        I0 = cv2.GaussianBlur(g[Y0:Y1, X0:X1], (0, 0), 1.0).astype(np.float32)
        Tt = np.array([[1, 0, self.tbox[0]], [0, 1, self.tbox[1]], [0, 0, 1]], np.float64); Ti = np.array([[1, 0, -X0], [0, 1, -Y0], [0, 0, 1]], np.float64)
        H = Ti @ self.H @ Tt; cc = -1                      # template-crop coords -> current-crop coords
        for T, M, k in self.tpl:     # OpenCV masks the image being warped, so: warp the clicked frame (masked to the surface) onto this one
            I = cv2.resize(I0, (max(8, I0.shape[1] // k), max(8, I0.shape[0] // k)), interpolation=cv2.INTER_AREA)
            S = np.diag([1.0 / k, 1.0 / k, 1.0]); Wk = np.linalg.inv(S @ H @ np.linalg.inv(S)); Wk = (Wk / Wk[2, 2]).astype(np.float32)
            try: cc, Wk = cv2.findTransformECC(I, T, Wk, cv2.MOTION_HOMOGRAPHY, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 30, 1e-5), M, 1)
            except cv2.error: return False
            H = np.linalg.inv(S) @ np.linalg.inv(Wk.astype(np.float64)) @ S
        Hf = np.linalg.inv(Ti) @ H @ np.linalg.inv(Tt); qn = self._apply(Hf)
        if cc < 0.55 or not _valid(qn, self.w, self.h): return False
        lim = max(4.0, 0.012 * self.w) if self.pred else max(20.0, 0.05 * self.w)
        if np.abs(qn - q).max() > lim: return False
        self.H = Hf; self.cc = cc; self.ecc_hits = getattr(self, "ecc_hits", 0) + 1; return True

    def _apply(self, H): return self.cv2.perspectiveTransform(self.q0.reshape(-1, 1, 2), H).reshape(-1, 2)
    def corners(self): return self._apply(self.H)
