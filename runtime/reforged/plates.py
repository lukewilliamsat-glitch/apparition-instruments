"""Decorative catalogue plates only. No electrical definitions, prices or order data."""
from pathlib import Path
import math

def gradient(i,colours,mode=''):
    stops=colours.split()
    tag='radialGradient' if mode=='r' else 'linearGradient'
    attr={'y':'x2="0" y2="1"','d':'x2="1" y2=".72"','r':'cx=".42" cy=".31" r=".74"'}.get(mode,'')
    return f'<{tag} id="{i}" {attr}>'+''.join(f'<stop offset="{j/(len(stops)-1):.3f}" stop-color="#{c}"/>' for j,c in enumerate(stops))+f'</{tag}>'

def circle(x,y,r,fill,s='none',w=1):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{s}" stroke-width="{w}"/>'

def path(d,s,w,more=''):
    return f'<path d="{d}" stroke="{s}" stroke-width="{w}" fill="none" {more}/>'

def rect(x,y,w,h,r,fill,stroke='none'):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}"/>'

def use(name,x=0,y=0,rot=0,scale=1):
    return f'<use href="#{name}" transform="translate({x} {y}) rotate({rot}) scale({scale})"/>'

def note(x,y,t,anchor='middle',size=13,c='#e8c584'):
    return f'<text x="{x}" y="{y}" fill="{c}" font-family="monospace" font-size="{size}" font-weight="bold" letter-spacing="1.7" text-anchor="{anchor}">{t}</text>'

def group(x,y,body,r=0,k=1):
    return f'<g transform="translate({x} {y}) rotate({r}) scale({k})">{body}</g>'

def part(name,body):
    return f'<g id="{name}">{body}</g>'

def lead(d,w=6):
    return path(d,'#110f0d',w+2)+path(d,'#716960',w)+path(d,'#eee0be',w*.55)+path(d,'#fffcec',w*.2,'transform="translate(0 -1)"')

def defs():
    S=gradient('nickel','292725 86867e f5edd9 fcf7e6 8a887e 423e35 bbb6a4 64615b','d')
    S+=gradient('lid','b0ada0 f6f2e3 cfcbbd 918c7e 76776f 99958a e8e0c9 b6b3a1 777971','d')
    S+=gradient('bright','4d4840 ffffe6 bbb7af 7c7a73 e6d8bb 514938')
    S+=gradient('solder','ffffff fffdf7 878b88 45443c e2dccb 716d68','r')
    S+=gradient('copper','3c1e18 984b24 b27444 834125 492318','d')
    S+=gradient('resin','6e1c04 ea6724 ff9956 f77a22 ea6015 e7570d c23c07 892706 461507','y')
    S+=gradient('ebony','56534a 2b2925 171716 0f0f0f 252420 0b0b0a','d')
    S+=gradient('brass','67492b ebc58a 805228 4b2e14 d19f5d fbe1a7','d')
    S+=gradient('ceramic','453931 bfa584 fce5bf c6a681 8e7451 382717','y')
    S+='''<pattern id="brush" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
    <path d="M0 1H5M0 3.5H5" stroke="#201807" opacity=".28" stroke-width=".6"/>
    <path d="M0 2H5" stroke="white" opacity=".45" stroke-width=".85"/></pattern>
    <filter id="lift" x="-35%" y="-35%" width="170%" height="190%" color-interpolation-filters="sRGB">
    <feDropShadow dx="3" dy="9" stdDeviation="6" flood-color="#000" flood-opacity=".68"/></filter>'''
    S+=part('bolt',circle(0,0,7,'#131411')+circle(0,0,6,'url(#solder)')+path('M-5 0H5','#33302b',2))
    S+=part('tab',rect(-9,56,18,35,2,'url(#bright)','#4b3e31')+rect(-8,83,16,23,4,'url(#nickel)','#34271a')+rect(-4,90,8,11,2,'#1b1915','#f2daba')+circle(0,70,6.7,'url(#solder)')+circle(0,70,2.7,'#413c2e'))
    p=circle(0,3,75,'#181410')+circle(0,0,74,'url(#nickel)','#f3e1b7')
    p+=rect(-58,39,116,44,5,'url(#copper)','#341e11')+path('M-56 80H56','#df9356',2)
    p+=''.join(use('tab',x) for x in [-35,0,35])
    p+=circle(0,-2,70,'url(#nickel)','#23241f',2)+circle(0,-2,65,'url(#lid)','#fff4ce')
    p+=circle(0,-2,64,'url(#brush)')+circle(0,-2,60,'none','#433b2c',.65)
    p+=circle(0,-2,39,'url(#nickel)','#7c7668')+circle(0,-2,36,'url(#lid)','#f6ebd7')+circle(0,-2,35,'url(#brush)')
    p+=circle(0,-2,11,'url(#nickel)','#ded7c6')+circle(0,-2,7,'url(#brass)','#393328')+circle(0,-2,3,'#343025')
    for a in [55,125,235,305]:
        p+=group(0,-2,rect(-8,-73,16,14,2,'url(#bright)','#544b40')+path('M-7-60H7','#1e1c17',2),a)
    p+='<path id="stamp" d="M-46-2A46 46 0 0 1 46-2" fill="none"/>'
    for delta,color in [(1,'#ffffff'),(0,'#312d27')]:
        p+=f'<text y="{delta}" font-family="monospace" letter-spacing="2.1" fill="{color}" opacity=".7" font-size="12"><textPath href="#stamp" startOffset="50%" text-anchor="middle" dy="{delta}">A 500K Ω</textPath></text>'
    p+=path('M-25 44Q0 58 25 44','#28251d',1)
    S+=part('can',p)
    cap='<path d="M-74 17Q-79-6-70-23Q-65-32-40-31L52-30Q72-31 74-14L75 22Q74 33 62 30Q54 26 43 27H-44Q-57 26-66 30Q-76 31-74 17Z" fill="url(#resin)" stroke="#411300" stroke-width="2"/>'
    cap+=path('M-69 13Q-72-19-60-23L-36-24M56-23Q70-22 69-1','#ffd4a7',2.6,'opacity=".65"')+path('M-59-22H52','#ffcfad',1,'opacity=".58"')
    cap+='<text x="-48" y="1" fill="#451600" font-size="14" font-weight="bold" letter-spacing=".6" font-family="monospace">0.022 µF<tspan x="-48" dy="14" font-size="11">223J   200V</tspan></text>'
    S+=part('cap',cap)
    res=rect(-53,-15,106,30,13,'url(#ceramic)','#32261e')
    for x,color in [(-36,'6a2c14'),(-21,'266245'),(-6,'191714'),(9,'b32713'),(34,'966c2f')]:
        res+=rect(x,-14,7,28,1,'#'+color)
    S+=part('res',res+path('M-44-8H44','#fff',2,'opacity=".42"'))
    return S

def assembly():
    # A rear-facing product illustration. One side of the grounding bus stays open.
    s=''
    for x in [0,276]:
        pair=use('can')+use('can',0,274,180)
        pair+=lead('M35 96 Q54 96 54 74V39 Q54 31 45 30L33 28',5)
        pair+=lead('M-35 178 Q-52 178-52 196V238 Q-52 246-35 246',5)
        pair+=lead('M-35 96H-73 Q-85 96-85 109V130 Q-85 137-68 137 M67 137 Q85 137 85 147V165 Q85 178 69 178 H0',5)
        pair+=use('cap',0,137,0,.9)
        side=-1 if x==0 else 1
        pair+=group(0,0,lead('M54 0H90Q107 0 107 17V257Q107 274 90 274H54',6) if side>0 else lead('M-54 0H-90Q-107 0-107 17V257Q-107 274-90 274H-54',6))
        for u,v in [(54*side,0),(54*side,274),(-35,96),(35,96),(-35,178),(0,178),(-35,246),(33,28)]:
            pair+=circle(u,v,8,'url(#solder)','#817764')
        s+=group(x,0,pair)
    return s+lead('M46 274H230',6)+circle(46,274,8,'url(#solder)')+circle(230,274,8,'url(#solder)')

def hero():
    s='<g filter="url(#lift)">'+group(244,143,assembly(),-10)+'</g>'
    for x,y,xx,yy,name in [(178,105,36,61,'NECK VOL'),(582,71,764,37,'BRIDGE VOL'),(223,436,36,467,'NECK TONE'),(630,403,764,457,'BRIDGE TONE')]:
        direction=1 if xx>x else -1
        s+=path(f'M{x} {y}L{x+direction*38} {yy}H{xx}','#ebca89',1,'opacity=".7"')+circle(x,y,3,'#edc785')
        s+=note(xx,yy-10,name,'end' if direction==1 else 'start',14)
    return s

def pickup():
    p=rect(-208,-110,416,220,13,'url(#ebony)','#897759')+rect(-195,-98,390,196,15,'#090807','#a18e70')
    for x in [-194,194]:
        for y in [-96,96]: p+=use('bolt',x,y,32 if x<0 else -47)
        p+=use('bolt',x,0,20,1.35)
    p+=rect(-178,-92,356,184,12,'url(#nickel)','#0c0c0b')
    for y in [-44,44]:
        p+=rect(-174,y-43,348,86,12,'url(#ebony)','#12110f')
        p+=rect(-169,y-39,338,78,10,'none','#625e50')
        p+=path(f'M-152 {y-37}H130','#a49778',1)
        for x in range(-125,126,50):
            p+=circle(x,y,15,'#050505','#514d41')
            p+=use('bolt',x,y,x%125,2.1) if y<0 else circle(x,y,12,'url(#lid)','#bab29d')+circle(x,y,11,'url(#brush)')
        for x in [-155,155]:p+=circle(x,y,5,'#080807','#675b4c')
    return p

def wave():
    s=''
    for n in range(-11,12):
        coords=[]
        for x in range(0,801,4):
            a=math.exp(-((x-585)/130)**2)
            y=247+(12+122*a)*math.sin(.043*x+n*.13)+n*2.6
            coords.append('%s %.1f'%(x,y))
        s+=path('M'+' '.join(coords),'#fada97' if not n else '#eab963',2.4 if not n else 1,'opacity="1"' if not n else 'opacity=".37"')
    for r in [199,209,228]:s+=circle(285,250,r,'none','#997a45',.65)
    for i in range(120):
        s+=group(285,250,path('M0-209v'+('12' if i%5==0 else '4'),'#c89d5f',1),3*i)
    s+='<g filter="url(#lift)">'+group(286,247,pickup(),-23,.9)+'</g>'
    s+=note(490,75,'01  /  PICKUP','start',15)+note(740,441,'02  /  SIGNAL','end',15)
    return s

def instrument(kind):
    # Horizontal engraved elevations. Local coordinates centre the strings on y=0.
    outlines=[
      'M265-21C255-124 184-54 146-82C79-138 7-104 7 0C7 114 94 136 154 85C202 43 240 114 274 53C240 62 216 43 230 20Z',
      'M232-18C228-74 303-21 305-80C247-56 233-119 157-79C109-55 64-155 22-69C1-28 1 63 48 91C84 112 136 71 163 76C205 83 242 103 272 55C220 72 212 15 234 18Z',
      'M223-17C224-67 277-26 298-65C313-92 285-100 240-84C190-64 174-60 120-84C53-118 4-87 4-6C4 83 40 121 125 95C202 67 205 96 252 90C282 85 279 59 245 55C221 51 206 36 215 18Z']
    outline=outlines[kind]
    s=f'<path d="{outline}" fill="url(#ebony)" stroke="#372714" stroke-width="3"/>'
    s+=f'<path transform="translate(5 0) scale(.96)" d="{outline}" fill="none" stroke="#e2bf83" stroke-width="1.6"/>'
    s+=f'<path transform="translate(8 0) scale(.94)" d="{outline}" fill="none" stroke="#998467" stroke-width=".65"/>'
    if kind==2:
        s+='<path d="M224-21L188-30C140-34 120-69 80-61Q128-16 74 45L196 72Q234 77 238 64Q199 37 217 17Z" fill="#d2bc91" stroke="#a78954"/>'
    for x in ([134,177,216] if kind==2 else [132,207]):
        if kind!=2:s+=group(x,0,pickup(),90,.192)
        else:
            coil=rect(-7,-36,14,72,7,'#28251f','#746040')+''.join(circle(0,k,3,'url(#lid)') for k in range(-25,26,10))
            s+=group(x,0,coil,12 if x==134 else 0)
    for x in ([101] if kind==2 else [72,103]):
        s+=rect(x-6,-38,12,76,4,'url(#bright)','#342b1f')
        for i in [-33,33]:s+=use('bolt',x,i,32,.59)
    for x,y in [[(49,27),(87,46),(67,68),(107,82)],[(64,23),(93,47),(123,63)],[(74,50),(106,48),(136,46)]][kind]:
        s+=circle(x,y,10,'#12110e','#a78955')+circle(x,y,7,'url(#brass)')+circle(x,y,4,'#332a1d')
    if not kind:s+=circle(222,-48,14,'#d0b57d','#7b6135')+circle(222,-48,7,'url(#solder)')+circle(225,-51,4,'#f6ddae')
    s+='<path d="M229-20L535-14V14L229 20Z" fill="#271d16" stroke="#ebcca0" stroke-width="2"/>'
    if kind==2:
        s+='<path d="M535-14L628-30Q659-26 643 3Q629 13 607 6Q571 1 557 14H535Z" fill="#caac72" stroke="#775933"/>'
    else:
        s+='<path d="M535-14Q546-14 555-26L621-20L626-26Q623-6 634 0Q623 6 626 26L621 20L555 26Q546 14 535 14Z" fill="#22201a" stroke="#ba9e6a" stroke-width="2"/>'
    for j in range(6):
        tx,ty=(560+j*14,-12-j*1.6) if kind==2 else (561+(j%3)*23,-16 if j<3 else 16)
        s+=rect(tx-4,ty+(5 if ty>0 else -16),8,12,3,'url(#nickel)','#635645')+circle(tx,ty,4.5,'url(#brass)')
    for i in range(23):
        x=100+435*2**(-i/12)
        h=14+(535-x)*.018
        s+=path(f'M{x:.1f} -{h:.1f}V{h:.1f}','#d4bc95',1)
        if i in [3,5,7,9,12,15,17,19,21]:
            if kind==0:s+=group(x+5,0,'<path d="M0-9L8-12V12L0 9Z" fill="#c8bda5"/>')
            else:s+=circle(x+5,0,3,'#d8ccac')
    for i in range(6):s+=path(f'M{81 if kind!=2 else 100} {i*7-17.5}L535 {i*4.3-10.75}','#f9e0bc',.52+i*.1)
    return s

def elevation(kind):
    s=''
    for r in [117,135]:s+=circle(158,173,r,'none','#a18a61',.8)
    s+=path('M8 173H714M158 24V321M20 40H664M20 35V45M664 35V45','#a5916e',.75)
    s+=group(22,195,instrument(kind),-5,1.045)
    return s

def scope():
    s=''
    for x in range(50,581,44):s+=path(f'M{x} 26V205','#5f5b49',.75)
    for y in range(25,206,30):s+=path(f'M50 {y}H578','#5f5b49',.75)
    s+=path('M50 205H578M50 25V205','#ada38a',1.2)
    s+=path('M50 117C216 117 239 114 302 85S379 60 419 104S529 173 576 183','#dad9c8',2.5,'stroke-dasharray="7 7"')
    s+=path('M50 91C175 91 251 93 302 66S372 20 414 77S510 156 576 173','#efbc67',4)
    s+=circle(349,45,6,'#edbf79','#1b160d',2)
    return s

def card(i):
    if i==0:
        s=group(148,116,pickup(),0,.47)+use('can',468,95,0,.94)
        s+=path('M186 167V186Q186 197 197 197H425Q435 197 435 185','#db8546',5)
        s+=path('M220 167V181H352Q364 181 364 169V109Q364 95 379 95H453','#e5dfc9',4)
        s+=circle(453,95,7,'url(#solder)')
        return s
    if i==1:return scope()
    if i==2:
        s=lead('M-65-20H-78Q-88-20-88-10V39Q-88 50-103 50H-142 M65-20H78Q88-20 88-10V39Q88 50 103 50H142 M-88 30H88',4)
        s+=use('res',0,30)+use('mini',0,-20,0,.91)
        return group(310,113,s,0,1.63)
    return group(309,121,use('can',-180,-12,0,.86)+lead('M-91 39V6Q-91 0-75 0H75Q91 0 91 6V39',4)+use('can',180,-12,0,.86)+use('cap',0,0,0,1.09),-6,1.15)

def draw(root):
    out=root/'visual'/'reforged'
    out.mkdir(exist_ok=True)
    common=defs()
    cap=common.split('<g id="cap">')[1].split('<text')[0]+note(0,7,'102J','middle',17,'#541b0b')
    common+=part('mini',cap)
    def svg(name,w,h,body):
        # Include only symbols actually referenced by each independent plate.
        import re
        from xml.etree import ElementTree as ET
        parts={node.attrib['id']:node for node in ET.fromstring('<defs>'+common+'</defs>')}
        required=body
        included=''
        for key,node in reversed(list(parts.items())):
            if '#'+key+'"' in required or '#'+key+')' in required:
                block=ET.tostring(node,encoding='unicode')
                included=block+included
                required+=block
        artwork=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" stroke-linecap="round" stroke-linejoin="round"><defs>{included}</defs>{body}</svg>'
        ET.fromstring(artwork)
        assert set(re.findall(r'(?:href="|url\()#([a-z]+)',artwork))<=set(parts)|{'stamp'}
        (out/(name+'.svg')).write_text(artwork)
    svg('harness',800,510,hero())
    # Detail crop of the featured body, with individual control callouts.
    focus=group(125,171,instrument(0),0,1.43)
    for x,y,dx,dy,label in [(442,102,520,46,'SELECTOR'),(195,210,71,252,'TONE'),(250,237,389,322,'VOLUME')]:
        focus+=path(f'M{x} {y}L{dx} {dy}h{148 if x<dx else -56}','#fdf1c9',3)
        focus+=path(f'M{x} {y}L{dx} {dy}h{148 if x<dx else -56}','#846027',1.6)
        focus+=circle(x,y,16,'none','#fbcb6a',2)
        focus+=note(dx if x<dx else 14,dy-10,label,'start',16,'#5d451f')
    svg('controls',720,342,focus)
    svg('field',800,500,wave())
    for i,name in enumerate(['singlecut','doublecut','offset']):
        svg(name,720,342,elevation(i))
    for i,name in enumerate(['wire','response','network','kit']):
        svg(name,620,240,card(i))
    svg('drop',360,220,group(182,83,lead('M-67 18Q-67 39-52 46V90M67 18Q67 39 52 46V90',3)+use('cap'),-12,1.34))
    svg('bleed',360,220,group(180,98,lead('M-65 12V70M65 12V70M-65 44H65',3)+use('mini',0,0,0,.90)+use('res',0,44,0,.85),-12,1.45))
    svg('inspect',620,300,group(138,143,pickup(),-15,.55)+path('M211 187V235Q211 252 228 252H422','#bd691b',4)+use('can',466,133,0,1.26)+circle(422,252,15,'none','#995721',2)+circle(422,252,19,'none','#995721',1)+path('M401 259H305L280 277H125','#995721',1.5)+note(124,268,'TERMINAL','start',13,'#78471b'))
if __name__=='__main__':draw(Path('static'))

