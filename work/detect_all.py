import cv2, numpy as np
from rapidocr_onnxruntime import RapidOCR
eng=RapidOCR()
T=500; S=2.0; ov=T//4
for i in range(1,7):
    im=cv2.imread(f"work/photo{i}.jpg"); H,W=im.shape[:2]; boxes=[]
    for y in range(0,H,T-ov):
        for x in range(0,W,T-ov):
            t=cv2.resize(im[y:y+T,x:x+T],None,fx=S,fy=S,interpolation=cv2.INTER_CUBIC)
            res,_=eng(t,use_cls=False,text_score=0.2,box_thresh=0.3,unclip_ratio=1.6)
            for box,txt,sc in res or []:
                b=np.array(box)/S; x0,y0=b.min(0); x1,y1=b.max(0)
                boxes.append([x+x0,y+y0,x+x1,y+y1,float(sc),txt])
    # NMS across overlapping tiles
    boxes.sort(key=lambda b:-(b[2]-b[0])*(b[3]-b[1]))
    keep=[]
    for b in boxes:
        ok=True
        for k in keep:
            ix=max(0,min(b[2],k[2])-max(b[0],k[0])); iy=max(0,min(b[3],k[3])-max(b[1],k[1]))
            if ix*iy>0.4*(b[2]-b[0])*(b[3]-b[1]): ok=False;break
        if ok: keep.append(b)
    keep=[k for k in keep if 8<=k[3]-k[1]<=70 and k[2]-k[0]<=110]
    with open(f"work/det{i}.tsv","w") as f:
        for b in keep: f.write("%s\t%d\t%d\t%d\t%d\t%.2f\n"%(b[5],b[0],b[1],b[2]-b[0],b[3]-b[1],b[4]))
    print(i,len(keep))
