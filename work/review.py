import json, sys, cv2, numpy as np
# Render unlabeled items grouped by predicted number, low-confidence first within each group.
items=json.load(open("work/items.json")); pred=json.load(open("work/labels_pred.json"))
conf=json.load(open("work/conf.json")); done=json.load(open("work/labels.json"))
photos={p:cv2.imread(f"work/photo{p}.jpg") for p in range(1,7)}
todo=[i for i in range(len(items)) if str(i) not in done]
todo.sort(key=lambda i:(pred[str(i)],conf[str(i)]))
json.dump(todo,open("work/review_order.json","w"))
COLS,ROWS,CH,CW=12,10,84,150
for s in range(0,len(todo),COLS*ROWS):
    sheet=np.full((ROWS*(CH+40),COLS*CW,3),255,np.uint8)
    for k,i in enumerate(todo[s:s+COLS*ROWS]):
        it=items[i]; x,y,w,h=it["box"]; m=int(0.3*h); img=photos[it["photo"]]
        c=img[max(0,y-m):y+h+m,max(0,x-m):x+w+m]; sc=CH/c.shape[0]
        c=cv2.resize(c,(min(CW-6,int(c.shape[1]*sc)),CH))
        r,q=divmod(k,COLS); oy=r*(CH+40)+34; ox=q*CW+3
        sheet[oy:oy+CH,ox:ox+c.shape[1]]=c
        cv2.putText(sheet,f"{k}",(q*CW+3,r*(CH+40)+26),cv2.FONT_HERSHEY_SIMPLEX,0.7,(0,0,0),2)
        cv2.putText(sheet,f"{pred[str(i)]}",(q*CW+70,r*(CH+40)+26),cv2.FONT_HERSHEY_SIMPLEX,0.8,(0,0,220),2)
    cv2.imwrite(f"work/rev{s//(COLS*ROWS):02d}.png",sheet)
print(len(todo),"to review in",-(-len(todo)//(COLS*ROWS)),"sheets")
