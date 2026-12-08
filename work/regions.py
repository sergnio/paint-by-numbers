import json, sys, cv2, numpy as np
from collections import Counter, defaultdict
# Label maps: each pixel holds the number of the outlined region it belongs to (0 = unknown).


def segment(img, numbers, erased):
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    ink = cv2.adaptiveThreshold(g, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 31, 12)
    edges = cv2.Canny(cv2.GaussianBlur(img, (5, 5), 0), 40, 100)
    barrier = cv2.bitwise_or(ink, edges)
    for d in erased:  # erase the printed digits so they don't split their own region
        x, y, w, h = d["box"]; barrier[y:y + h, x:x + w] = 0
    barrier = cv2.dilate(barrier, np.ones((3, 3), np.uint8))
    for d in erased:
        x, y, w, h = d["box"]; barrier[y + 2:y + h - 2, x + 2:x + w - 2] = 0
    n, comp, stats, _ = cv2.connectedComponentsWithStats((barrier == 0).astype(np.uint8), connectivity=4)
    votes, seeds = defaultdict(Counter), defaultdict(list)
    for d in numbers:
        x, y, w, h = d["box"]; c = comp[y + h // 2, x + w // 2]
        if c: votes[c][d["n"]] += 1; seeds[c].append((x + w // 2, y + h // 2, d["n"]))
    lut = np.zeros(n, np.uint8); areas = stats[:, cv2.CC_STAT_AREA]
    for c, v in votes.items():
        if areas[c] < 0.02 * comp.size: lut[c] = v.most_common(1)[0][0]
    lm = lut[comp]
    for c, v in votes.items():
        if len(v) > 1 and areas[c] < 0.02 * comp.size: split_leak(lm, comp, barrier, stats[c], c, seeds[c])
    lm = cv2.morphologyEx(lm, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))  # fill line gaps between same-number pixels
    return lm, votes, areas


def merge_readings(seeds, radius=30):
    """Readings of one printed digit from different photos land close together; keep their majority."""
    groups = []
    for x, y, n in seeds:
        near = next((g for g in groups if abs(g[0] - x) < radius and abs(g[1] - y) < radius), None)
        if near: near[2][n] += 1
        else: groups.append((x, y, Counter({n: 1})))
    return [(x, y, c.most_common(1)[0][0]) for x, y, c in groups]


def split_leak(lm, comp, barrier, stat, c, seeds):
    """An area holding different numbers leaked through a gap in its outline: re-cut it with thicker lines."""
    x0, y0, w, h = stat[:4]
    area = comp[y0:y0 + h, x0:x0 + w] == c
    seeds = [(x - x0, y - y0, n) for x, y, n in merge_readings(seeds)]
    if len({n for *_, n in seeds}) == 1: return
    thick = cv2.dilate(barrier[y0:y0 + h, x0:x0 + w], np.ones((5, 5), np.uint8))
    k, sub = cv2.connectedComponents((area & (thick == 0)).astype(np.uint8), connectivity=4)
    sub_votes = defaultdict(Counter)
    for x, y, n in seeds:
        if sub[y, x]: sub_votes[sub[y, x]][n] += 1
    lut = np.zeros(k, np.uint8)
    for s, v in sub_votes.items(): lut[s] = v.most_common(1)[0][0]
    cut = lut[sub]
    for x, y, n in seeds: cut[max(y - 3, 0):y + 4, max(x - 3, 0):x + 4] = n
    # Every other pixel of the area takes the number of the nearest piece that has one.
    _, nearest = cv2.distanceTransformWithLabels((cut == 0).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    cut = cut[cut > 0][nearest - 1]
    lm[y0:y0 + h, x0:x0 + w][area] = cut[area]


def label_map(p):
    img = cv2.imread(f"work/photo{p}.jpg")
    mine = [d for d in json.load(open("work/numbers.json")) if d["photo"] == p]
    return (img, *segment(img, mine, mine))


MARGIN = 40  # blank space around the printed border, same as in mosaic.py


def mosaic_label_map():
    img = cv2.imread("work/mosaic.png"); owner = cv2.imread("work/mosaic_owner.png", 0)
    H, W = owner.shape
    inside = [d for d in json.load(open("work/mosaic_numbers.json"))
              if 0 <= d["box"][0] and 0 <= d["box"][1] and d["box"][0] + d["box"][2] < W and d["box"][1] + d["box"][3] < H]
    # Only the photo that supplies those pixels has its digit boxes lined up exactly; the rest just vote.
    shown = [d for d in inside if owner[d["box"][1] + d["box"][3] // 2, d["box"][0] + d["box"][2] // 2] == d["photo"]]
    lm, votes, areas = segment(img, inside, shown)
    outside = np.ones_like(lm, bool); outside[MARGIN:H - MARGIN, MARGIN:W - MARGIN] = False
    lm[outside] = 0
    return img, lm, votes, areas


def debug_overlay(img, lm, path, scale=0.5):
    pal = np.random.RandomState(1).randint(60, 255, (24, 3)).astype(np.uint8); pal[0] = 0
    over = img.copy(); m = lm > 0; over[m] = (0.45 * img[m] + 0.55 * pal[lm[m]]).astype(np.uint8)
    cv2.imwrite(path, cv2.resize(over, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA))


if __name__ == "__main__":
    which = sys.argv[1]
    img, lm, votes, areas = mosaic_label_map() if which == "mosaic" else label_map(int(which))
    conflicts = sum(1 for v in votes.values() if len(v) > 1); big = sum(1 for c in votes if areas[c] >= 0.02 * lm.size)
    print("regions", len(votes), "conflicts", conflicts, "too-big", big, "covered", round((lm > 0).mean(), 3))
    debug_overlay(img, lm, f"work/regdbg{which}.jpg")
