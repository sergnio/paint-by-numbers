import cv2, numpy as np, json, sys, random
items=json.load(open("work/items.json")); ims={}
def crop(d):
    i=d["photo"]; ims.setdefault(i,cv2.imread(f"work/photo{i}.jpg"))
    x,y,w,h=d["box"]; p=int(h*0.3); return ims[i][max(0,y-p):y+h+p,max(0,x-p):x+w+p]
order=list(range(len(items))); random.Random(7).shuffle(order)
json.dump(order,open("work/order.json","w"))
cols,rows=12,10; CW,CH=130,108; per=cols*rows
labels=json.load(open(sys.argv[1])) if len(sys.argv)>1 else {}
for s in range(0,len(order),per):
    m=np.full((rows*CH,cols*CW,3),255,np.uint8)
    for k,ix in enumerate(order[s:s+per]):
        r,c=divmod(k,cols); cr=crop(items[ix]); sc=84/cr.shape[0]
        cr=cv2.resize(cr,(min(CW-6,max(1,int(cr.shape[1]*sc))),84),interpolation=cv2.INTER_CUBIC)
        m[r*CH+18:r*CH+102,c*CW+3:c*CW+3+cr.shape[1]]=cr
        cv2.putText(m,str(k),(c*CW+3,r*CH+14),0,0.45,(0,0,0),1)
        if str(ix) in labels: cv2.putText(m,str(labels[str(ix)]),(c*CW+70,r*CH+14),0,0.55,(0,0,220),2)
    cv2.imwrite(f"work/lab{s//per:02d}.png",m)
print((len(order)+per-1)//per)
