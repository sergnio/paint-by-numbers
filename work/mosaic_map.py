import cv2, numpy as np
from mosaic_solve import apply
from mosaic_warp import Hs, fit
# Where each photo's pixels land on the squared-up mosaic, and back.
PW, PH = 4032, 3024
fields, matches = fit()

def to_mosaic(p, pts):
    y = apply(Hs[p], pts)
    return y + fields[p](y)

# Printed canvas border corners (TL, TR, BR, BL), read off the crop marks of the unsquared mosaic.
corners = np.float64([[0, 0], [PW, 0], [PW, PH], [0, PH]])
origin = np.floor(np.vstack([to_mosaic(p, corners) for p in Hs]).min(0))
BORDER = np.float64([[733, 220], [6253, 385], [6490, 7200], [340, 7834]]) + origin
CW, CH, MARGIN = 4000, 5000, 40
W, H = CW + 2 * MARGIN, CH + 2 * MARGIN
square = np.float64([[0, 0], [CW, 0], [CW, CH], [0, CH]]) + MARGIN
to_square = cv2.getPerspectiveTransform(BORDER.astype(np.float32), square.astype(np.float32))
from_square = np.linalg.inv(to_square)

def to_photo(p, pts):
    """Mosaic points back to photo p (one fixed-point step inverts the small bend)."""
    g = apply(from_square, pts)
    u = g - fields[p](g)
    u = g - fields[p](u)
    return apply(np.linalg.inv(Hs[p]), u)

def place_box(p, box):
    x, y, w, h = box
    q = apply(to_square, to_mosaic(p, np.float64([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])))
    (x0, y0), (x1, y1) = np.floor(q.min(0)), np.ceil(q.max(0))
    return [int(x0), int(y0), int(x1 - x0), int(y1 - y0)]
