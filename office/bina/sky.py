# Sunset sky as an equirect picture: lights the bake. The page's sky shader uses the same colours.
import numpy as np,cv2
W,H=1024,512;u=(np.arange(W)+.5)/W;v=(np.arange(H)+.5)/H;az=(u-.5)*2*np.pi;el=(.5-v)*np.pi
# blender equirect: u=.5 -> -Y direction... direction computed in Blender axes
A,E=np.meshgrid(az,el);x=-np.sin(-A)*0+np.cos(E)*np.sin(A);y=np.cos(E)*np.cos(A);z=np.sin(E)
