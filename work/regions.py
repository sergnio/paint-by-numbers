import json, sys, cv2, numpy as np
from collections import Counter, defaultdict
# Build a per-photo label map: each pixel holds the number of the outlined region it belongs to (0 = unknown).
numbers=json.load(open("work/numbers.json"))
def label_map(p, debug=False):
    img=cv2.imread(f"work/photo{p}.jpg"); g=cv2.cvtColor(img,cv2.COLOR_BGR2GRAY)
    ink=cv2.adaptiveThreshold(g,255,cv2.ADAPTIVE_THRESH_MEAN_C,cv2.THRESH_BINARY_INV,31,12)
    edges=cv2.Canny(cv2.GaussianBlur(img,(5,5),0),40,100)
    barrier=cv2.bitwise_or(ink,edges)
    mine=[d for d in numbers if d["photo"]==p]
    for d in mine:  # erase the printed digits so they don't split their own region
        x,y,w,h=d["box"]; barrier[y:y+h,x:x+w]=0
    barrier=cv2.dilate(barrier,np.ones((3,3),np.uint8))
    for d in mine:
        x,y,w,h=d["box"]; barrier[y+2:y+h-2,x+2:x+w-2]=0
    n,comp=cv2.connectedComponents((barrier==0).astype(np.uint8),connectivity=4)
    votes=defaultdict(Counter)
    for d in mine:
        x,y,w,h=d["box"]; c=comp[y+h//2,x+w//2]
        if c: votes[c][d["n"]]+=1
    lut=np.zeros(n,np.uint8); areas=np.bincount(comp.ravel(),minlength=n)
    for c,v in votes.items():
        if areas[c]<0.02*comp.size: lut[c]=v.most_common(1)[0][0]
    lm=lut[comp]
    lm=cv2.morphologyEx(lm,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8))  # fill line gaps between same-number pixels
    return img,lm,barrier,votes,areas
if __name__=="__main__":
    p=int(sys.argv[1]); img,lm,barrier,votes,areas=label_map(p)
    conflicts=sum(1 for v in votes.values() if len(v)>1); big=sum(1 for c in votes if areas[c]>=0.02*lm.size)
    print("regions",len(votes),"conflicts",conflicts,"too-big",big,"covered",round((lm>0).mean(),3))
    rng=np.random.RandomState(1); pal=rng.randint(60,255,(24,3)).astype(np.uint8); pal[0]=0
    over=img.copy(); m=lm>0; over[m]=(0.45*img[m]+0.55*pal[lm[m]]).astype(np.uint8)
    cv2.imwrite(f"work/regdbg{p}.jpg",cv2.resize(over,None,fx=0.5,fy=0.5))
