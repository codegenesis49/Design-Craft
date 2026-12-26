"""The fourteen heroes. See README.md.
   python3 cast.py <makehuman data> <out folder> 1 2 3 …"""
from cast1 import *
import sys
OUT=sys.argv[2]
seg=lambda x,y,a,b,w: w-np.hypot(*(lambda t:(x-a[0]-t*(b[0]-a[0]),y-a[1]-t*(b[1]-a[1])))(np.clip(((x-a[0])*(b[0]-a[0])+(y-a[1])*(b[1]-a[1]))/((b[0]-a[0])**2+(b[1]-a[1])**2),0,1)))
def poly(x,y,pts):
    """Distance inside a polygon."""
    d=np.full(len(x),1e9);ins=np.zeros(len(x),bool);n=len(pts)
    for i in range(n):
        a,b=np.array(pts[i],float),np.array(pts[(i+1)%n],float);d=np.minimum(d,-seg(x,y,a,b,0))
        c=(a[1]>y)!=(b[1]>y);ins^=c&(x<(b[0]-a[0])*(y-a[1])/np.where(b[1]==a[1],1,b[1]-a[1])+a[0])
    return np.where(ins,d,-d)
STAR=lambda n,R,r,rot=0:[((R if i%2==0 else r)*np.sin(np.pi*i/n+rot),(R if i%2==0 else r)*np.cos(np.pi*i/n+rot)) for i in range(2*n)]
HEROES={}
def hero(n):
    def reg(f): HEROES[n]=f; return f
    return reg

@hero(1)
def voltrix():
    h=Hero(B,R,man('african'),186,head=1.12,ears=False); navy=mat('#16235c',.15,.45,look=WEAVE); gold=mat('#ffc414',.2,.36,paint=True); lit=mat('#69e6ff',0,.4,2.4); skin=mat('#8a5434',0,.5,look=SKIN); dark=mat('#0b1030',.3,.4,look=WEAVE)
    h.suit(navy); h.face(skin,-.95,.25,.3)
    h.paint(lambda V:np.where((V.arm_<.5)&(V.leg_<.6)&(V.head_<.3),abs(V.x)-(.62+.35*abs(V.t-.45))*V.sh,-1)*.1,dark)
    h.emblem(lambda x,y:poly(x,y,[(3.5,11),(-7.5,-1.5),(-1,-1),(-4.5,-13),(8,2.5),(1.2,2)]),lit)
    h.boots(gold,1.42,.7,gold); h.gloves(gold,1.32,.35,gold); h.belt(gold,.03,2.4,1,lit)
    h.paint(lambda V:np.where(V.leg_>.5,np.minimum(.8-abs(V.z-1+3*np.sin(V.y*.23)),(V.ax-V.at['Bip01_L_Calf'][0])*1.),-1)*.4,lit,where=[navy,dark])
    h.pauldron(gold,9.5,1.5)
    e=h.eye; ear=[(e[0]*2.55,e[1]+1,e[2]-7),(e[0]*3.1,e[1]+7,e[2]-10),(e[0]*2.9,e[1]+9,e[2]-12),(e[0]*3.3,e[1]+18,e[2]-17)]
    h.solid(sweep(curve(ear,10),np.linspace(1.9,.1,10),8,.45),'Bip01_Head',gold,True)
    return h,dict(glow='#69e6ff')

@hero(2)
def kragma():
    h=Hero(B,R,man('caucasian',1,.45,1),200,head=1.05,ears=False,cut=1.1); rock=mat('#3a2e2c',0,.85,look=LAVA); iron=mat('#2b2a33',.8,.45,look=WORN); horn=mat('#d9c7a4',0,.45,look=WORN); hot=mat('#ff8a1f',0,.4,2.6); red=mat('#8f1f12',.1,.6,look=SCALES,paint=True)
    h.suit(rock); h.greaves(iron,.9,1.8,1.6,red); h.shoes(iron,mat('#14121c',0,.6),1.15,red); h.bracers(iron,1.2,1.93,1.8,red); h.belt(iron,.03,4,1.6,hot); h.skirt(red,6,26,6,-1,panels=6,trim=iron)
    h.pauldron(iron,14,3,(2,2,0),trim=red)
    c=h.b.at['Bip01_L_UpperArm']
    for i,(x,y,z,l) in enumerate([(3,13,-2,15),(9,8,0,13),(12,1,1,10)]):
        d=np.array([x,y,z],float); d/=np.linalg.norm(d); p=c+d*11.5+[1.5,1,0]
        h.solid(sweep([p,p+d*l*.5,p+d*l],[3.2,2,.1],8),'Bip01_L_UpperArm' if 0 else 'Bip01_L_Clavicle',horn,True)
    e=h.eye; k=e[0]
    h.solid(sweep(curve([(k*1.9,e[1]+7,e[2]-7),(k*4,e[1]+10,e[2]-8),(k*5.6,e[1]+16,e[2]-6),(k*5,e[1]+25,e[2]+1),(k*3.9,e[1]+29,e[2]+5)],16),np.linspace(3.5,.15,16)**1,10),'Bip01_Head',horn,True)
    h.plate(lambda V:np.where((V.head_>.4),np.minimum(4.5-V.ex*0-abs(V.ey-3.2)*3.4,V.ez*3+14),-9),iron,1.3,smooth=6)
    return h,dict(glow='#ff8a1f',eyes=2)

@hero(3)
def frostelle():
    h=Hero(B,R,woman('caucasian',.55),178,head=1.12); white=mat('#dcefff',.1,.35,look=WEAVE); blue=mat('#2f7fe0',.25,.32,look=SCALES,paint=True); ice=mat('#a9e6ff',.1,.08,.35,look=ICE); skin=mat('#8db8e6',0,.42,look=SKIN); lit=mat('#9ff3ff',0,.3,1.8); hair=mat('#d5ecff',.05,.3)
    h.suit(blue); h.face(skin,-.8,.5,.35,1.35)
    h.paint(lambda V:np.where((V.arm_<.5)&(V.leg_<.5),V.sh*(.3+.5*abs(V.t-.5))-V.ax,-1)*np.where(V.head_<.3,.3,0)-(V.head_>=.3),white)
    h.boots(white,1.05,.6,ice); h.gloves(white,.75,.3,ice); h.belt(ice,.05,2.2,.9,lit); h.pauldron(ice,9.5,1.6)
    c=h.b.at['Bip01_L_UpperArm']
    for x,y,z,l,r in [(2,9,-1,15,2.4),(6,7,1,12,2.1),(9,4,-1,9,1.8),(4,7,-5,10,1.8)]:
        d=np.array([x,y,z],float); d/=np.linalg.norm(d); h.solid(gem(c+d*8.5,r,l,6,d),'Bip01_L_Clavicle',ice,True)
    e=h.eye; k=e[0]; h.hair(hair,.75,1.4); h.locks(hair,34,20,2.7,.55,.3)
    for i,a in enumerate(np.linspace(-1.15,1.15,7)):
        l=11-abs(a)*5; p=np.array([np.sin(a)*k*2.35,e[1]+8.5-abs(a)*2.2,e[2]-3.2+np.cos(a)*2.2-abs(a)*2]); h.solid(gem(p,1.25,l,6,(np.sin(a)*.6,1,.12)),'Bip01_Head',ice)
    h.emblem(lambda x,y:np.maximum.reduce([seg(x,y,(np.sin(a)*-6.5,np.cos(a)*-6.5+1),(np.sin(a)*6.5,np.cos(a)*6.5+1),.75) for a in (0,np.pi/3,2*np.pi/3)]),lit)
    h.skirt(blue,6,17,6,-1,panels=8,trim=white)
    h.cloth=[dict(kind='tail',colour='#e9f7ff',at=[0,float(e[1]+6),float(e[2]-15)],bone='Bip01_Head',long=52,wide=3.6)]
    return h,dict(glow='#9ff3ff')

@hero(4)
def shinoku():
    h=Hero(B,R,man('asian',.8,0,.8),180,head=1.1,ears=False); black=mat('#1b1a26',0,.75,look=WEAVE); violet=mat('#7a35e8',.1,.5,look=WEAVE,paint=True); steel=mat('#8b90a6',.9,.3,look=WORN); lit=mat('#c48bff',0,.4,2.2); skin=mat('#c98f6b',0,.5,look=SKIN); leather=mat('#2c2a3a',0,.5,look=SCALES)
    h.suit(black); h.face(skin,-9,0,0,-.55)
    h.paint(lambda V:np.where(V.head_>.3,np.minimum((-.55-V.ey)*2,(V.ez+3.2)*2),-1),violet)
    hood=h.shell(lambda V:np.where((V.head_>.12),np.maximum(np.maximum((V.ex-2.35-.1*V.ey),(V.ey-1.9)),(-2.9-V.ez))*2.5,-3)/12,black,2.2,1.4,12,scale=12)
    h.paint(lambda V:.09-np.maximum(np.maximum((V.ex-2.35-.1*V.ey),(V.ey-1.9)),(-2.9-V.ez))*2.5/12,violet,on=hood)
    h.plate(lambda V:np.where(V.torso|(V.arm_<.5),np.minimum(12-abs(V.cy+2)-V.ax*.25,V.sh*.86-V.ax),-9),leather,1.2,violet,1.1)
    h.emblem(lambda x,y:poly(x,y-1,STAR(4,7.5,2.2)),lit,.0)
    h.bracers(steel,1.25,1.88,1.2,violet); h.greaves(steel,1.08,1.82,1.2,violet); h.boots(black,1.5,.5); h.belt(violet,.04,3.2,1.2,steel); h.pauldron(leather,10,1.8,trim=violet)
    y=h.b.at['Bip01_Neck'][1]
    h.plate(lambda V:np.where(V.arm_<.4,4.2-abs(V.y-y-.5+V.z*-.15),-9),violet,2.6,smooth=16,bevel=2.5)
    h.skirt(black,6,22,4,-1,panels=4,trim=violet)
    h.cloth=[dict(kind='scarf',paint=True,colour='#7a35e8',at=[s*3.5,float(y+1),-10.],bone='Bip01_Spine2',long=62-8*s,wide=6) for s in (-1,1)]
    return h,dict(glow='#c48bff')

@hero(5)
def akagon():
    h=Hero(B,R,man('asian',1,.15,.7),188,head=1.06,ears=False); under=mat('#1a1420',0,.7,look=WEAVE); red=mat('#c4161c',.25,.22,look=PLAIN,paint=True); gold=mat('#f0b429',.9,.28); dark=mat('#17131c',.5,.3); cord=mat('#f4e3c0',0,.7,look=WEAVE); lit=mat('#ff4a3c',0,.4,2.4)
    h.suit(under)
    for i in range(5):
        t=h.b.at['Bip01_Neck'][1]-9-i*7.2
        h.plate(lambda V,t=t:np.where((V.arm_<.5)&(V.leg_<.75),np.minimum(4.6-abs(V.y-t),V.sh*(.93)-V.ax),-9),red,1.5+i*.35,gold,.8,14,1.)
    h.skirt(red,7,32,10,1,panels=8,trim=gold); h.belt(cord,.06,3,3.4,gold)
    h.bracers(red,1.2,1.93,1.3,gold); h.greaves(red,1.0,1.85,1.5,gold); h.boots(dark,1.55,.5)
    c=h.b.at['Bip01_L_UpperArm']
    for i in range(4):
        P=[]
        for u in np.linspace(-1.15,1.15,9):
            P.append([[c[0]+2.6+i*1.1+np.cos(u)*7.4+k*1.6,c[1]+7-i*5.4-k*7.2,c[2]+np.sin(u)*(12+i*.4)] for k in np.linspace(0,1,4)])
        v,f=grid(P); q=v+[-1.1,0,0]; h.solid((np.concatenate([v,q]),np.concatenate([f,f[:,::-1]+len(v)])),'Bip01_L_UpperArm' if i>1 else 'Bip01_L_Clavicle',gold if i==0 else red,True)
    e=h.eye; k=e[0]
    helm=h.shell(lambda V:np.where(V.head_>.3,np.maximum(V.ey-1.5,np.minimum(-V.ez-2.6,V.ey+4.5))*2.4,-4)/12,red,2.2,1.2,22,scale=12)
    h.paint(lambda V:np.where(V.ey>1,.13-np.maximum(V.ey-1.5,np.minimum(-V.ez-2.6,V.ey+4.5))*.2,-1),gold,on=helm)
    # The neck guard fans out in three rows.
    for i in range(3):
        P=[[[np.sin(a)*(k*3.3+i*3+q*4.2),e[1]-.5-i*3.4-q*3.6,e[2]-9-np.cos(a)*(10+i*2.6+q*3.6)] for q in np.linspace(0,1,3)] for a in np.linspace(-1.75,1.75,17)]
        v,f=grid(P); q=v+[0,-.9,0]; h.solid((np.concatenate([v,q]),np.concatenate([f[:,::-1],f+len(v)])),'Bip01_Head',gold if i==2 else red)
    h.solid(sweep(curve([(k*.35,e[1]+7.5,e[2]+1),(k*2.2,e[1]+13,e[2]+2.5),(k*4.4,e[1]+20,e[2]+1.5),(k*5,e[1]+30,e[2]-1)],14),np.interp(np.linspace(0,1,14),[0,.4,1],[1.8,2.3,.1]),8,.28),'Bip01_Head',gold,True)
    h.solid(ball((0,e[1]+7.6,e[2]+1.2),2.4,14,(1,1,.5)),'Bip01_Head',lit)
    # A fierce mask for the lower face.
    h.paint(lambda V:np.where(V.head_>.3,V.ez+4,-1),dark)
    mask=h.shell(lambda V:np.where(V.head_>.35,np.minimum(-.75-V.ey+.25*V.ex,np.minimum(V.ez+3.4,V.ey+6))*2.4,-4)/12,red,.9,1.,3,scale=12)
    h.paint(lambda V:np.where(V.front>0,1.35-np.hypot(V.ex*.75,(V.ey+3.1)*1.9),-1),dark,on=mask)
    for x,l in ((.95,3.4),(.35,1.9)): h.solid(sweep([(k*x,e[1]-k*3.55,e[2]+.6),(k*x*1.02,e[1]-k*3.55+l*.5,e[2]+1.3),(k*x*1.1,e[1]-k*3.55+l,e[2]+1.1)],[.62,.45,.03],7),'Bip01_Head',cord,True)
    return h,dict(glow='#ff5a3c',eyes=2)

@hero(6)
def luminelle():
    h=Hero(B,R,woman('african',.7),180,head=1.12); white=mat('#f3f0ff',.05,.4,look=WEAVE); gold=mat('#ffc53a',.9,.25); pink=mat('#e6408f',.1,.4,look=WEAVE,paint=True); skin=mat('#a3683f',0,.46,look=SKIN); lit=mat('#fff0a8',0,.4,2.2); hair=mat('#2a1710',0,.55)
    h.suit(white); h.face(skin,-.8,.5,.35,1.35)
    h.paint(lambda V:np.where((V.leg_<.6)|(V.leg<.35),np.where(V.arm_<.5,np.maximum((V.ax-V.sh*(.42+.5*abs(V.t-.4))),-(V.t-.12)*30-abs(V.x)*0),-1),-1)*.3,pink)
    h.paint(lambda V:np.where((V.arm>.25)&(V.arm<1.3),1,-1)*1.,skin); h.boots(pink,1.12,.6,gold); h.gloves(white,1.2,.3,gold); h.belt(gold,.05,2.2,1,lit)
    h.emblem(lambda x,y:poly(x,y,STAR(5,9,3.9)),gold,1.); h.emblem(lambda x,y:poly(x,y,STAR(5,5.4,2.3)),lit)
    h.pauldron(gold,8.6,1.5,squash=(1,.9,1.1))
    e=h.eye; k=e[0]; h.hair(hair,.75,1.2); h.curls(hair)
    h.plate(lambda V:np.where(V.head_>.4,np.minimum(1.0+1.6*np.exp(-(V.ex/.5)**2)-abs(V.ey-2.75-.0*V.ex),V.ez+5)*2,-9),gold,2.6,smooth=4,bevel=.6); h.solid(ball((0,e[1]+k*2.95,e[2]+3.1),1.3,12,(.8,1.2,.7)),'Bip01_Head',lit)
    h.skirt(white,6,18,7,-1,panels=6,trim=gold)
    y=h.b.at['Bip01_Neck'][1]; h.cloth=[dict(kind='cape',paint=True,colour='#e6408f',inner='#ffc53a',at=[0,float(y-5),-9.],bone='Bip01_Spine2',long=112,wide=34),dict(kind='tail',colour='#2a1710',at=[0,float(e[1]+8),float(e[2]-15)],bone='Bip01_Head',long=46,wide=5)]
    return h,dict(glow='#ffe07a')

@hero(7)
def titanox():
    h=Hero(B,R,man('caucasian',1,.4,1),204,head=.98,ears=False); joint=mat('#22242e',.7,.5,look=WORN); blue=mat('#2464d8',.6,.28,look=WORN,paint=True); steel=mat('#b9c1cf',.95,.26,look=WORN); lit=mat('#6ff0ff',0,.3,2.6); dark=mat('#0a0e18',.2,.12)
    h.suit(joint)
    h.plate(lambda V:np.where((V.arm_<.55)&(V.leg_<.5)&(V.head_<.4),np.minimum(V.y-(V.at['Bip01_L_Thigh'][1]+27+.25*V.ax),np.minimum(V.at['Bip01_Neck'][1]+1-V.y+.0*V.ax,V.sh*1.0-V.ax)),-9),blue,3.2,steel,1.4,24,2)
    h.plate(lambda V:np.where((V.arm_<.5)&(V.leg_<.5),np.minimum(8-abs(V.y-(V.at['Bip01_L_Thigh'][1]+18)),V.sh*.6-V.ax),-9),steel,2.,None,smooth=18)
    h.emblem(lambda x,y:6.4-np.hypot(x,y+1),steel,2.2); h.solid(ball((0,h.b.at['Bip01_L_Thigh'][1]+.8*(h.b.at['Bip01_Neck'][1]-h.b.at['Bip01_L_Thigh'][1])-1,View(h,h.skin).z[(abs(View(h,h.skin).x)<3)&(abs(View(h,h.skin).cy+1)<3)].max()+4.4),4.4,18,(1,1,.45)),'Bip01_Spine2',lit)
    h.pauldron(blue,16,5,(2.5,2.5,0),trim=steel,smooth=30,bevel=4)
    h.bracers(blue,1.12,1.96,3.2,steel); g=h.shell(lambda V:np.where(V.arm>0,np.minimum(V.arm-.42,.95-V.arm),-.3),steel,1.8,1.5,14,scale=30); h.paint(lambda V:np.where(V.arm>0,.035-abs(V.arm-1.55),-1),lit,on=h.parts[-2])
    h.greaves(blue,1.0,1.9,3.2,steel); h.shell(lambda V:np.where(V.leg_>.5,np.minimum(V.leg-.22,.86-V.leg),-.3),blue,2.4,1.8,18,scale=44); h.boots(steel,1.72,1.6)
    h.belt(steel,.02,5,2.4,lit)
    h.paint(lambda V:np.where(V.head_>.3,1,-1)*1.,dark)
    helm=h.shell(lambda V:np.where(V.head_>.25,np.maximum(np.maximum(V.ey-1.35,V.ex-2.25),np.maximum(-1.75-V.ey+.0*V.ex,-V.ez-3))*2.4,-4)/12,blue,2.2,1.2,34,scale=12)
    h.paint(lambda V:np.where(V.ey<-1.2,np.minimum(-1.75-V.ey,2.4-V.ex)*2.,-1),steel,on=helm)
    vis=h.shell(lambda V:np.where(V.head_>.3,np.minimum(np.minimum(1.5-V.ey,2.4-V.ex),np.minimum(V.ey+1.9,V.ez+4))*2.4,-4)/12,dark,1.2,.8,40,scale=12)
    e=h.eye; k=e[0]
    h.solid(sweep([(0,e[1]+k*2.2,e[2]+2.5),(0,e[1]+k*4.4,e[2]-1),(0,e[1]+k*4.9,e[2]-10),(0,e[1]+k*2.2,e[2]-17)],[1,1.9,1.9,.6],8,2.1,(0,1,.4)),'Bip01_Head',steel)
    h.solid(ball((k*3.5,e[1]-1,e[2]-9),3.4,14,(.5,1,1)),'Bip01_Head',lit,True)
    return h,dict(glow='#6ff0ff',eyes=3,eyeLift=2.6)

@hero(8)
def astrella():
    h=Hero(B,R,woman('asian',.6),179,head=1.12); stars=mat('#1a1150',.35,.3,look=STARS); silver=mat('#dfe5f5',.95,.18); pink=mat('#ff4fc0',.3,.3,paint=True); skin=mat('#e0aa86',0,.46,look=SKIN); lit=mat('#ff9bf0',0,.4,2.3); hair=mat('#5a36d6',.1,.35)
    h.suit(stars); h.face(skin,-.8,.5,.35,1.35)
    h.boots(silver,1.25,.7,pink); h.gloves(silver,1.25,.35,pink); h.belt(pink,.05,1.8,1,lit); h.pauldron(silver,9.2,2,trim=pink)
    h.plate(lambda V:np.where((V.arm_<.4)&(V.head_<.4),np.minimum(V.y-(V.at['Bip01_Neck'][1]-9-np.clip(9-V.ax,-20,9)*.8),V.sh*.75-V.ax),-9),silver,1.2,pink,.9,12)
    h.emblem(lambda x,y:1.05-abs(np.hypot(x*.62,(y+4)*1.7+x*.3)-4.2),lit); h.emblem(lambda x,y:2.5-np.hypot(x,y+4),lit)
    e=h.eye; k=e[0]; h.hair(hair,.8,1.4); h.locks(hair,34,13,3.,.25,.8,curl=.8)
    h.solid(sweep([(np.sin(a)*k*3.75,e[1]+k*2.6+np.cos(a)*1.4,e[2]-9+np.cos(a)*11.2) for a in np.linspace(-2,2,25)],.75,8),'Bip01_Head',silver)
    h.solid(ball((k*3.75,e[1]+k*1.4,e[2]-9),2.6,14,(.55,1,1)),'Bip01_Head',pink,True)
    y=h.b.at['Bip01_Neck'][1]; h.cloth=[dict(kind='tail',colour='#7a4df0',tip='#ff7de0',at=[s*7.5,float(e[1]+7),float(e[2]-12)],bone='Bip01_Head',long=54,wide=4.6) for s in (-1,1)]
    return h,dict(glow='#ff9bf0')

@hero(9)
def torako():
    h=Hero(B,R,woman('caucasian',1,.6),182,head=1.12,ears=False); orange=mat('#ff7a12',.05,.45,look=WEAVE,paint=True); black=mat('#191320',.1,.4); cream=mat('#fff1d6',0,.5); gold=mat('#ffcb2e',.9,.25); skin=mat('#8a5434',0,.46,look=SKIN); lit=mat('#ffe14a',0,.4,2)
    h.suit(orange); h.refine(lambda V:np.where(V.head_>.3,1,-1)); h.face(skin,-1.9,.55,.0)
    h.paint(lambda V:np.where((V.arm>.12)&(V.arm<1.3),1,-1)*1.,skin); h.paint(lambda V:np.where((V.leg_>.5),V.leg-.22,-.3),black)
    def stripes(V):
        w=np.sin(V.y*.52+np.sin(V.ax*.16)*3.1+V.ax*.2)
        return np.where((V.arm_<.5)&(V.head_<.35),np.minimum(w-.62-.3*np.exp(-(V.ax/6)**2)*3,V.ax*.1-.45),-1)
    h.paint(stripes,black,where=[orange])
    h.paint(lambda V:np.where(V.head_>.35,np.maximum(np.minimum(.32-abs(V.ey-2.8-.35*V.ex),V.ex-.25),np.maximum(np.minimum(.32-abs(V.ey-4.1-.25*V.ex),V.ex-.12),np.minimum(.3-abs(V.ey+.9+.5*V.ex-1.4),V.ex-1.9))),-1),black,where=[orange])
    h.paint(lambda V:np.where((V.head_>.35)&(V.front>-.2),.9-np.hypot(V.ex*.85-.0,(V.ey+1.55)*1.25),-1),cream,where=[orange])
    h.boots(orange,1.2,.6,black); h.gloves(black,1.45,.5,gold); h.belt(gold,.05,4.6,1.4,lit)
    e=h.eye; k=e[0]
    for m,r,o in ((orange,3.3,0),(black,1.9,1.4)): h.solid(sweep([(k*2.1,e[1]+k*3.2,e[2]-7+o),(k*2.6,e[1]+k*4.6,e[2]-7+o),(k*3,e[1]+k*5.6,e[2]-7.4+o*.6)],[r,r*.85,.2],10,.5),'Bip01_Head',m,True)
    h.solid(sweep([(k*.25,e[1]-k*1.75,e[2]+2.4),(k*2.4,e[1]-k*1.6,e[2]+2.4),(k*4,e[1]-k*1.3,e[2]+.5)],[.16,.13,.03],5),'Bip01_Head',cream,True)
    h.cloth=[dict(kind='scarf',paint=True,colour='#ff7a12',at=[s*2.,float(h.b.at['Bip01_L_Thigh'][1]+3),-13.],bone='Bip01_Pelvis',long=52,wide=6.5) for s in (-1,1)]
    return h,dict(glow='#ffd23a')

@hero(10)
def skyvala():
    h=Hero(B,R,woman('caucasian',.85),184,head=1.1); blue=mat('#1f4fb8',.1,.45,look=WEAVE,paint=True); silver=mat('#cfd8e8',.95,.24,look=WORN); gold=mat('#f7bd3a',.95,.25); skin=mat('#e8b796',0,.46,look=SKIN); lit=mat('#9fd8ff',0,.3,2.2); feather=mat('#ffffff',.1,.5); hair=mat('#d9822b',0,.45)
    h.suit(blue); h.face(skin,-.8,.5,.35,1.2)
    h.plate(lambda V:np.where((V.arm_<.5)&(V.leg_<.5)&(V.head_<.3),np.minimum(V.y-(V.at['Bip01_L_Thigh'][1]+18+.35*V.ax),np.minimum(V.at['Bip01_Neck'][1]-5-V.y+.55*V.ax,V.sh*.86-V.ax)),-9),silver,1.5,gold,1.3,12)
    h.emblem(lambda x,y:np.maximum(poly(abs(x),y,[(0,5),(4,3),(13,7),(10.5,1),(5,-3),(1.4,-2),(0,-8)]),-9),gold,1.8)
    h.bracers(silver,1.2,1.92,1.2,gold); h.greaves(silver,1.,1.86,1.3,gold); h.boots(blue,1.3,.5); h.belt(gold,.04,2.8,1.4,lit); h.pauldron(silver,10.5,2.2,trim=gold)
    h.skirt(blue,6,23,8,-1,panels=8,trim=gold)
    e=h.eye; k=e[0]; h.hair(hair,.8,1.2); h.locks(hair,30,17,2.6,-.2,1.6,front=-1)
    helm=h.shell(lambda V:np.where(V.head_>.3,np.maximum(V.ey-1.75+1.2*np.exp(-(V.ex/.42)**2),np.minimum(V.ex-2.35,V.ey+2.6))*2.4,-4)/12,silver,2.2,1.,14,scale=12); h.paint(lambda V:np.where(V.ez>-4,.1-np.maximum(V.ey-1.75+1.2*np.exp(-(V.ex/.42)**2),np.minimum(V.ex-2.35,V.ey+2.6))*.2,-1),gold,on=helm)
    for i in range(6):
        a=.35+i*.24; l=24-i*2.6; p=np.array([k*3.35,e[1]+k*1.9-i*1.5,e[2]-7.5-i*.6]); d=np.array([.42,np.cos(a),-np.sin(a)]); h.solid(sweep([p,p+d*l*.5+[1,0,0],p+d*l],[1.7,2,.25],8,.3,(1,0,.1)),'Bip01_Head',feather if i else gold,True)
    y=h.b.at['Bip01_Neck'][1]; h.cloth=[dict(kind='cape',paint=True,colour='#1f4fb8',inner='#9fd8ff',at=[0,float(y-5),-10.],bone='Bip01_Spine2',long=105,wide=34),*[dict(kind='tail',colour='#d9822b',at=[s*8.,float(e[1]-k*3),float(e[2]-9)],bone='Bip01_Head',long=40,wide=3.2) for s in (-1,1)]]
    return h,dict(glow='#9fd8ff')

@hero(11)
def solarok():
    h=Hero(B,R,man('african',1,0,.9),190,head=1.08,cut=1.1); skin=mat('#6b3d24',0,.4,look=SKIN); gold=mat('#ffc02e',.95,.22); blue=mat('#1746b8',.4,.3,paint=True); white=mat('#fff6e0',0,.6,look=WEAVE); lit=mat('#ffe58a',0,.4,2.6); dark=mat('#1b1210',0,.5)
    h.suit(skin); h.face(skin,-.9,.3,.3); h.paint(lambda V:np.where(V.head_>.3,np.minimum(V.ey+.85-.25*np.clip(V.ex-1,0,3),1.),-1),gold)
    y=h.b.at['Bip01_Neck'][1]
    ring=lambda V:np.hypot(V.ax*.86,(V.y-y-1)*1.25)
    h.plate(lambda V:np.where((V.head_<.4),V.sh*1.02-ring(V),-9),gold,1.7,smooth=14)
    c=h.parts[-1]
    for i in range(1,5): h.paint(lambda V,i=i:.95-abs(ring(V)-V.sh*(1.02-.17*i)),blue if i%2 else lit if i==4 else white,on=c)
    h.bracers(gold,1.18,1.92,1.2,blue); h.band(gold,.6); h.greaves(gold,1.02,1.8,1.2,blue); h.boots(gold,1.72,.5)
    h.paint(lambda V:np.where((V.arm_<.4)&(V.head_<.2),np.minimum(.12-V.t,.32-V.leg),-1),white); h.skirt(white,7,33,8,-1,wave=.5,trim=gold); h.belt(gold,.05,3.4,1.6,lit)
    e=h.eye; k=e[0]
    cap=h.shell(lambda V:np.where(V.head_>.3,np.maximum(V.ey-2.3,np.minimum(V.ex-2.4,V.ey+3.6))*2.4,-4)/12,gold,1.9,1.2,24,scale=12)
    h.paint(lambda V:np.where(V.ey>-9,np.sin(V.ey*3.6+V.ex*.9)-.1,-1)*.3,blue,on=cap)
    # The cloth of the headdress falls to the shoulders in stripes.
    for i in range(9):
        P=[[ [ (k*3.1+7.5*np.sin(min(1,(i+q)/7)*1.5)*np.cos(u*.5)**.5)*1.,e[1]+k*1.2-(i+q)*3.6,e[2]-6+u*5.4-(i+q)*.35] for q in np.linspace(0,1.02,2)] for u in np.linspace(-1.5,1.2,9)]
        v,f=grid(P); q=v-[1.3,0,0]; h.solid((np.concatenate([v,q]),np.concatenate([f,f[:,::-1]+len(v)])),'Bip01_Head',blue if i%2 else gold,True)
    h.solid(sweep(curve([(0,e[1]+k*2.2,e[2]+3),(0,e[1]+k*3.6,e[2]+4.4),(0,e[1]+k*4.8,e[2]+3),(0,e[1]+k*5.5,e[2]+5)],10),np.linspace(1.5,.7,10),8),'Bip01_Head',gold)
    a=np.linspace(0,2*np.pi,49)[:-1]; c0=np.array([0,e[1]+k*1.6,e[2]-20])
    v,f=grid([[c0+[np.sin(t)*(24+1.*np.cos(u)),np.cos(t)*(24+1.*np.cos(u)),1.*np.sin(u)] for u in np.arange(8)/8*2*np.pi] for t in np.append(a,0)],True,False); h.solid((v,f),'Bip01_Head',lit)
    for i in range(16):
        t=i/16*2*np.pi; d=np.array([np.sin(t),np.cos(t),0]); l=9 if i%2==0 else 5; h.solid(sweep([c0+d*26,c0+d*(26+l*.4),c0+d*(26+l)],[1.5,1.3,.05],6,.4),'Bip01_Head',gold if i%2 else lit)
    return h,dict(glow='#ffd86a')

@hero(12)
def cybrix():
    h=Hero(B,R,man('caucasian',.45,0,.4),181,head=1.12,ears=False); suit=mat('#0d1420',.35,.35,look=CIRCUIT); jacket=mat('#1d2a3a',.1,.55,look=WEAVE); green=mat('#18e07a',.2,.4,paint=True); lit=mat('#3dff9e',0,.3,2.6); dark=mat('#05080d',.3,.08)
    h.suit(suit)
    jk=h.plate(lambda V:np.where((V.leg_<.7)&(V.head_<.35),np.where(V.arm>0,(1.25-V.arm)*30,np.minimum(V.y-(V.at['Bip01_L_Thigh'][1]+9),np.where(V.front>.2,V.ax-1.2-.05*np.clip(V.cy+14,0,60),9))),-9),jacket,1.6,green,1.2,16)
    e=h.eye; k=e[0]; y=h.b.at['Bip01_Neck'][1]
    hf=lambda V:np.maximum(np.maximum((V.ex-2.45-.08*V.ey),(V.ey-2.1)),(-2.7-V.ez))
    hood=h.shell(lambda V:np.where((V.head_>.08),hf(V)*2.5,-3)/12,jacket,3.4,1.6,20,scale=12); h.paint(lambda V:.1-hf(V)*2.5/12,green,on=hood)
    h.paint(lambda V:np.where(V.head_>.3,1,-1)*1.,dark)
    h.shell(lambda V:np.where(V.head_>.3,np.minimum(np.minimum(2.6-V.ey,2.55-V.ex),np.minimum(V.ey+3.9-.35*V.ex,V.ez+4))*2.4,-4)/12,dark,1.1,.9,45,scale=12)
    h.boots(jacket,1.5,1.,green,lit); h.gloves(jacket,1.6,.5,green); h.belt(jacket,.03,2.6,1.4,lit)
    h.shell(lambda V:np.where((V.arm>1.3)&(V.S>0),np.minimum(V.arm-1.36,1.82-V.arm),-.3),dark,2.2,1.,8,scale=30); h.paint(lambda V:np.where(V.arm>0,.05-abs(V.arm-1.6),-1),lit,on=h.parts[-1])
    h.plate(lambda V:np.where((V.leg_>.5)&(V.front>.1),4.5-np.hypot((V.leg-1)*44,V.ax-V.at['Bip01_L_Calf'][0]),-9),green,1.2,None)
    return h,dict(glow='#3dff9e',eyes=3,eyeLift=2.4)

@hero(13)
def zahira():
    h=Hero(B,R,woman('caucasian',.45),177,head=1.1,ears=False); teal=mat('#0fa39a',.05,.55,look=WEAVE,paint=True); sand=mat('#f0dcb4',0,.65,look=WEAVE); gold=mat('#ffc53a',.92,.25); deep=mat('#0b4a55',.05,.55,look=WEAVE); skin=mat('#b67a52',0,.46,look=SKIN); lit=mat('#7dfff0',0,.4,2.2)
    h.suit(deep); h.face(skin,-.8,.5,.35,1.2)
    e=h.eye; k=e[0]; y=h.b.at['Bip01_Neck'][1]
    hf=lambda V:np.maximum(np.maximum((V.ex-2.2+.12*np.clip(-V.ey-1.5,0,9)),(V.ey-2.0)),np.maximum(-2.7-V.ez,-4.75-V.ey+.0))
    hood=h.shell(lambda V:np.where((V.head_>.05)&(V.arm_<.3),np.minimum(hf(V)*2.5,V.y-(y-6)),-3)/12,teal,2.6,1.4,18,scale=12); h.paint(lambda V:np.where(V.ey>-5,.07-hf(V)*2.5/12,-1),gold,on=hood)
    h.plate(lambda V:np.where((V.head_<.6)&(V.arm_<.6),V.sh*1.0-np.hypot(V.ax*.9,(V.y-y+1)*1.3),-9),teal,3.,gold,1.2,22,2.5)
    h.plate(lambda V:np.where((V.arm_<.5)&(V.leg_<.7),V.sh*.84-V.ax,-9)*np.where(V.head_<.3,1,0)-9*(V.head_>=.3),teal,1.,None,smooth=14)
    h.emblem(lambda x,y_:poly(abs(x),y_+6,[(0,4.5),(1.6,2),(12,6.5),(8.5,1),(6,.4),(4,-2.6),(2,-2.6),(1.6,-7),(0,-6)]),gold,3.4)
    h.skirt(teal,9,56,11,-1,wave=.35,trim=gold); h.belt(gold,.07,2.8,2,lit)
    h.bracers(gold,1.3,1.92,1.,deep); h.boots(deep,1.3,.5,gold)
    h.solid(ball((0,e[1]+k*2.9,e[2]+3.2),1.5,12,(.8,1.2,.6)),'Bip01_Head',lit)
    h.cloth=[dict(kind='cape',paint=True,colour='#0fa39a',inner='#f0dcb4',at=[0,float(y-4),-11.],bone='Bip01_Spine2',long=112,wide=36)]
    return h,dict(glow='#7dfff0')

@hero(14)
def jadewing():
    h=Hero(B,R,man('asian',.9,0,.9),184,head=1.1); jade=mat('#0f9a5a',.45,.28,look=SCALES,paint=True); gold=mat('#ffc53a',.92,.25); black=mat('#141a1c',.1,.55,look=WEAVE); skin=mat('#d39a72',0,.46,look=SKIN); lit=mat('#8dffb0',0,.4,2.4); red=mat('#c01f2e',0,.55,look=WEAVE)
    h.suit(black); h.face(skin,-.9,.35,.3,1.5)
    h.paint(lambda V:np.where((V.arm>.1)&(V.arm<1.3),1,-1)*1.,skin)
    def sash(V): return np.where((V.arm_<.5)&(V.leg_<.6)&(V.head_<.3),V.sh*.84-V.ax,-9)
    h.plate(lambda V:np.minimum(sash(V),(V.x*.75+V.cy+17)),jade,1.4,gold,1.2,12)
    h.bracers(jade,1.15,1.92,1.4,gold); h.greaves(jade,1.,1.86,1.4,gold); h.boots(black,1.5,.5); h.belt(red,.05,3.6,2,gold); h.skirt(black,8,42,7,-1,panels=4,trim=gold)
    # A dragon's head guards one shoulder; plates the other.
    h.pauldron(jade,12,2.8,(2,2,0),trim=gold)
    c=h.b.at['Bip01_L_UpperArm']
    for s_ in (1,-1):
        for z,l in ((4,13),(-3,15)): 
            p=c+[4,11,z]; v=sweep(curve([p,p+[3,6,-2],p+[2.,l,-7]],9),np.linspace(1.7,.1,9),8); v=(np.array(v[0])*[s_,1,1],v[1] if s_>0 else v[1][:,::-1]); h.solid(v,'Bip01_L_Clavicle' if s_>0 else 'Bip01_R_Clavicle',gold)
    e=h.eye; k=e[0]; H_=mat('#1b1512',.05,.35); h.hair(H_,.9,1.2); h.locks(H_,30,15,2.6,.8,.0)
    h.solid(sweep(curve([(k*1.5,e[1]+k*2.2,e[2]),(k*2.4,e[1]+k*4.2,e[2]-4),(k*3,e[1]+k*5.6,e[2]-11),(k*4,e[1]+k*7.6,e[2]-14)],12),np.linspace(1.5,.1,12),8),'Bip01_Head',gold,True)
    h.solid(sweep(curve([(k*2.4,e[1]+k*4.2,e[2]-4),(k*3.4,e[1]+k*5.2,e[2]-3),(k*3.8,e[1]+k*6.4,e[2]-5)],8),np.linspace(1.1,.1,8),7),'Bip01_Head',gold,True)
    h.emblem(lambda x,y_:np.maximum(1.-abs(np.hypot(x,y_-1)-5.4),seg(x,y_,(-3,3),(3,-1),1.)),lit)
    h.cloth=[dict(kind='tail',colour='#15110f',tip='#0f9a5a',at=[0,float(e[1]+4),float(e[2]-16)],bone='Bip01_Head',long=60,wide=3.4)]+[dict(kind='scarf',paint=False,colour='#c01f2e',at=[s*5.,float(h.b.at['Bip01_L_Thigh'][1]+3),14.],bone='Bip01_Pelvis',long=44,wide=5) for s in (1,)]
    return h,dict(glow='#8dffb0')

if __name__=='__main__':
    for n in ([int(x) for x in sys.argv[3:]] or HEROES):
        h,info=HEROES[n](); h.eye=h.eye+[0,0,info.pop('eyeLift',0)]; h.save(f'{OUT}/h{n:02d}.bin',**info)
