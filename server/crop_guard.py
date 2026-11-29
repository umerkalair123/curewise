"""Best-effort crop padding and connected-stroke protection, not semantic verification."""
import math
import cv2
import numpy as np

def protect_crop(image,box):
    width,height=image.size
    if len(box)!=4 or any(not math.isfinite(v) or not 0<=v<=1 for v in box) or box[2]<=box[0] or box[3]<=box[1]:raise ValueError("Invalid normalized crop")
    original=[int(box[0]*width),int(box[1]*height),math.ceil(box[2]*width),math.ceil(box[3]*height)]
    line_height=max(4,original[3]-original[1])
    pad_x=max(6,math.ceil(line_height*.24));pad_y=max(4,math.ceil(line_height*.16))
    bounds=[max(0,original[0]-pad_x),max(0,original[1]-pad_y),min(width,original[2]+pad_x),min(height,original[3]+pad_y)]
    reach=max(16,line_height*2)
    roi=[max(0,bounds[0]-reach),max(0,bounds[1]-line_height),min(width,bounds[2]+reach),min(height,bounds[3]+line_height)]
    gray=np.array(image.convert("L"))[roi[1]:roi[3],roi[0]:roi[2]]
    _,ink=cv2.threshold(gray,0,255,cv2.THRESH_BINARY_INV+cv2.THRESH_OTSU)
    _,_,stats,_=cv2.connectedComponentsWithStats(ink,8)
    components=[]
    for x,y,w,h,area in stats[1:]:
        if area<max(5,line_height*.1) or h<max(3,line_height*.12):continue
        # Ignore long paper rules and components from neighboring text lines.
        if w>max(8*line_height,original[2]-original[0])*2:continue
        cx1,cy1,cx2,cy2=map(int,(x+roi[0],y+roi[1],x+w+roi[0],y+h+roi[1]))
        if not original[1]-.3*line_height <= (cy1+cy2)/2 <= original[3]+.3*line_height:continue
        components.append((cx1,cy1,cx2,cy2))
    for _ in range(4):
        changed=False
        for x1,y1,x2,y2 in components:
            if min(bounds[2],x2)<=max(bounds[0],x1) or min(bounds[3],y2)<=max(bounds[1],y1):continue
            if x1<=bounds[0]+1 or x2>=bounds[2]-1 or y1<=bounds[1]+1 or y2>=bounds[3]-1:
                grown=[max(0,min(bounds[0],x1-pad_x)),max(0,min(bounds[1],y1-pad_y)),min(width,max(bounds[2],x2+pad_x)),min(height,max(bounds[3],y2+pad_y))]
                if grown!=bounds:bounds=grown;changed=True
        if not changed:break
    warning=None
    for x1,y1,x2,y2 in components:
        if min(bounds[2],x2)<=max(bounds[0],x1) or min(bounds[3],y2)<=max(bounds[1],y1):continue
        if x1<=bounds[0] or x2>=bounds[2] or y1<=bounds[1] or y2>=bounds[3]:
            warning="Text may reach the crop or photo edge. Check the full name and adjust the crop."
            break
    return {"bbox":bounds,"normalized_box":[bounds[0]/width,bounds[1]/height,bounds[2]/width,bounds[3]/height],"crop_adjusted":bounds!=original,"crop_warning":warning}
