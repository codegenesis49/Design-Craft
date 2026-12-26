# Shrinks the pictures of each person, and marks which part of the clothes is the
# top, so pupils can colour it. Needs Pillow and numpy.
#   python3 scripts/avatars/pictures.py <src> <out> Name Name …
import sys,glob,json,os
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
S=sys.argv[1]+'/';O=sys.argv[2]+'/'
def find(n,k):
    f=[x for x in glob.glob(S+n+'/*_'+k+'.tga')];return f[0] if f else None
def one(n):
    os.makedirs(O+n,exist_ok=True)
    m=json.load(open(O+n+'.json'))
    uv=np.array(m['uv']).reshape(-1,2);si=np.array(m['si']).reshape(-1,4);sw=np.array(m['sw']).reshape(-1,4);bn=m['bones']
    main=np.array([bn[si[i][sw[i].argmax()]] for i in range(len(uv))])
    body=Image.open(find(n,'body_color')).convert('RGB')
    head=find(n,'head_color');head=Image.open(head).convert('RGB') if head else None
    b=body.resize((1024,1024),Image.LANCZOS)
    def raster(test,size=1024,grow=2,which=0):
        im=Image.new('L',(size,size),0);d=ImageDraw.Draw(im)
        t=np.array(m['idx'][which]).reshape(-1,3)
        for a in t:
            if sum(test(main[i]) for i in a)>=2:
                p=[(uv[i][0]*size,(1-uv[i][1])*size) for i in a];d.polygon(p,fill=255,outline=255)
        for _ in range(grow): im=im.filter(ImageFilter.MaxFilter(3))
        return np.array(im)>0
    hand=raster(lambda x:'Finger' in x or 'Hand' in x,grow=0)
    lab=np.array(b.convert('LAB')).astype(int)
    # LAB from PIL wraps a,b as signed bytes
    ab=((lab[...,1:]+128)%256)-128
    px=ab[hand];L=lab[...,0][hand];mid=np.median(px,0);ml=np.median(L)
    skin=(np.hypot(*(ab-mid).transpose(2,0,1))<9)&(abs(lab[...,0]-ml)<70)
    if n=='Female_Party_02':
        legs=raster(lambda x:'Thigh' in x or 'Calf' in x)&skin
        a=np.array(b).astype(float);soft=np.array(Image.fromarray((legs*255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.5)))[...,None]/255
        g=a.mean(-1,keepdims=True)*0.2+np.array([14,14,20]);b=Image.fromarray((a*(1-soft)+g*soft).astype('uint8'))
    t=np.array(m['idx'][0]).reshape(-1,3);par=list(range(len(uv)))
    def root(i):
        while par[i]!=i: par[i]=par[par[i]];i=par[i]
        return i
    for x,y,z in t: par[root(x)]=root(y);par[root(y)]=root(z)
    area=lambda q:abs((uv[q[1]][0]-uv[q[0]][0])*(uv[q[2]][1]-uv[q[0]][1])-(uv[q[2]][0]-uv[q[0]][0])*(uv[q[1]][1]-uv[q[0]][1]))
    tot={};up={}
    for q in t:
        r=root(q[0]);ar=area(q);tot[r]=tot.get(r,0)+ar
        if any(k in main[q[0]] for k in('Spine','Clavicle','UpperArm','Forearm','Neck')): up[r]=up.get(r,0)+ar
    tops={r for r in tot if up.get(r,0)/max(tot[r],1e-9)>(.12 if n in('Female_Adult_06','Female_Child_02','Male_Adult_15') else .5)}
    im=Image.new('L',(1024,1024),0);d=ImageDraw.Draw(im)
    for q in t:
        if root(q[0]) in tops: d.polygon([(uv[i][0]*1024,(1-uv[i][1])*1024) for i in q],fill=255,outline=255)
    for _ in range(3): im=im.filter(ImageFilter.MaxFilter(3))
    top=(np.array(im)>0)&~skin&~(raster(lambda x:'Hand' in x or 'Finger' in x or 'Forearm' in x) if n=='Male_Child_02' else np.zeros((1024,1024),bool))
    mk=Image.fromarray((top*255).astype('uint8')).filter(ImageFilter.MedianFilter(15)).filter(ImageFilter.GaussianBlur(1.2)).resize((512,512),Image.LANCZOS)
    b.save(O+n+'/body.webp',quality=80,method=6)
    mk.save(O+n+'/top.webp',quality=60,method=6)
    if head: head.resize((1024,1024),Image.LANCZOS).save(O+n+'/head.webp',quality=84,method=6)
    for k in('body','head'):
        f=find(n,k+'_normal')
        if f: Image.open(f).convert('RGB').resize((512,512),Image.LANCZOS).save(O+n+f'/{k}-n.webp',quality=82,method=6)
    f=find(n,'opacity_color')
    if f:
        im=Image.open(f);im.convert('RGBA').resize((512,512),Image.LANCZOS).save(O+n+'/hair.webp',quality=82,method=6);
    sel=np.array(b).astype(float);t=np.array(mk.resize((1024,1024)))[...,None]/255;lv=np.array(b.convert('L'))[top]
    m0=float(np.mean(lv)) if top.any() else 128
    json.dump({'light':m0/255,'headTex':bool(head)},open(O+n+'/info.json','w'))
    pv=Image.fromarray((sel*(1-t*.8)+np.array([255,0,255])*t*.8).astype('uint8')).resize((300,300));pv.save(O+n+'/pv.jpg')
    print(n,sum(os.path.getsize(x) for x in glob.glob(O+n+'/*.webp'))>>10,'KB',{os.path.basename(x):os.path.getsize(x)>>10 for x in glob.glob(O+n+'/*.webp')},'mean',round(m0))
if __name__=='__main__':
    from multiprocessing import Pool
    with Pool(4) as p:p.map(one,sys.argv[3:])
