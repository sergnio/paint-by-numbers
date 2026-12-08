import cv2, numpy as np, sys, json
def split_digits(gray, box):
    x,y,w,h=box; p=4
    c=gray[max(0,y-p):y+h+p, max(0,x-p):x+w+p]
    if c.size==0: return []
    b=cv2.threshold(c,0,255,cv2.THRESH_BINARY_INV+cv2.THRESH_OTSU)[1]
    n,lab,st,_=cv2.connectedComponentsWithStats(b,8)
    H=c.shape[0]; out=[]
    for i in range(1,n):
        xx,yy,ww,hh,a=st[i]
        if hh<0.45*h or hh>1.6*h or ww>1.2*h or a<8: continue  # drop outline bits and specks
        g=(lab[yy:yy+hh,xx:xx+ww]==i).astype(np.uint8)*255
        out.append((xx,g))
    out.sort(key=lambda t:t[0])
    return [g for _,g in out]
def norm(g):
    h,w=g.shape; s=max(h,w); pad=np.zeros((s,s),np.uint8)
    pad[(s-h)//2:(s-h)//2+h,(s-w)//2:(s-w)//2+w]=g
    v=cv2.resize(pad,(20,20),interpolation=cv2.INTER_AREA).astype(np.float32).ravel()/255
    return np.concatenate([v,[w/h]])
if __name__=="__main__":
    im=cv2.imread(sys.argv[1],0); rows=[l.rstrip("\n").split("\t") for l in open(sys.argv[2])]
    tiles=[]; meta=[]
    for r in rows:
        box=tuple(map(int,r[1:5]))
        for k,g in enumerate(split_digits(im,box)):
            s=max(g.shape); t=np.full((s+6,s+6),255,np.uint8); h,w=g.shape
            t[3+(s-h)//2:3+(s-h)//2+h,3+(s-w)//2:3+(s-w)//2+w]=255-g
            tiles.append(cv2.resize(t,(48,48))); meta.append((r[0],k))
    print(len(tiles),"digits")
    cols=20; N=min(len(tiles),400); rowsn=(N+cols-1)//cols
    m=np.full((rowsn*64,cols*64),255,np.uint8)
    for i in range(N):
        r,c=divmod(i,cols); m[r*64+14:r*64+62,c*64+8:c*64+56]=tiles[i]
        cv2.putText(m,str(i),(c*64+2,r*64+12),0,0.35,0,1)
    cv2.imwrite("work/montage.png",m)
