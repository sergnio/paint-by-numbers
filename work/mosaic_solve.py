import cv2, numpy as np
from scipy.optimize import least_squares
# Jointly fit one homography per photo into photo 3's frame from all pairwise matches.
REF = 3
data = dict(np.load("work/mosaic_matches.npz"))
pairs = [(int(k[0]), int(k[2]), v) for k, v in data.items()]
others = [p for p in range(1, 7) if p != REF]

def apply(H, pts):
    q = np.c_[pts, np.ones(len(pts))] @ H.T
    return q[:, :2] / q[:, 2:]

def unpack(x):
    Hs = {REF: np.eye(3)}
    for k, p in enumerate(others): Hs[p] = np.append(x[8 * k:8 * k + 8], 1).reshape(3, 3)
    return Hs

def residuals(x):
    Hs = unpack(x)
    return np.concatenate([(apply(Hs[a], m[:, :2]) - apply(Hs[b], m[:, 2:])).ravel() for a, b, m in pairs])

def init():
    Hs = {REF: np.eye(3)}
    for a, b, m in pairs:
        if REF in (a, b):
            src, dst = (m[:, :2], m[:, 2:]) if b == REF else (m[:, 2:], m[:, :2])
            other = a if b == REF else b
            Hs[other] = cv2.findHomography(src, dst, 0)[0]
    return np.concatenate([(Hs[p] / Hs[p][2, 2]).ravel()[:8] for p in others])

def report(Hs, label):
    for a, b, m in pairs:
        d = np.linalg.norm(apply(Hs[a], m[:, :2]) - apply(Hs[b], m[:, 2:]), axis=1)
        print(label, f"{a}-{b}", f"median {np.median(d):.1f}px  p90 {np.percentile(d, 90):.1f}px")

if __name__ == "__main__":
    x0 = init()
    report(unpack(x0), "direct")
    sol = least_squares(residuals, x0, loss="huber", f_scale=5, x_scale="jac")
    Hs = unpack(sol.x)
    report(Hs, "joint ")
    np.save("work/mosaic_H.npy", np.stack([Hs[p] for p in range(1, 7)]))
