import cv2, numpy as np, json
items=[]
for i in range(1,7):
    im=cv2.imread(f"work/photo{i}.jpg")
    for j,l in enumerate(open(f"work/det{i}.tsv")):
        t,x,y,w,h,s=l.rstrip("\n").split("\t"); x,y,w,h=map(int,(x,y,w,h))
        p=int(h*0.35); c=im[max(0,y-p):y+h+p,max(0,x-p):x+w+p]
        items.append(dict(photo=i,idx=j,guess=t,box=[x,y,w,h],crop=c))
json.dump([{k:v for k,v in d.items() if k!="crop"} for d in items],open("work/items.json","w"))
cols,rows=14,12; CW,CH=110,96; per=cols*rows
for s in range(0,len(items),per):
    m=np.full((rows*CH,cols*CW,3),255,np.uint8)
    for k,d in enumerate(items[s:s+per]):
        r,c=divmod(k,cols); cr=d["crop"]; sc=60/cr.shape[0]
        cr=cv2.resize(cr,(min(CW-4,int(cr.shape[1]*sc)),60))
        m[r*CH+16:r*CH+76,c*CW+2:c*CW+2+cr.shape[1]]=cr
        cv2.putText(m,str(s+k),(c*CW+2,r*CH+12),0,0.4,(0,0,0),1)
        cv2.putText(m,d["guess"][:6],(c*CW+4,r*CH+92),0,0.55,(0,0,220),2)
    cv2.imwrite(f"work/sheet{s//per:02d}.png",m)
print(len(items), (len(items)+per-1)//per,"sheets")
