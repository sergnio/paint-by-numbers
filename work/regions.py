import json, os, sys, cv2, numpy as np
from collections import Counter, defaultdict
# Label maps: each pixel holds the number of the outlined region it belongs to (0 = unknown).


def segment(img, numbers, erased, by_hand=()):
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
        c, sx, sy = area_at(comp, d["box"])
        if c: votes[c][d["n"]] += 1; seeds[c].append((sx, sy, d["n"]))
    lut = np.zeros(n, np.uint8); areas = stats[:, cv2.CC_STAT_AREA]
    for c, v in votes.items():
        if areas[c] < 0.02 * comp.size: lut[c] = v.most_common(1)[0][0]
    lm = lut[comp]
    for c, v in votes.items():
        if len(v) > 1 and areas[c] < 0.02 * comp.size: split_leak(lm, comp, barrier, stats[c], c, seeds[c])
    lm = cv2.morphologyEx(lm, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))  # fill line gaps between same-number pixels
    for d in by_hand:  # in the order they were made, so a later fix wins
        if "polygon" in d: cv2.fillPoly(lm, [np.array(d["polygon"], np.int32)], d["n"])
        elif "path" in d: paint_by_hand(lm, d)
        else: fill_by_hand(lm, comp, areas, d, img)
    return lm, votes, areas


def fill_by_hand(lm, comp, areas, d, img):
    """A clicked number wins the outlined area around the click, or for paint that hides the outline, the patch of matching color."""
    c, x, y = area_at(comp, [d["x"] - 6, d["y"] - 6, 13, 13])
    if c and 2000 < areas[c] < 0.02 * comp.size: region = comp == c
    else:
        r = 400; x0, y0 = max(d["x"] - r, 0), max(d["y"] - r, 0)
        patch = cv2.medianBlur(img[y0:d["y"] + r, x0:d["x"] + r], 15)
        mask = np.zeros((patch.shape[0] + 2, patch.shape[1] + 2), np.uint8)
        cv2.floodFill(patch, mask, (d["x"] - x0, d["y"] - y0), 0, (6,) * 3, (6,) * 3, 4 | cv2.FLOODFILL_MASK_ONLY | (1 << 8))
        region = np.zeros(lm.shape, bool); region[y0:d["y"] + r, x0:d["x"] + r] = mask[1:-1, 1:-1] > 0
    lm[cv2.morphologyEx(region.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0] = d["n"]


def paint_by_hand(lm, d):
    """A freehand brush stroke sets every pixel it covers; number 0 erases."""
    points = np.array(d["path"], np.int32)
    cv2.polylines(lm, [points], False, d["n"], thickness=2 * d["r"], lineType=cv2.LINE_8)
    for x, y in points: cv2.circle(lm, (int(x), int(y)), d["r"], d["n"], -1)


def area_at(comp, box):
    """The area a box sits in, and a pixel of it: the box center, or else the box's most common area."""
    x, y, w, h = box; cx, cy = x + w // 2, y + h // 2
    if comp[cy, cx]: return comp[cy, cx], cx, cy
    x0, y0 = max(x, 0), max(y, 0); patch = comp[y0:y + h, x0:x + w]
    ids = patch[patch > 0]
    if not ids.size: return 0, cx, cy
    c = np.bincount(ids).argmax(); pixels = np.argwhere(patch == c); py, px = pixels[len(pixels) // 2]
    return c, x0 + px, y0 + py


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
    def fits(d): return 0 <= d["box"][0] and 0 <= d["box"][1] and d["box"][0] + d["box"][2] < W and d["box"][1] + d["box"][3] < H
    inside = [d for d in json.load(open("work/mosaic_numbers.json")) if fits(d)]
    # Only the photo that supplies those pixels has its digit boxes lined up exactly; the rest just vote.
    shown = [d for d in inside if owner[d["box"][1] + d["box"][3] // 2, d["box"][0] + d["box"][2] // 2] == d["photo"]]
    # Printed numbers OCR missed, read by eye from photo close-ups; they vote but leave the outlines alone.
    by_eye = [d for d in json.load(open("work/eye_numbers.json")) if fits(d)]
    by_hand = json.load(open("work/hand_numbers.json")) if os.path.exists("work/hand_numbers.json") else []
    lm, votes, areas = segment(img, inside + by_eye, shown, by_hand)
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
