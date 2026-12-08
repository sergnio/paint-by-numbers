import cv2, sys, re
from rapidocr_onnxruntime import RapidOCR
eng=RapidOCR()
p=sys.argv[1]; T=int(sys.argv[2]); scale=float(sys.argv[3])
im=cv2.imread(p); H,W=im.shape[:2]; ov=T//4
out=[]
for y in range(0,H,T-ov):
  for x in range(0,W,T-ov):
    t=im[y:y+T,x:x+T]
    t=cv2.resize(t,None,fx=scale,fy=scale,interpolation=cv2.INTER_CUBIC)
    res,_=eng(t, use_cls=False, text_score=0.3, box_thresh=0.3, unclip_ratio=1.6)
    for box,txt,sc in res or []:
      xs=[b[0] for b in box]; ys=[b[1] for b in box]
      out.append((txt, x+min(xs)/scale, y+min(ys)/scale, (max(xs)-min(xs))/scale,(max(ys)-min(ys))/scale, sc))
with open(sys.argv[4],"w") as f:
  for o in out: f.write("%s\t%d\t%d\t%d\t%d\t%.2f\n"%o)
good=[o for o in out if re.fullmatch(r"([1-9]|1\d|2[0-4])",o[0])]
print(len(out),"total",len(good),"clean")
