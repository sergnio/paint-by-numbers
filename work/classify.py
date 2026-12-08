import json, sys, cv2, numpy as np
from sklearn.svm import SVC
from sklearn.model_selection import cross_val_predict

items = json.load(open("work/items.json"))
photos = {}

def crop(it, pad=0.1):
    p = it["photo"]
    if p not in photos:
        photos[p] = cv2.imread(f"work/photo{p}.jpg", cv2.IMREAD_GRAYSCALE)
    img = photos[p]
    x, y, w, h = it["box"]
    m = int(pad * h)
    c = img[max(0, y - m):y + h + m, max(0, x - m):x + w + m]
    return cv2.resize(c, (64, 40), interpolation=cv2.INTER_AREA)

from skimage.feature import hog

def features(it):
    c = crop(it)
    return hog(c, orientations=9, pixels_per_cell=(8, 8), cells_per_block=(2, 2))

X = np.array([features(it) for it in items])
labels = json.load(open("work/labels.json"))
idx = np.array([int(k) for k in labels])
y = np.array([labels[k] for k in labels])
clf = SVC(C=10, gamma="scale", probability=True, random_state=0)
pred = cross_val_predict(clf, X[idx], y, cv=5)
print("cv accuracy", (pred == y).mean())
for a, b in sorted(set(zip(y, pred))):
    n = ((y == a) & (pred == b)).sum()
    if a != b: print(f"  true {a} -> {b}: {n}")
clf.fit(X[idx], y)
proba = clf.predict_proba(X)
out = {str(i): int(clf.classes_[proba[i].argmax()]) for i in range(len(items))}
out.update({k: v for k, v in labels.items()})
conf = {str(i): float(proba[i].max()) for i in range(len(items))}
json.dump(out, open("work/labels_pred.json", "w"))
json.dump(conf, open("work/conf.json", "w"))
