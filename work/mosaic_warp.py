import numpy as np, time
from scipy.interpolate import RBFInterpolator
from mosaic_solve import apply, pairs
# Smooth per-photo nudges (in photo 3's frame) that pull matched points onto each other.
Hs = dict(zip(range(1, 7), np.load("work/mosaic_H.npy")))
GRID = 64

def keep_good(limit=30):
    out = []
    for a, b, m in pairs:
        d = np.linalg.norm(apply(Hs[a], m[:, :2]) - apply(Hs[b], m[:, 2:]), axis=1)
        out.append((a, b, apply(Hs[a], m[:, :2])[d < limit], apply(Hs[b], m[:, 2:])[d < limit]))
    return out

class Field:
    def __init__(self, pts=None, vals=None, smoothing=0.0):
        self.f = RBFInterpolator(pts, vals, kernel="thin_plate_spline", smoothing=smoothing) if pts is not None else None
    def __call__(self, q):
        return np.zeros_like(q) if self.f is None else self.f(q)

def fit(iterations=6, smoothing=3e4, seed=0):
    matches = keep_good()
    fields = {p: Field() for p in Hs}
    rng = np.random.default_rng(seed)
    for it in range(iterations):
        samples = {p: ([], []) for p in Hs}
        errs = []
        for a, b, ya0, yb0 in matches:
            ya, yb = ya0 + fields[a](ya0), yb0 + fields[b](yb0)
            c = (ya + yb) / 2
            errs.append(np.linalg.norm(ya - yb, axis=1))
            for p, y0 in ((a, ya0), (b, yb0)):
                samples[p][0].append(y0); samples[p][1].append(c - y0)
        e = np.concatenate(errs)
        print(f"iter {it}: median {np.median(e):.1f}px p90 {np.percentile(e, 90):.1f}px")
        for p, (P, V) in samples.items():
            P, V = np.vstack(P), np.vstack(V)
            idx = rng.choice(len(P), min(len(P), 2500), replace=False)
            fields[p] = Field(P[idx], V[idx], smoothing)
    return fields, matches

if __name__ == "__main__":
    t = time.time(); fit(); print(f"{time.time() - t:.0f}s")
