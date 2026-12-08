import cv2,sys
im=cv2.imread(sys.argv[1])
for l in open(sys.argv[2]):
    t,x,y,w,h,c=l.rstrip("\n").split("\t"); x,y,w,h=map(int,(x,y,w,h))
    cv2.rectangle(im,(x,y),(x+w,y+h),(0,0,255),2); cv2.putText(im,t,(x,y-3),0,1.1,(255,0,0),3)
y0,y1,x0,x1=map(int,sys.argv[4].split(","))
cv2.imwrite(sys.argv[3],im[y0:y1,x0:x1])
