import cv2, json, numpy as np, sys
from rapidocr import RapidOCR, LangRec, OCRVersion, ModelType
cfg=dict(v4=OCRVersion.PPOCRV4, v5=OCRVersion.PPOCRV5)
ver=sys.argv[1]
eng=RapidOCR(params={"Rec.lang_type":LangRec.EN,"Rec.ocr_version":cfg[ver],"Rec.model_type":ModelType.MOBILE})
items=json.load(open("work/items.json")); ims={}
out=[]
for d in items[:int(sys.argv[2])]:
    i=d["photo"]; ims.setdefault(i,cv2.imread(f"work/photo{i}.jpg"))
    x,y,w,h=d["box"]; p=int(h*0.15)
    c=ims[i][max(0,y-p):y+h+p,max(0,x-p):x+w+p]
    c=cv2.resize(c,None,fx=48/c.shape[0],fy=48/c.shape[0],interpolation=cv2.INTER_CUBIC)
    r=eng(c,use_det=False,use_cls=False)
    out.append((r.txts[0] if r.txts else "", float(r.scores[0]) if r.scores else 0))
print(" ".join(f"{k}:{t}" for k,(t,s) in enumerate(out)))
