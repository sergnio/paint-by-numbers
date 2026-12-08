import cv2, numpy as np
# Save RANSAC-inlier point matches (original photo pixels) for every overlapping pair.
S = 0.5
sift = cv2.SIFT_create(20000)
feats = []
for p in range(1, 7):
    g = cv2.cvtColor(cv2.resize(cv2.imread(f"work/photo{p}.jpg"), None, fx=S, fy=S, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    feats.append(sift.detectAndCompute(g, None))
bf = cv2.BFMatcher()
out = {}
for i in range(6):
    for j in range(i + 1, 6):
        (ki, di), (kj, dj) = feats[i], feats[j]
        m = [a for a, b in bf.knnMatch(di, dj, k=2) if a.distance < 0.8 * b.distance]
        if len(m) < 30: continue
        src = np.float32([ki[a.queryIdx].pt for a in m]) / S
        dst = np.float32([kj[a.trainIdx].pt for a in m]) / S
        H, mask = cv2.findHomography(src, dst, cv2.RANSAC, 15.0)
        keep = mask.ravel() == 1
        print(i + 1, j + 1, len(m), keep.sum())
        if keep.sum() >= 60: out[f"{i+1}-{j+1}"] = np.hstack([src[keep], dst[keep]])
np.savez("work/mosaic_matches.npz", **out)
