import json, cv2, numpy as np, warnings
warnings.filterwarnings("ignore")
from skimage.feature import hog
from sklearn.svm import SVC
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_predict, StratifiedKFold
items=json.load(open("work/items.json")); labels=json.load(open("work/labels.json"))
idx=[int(k) for k in labels]; y=np.array(list(labels.values()))
photos={p:cv2.imread(f"work/photo{p}.jpg",cv2.IMREAD_GRAYSCALE) for p in range(1,7)}
def crop(it,pad,W,H,keep):
    img=photos[it["photo"]]; x,yy,w,h=it["box"]; m=int(pad*h)
    c=img[max(0,yy-m):yy+h+m,max(0,x-m):x+w+m].astype(np.float32)
    c=(c-c.min())/(np.ptp(c)+1e-6)
    if keep:
        s=min(W/c.shape[1],H/c.shape[0]); c=cv2.resize(c,(max(1,int(c.shape[1]*s)),max(1,int(c.shape[0]*s))))
        out=np.ones((H,W),np.float32); oy=(H-c.shape[0])//2; ox=(W-c.shape[1])//2; out[oy:oy+c.shape[0],ox:ox+c.shape[1]]=c; c=out
    else: c=cv2.resize(c,(W,H),interpolation=cv2.INTER_AREA)
    return c
cv=StratifiedKFold(5,shuffle=True,random_state=0)
for pad,W,H,keep,ppc in [(0.3,64,40,False,8),(0.1,64,40,False,8),(0.1,64,32,True,8),(0.1,96,48,True,8),(0.2,96,48,True,6),(0.1,64,32,True,4)]:
    X=np.array([hog(crop(items[i],pad,W,H,keep),orientations=9,pixels_per_cell=(ppc,ppc),cells_per_block=(2,2)) for i in idx])
    for name,clf in [("svc",SVC(C=10)),("lr",LogisticRegression(C=1,max_iter=3000))]:
        p=cross_val_predict(clf,X,y,cv=cv); print(pad,W,H,keep,ppc,name,round((p==y).mean(),3))
