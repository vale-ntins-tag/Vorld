#!/usr/bin/env python3
"""Generate Vorld's static assets from pinned upstream JSON and flag SVGs. Requires shapely 2."""
import argparse, base64, json, re
from pathlib import Path
from shapely.geometry import shape

p=argparse.ArgumentParser()
for arg in ('countries','map','flags','out'): p.add_argument(arg,type=Path)
a=p.parse_args()
a.out.mkdir(exist_ok=True,parents=True)
cu=json.loads(a.countries.read_text())
features=json.loads(a.map.read_text())['features']
normalize_ids={'SDS':'SSD','PSX':'PSE'}
allowed={r['cca3'] for r in cu if r['unMember'] or r['cca3'] in {'PSE','VAT'}}
assert len(allowed)==195
names={
    'BHS':['The Bahamas'],'BFA':['Burkina'],'GBR':['Britain','Great Britain','United Kingdom of Great Britain and Northern Ireland','Vereinigtes Königreich','Großbritannien'],
    'USA':['United States of America','America','Vereinigte Staaten von Amerika'],'ARE':['United Arab Emirates','Vereinigte Arabische Emirate'],
    'CZE':['Czech Republic','Tschechien','Tschechische Republik'],'TUR':['Turkey','Republic of Türkiye'],'SWZ':['Swaziland','Swasiland'],
    'CPV':['Cape Verde','Kap Verde'],'CIV':['Ivory Coast','Elfenbeinküste'],'TLS':['East Timor','Osttimor'],'MMR':['Burma','Birma'],
    'KOR':['South Korea','Republic of Korea','Südkorea'],'PRK':['North Korea','Democratic People’s Republic of Korea','Nordkorea'],
    'COD':['Democratic Republic of the Congo','DR Congo','Congo-Kinshasa','Demokratische Republik Kongo','DR Kongo'],
    'COG':['Republic of the Congo','Congo-Brazzaville','Republik Kongo'],'MKD':['North Macedonia','Nordmazedonien'],
    'TZA':['United Republic of Tanzania','Tansania'],'RUS':['Russian Federation','Russische Föderation'],'LAO':['Lao People’s Democratic Republic'],'VNM':['Viet Nam'],
    'VAT':['Holy See','Vatican','Vatican City State','Vatikan','Vatikanstadt','Heiliger Stuhl'],'PSE':['State of Palestine','Staat Palästina'],
    'FSM':['Federated States of Micronesia','Föderierte Staaten von Mikronesien'], 'STP':['São Tomé and Príncipe','São Tomé und Príncipe'],
    'VCT':['St Vincent and the Grenadines','St. Vincent und die Grenadinen'],'LCA':['St Lucia','St. Lucia'],'KNA':['St Kitts and Nevis','St. Kitts und Nevis'],
    'GRD':['Grenada'],'NLD':['The Netherlands'],'GMB':['The Gambia'],'BTN':['Kingdom of Bhutan'],
}
preferred={'COG':'Republic of the Congo','COD':'Democratic Republic of the Congo','TUR':'Türkiye','VAT':'Vatican City','CPV':'Cabo Verde'}
capital_overrides={
    'LKA':['Sri Jayawardenepura Kotte','Colombo'], 'SWZ':['Mbabane','Lobamba'],
    'NRU':['Yaren'], 'PSE':['Ramallah','East Jerusalem'],
}
capital_alias={
    'SRB':['Belgrad'],'ROU':['Bukarest'],'HUN':['Budapest'],'POL':['Warschau'],'CZE':['Prag'],'AUT':['Wien'],'GRC':['Athen'],'ITA':['Rom'],
    'RUS':['Moskau'],'SVK':['Pressburg'],'HRV':['Agram'],'BLR':['Miensk'],'DNK':['Kopenhagen'],'FIN':['Helsingfors'],'SWE':['Stockholm'],
    'BEL':['Bruxelles','Brussel','Brüssel'],'NLD':['Amsterdam'],'CHE':['Bern','Berne'],'PRT':['Lisboa','Lissabon'],'ESP':['Madrid'],
    'EGY':['Kairo','Al Qahirah'],'CHN':['Peking'],'JPN':['Tokio'],'IND':['Neu Delhi'],'KOR':['Seoul'],'PRK':['Pjöngjang','Pyeongyang'],
    'CYP':['Nikosia','Lefkosia','Lefkoşa','Nicosie'],'TUR':['Ankara'],'GEO':['Tiflis'],'ARM':['Jerewan','Erevan'],'AZE':['Baku','Bakı'],
    'KAZ':['Astana'],'KGZ':['Bischkek'],'TJK':['Duschanbe'],'UZB':['Taschkent'],'TKM':['Aschgabat','Ashkhabad'],'MNG':['Ulan Bator','Ulaanbaatar','Ulan-Bator'],
    'UKR':['Kyiv','Kiew','Kiev'],'IRQ':['Bagdad'],'SYR':['Damaskus'],'LBN':['Beyrouth'],'IRN':['Teheran'],'SAU':['Riad','Al Riyadh'],
    'USA':['Washington','Washington DC'],'CAN':['Ottawa'],'MEX':['Mexiko-Stadt','Ciudad de México','Mexico DF'],'BRA':['Brasília'],
    'CUB':['La Habana','Havanna','Habana'],'COL':['Bogotá','Bogota DC'],'PAN':['Ciudad de Panamá','Panama-Stadt'],'GTM':['Ciudad de Guatemala','Guatemala-Stadt'],
    'KWT':['Kuwait-Stadt','Kuwait'],'VAT':['Vatican','Vatikanstadt','Città del Vaticano'],'JOR':['Amman'],'AUS':['Canberra'],'NZL':['Wellington'],
    'DZA':['Alger','Algier'],'TUN':['Tunis'],'SDN':['Khartum'],'ETH':['Addis Abeba'],'SOM':['Mogadischu'],'NGA':['Abuja'],'KEN':['Nairobi'],
    'COD':['Kinshasa'],'COG':['Brazzaville'],'CPV':['Praia'],'ZAF':['Kapstadt'],'LKA':['Sri Jayewardenepura Kotte','Sri Jayewardenapura Kotte','Kotte','Kolombo'],
    'PSE':['Ostjerusalem'], 'ISR':['Yerushalayim'],'SLB':['Honiara'],'PHL':['Manila'],'HND':['Tegucigalpa'],'FJI':['Suva'],
}
capital_notes={
    'ZAF':'Pretoria is the administrative capital, Cape Town the legislative capital, and Bloemfontein the judicial capital.',
    'SWZ':'Mbabane is the administrative capital; Lobamba is the royal and legislative capital.',
    'LKA':'Sri Jayawardenepura Kotte is the legislative capital; Colombo is also accepted in this quiz.',
    'PSE':'East Jerusalem is the claimed capital; Ramallah is the administrative seat. Both are accepted.',
    'ISR':'Jerusalem is the seat of government. The status of Jerusalem is disputed.',
    'NRU':'Nauru has no official capital. The government sits in Yaren District.',
    'BOL':'Sucre is the constitutional capital; La Paz is the seat of government.',
    'NLD':'Amsterdam is the capital; the government sits in The Hague.',
    'GNQ':'Ciudad de la Paz was declared the capital in January 2026, replacing Malabo.',
}
# Use reciprocal land links from the upstream tables, plus sourced France–Guiana links.
extra=[('FRA','BRA'),('FRA','SUR')]
raw={r['cca3']:r for r in cu if r['cca3'] in allowed}
links={code:{b for b in r['borders'] if b in allowed} for code,r in raw.items()}
for x,y in extra: links[x].add(y);links[y].add(x)
assert all(x in links[y] for x,ys in links.items() for y in ys)

def fmt(n):
    return ('%.2f'%n).rstrip('0').rstrip('.') or '0'
def poly_svg(poly):
    result=[]
    for ring in (poly.exterior,*poly.interiors):
        xy=list(ring.coords)[:-1]
        result.append('M'+'L'.join(f'{fmt(x)},{fmt(-y)}' for x,y in xy)+'Z')
    return ''.join(result)
map_parts={}
for f in features:
    props, geom=f['properties'], f['geometry']
    if not geom or props['ADM0_A3']=='ATA': continue
    cid=normalize_ids.get(props['ADM0_A3'],props['ADM0_A3'])
    geom=shape(geom)
    polys=list(geom.geoms) if geom.geom_type=='MultiPolygon' else [geom]
    selected=[q for q in polys if q.area >= .016]
    # Keep microstates and islands, including cases where every part is tiny.
    if not selected: selected=[max(polys,key=lambda q:q.area)]
    path=''.join(poly_svg(q.simplify(.105 if q.area >= 6 else .025, preserve_topology=True)) for q in selected)
    assert path and cid not in map_parts,cid
    largest=max(polys,key=lambda q:q.area)
    labelx,labely=props['LABEL_X'],props['LABEL_Y']
    near=[q for q in polys if q.bounds[0]-.15<=labelx<=q.bounds[2]+.15 and q.bounds[1]-.15<=labely<=q.bounds[3]+.15] if labelx is not None and labely is not None else []
    main=max(near,key=lambda q:q.area) if near else largest
    pt=main.representative_point()
    mark=[round(pt.x,2),round(-pt.y,2)]
    box=[round(val,2) for val in (main.bounds[0],-main.bounds[3],main.bounds[2],-main.bounds[1])]
    if cid=='RUS': box=[25,-83,179,-41]; mark=[87,-62]
    map_parts[cid]=(path,mark,box)
assert allowed <= set(map_parts), allowed-set(map_parts)
rows=[]; flags={}
for k,r in raw.items():
    name=preferred.get(k,r['name']['common']); de=r.get('translations',{}).get('deu',{})
    # Do not import raw altSpellings: that field often includes two-letter country codes.
    aliases=list(dict.fromkeys([s for s in [name,r['name']['common'],r['name']['official'],de.get('common'),de.get('official'),*names.get(k,[])] if s]))
    cc=capital_overrides.get(k,r['capital'])
    assert cc and all(cc)
    flag=a.flags / 'flags' / '4x3' / (r['cca2'].lower()+'.svg')
    svg=flag.read_text()
    # Flags only enter the browser in inert image context, never as injected DOM.
    assert '<svg' in svg and not re.search(r'<\s*(script|foreignObject)|\bonload\s*=',svg,re.I)
    flags[k]='data:image/svg+xml;base64,'+base64.b64encode(svg.encode()).decode()
    _,mark,box=map_parts[k]
    rows.append(dict(id=k,name=name,region=r['region'],countryAnswers=aliases,capitals=cc,capitalAnswers=list(dict.fromkeys(cc+capital_alias.get(k,[]))),note=capital_notes.get(k,''),borders=sorted(links[k]),mark=mark,box=box))
rows.sort(key=lambda x:x['name'])
def save(name,data):
    (a.out/name).write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False)+'\n')
save('countries.json',rows)
save('world.json',{k:v[0] for k,v in map_parts.items()})
save('flags.json',flags)
print(f'{len(rows)} country records, {len(map_parts)} shapes, {sum(map(len,links.values()))//2} land links')
