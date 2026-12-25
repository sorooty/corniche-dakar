# Extrait la presqu'île de Dakar du fichier OpenStreetMap du Sénégal vers raw/dakar.json (lon/lat).
import osmium, json, sys
from osmium.filter import KeyFilter
W,S,E,N=-17.56,14.62,-17.40,14.78
KEYS=('highway','building','natural','leisure','landuse','amenity','tourism','historic','man_made','place','railway','waterway','barrier','shop','office')
inb=lambda lo,la: W<lo<E and S<la<N
nodes=[];ways=[];rels=[]
class H(osmium.SimpleHandler):
    def node(s,n):
        if len(n.tags) and n.location.valid() and inb(n.location.lon,n.location.lat):
            t=dict(n.tags)
            if any(k in t for k in KEYS): nodes.append({'id':n.id,'t':t,'p':[round(n.location.lon,7),round(n.location.lat,7)]})
    def way(s,w):
        t=dict(w.tags)
        try: g=[(n.ref,n.lon,n.lat) for n in w.nodes if n.location.valid()]
        except Exception: return
        if len(g)<2 or not any(inb(a,b) for _,a,b in g): return
        ways.append({'id':w.id,'t':t,'n':[r for r,_,_ in g],'p':[[round(a,7),round(b,7)] for _,a,b in g]})
    def relation(s,r):
        t=dict(r.tags)
        if t.get('type') in('multipolygon','building'): rels.append({'id':r.id,'t':t,'m':[(m.type,m.ref,m.role) for m in r.members]})
H().apply_file(sys.argv[1],locations=True)
ids={w['id'] for w in ways}; rels=[r for r in rels if any(m[0]=='w' and m[1] in ids for m in r['m'])]
json.dump({'nodes':nodes,'ways':ways,'rels':rels},open('raw/dakar.json','w'))
print(len(nodes),len(ways),len(rels))
