import numpy as np,cv2
A=np.load('A.npy').astype(np.float32);B=np.load('B.npy').astype(np.float32);L=np.maximum(A-B,0)
print('mean',L.mean((0,1)),'p50/99',np.percentile(L,[50,90,99,99.8]))
R=6.0;e=np.sqrt(np.clip(L/R,0,1)).astype(np.float32)
f=cv2.bilateralFilter(e,9,.07,3.2);f=cv2.bilateralFilter(f,7,.05,2.4)
cv2.imwrite('/home/claude/office3d/light.webp',(f[...,::-1]*255).round().astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,90]);cv2.imwrite('lm_prev.jpg',cv2.resize((f[...,::-1]*255).astype(np.uint8),(900,900)))
