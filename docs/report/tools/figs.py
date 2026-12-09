import math, subprocess, os, sys
OUT=sys.argv[1]; TMP=sys.argv[2]
F='font-family="Times New Roman, Times, serif"'
def esc(s): return s.replace('&','&amp;').replace('<','&lt;')
def render(name, svg, w, h, scale=2):
    svg=svg.replace(f'width="{w}" height="{h}">', f'width="{w}" height="{w}" viewBox="0 0 {w} {w}">',1)
    p=os.path.join(TMP,name+'.svg'); open(p,'w').write(svg)
    size=w*scale
    subprocess.run(['qlmanage','-t','-s',str(size),'-o',TMP,p],capture_output=True)
    png=p+'.png'; out=os.path.join(OUT,name+'.png')
    subprocess.run(['sips','-c',str(h*scale),str(w*scale),'--cropOffset','1','1',png,'--out',out],capture_output=True)
    print(out, os.path.exists(out))

# ---- pies
names=["Mohammad Sayeem Sadat Hossain","Rakibul Hasan Remon","Md Salman Hossan Prottoy","Hassan Haider Syed","Syed Sabih Ahmed Zaidi","Awais Amir","Syed Ali Asmer"]
pts={"organizational":("Organisational",[12,12,8,8,9,12,9]),"business":("Business Idea",[18,10,8,8,9,8,9]),
     "technology":("Technology",[5,4,15,14,12,10,10]),"documentation":("Documentation",[12,16,8,9,8,8,9])}
cols=["#2a5d8f","#4f9a94","#d08c3a","#8a5a9e","#c4574f","#6b8e3a","#7a7a7a"]
for key,(title,v) in pts.items():
    assert sum(v)==70
    W,H=760,400; cx,cy,r=200,210,165
    s=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="#fff"/>',
       f'<text x="{W/2}" y="30" {F} font-size="22" font-weight="bold" text-anchor="middle">{title}</text>']
    a0=-math.pi/2
    for i,x in enumerate(v):
        a1=a0+2*math.pi*x/70
        large=1 if a1-a0>math.pi else 0
        x0,y0=cx+r*math.cos(a0),cy+r*math.sin(a0); x1,y1=cx+r*math.cos(a1),cy+r*math.sin(a1)
        s.append(f'<path d="M{cx},{cy} L{x0:.2f},{y0:.2f} A{r},{r} 0 {large} 1 {x1:.2f},{y1:.2f} Z" fill="{cols[i]}" stroke="#fff" stroke-width="2"/>')
        am=(a0+a1)/2; lx,ly=cx+r*0.68*math.cos(am),cy+r*0.68*math.sin(am)
        if x/70>=0.07: s.append(f'<text x="{lx:.1f}" y="{ly+6:.1f}" {F} font-size="17" fill="#fff" text-anchor="middle" font-weight="bold">{100*x/70:.1f}%</text>')
        a0=a1
    for i,n in enumerate(names):
        y=95+i*38
        s.append(f'<rect x="410" y="{y-15}" width="20" height="20" fill="{cols[i]}"/>')
        s.append(f'<text x="440" y="{y}" {F} font-size="18">{esc(n)} ({100*v[i]/70:.1f}%)</text>')
    s.append('</svg>'); render('pie-'+key,''.join(s),W,H)

# ---- architecture
def box(x,y,w,h,title,sub,fill="#eef3f8",stroke="#2a5d8f",dash=False):
    d=' stroke-dasharray="6,4"' if dash else ''
    o=[f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="2"{d}/>',
       f'<text x="{x+w/2}" y="{y+26}" {F} font-size="19" font-weight="bold" text-anchor="middle">{esc(title)}</text>']
    for k,line in enumerate(sub):
        o.append(f'<text x="{x+w/2}" y="{y+50+k*21}" {F} font-size="15.5" text-anchor="middle">{esc(line)}</text>')
    return ''.join(o)
def arrow(x1,y1,x2,y2,label="",lx=None,ly=None,dash=False):
    d=' stroke-dasharray="6,4"' if dash else ''
    o=f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#333" stroke-width="2" marker-end="url(#a)"{d}/>'
    if label:
        lx=lx if lx is not None else (x1+x2)/2+6; ly=ly if ly is not None else (y1+y2)/2-6
        o+=f'<text x="{lx}" y="{ly}" {F} font-size="14" fill="#333">{esc(label)}</text>'
    return o
W,H=1000,700
s=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}"><defs><marker id="a" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 Z" fill="#333"/></marker></defs><rect width="{W}" height="{H}" fill="#fff"/>']
s.append(box(40,30,280,120,"Mobile app (Android, iOS)",["Expo + React Native, MapLibre","SQLite outbox for offline use","Pickers"]))
s.append(box(380,30,260,120,"Admin console",["React 19 + Vite, Leaflet","Hosted on Vercel","Administrators"]))
s.append(box(700,30,260,120,"Firebase Cloud Messaging",["Push alerts to Android","(iOS: in-app inbox)"],fill="#fbf3e8",stroke="#d08c3a"))
s.append(box(200,250,320,130,"API: picky-server",["NestJS 11, Vercel","Auth, zones, visits, reports, media,","analytics, admin, job queue"]))
s.append(box(620,230,340,120,"ML service",["FastAPI + onnxruntime, Render","YOLO11n detector, zone scores,","report and trust rules"],fill="#eef6f1",stroke="#4f9a94"))
s.append(box(620,400,340,120,"Reasoning and push service",["FastAPI + rdflib, Render","Ontology, SPARQL rules,","daily job at 06:00"],fill="#eef6f1",stroke="#4f9a94"))
s.append(box(200,450,320,110,"Database (Supabase)",["PostgreSQL 17 + PostGIS + h3","17 migrations"],fill="#f3eef7",stroke="#8a5a9e"))
s.append(box(40,600,560,80,"Data in",["Luke MS-NFI 2023 (zone grid), OpenStreetMap (basemap), WildBe (training)","FMI weather and Sentinel-2 NDVI: pipelines built, not in the live score"],fill="#f5f5f5",stroke="#7a7a7a",dash=True))
s.append(arrow(200,150,300,248))
s.append(f'<text x="238" y="205" {F} font-size="14" fill="#333" text-anchor="end">HTTPS + JWT</text>')
s.append(arrow(480,150,420,248))
s.append(f'<text x="460" y="205" {F} font-size="14" fill="#333">HTTPS (admin role)</text>')
s.append(arrow(520,300,618,290,"X-API-Key",530,282))
s.append(arrow(360,380,360,448,"SQL",368,420))
s.append(arrow(620,470,522,500,"alerts",560,470))
s.append(arrow(790,400,790,352,"zone scores",800,382))
s.append('<path d="M960,460 L982,460 L982,90 L962,90" fill="none" stroke="#333" stroke-width="2" marker-end="url(#a)"/>')
s.append(f'<text x="940" y="200" {F} font-size="14">push</text>')
s.append(arrow(700,150,330,248,"",dash=True) if False else '')
s.append(arrow(320,600,340,562,"",dash=True))
s.append(arrow(700,600,740,522,"",dash=True) if False else '')
s.append('</svg>'); render('architecture',''.join(s),W,H)

# ---- ontology
W,H=1000,700
s=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}"><defs><marker id="a" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 Z" fill="#333"/></marker></defs><rect width="{W}" height="{H}" fill="#fff"/>']
def cls(x,y,w,name,props,head="#2a5d8f",grey=False):
    h=36+len(props)*22+10
    fill="#f2f2f2" if grey else "#fff"; hc="#9a9a9a" if grey else head
    o=[f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}" stroke="{hc}" stroke-width="2"/>',
       f'<rect x="{x}" y="{y}" width="{w}" height="32" fill="{hc}"/>',
       f'<text x="{x+w/2}" y="{y+22}" {F} font-size="17" font-weight="bold" fill="#fff" text-anchor="middle">{esc(name)}</text>']
    for k,p in enumerate(props):
        o.append(f'<text x="{x+10}" y="{y+54+k*22}" {F} font-size="15">{esc(p)}</text>')
    return ''.join(o),h
for args in [(40,40,210,"bpa:Zone",["zoneNumber : string","placeName : string"]),
             (360,40,280,"bpa:SpeciesAssessment",["yieldScore : integer","confidence : string","zoneSuitability : decimal"]),
             (740,40,220,"bpa:RipenessStage",["Unripe, Ripening,","Ripe, Past"],"#4f9a94"),
             (360,300,280,"bpa:Species",["speciesCode : string","latinName : string","nameFi, nameEn : string","minHabitatSuitability : decimal","verified : boolean"]),
             (40,300,230,"bpa:HabitatSuitability",["suitability : decimal 0-1"]),
             (720,300,240,"bpa:HabitatClass",["mire, forest_spruce,","forest_pine, forest_mixed,","forest_broadleaf,","forest_unknown"],"#4f9a94")]:
    o,_=cls(*args); s.append(o)
o,_=cls(40,530,520,"Declared for the next version",["bpa:Visit, bpa:Report, bpa:FertilityMultiplier (site class 1-6)"],grey=True); s.append(o)
s.append(arrow(250,70,358,70))
s.append(f'<text x="304" y="62" {F} font-size="13" fill="#333" text-anchor="middle">hasAssessment</text>')
s.append(arrow(640,70,738,70))
s.append(f'<text x="689" y="62" {F} font-size="13" fill="#333" text-anchor="middle">ripenessStage</text>')
s.append(arrow(500,150,500,298,"species",508,230))
s.append(arrow(270,340,358,340,"species",280,330))
s.append(f'<path d="M155,368 L155,485 L840,485 L840,436" fill="none" stroke="#333" stroke-width="2" marker-end="url(#a)"/>')
s.append(f'<text x="660" y="503" {F} font-size="14">habitatClass</text>')
s.append(f'<text x="600" y="580" {F} font-size="14">Prefix bpa: = https://picky.example/onto#</text>')
s.append(f'<text x="600" y="602" {F} font-size="14">OWL 2 in Turtle: 9 classes,</text>')
s.append(f'<text x="600" y="624" {F} font-size="14">4 object properties (arrows), 15 data properties</text>')
s.append(f'<text x="600" y="646" {F} font-size="14">Green header: fixed individuals</text>')
s.append('</svg>'); render('ontology',''.join(s),W,H)
