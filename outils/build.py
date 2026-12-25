"""OpenStreetMap + relief SRTM -> les cinq JSON du jeu (et relief.json). Usage : python3 build.py <dossier data>"""
import json,math,heapq,collections,struct,sys,random
import numpy as np
from shapely.geometry import LineString,Polygon,Point
from shapely.ops import linemerge
OUT=sys.argv[1]; d=json.load(open('raw/dakar.json'))
LAT0,LON0=14.70,-17.47; KX=111320*math.cos(math.radians(LAT0)); KY=110610
X=lambda p:((p[0]-LON0)*KX,-(p[1]-LAT0)*KY)
W=d['ways']; byid={w['id']:w for w in W}
for w in W: w['x']=[X(p) for p in w['p']]
CO='Route de la Corniche Ouest'
# ---------- route : milieu des deux chaussées ----------
G=collections.defaultdict(list);P={}
for w in W:
    t=w['t'];h=t.get('highway')
    if h not in('trunk','primary','secondary','tertiary','trunk_link','primary_link'):continue
    k=1 if t.get('name')==CO else 1.3 if h=='trunk' else 4
    for r,p in zip(w['n'],w['x']):P[r]=p
    one=t.get('oneway')=='yes' or t.get('junction')=='roundabout'
    for a,b in zip(w['n'],w['n'][1:]):
        l=math.dist(P[a],P[b]);G[a].append((b,l*k,w['id']))
        if not one:G[b].append((a,l*k,w['id']))
cn=[r for w in W if w['t'].get('name')==CO for r in w['n']]
near=lambda lo,la:min(cn,key=lambda r:math.dist(P[r],X((lo,la))))
def path(a,b):
    D={a:0};pr={};q=[(0,a)]
    while q:
        c,u=heapq.heappop(q)
        if u==b:break
        if c>D[u]:continue
        for v,l,w in G[u]:
            if c+l<D.get(v,1e18):D[v]=c+l;pr[v]=(u,w);heapq.heappush(q,(c+l,v))
    o=[b];ws=[]
    while o[-1]!=a:u,w=pr[o[-1]];o.append(u);ws.append(w)
    return o[::-1],ws[::-1]
A,B=near(-17.4427,14.6675),near(-17.5062,14.7335)
n,ws=path(A,B);s,_=path(near(-17.5064,14.7334),near(-17.4427,14.6675))
used=set(ws)|set(_)
N1,S1=LineString([P[i] for i in n]),LineString([P[i] for i in s])
mid=[];src=[]
for q in np.arange(0,N1.length,5):
    p=N1.interpolate(q);o=S1.interpolate(S1.project(p));g=p.distance(o)
    mid.append(((p.x+o.x)/2,(p.y+o.y)/2) if g<45 else (p.x,p.y))
acc=0;tags=[]
for i,j,w in zip(n,n[1:],ws):
    l=math.dist(P[i],P[j]);tags.append((acc,acc+l,byid[w]['t']));acc+=l
def gauss(a,sig,step):
    a=np.asarray(a,float);k=int(4*sig/step);w=np.exp(-.5*(np.arange(-k,k+1)*step/sig)**2);w/=w.sum()
    L=2*a[0]-a[k:0:-1];R=2*a[-1]-a[-2:-k-2:-1];return np.convolve(np.concatenate([L,a,R]),w,'valid')
def res(xy,st):
    l=LineString(xy);return np.array([l.interpolate(q).coords[0] for q in np.arange(0,l.length,st)])
m=np.array(mid);m=np.c_[gauss(m[:,0],22,5),gauss(m[:,1],22,5)];m=res(m,10)
def radius(m):
    a=m[2:]-m[1:-1];b=m[1:-1]-m[:-2];t=np.abs(np.arctan2(a[:,0]*b[:,1]-a[:,1]*b[:,0],(a*b).sum(1)));return 10/np.maximum(t,1e-6)
# courbes plus serrées que 55 m : lissage local
for it in range(60):
    r=radius(m);bad=np.where(r<55)[0]+1
    if not len(bad):break
    sm=np.c_[gauss(m[:,0],18,10),gauss(m[:,1],18,10)];wgt=np.zeros(len(m))
    for b in bad:wgt=np.maximum(wgt,np.exp(-.5*((np.arange(len(m))-b)/5)**2))
    m=res(m+(sm-m)*wgt[:,None],10)
NR=len(m);LEN=(NR-1)*10;route=LineString(m);print('longueur',LEN,'rayon min',round(radius(m).min()))
T=np.gradient(m,axis=0);T/=np.linalg.norm(T,axis=1)[:,None]
def proj(x,z):
    q=route.project(Point(x,z));i=min(NR-1,int(round(q/10)));return q,(x-m[i][0])*-T[i][1]+(z-m[i][1])*T[i][0]
# ---------- côte ----------
cl=linemerge([LineString(w['x']) for w in W if w['t'].get('natural')=='coastline'])
cl=list(getattr(cl,'geoms',[cl]));isl=[Polygon(c.coords) for c in cl if c.is_ring];op=[c for c in cl if not c.is_ring]
op.sort(key=lambda c:-c.length);print('côte ouverte',[round(c.length) for c in op][:5],'îles',len(isl))
main=[c for c in op if c.length>3000]
main=main[0] if len(main)==1 else None
assert main is not None
co=list(main.simplify(1.5).coords)
print('extrémités',co[0],co[-1])
FAR=60000
co=co+[(FAR,co[-1][1]),(FAR,co[0][1])] if co[0][0]>-3000 else co
land=Polygon(co).buffer(0)
print('route sur terre',sum(land.contains(Point(p)) for p in m[::20]),'/',len(m[::20]))
flat=lambda c,nd=0:[round(v,nd) if nd else int(round(v)) for p in c for v in p]
isl=[i for i in isl if i.area>1500]
# ---------- relief : grille 30 m, bruit des toits adouci ----------
f=open('raw/N14W018.hgt','rb').read();K=3601;Z=np.frombuffer(f,'>i2').reshape(K,K).astype(float);Z[Z<-50]=0
x0,z0,x1,z1=-8200,-8200,9000,7800;ST=30;nx,nz=int((x1-x0)/ST)+1,int((z1-z0)/ST)+1
gx=(x0+np.arange(nx)*ST)/KX+LON0;gz=LAT0-(z0+np.arange(nz)*ST)/KY
from scipy.ndimage import map_coordinates,gaussian_filter,minimum_filter
jj,ii=np.meshgrid((gx+18)*3600,(15-gz)*3600);R=map_coordinates(Z,[ii,jj],order=1)
low=gaussian_filter(minimum_filter(R,3),2.2)
hill=gaussian_filter(R,1.0);k=np.clip((low-38)/25,0,1);R=low*(1-k)+hill*k;R=np.maximum(R,0)
def relief(x,z): return map_coordinates(R,[[(z-z0)/ST],[(x-x0)/ST]],order=1,mode='nearest')[0]
print('relief max',R.max(),'monument',relief(*X((-17.4952,14.7222))),'phare',relief(*X((-17.5018,14.7238))))
json.dump({'x0':x0,'z0':z0,'step':ST,'nx':nx,'nz':nz,'h':[int(round(v*10)) for v in R.ravel()]},open(OUT+'/relief.json','w'),separators=(',',':'))
# ---------- profil en long ----------
g=np.array([relief(*p) for p in m]);g=np.maximum(gauss(g,70,10),3.0);y=gauss(g,60,10);g=y.copy();kind=np.zeros(NR,int);scale=LEN/acc
tun=[]
for a,b,t in tags:
    a,b=a*scale,b*scale
    if t.get('tunnel')=='yes' and b-a>60:tun.append((a,b))
# Ponts : les morceaux qui se suivent n'en font qu'un (un pont dessiné en petits segments passait inaperçu).
ponts=[]
for a,b,t in tags:
    a,b=a*scale,b*scale
    if t.get('bridge')!='yes':continue
    if ponts and a-ponts[-1][1]<30:ponts[-1][1]=b
    else:ponts.append([a,b])
ponts=[p for p in ponts if p[1]-p[0]>25]
KINDS=lambda h:h in('trunk','primary','secondary','tertiary','residential','unclassified','living_street','trunk_link','primary_link','secondary_link','tertiary_link','service')
sm=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1))
crossings=[]
for a,b in tun:
    q0=np.arange(NR)*10;up=2.2*sm((q0-(a-420))/260)*(1-sm((q0-b-160)/260));y=y+up;g=g+up
    q=np.arange(NR)*10;dip=6.0*sm((q-(a-130))/130)*(1-sm((q-b)/130));y=y-dip;kind[(q>=a-30)&(q<=b+30)]=2;print('tunnel',round(a),round(b))
    for c in np.linspace(a+8,b-8,4):crossings.append({'s':int(c),'ang':88,'over':False,'foot':False,'lanes':2,'name':'','ar':'','layer':0})
qs=np.arange(NR)*10
bosse=lambda a0,a1,b1,b0:sm((qs-a0)/(a1-a0))*(1-sm((qs-b1)/(b0-b1)))
for a,b in ponts:
    if b-a>150:                                 # viaduc : la route est à flanc de falaise, le SRTM lissé la mettait 6 m trop bas ; le sol se creuse dessous
        up=6.0*bosse(a-340,a-60,b+45,b+240);y=y+up;g=g+up-8.0*bosse(a,a+35,b-30,b)
    else:y=y+6.4*bosse(a-220,a-15,b+15,b+220);a-=8;b+=8      # pont court : la route monte pour laisser passer la rue en dessous
    kind[(qs>=a)&(qs<=b)]=1;print('pont',round(a),round(b),'hauteur libre max',round((y-g)[(qs>=a)&(qs<=b)].max(),1))
print('pente max',round(np.abs(np.diff(y)).max()*10,1),'%  y',y.min().round(1),y.max().round(1))
def at(lo,la):q,dd=proj(*X((lo,la)));return int(q),round(dd)
def D(nm,lo,la):return{'s':at(lo,la)[0],'name':nm,'ar':''}
dist=[{'s':0,'name':'Plateau','ar':''},D('Médina',-17.4504,14.6732),D('Soumbédioune',-17.4578,14.6774),D('Fann',-17.4675,14.6815),D('Place du Souvenir',-17.4745,14.6915),D('Mermoz',-17.4775,14.7030),D('Ouakam',-17.4870,14.7125),D('Les Mamelles',-17.4985,14.7225)]
dist.sort(key=lambda q:q['s'])
S=lambda id,nm,lo,la,h=0:dict(id=id,name=nm,x=round(X((lo,la))[0]),z=round(X((lo,la))[1]),s=at(lo,la)[0],d=at(lo,la)[1],h=h)
sights=[S('porte','Porte du Millénaire',-17.450409,14.6732156),S('soumbedioune','Village de Soumbédioune',-17.4578467,14.6773754),S('souvenir','Place du Souvenir africain',-17.4744552,14.6922471),S('seaplaza','Sea Plaza',-17.47470,14.69400),
 S('divinite','Mosquée de la Divinité',-17.4903329,14.7158575),S('renaissance','Monument de la Renaissance',-17.4952249,14.7222213),S('phare','Phare des Mamelles',-17.5018488,14.7237837),S('massalikoul','Massalikoul Djinane',-17.4492549,14.7014992),S('grandemosquee','Grande Mosquée de Dakar',-17.4422,14.67778)]
for q in sights+dist:print('  ',q)
# ---------- ronds-points et passages piétons (OpenStreetMap) ----------
# r = demi-largeur de l'îlot dans le jeu. Un anneau à deux voies vrai serait plus rond ; ici la route reste une ligne, donc l'îlot est réduit.
RP=[]
for w in W:
    if w['t'].get('junction') not in('roundabout','circular') or w['t'].get('highway') not in('trunk','primary'):continue
    l=LineString(w['x']);c=l.centroid;q=route.project(c)
    if l.distance(route)<25:RP.append(dict(s=q,l=l.length,n=set(w['n']),name=w['t'].get('name','')))
RP.sort(key=lambda q:q['s']);R2=[]
for q in RP:                                    # un anneau dessiné en plusieurs arcs
    if R2 and q['s']-R2[-1]['s']<40:o=R2[-1];o['s']=(o['s']*o['l']+q['s']*q['l'])/(o['l']+q['l']);o['l']+=q['l'];o['n']|=q['n'];o['name']=o['name'] or q['name']
    else:R2.append(q)
rounds=[]
for q in R2:
    if not 400<q['s']<LEN-400:print('rond-point écarté (bout de route)',round(q['s']));continue
    ro=q['l']/2/math.pi;arms=[]
    for w in W:
        if w['n'][0]==w['n'][-1] or w['t'].get('name')==CO or w['t'].get('junction') or not KINDS(w['t'].get('highway')) or w['id'] in used:continue
        for e,k in((w['n'],w['x']),(w['n'][::-1],w['x'][::-1])):
            if e[0] in q['n']:
                pt=LineString(k).interpolate(28);a,dd=proj(pt.x,pt.y)
                if abs(dd)>14 and abs(a-q['s'])<40:arms.append(1 if dd>0 else -1)
    rounds.append(dict(s=int(round(q['s'])),r=round(min(9.4,max(7.2,4+.4*ro)),1),osm=round(ro,1),name=q['name'],arms=sorted(set(arms))))
zeb=[]
for q in d['nodes']:
    if q['t'].get('highway')=='crossing':
        p=X(q['p'])
        if route.distance(Point(p))<14:zeb.append(int(round(route.project(Point(p))/10)*10))
zebras=[]
for q in sorted(set(zeb)):
    if 200<q<LEN-200 and not(zebras and q-zebras[-1]<90) and abs(y[q//10]-g[q//10])<.45 and not kind[q//10] and all(abs(q-o['s'])>60 for o in rounds):zebras.append(q)
print('ronds-points',*rounds,sep='\n   ');print('passages piétons',zebras)
# L'avenue Cheikh Anta Diop passe sous le pont de la Renaissance (OpenStreetMap : s 9820, de -20 à +30 m).
unders=[dict(s=9820,w=15,d0=-20,d1=31)]
json.dump(dict(length=LEN,unders=unders,lat0=LAT0,lon0=LON0,x=[round(v,2) for v in m[:,0]],z=[round(v,2) for v in m[:,1]],y=[round(v,2) for v in y],g=[round(v,2) for v in g],lanes=[2]*NR,kind=[int(v) for v in kind],crossings=crossings,rounds=rounds,zebras=zebras,exits=[],gates=[],stations=[],waters=[],landmarks=[],sights=sights,districts=dist),open(OUT+'/route.json','w'),ensure_ascii=False,separators=(',',':'))
# ---------- bâtiments ----------
items=[(w['id'],w['t'],w['x']) for w in W if 'building' in w['t'] and w['t']['building']!='no' and w['n'][0]==w['n'][-1]]
for r in d['rels']:
    if 'building' in r['t']:
        for ty,ref,ro in r['m']:
            if ty=='w' and ro!='inner' and ref in byid and byid[ref]['n'][0]==byid[ref]['n'][-1] and 'building' not in byid[ref]['t']:items.append((ref,r['t'],byid[ref]['x']))
org=[[round(v,1) for v in m[min(NR-1,i*20+10)]] for i in range(LEN//200+1)];b=[];cnt=collections.Counter()
for id,t,x in items:
    pg=Polygon(x)
    if not pg.is_valid:pg=pg.buffer(0)
    if pg.geom_type!='Polygon' or pg.area<14:continue
    c=pg.centroid;q,dd=proj(c.x,c.y)
    if route.distance(c)>1500:continue
    pg=pg.simplify(.35);ring=list(pg.exterior.coords)[:-1]
    if len(ring)<3:continue
    rnd=random.Random(id);ar=pg.area;ty=t['building'];plateau=q<2300 and dd>0
    try:h=float(str(t.get('height','')).replace('m','').strip())
    except:h=0
    try:lv=float(t.get('building:levels',0))
    except:lv=0
    if not h:
        if not lv:
            if ar<45:lv=1
            elif plateau and q<1200 and ar>220:lv=rnd.choice([3,4,5,5,6,7,8,10])
            elif ar>2500:lv=rnd.choice([1,2,3])
            elif ar>420:lv=rnd.choice([3,4,4,5,6,7])
            elif ar>140:lv=rnd.choice([1,2,2,3,3,4,5])
            else:lv=rnd.choice([1,1,2,2,3])
        h=lv*3.2+.8
    mosque=ty=='mosque' or t.get('religion')=='muslim' and t.get('amenity')=='place_of_worship'
    k='mosque' if mosque else 'hotel' if t.get('tourism')=='hotel' or ty=='hotel' else 'office' if ty in('office','commercial','government') or h>38 else 'shed' if ty in('industrial','warehouse','hangar','roof','garage') or(ar>2500 and h<8) else 'villa' if h<13.5 and ar<420 else 'mid'
    ci=min(len(org)-1,int(q//200));cnt[k]+=1
    b.append([ci,k,round(h,1),1,t.get('name',''),id,[int(round((v-o)*10)) for p in ring for v,o in zip(p,org[ci])]])
b.sort(key=lambda q:q[0]);json.dump({'chunk':200,'origins':org,'b':b},open(OUT+'/city.json','w'),ensure_ascii=False,separators=(',',':'));print('bâtiments',len(b),cnt)
# ---------- rues, verdure, eau, arbres ----------
corr=route.buffer(340);road=route.buffer(15);roads=[]
KIND={'trunk':'trunk','primary':'primary','secondary':'secondary','tertiary':'tertiary','residential':'residential','unclassified':'residential','living_street':'residential','trunk_link':'trunk_link','primary_link':'primary_link','secondary_link':'secondary_link','tertiary_link':'secondary_link','service':None}
for w in W:
    t=w['t'];k=KIND.get(t.get('highway'))
    if not k or w['id'] in used or t.get('name')==CO:continue
    l=LineString(w['x'])
    if not l.intersects(corr) and k not in('trunk','primary','secondary','tertiary') or l.distance(route)>1500:continue
    if l.length<12 or l.difference(road).length<10:continue
    parts=l.difference(route.buffer(13)) if l.within(route.buffer(60)) else l
    for q in getattr(parts,'geoms',[parts]):
        if q.length<12:continue
        c=q.simplify(.4).coords;lay=int(t.get('layer',0) or 0) if t.get('bridge') else -1 if t.get('tunnel')=='yes' else 0
        try:la=int(t.get('lanes',0) or 0)
        except:la=0
        roads.append(dict(k=k,l=la or(2 if k in('trunk','primary','secondary') else 1),b=lay,o=int(t.get('oneway')=='yes' or t.get('junction')=='roundabout'),s=int(route.project(q.centroid)),n=t.get('name',''),p=flat(c,1)))
greens=[];waters=[];beach=[]
for w in W:
    t=w['t']
    if w['n'][0]!=w['n'][-1]:continue
    k='park' if t.get('leisure') in('park','garden','pitch','golf_course') else 'grass' if t.get('landuse') in('grass','forest','recreation_ground') or t.get('natural') in('wood','scrub','grassland') else None
    wat=t.get('natural')=='water' or t.get('leisure')=='swimming_pool'
    if not k and not wat:continue
    pg=Polygon(w['x'])
    if not pg.is_valid or pg.distance(route)>900 or pg.area<60:continue
    q,dd=proj(pg.centroid.x,pg.centroid.y);c=flat(list(pg.simplify(1).exterior.coords)[:-1])
    if wat:waters.append(dict(name=t.get('name',''),area=int(pg.area),near=int(pg.distance(route)),p=c))
    else:greens.append(dict(k=k,s=int(q),d=int(dd),name=t.get('name',''),p=c))
trees=[]
for q in d['nodes']:
    if q['t'].get('natural')=='tree':
        a,b2=proj(*X(q['p']))
        if abs(b2)<295:trees.append([int(a),round(b2,1)])
json.dump(dict(waters=waters,greens=greens,trees=trees,roads=roads),open(OUT+'/env.json','w'),ensure_ascii=False,separators=(',',':'));print('rues',len(roads),'vert',len(greens),'eau',len(waters),'arbres',len(trees))
json.dump(dict(coast=[flat(co)],islands=[flat(list(i.simplify(1).exterior.coords)[:-1]) for i in isl]),open(OUT+'/map.json','w'),separators=(',',':'))
json.dump({'tracks':[]},open(OUT+'/metro.json','w'))
