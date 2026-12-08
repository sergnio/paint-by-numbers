import cv2, numpy as np, sys
p=sys.argv[1]
im=cv2.imread(p); g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV)
ink=cv2.adaptiveThreshold(g,255,cv2.ADAPTIVE_THRESH_MEAN_C,cv2.THRESH_BINARY_INV,31,18)
paper=(hsv[...,1]<60)&(hsv[...,2]>120)
paper=cv2.morphologyEx(paper.astype(np.uint8),cv2.MORPH_OPEN,np.ones((5,5),np.uint8))
ink=ink&(cv2.dilate(paper,np.ones((9,9),np.uint8))*255)
n,lab,st,cen=cv2.connectedComponentsWithStats(ink,8)
h=st[:,3]; w=st[:,2]; a=st[:,4]
glyph=(h>=12)&(h<=45)&(w<=40)&(w>=2)&(a>=15)
glyph[0]=False
print("components",n,"glyph-like",glyph.sum())
np.save(p.replace(".jpg","_ink.npy"),ink)
vis=im.copy()
for i in np.where(glyph)[0]:
    x,y,ww,hh,_=st[i]; cv2.rectangle(vis,(x,y),(x+ww,y+hh),(0,0,255),2)
cv2.imwrite("work/dbg_glyph.jpg",vis[1000:2000,1600:2900])
cv2.imwrite("work/dbg_ink.jpg",255-ink[1000:2000,1600:2900])
