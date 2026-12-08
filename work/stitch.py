import cv2, sys
imgs=[cv2.imread(f"work/photo{i}.jpg") for i in range(1,7)]
scale=float(sys.argv[1])
small=[cv2.resize(m,None,fx=scale,fy=scale,interpolation=cv2.INTER_AREA) for m in imgs]
for mode in (cv2.Stitcher_SCANS, cv2.Stitcher_PANORAMA):
    s=cv2.Stitcher.create(mode)
    st,pano=s.stitch(small)
    print(mode,st, None if pano is None else pano.shape)
    if st==0: cv2.imwrite(f"work/pano_{mode}_{scale}.jpg",pano)
