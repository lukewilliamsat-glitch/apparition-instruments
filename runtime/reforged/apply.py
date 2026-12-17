"""Rebuild just the two landing pages from the pinned Visual Convergence bundle."""
import re
from pathlib import Path
from plates import draw

src=Path(__file__).resolve().parent
root=Path('static')
out=root/'visual'/'reforged'
draw(root)
(out/'landing.css').write_bytes((src/'landing.css').read_bytes())

def load(route):
    file=root/route/'index.html'
    html=file.read_text()
    start=html.index('<main ')
    end=html.index('</main>')
    css='/visual/collection.css?v=vc1'
    assert html[:start].count(css)==1
    return file,html[:start].replace(css,'/visual/reforged/landing.css?v=rf1'),html[start:end],html[end:]

def replace_page(file,start,main,end,updated):
    # Both navigation shells and all handovers come from the sealed parent.
    assert re.findall('href="([^"]+)"',updated)==re.findall('href="([^"]+)"',main)
    assert '@@' not in updated
    file.write_text(start+updated+end)

def img(name,alt='',hero=False):
    hint='fetchpriority="high"' if hero else 'loading="lazy"'
    return f'<img {hint} alt="{alt}" src="/visual/reforged/{name}.svg">'

def hero(title,subtitle,art,plate,caption,actions,descr,workshop=False):
    motion='it-motion' if workshop else 'vc-art'
    return f'''<section class="rf-stage"><div class="vc-wrap vc-hero">
 <div class="rf-copy"><p class="vc-kicker">{subtitle}</p><h1>{title}</h1><p>{descr}</p>
 {actions}</div>
 <figure class="rf-plate {motion}"><div class="rf-object">{art}</div><figcaption><span>{plate}</span>{caption}</figcaption></figure>
</div></section>'''

def cards(data,links=None):
    result='<div class="vc-cards">'
    for i,(image,title,caption,detail) in enumerate(data):
        tag='a' if links else 'article'
        link=f' href="{links[i]}"' if links else ''
        arrow='<span aria-hidden="true">↗</span>' if links else ''
        result+=f'''<{tag}{link}><div class="rf-detail">{image}
        <small>{caption}</small></div><div class="rf-note"><h3>{title}{arrow}</h3><p>{detail}</p></div></{tag}>'''
    return result+'</div>'

file,head,old,tail=load('wiring-kits')
kit=old[:old.index('<section')]+hero('Your guitar.<br><em>Your circuit.</em>','The Harness Collection',
    img('harness','Rear view of a four-control harness with two tone capacitors',True),'Fig. 01','Les Paul style &nbsp; / &nbsp; Rear view',
    old[old.index('<div class="vc-actions">'):old.index('</div></div>')+6],
    'Choose your wiring, controls and capacitors. We assemble and test each harness by hand in the UK.')
kit+=old[old.index('<div class="vc-index">'):old.index('<article class="vc-flagship"')]
kit+=f'''<article class="vc-flagship" hidden><div class="rf-drawing">{img("controls","Selector, volume and tone control positions on a single-cut guitar")}<small>LP &nbsp; / &nbsp; Two volume &nbsp; · &nbsp; Two tone</small></div>
<div><small>Featured harness</small><h3></h3><p>Choose 50s, 60s or Modern wiring. Specify the shaft length, then select a tone capacitor for each pickup.</p>
<a class="vc-btn" hidden>Configure your harness ↗</a></div></article>'''
families=old[old.index('<div class="family-browser">'):old.index('<section id="components"')]
arts=iter(['singlecut','doublecut','offset'])
kit+=re.sub('<div class="family-row">',lambda m:m[0]+img(next(arts)),families)
kit+='''<section id="components" class="vc-wrap"><p class="vc-kicker">02 / Component selection</p><h2>Inside the harness.</h2>'''
kit+=cards([
 ('<img loading="lazy" src="/collection/art/potentiometer-standard.png" alt="">','Potentiometers','01 / Controls','Match the shaft length to your guitar top and the splines to your knobs.'),
 (img('drop'),'Tone capacitors','02 / Tone','Choose a value for each pickup to shape how much treble rolls off as you turn down the tone.'),
 (img('bleed'),'Treble bleeds','03 / Volume','Add an optional network to retain high frequencies as you lower the volume.')])
kit+='''</section><section class="vc-paper"><div class="vc-wrap">
<div class="rf-checks"><div><p class="vc-kicker">03 / Workshop checks</p><h2>From our bench <br>to your guitar.</h2><a class="vc-text" href="/wiring-kits/help-me-choose/">Compare wiring options →</a></div>
<ol><li><strong>Confirm the fit</strong>Check the control layout and mounting dimensions against your guitar.</li>
<li><strong>Hand assembly</strong>We wire the controls to your chosen specification in our UK workshop.</li>
<li><strong>Electrical testing</strong>We test each assembled harness before it leaves the bench.</li></ol></div>'''
kit+=old[old.index('<details class="fitment-panel"'):]
replace_page(file,head,old,tail,kit)

file,head,old,tail=load('interactive-tools')
urls=re.findall('href="([^"]+)"',old)
assert len(urls)==13 and 'mode=signal' in urls[9] and 'mode=physical' in urls[6]
tools=old[:old.index('<section')]+hero('The Signal<br><em>Workshop.</em>','Interactive tools',
 img('field','Humbucker and illustrative signal waveform',True),'Fig. 01','Pickup &nbsp; / &nbsp; Signal path',
 old[old.index('<div class="vc-actions">'):old.index('</div></div>')+6],
 'Trace a signal from pickup to jack. Compare wiring options and plan your build before you pick up the soldering iron.',True)
tools+=old[old.index('<div class="vc-index">'):old.index('<section class="vc-paper"')].replace('01 &nbsp; Build','01 &nbsp; Design')
tools+=f'''<section class="vc-paper"><div class="vc-wrap vc-craft"><div><p class="vc-kicker">01 / Precision workbench</p><h2>Signal Forge</h2>
<p>Choose a guitar and follow the active connections. Inspect individual terminals, then open the same circuit in Signal Lab.</p>
<div class="vc-actions"><a href="{urls[6]}" class="vc-btn">Enter Signal Forge ↗</a>
<a class="vc-text" href="{urls[7]}">Forge Pro Preview / Projects →</a></div></div>
<div class="rf-drawing">{img("inspect","Illustrative pickup and volume control detail")}<small>Detail &nbsp; / &nbsp; Terminal inspection</small></div></div></section>
<section class="vc-wrap" id="tools"><p class="vc-kicker">02 / The tool collection</p><h2>Choose your next step.</h2>'''
tools+=cards([
 (img('wire'),'Wiring Generator','01 / Wiring detail','Follow each conductor, check lug positions and export your wiring diagram.'),
 (img('response'),'Signal Lab','02 / Illustrative curves','Compare responses at the same volume or freeze a reference while you adjust the controls.'),
 (img('network'),'Treble Bleed Designer','03 / Parallel network','Explore how capacitor and resistor choices affect the volume control.'),
 (img('kit'),'Kit Builder','04 / Component selection','Choose the components for your Les Paul harness and check the fit.')],urls[8:12])
tools+='</section>'+old[old.rindex('<section class="vc-paper">'):].replace('<div class="vc-wrap">','<div class="vc-wrap rf-hub">')
replace_page(file,head,old,tail,tools)

