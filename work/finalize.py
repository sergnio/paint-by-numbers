import json
from collections import Counter
items=json.load(open("work/items.json")); pred=json.load(open("work/labels_pred.json"))
final=json.load(open("work/labels.json"))
order=json.load(open("work/review_order.json"))
toks=[t for line in open("work/rev_labels.txt") if not line.startswith("#") for t in line.split()]
assert len(toks)==len(order),(len(toks),len(order))
for i,t in zip(order,toks): final[str(i)]=pred[str(i)] if t=="." else t
numbers=[]
for i,it in enumerate(items):
    v=str(final[str(i)]); x,y,w,h=it["box"]
    parts=[int(p) for p in v.split("/")]
    for k,n in enumerate(parts):
        if n==0: continue
        pw=w/len(parts)
        numbers.append({"photo":it["photo"],"n":n,"box":[round(x+k*pw),y,round(pw),h]})
json.dump(numbers,open("work/numbers.json","w"))
print(len(numbers),"numbers;",sorted(Counter(d["n"] for d in numbers).items()))
print("per photo",sorted(Counter(d["photo"] for d in numbers).items()))
