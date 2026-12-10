import json, cv2
import sys; sys.path.insert(0, "work")
from regions import mosaic_label_map
# Export the stitched canvas plus its label map (grayscale PNG, pixel value = paint number).
SCALE = 0.75  # keeps the canvas under the 16.7M pixel limit mobile Safari puts on canvases
img, lm, votes, _ = mosaic_label_map()
h, w = img.shape[:2]; W, H = round(w * SCALE), round(h * SCALE)
cv2.imwrite("app/public/canvas.jpg", cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 85])
cv2.imwrite("app/public/canvas-labels.png", cv2.resize(lm, (W, H), interpolation=cv2.INTER_NEAREST))
numbers = sorted({int(v) for v in set(lm.ravel())} - {0})
json.dump({"width": W, "height": H, "scale": SCALE, "numbers": numbers}, open("app/public/canvas.json", "w"))
print(W, H, "numbers", numbers, "conflicts", sum(1 for v in votes.values() if len(v) > 1), "covered", round((lm > 0).mean(), 3))
