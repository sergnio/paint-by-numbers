import cv2, sys
scale=float(sys.argv[1]); thr=float(sys.argv[2])
imgs=[cv2.resize(cv2.imread(f"work/photo{i}.jpg"),None,fx=scale,fy=scale,interpolation=cv2.INTER_AREA) for i in range(1,7)]
for mode in (cv2.Stitcher_SCANS, cv2.Stitcher_PANORAMA):
    s=cv2.Stitcher.create(mode); s.setPanoConfidenceThresh(thr)
    st,pano=s.stitch(imgs)
    idx = list(s.component()) if st==0 else None
    print(mode,st,idx, None if pano is None else pano.shape)
    if st==0: cv2.imwrite(f"work/p2_{mode}.jpg",pano)
