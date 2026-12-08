import json, cv2
import sys; sys.path.insert(0, "work")
from regions import label_map
# Export half-size photos plus matching label maps (grayscale PNG, pixel value = paint number).
meta=[]
for p in range(1,7):
    img,lm,_,votes,areas=label_map(p)
    h,w=img.shape[:2]; W,H=w//2,h//2
    cv2.imwrite(f"app/public/photos/photo{p}.jpg",cv2.resize(img,(W,H),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_JPEG_QUALITY,85])
    cv2.imwrite(f"app/public/photos/photo{p}-labels.png",cv2.resize(lm,(W,H),interpolation=cv2.INTER_NEAREST))
    meta.append({"id":p,"width":W,"height":H,"numbers":sorted({int(v) for v in set(lm.ravel())}-{0})})
    print(p,"conflicts",sum(1 for v in votes.values() if len(v)>1),"covered",round((lm>0).mean(),3))
json.dump(meta,open("app/public/photos/photos.json","w"))
