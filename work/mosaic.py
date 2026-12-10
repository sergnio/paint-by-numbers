import cv2, numpy as np, json
from mosaic_solve import apply
from mosaic_map import Hs, PW, PH, W, H, from_square, fields, to_square, place_box
# Combine the six photos into one image in photo 3's frame, plus every number box placed into it.
STEP = 16
print("output", W, H)

gy, gx = np.mgrid[0:H + STEP:STEP, 0:W + STEP:STEP].astype(np.float64)
grid = apply(from_square, np.c_[gx.ravel(), gy.ravel()])

def source_maps(p):
    # For each mosaic pixel, where it comes from in photo p (one fixed-point step inverts the small bend).
    u = grid - fields[p](grid)
    u = grid - fields[p](u)
    src = apply(np.linalg.inv(Hs[p]), u)
    mx = cv2.resize(src[:, 0].reshape(gx.shape).astype(np.float32), None, fx=STEP, fy=STEP, interpolation=cv2.INTER_LINEAR)[:H, :W]
    my = cv2.resize(src[:, 1].reshape(gx.shape).astype(np.float32), None, fx=STEP, fy=STEP, interpolation=cv2.INTER_LINEAR)[:H, :W]
    return mx, my

warped, score = {}, np.full((H, W), -1.0, np.float32)
owner = np.zeros((H, W), np.uint8)
for p in Hs:
    mx, my = source_maps(p)
    inside = (mx >= 0) & (mx < PW - 1) & (my >= 0) & (my < PH - 1)
    s = np.where(inside, 1 - np.hypot(mx / PW * 2 - 1, my / PH * 2 - 1) / np.sqrt(2), -1).astype(np.float32)
    warped[p] = cv2.remap(cv2.imread(f"work/photo{p}.jpg"), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
    take = s > score
    owner[take] = p; score[take] = s[take]
    print("warped", p)

# Per-channel exposure gains from overlaps, solved jointly in log space (photo 3 held at 1).
rows, rhs = [], []
rng = np.random.default_rng(0)
valid = {p: cv2.erode((warped[p].max(2) > 0).astype(np.uint8), np.ones((31, 31))) > 0 for p in Hs}
for a in Hs:
    for b in Hs:
        if a >= b: continue
        both = valid[a] & valid[b]
        if both.sum() < 50000: continue
        idx = np.flatnonzero(both); idx = rng.choice(idx, min(len(idx), 200000), replace=False)
        ma = warped[a].reshape(-1, 3)[idx].astype(np.float64).mean(0)
        mb = warped[b].reshape(-1, 3)[idx].astype(np.float64).mean(0)
        r = np.zeros(6); r[a - 1], r[b - 1] = 1, -1
        rows.append(r); rhs.append(np.log(mb) - np.log(ma))
r = np.zeros(6); r[2] = 1; rows.append(r * 10); rhs.append(np.zeros(3))
gains = np.exp(np.linalg.lstsq(np.array(rows), np.array(rhs), rcond=None)[0])
print("gains (BGR)\n", gains.round(3))

blender = cv2.detail_MultiBandBlender(0, 6)
blender.prepare((0, 0, W, H))
for p in Hs:
    img = np.clip(warped[p].astype(np.float32) * gains[p - 1], 0, 255).astype(np.int16)
    blender.feed(img, ((owner == p) * 255).astype(np.uint8), (0, 0))
    del warped[p]
mosaic, _ = blender.blend(None, None)
# Neutralize the tint using bright, unsaturated pixels (bare canvas).
hsv = cv2.cvtColor(np.clip(mosaic, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV)
bare = (hsv[..., 1] < 40) & (hsv[..., 2] > 170) & (score >= 0)
white = mosaic[bare].astype(np.float64).mean(0)
print("bare canvas BGR", white.round(1))
mosaic = np.clip(mosaic * (white.mean() / white), 0, 255).astype(np.uint8)
mosaic = cv2.inpaint(mosaic, (score < 0).astype(np.uint8), 5, cv2.INPAINT_TELEA)  # fill spots no photo saw
cv2.imwrite("work/mosaic.png", mosaic)
cv2.imwrite("work/mosaic_owner.png", owner)

placed = []
for d in json.load(open("work/numbers.json")):
    placed.append({"photo": d["photo"], "n": d["n"], "box": place_box(d["photo"], d["box"])})
json.dump(placed, open("work/mosaic_numbers.json", "w"))
