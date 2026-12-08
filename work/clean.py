import cv2, numpy as np, sys
p=sys.argv[1]; out=sys.argv[2]
im=cv2.imread(p); g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY); hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV)
ink=cv2.adaptiveThreshold(g,255,cv2.ADAPTIVE_THRESH_MEAN_C,cv2.THRESH_BINARY_INV,31,14)
paper=((hsv[...,1]<60)&(hsv[...,2]>120)).astype(np.uint8)
paper=cv2.morphologyEx(paper,cv2.MORPH_OPEN,np.ones((5,5),np.uint8))
ink=ink&(cv2.dilate(paper,np.ones((15,15),np.uint8))*255)
n,lab,st,_=cv2.connectedComponentsWithStats(ink,8)
keep=(st[:,3]<=50)&(st[:,2]<=50)&(st[:,4]>=12); keep[0]=False
clean=np.where(keep[lab],0,255).astype(np.uint8)
cv2.imwrite(out,clean)
