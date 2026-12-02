from pathlib import Path
import json
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter

from paint_combat import PROJECT, paint_combat
from paint_enemies import enemy_frame

ROOT = Path(__file__).resolve().parents[1] / 'public' / 'art'
ROOT.mkdir(parents=True, exist_ok=True)
rng = random.Random(726)
W, H = 1440, 800

# Upper sky, horizon, light spill, cloud shadow and sun for each region.
SKIES = [
    ((48, 79, 126), (226, 132, 89), (255, 169, 93), (53, 58, 105), (255, 234, 169)),
    ((82, 68, 111), (204, 108, 68), (255, 148, 89), (89, 61, 106), (255, 222, 154)),
    ((38, 101, 125), (109, 193, 175), (137, 222, 189), (42, 92, 116), (240, 254, 191)),
    ((61, 95, 154), (130, 170, 197), (156, 208, 235), (67, 88, 145), (236, 248, 255)),
    ((78, 68, 137), (151, 112, 173), (190, 152, 210), (72, 60, 123), (241, 228, 255)),
]

def blend(a, b, t):
    return tuple(int(x + (y - x) * t) for x, y in zip(a, b))

def cloud_mask(width, height):
    mask = Image.new('L', (width, height))
    for n, strength in [(9, .48), (23, .32), (52, .15), (110, .06)]:
        grid = Image.new('L', (n * 2, n))
        grid.putdata([rng.randrange(256) for _ in range(n * n * 2)])
        layer = grid.resize((width, height), Image.Resampling.BICUBIC)
        mask = ImageChops.add(mask, layer.point(lambda v: int(v * strength)))
    return mask

def hero(index=0):
    upper, horizon, spill, shadow, sun_color = SKIES[index]
    im = Image.new('RGB', (W, H))
    sky = ImageDraw.Draw(im)
    for y in range(H):
        t = min(1, y / 565)
        sky.line((0, y, W, y), fill=blend(upper, horizon, t))
    mask = cloud_mask(W, H)
    glow = Image.new('L', (W, H))
    glow_draw = ImageDraw.Draw(glow)
    for radius in range(490, 18, -3):
        glow_draw.ellipse((970-radius,330-radius*.76,970+radius,330+radius*.76),fill=int((1-radius/490)**1.4*210))
    im.paste(spill, (0,0,W,H), glow)
    im.paste(shadow, (0,0,W,H), mask.point(lambda v: max(0,int((v-87)*1.12))))
    sun = Image.new('L', (W,H))
    ImageDraw.Draw(sun).ellipse((861,174,1083,396), fill=220)
    im.paste(sun_color, (0,0,W,H), ImageChops.multiply(sun, mask.point(lambda v: max(100,min(255,375-v)))))
    d = ImageDraw.Draw(im)
    distant = blend(horizon, (41, 59, 92), .52)
    for base, low, high, color in [(465, 10, 180,distant),(491, 30, 185,blend(distant, shadow, .45)),(524, 17, 222,blend(shadow, (31, 43, 61), .54))]:
        x=-35
        while x<W:
            width=rng.randrange(32,105)
            center=1030
            h=int(rng.randrange(low,high)*(.56 + min(1,abs(center-x)/650)*.58))
            y=base-h
            color2=blend(color,(30,36,38),rng.random()*.26)
            d.polygon([(x,base),(x,y+12),(x+5,y),(x+width*.42,y-rng.randint(3,18)),(x+width*.53,y+11),(x+width*.70,y+13),(x+width,y+24),(x+width,base)],fill=color2)
            for row in range(y+28,base-10,19):
                for j in range(x+10,x+width-5,12):
                    if rng.random()<.65:
                        d.rectangle((j,row,j+4,row+7),fill=blend(color2,(13,23,24),.30+rng.random()*.29))
            x+=width+rng.randrange(8,28)
    # Damaged highway and the wrecked toll canopy.
    d.polygon([(0,530),(745,510),(1440,517),(1440,800),(0,800)],fill=(40,40,39))
    d.polygon([(854,509),(1010,509),(1438,800),(180,800)], fill=(75,66,57))
    d.polygon([(887,511),(958,511),(1264,800),(469,800)], fill=(86,70,58))
    for _ in range(1450):
        y=rng.randrange(512,800)
        x=rng.randrange(W)
        if rng.random()>.34+y/1600: continue
        c=im.getpixel((x,y))
        color=blend(c,rng.choice([(14,18,19),(145,109,77),(103,95,80)]),rng.uniform(.12,.64))
        span=rng.randint(1,7)+int((y-510)/62)
        d.line((x,y,x+span,y-rng.randrange(1,3)),fill=color,width=rng.randint(1,3))
    for y,length in [(524,9),(552,16),(596,27),(665,49),(752,98)]:
        x=int(924-(y-515)*.34)
        d.polygon([(x,y),(x+6+(y-520)*.035,y),(x+4+(y-520)*.044,y+length),(x-6,y+length)],fill=(147,109,67))
    for x in [72,120,1302,1376]:
        far=abs(x-918)*.22+918
        d.line([(far,527),(x,771)], fill=(97,85,68), width=4)
        for n in range(11):
            t=(n/11)**1.6
            xx=far+(x-far)*t
            yy=527+244*t
            pole=8+43*t
            d.polygon([(xx-2-t*3,yy),(xx-t-3,yy-pole),(xx+3+t*3,yy-pole),(xx+3+t*3,yy)], fill=(26,32,32))
    d.polygon([(573,427),(617,389),(1097,405),(1158,427),(1122,445),(592,442)],fill=(30,31,30))
    d.line([(580,424),(624,393),(1096,409),(1151,428)],fill=(132,87,59),width=4)
    d.line([(604,439),(1122,443)],fill=(92,63,46),width=5)
    for x,y,h in [(622,436,127),(773,438,102),(950,440,86),(1100,440,110)]:
        d.polygon([(x,y),(x+14,y),(x+16,y+h),(x-2,y+h+8)],fill=(29,33,35))
        d.line((x+13,y+8,x+14,y+h),fill=(127,83,54),width=3)
        d.rectangle((x-7,y+55,x+20,y+61),fill=(47,43,36))
    d.polygon([(735,414),(825,415),(825,434),(735,431)],fill=(65,70,60),outline=(117,94,66))
    for x in range(747,817,8):
        d.line((x,423,x+3,423),fill=(142,124,92),width=2)
    if index == 1:
        for x, y, width in [(600,167,42),(703,243,35),(1141,190,58)]:
            d.polygon([(x,y),(x+width,y),(x+width+10,508),(x-12,508)],fill=(47,43,39),outline=(113,77,52),width=3)
            d.rectangle((x-5,y-7,x+width+8,y+9),fill=(45,42,37),outline=(113,77,52))
            for yy in range(y+33,482,43):
                d.line((x,yy,x+width,yy),fill=(99,73,50),width=3)
        d.line([(574,509),(574,301),(693,301),(693,376),(1183,380),(1183,517)],fill=(91,66,49),width=18)
        d.line([(574,506),(574,301),(693,301),(693,372),(1183,379),(1183,511)],fill=(49,46,43),width=10)
    if index == 2:
        flood=Image.new('RGBA',(W,H))
        f=ImageDraw.Draw(flood)
        for y in range(475,800):
            opacity=int(50+(y-475)*.25)
            f.line((490-(y-475)*1.4,y,1310+(y-475)*.28,y),fill=(49,103,101,opacity))
        for _ in range(150):
            x=rng.randrange(605,1330)
            y=rng.randrange(532,799)
            width=rng.randrange(4,27)+int((y-530)*.095)
            f.line((x,y,x+width,y+1),fill=(137,184,165,rng.randint(21,120)),width=rng.choice([1,1,2]))
        im=Image.alpha_composite(im.convert('RGBA'),flood).convert('RGB')
        d=ImageDraw.Draw(im)
        d.polygon([(1060,480),(1140,456),(1330,475),(1302,490),(1130,507)],fill=(36,46,45),outline=(113,138,128),width=2)
        d.polygon([(1140,457),(1159,426),(1209,427),(1228,467)],fill=(45,53,50),outline=(109,131,121),width=2)
    if index == 3:
        for x,y,scale in [(1135,120,1),(645,256,.55)]:
            apex=(x,y)
            left=(x-68*scale,y+390*scale)
            right=(x+63*scale,y+390*scale)
            d.line([left,apex,right],fill=(46,47,57),width=max(4,int(12*scale)))
            for k in range(1,9):
                a=k/8
                xx=x-68*scale*a
                yy=y+390*scale*a
                d.line((xx,yy,x+63*scale*(a-.12),yy-46*scale),fill=(69,67,75),width=max(1,int(4*scale)))
                d.line((xx,yy,x+63*scale*a,yy),fill=(54,56,65),width=max(2,int(5*scale)))
            d.line((x,y-29*scale,x,y),fill=(75,74,81),width=max(2,int(4*scale)))
            d.ellipse((x-4,y-31*scale,x+4,y-23*scale),fill=(239,138,92))
    if index == 4:
        for x,y,r in [(790,340,100),(1163,305,146)]:
            d.pieslice((x-r,y-r*.91,x+r,y+r*.91),180,360,fill=(56,65,72),outline=(132,154,165),width=3)
            d.rectangle((x-r,y,x+r,y+116),fill=(45,54,59),outline=(90,107,112),width=2)
            for j in range(-r+18,r-8,36):
                d.line((x+j,y+8,x+j,y+107),fill=(75,86,87),width=2)
            d.rectangle((x-24,y+64,x+24,y+117),fill=(31,40,43),outline=(101,134,134),width=2)
            d.line((x-18,y+71,x+18,y+71),fill=(154,193,182),width=2)
    for x,y,scale in [(265,593,1.1),(1133,552,.83),(1305,631,1.5),(509,546,.52)]:
        def local(points):
            return [(int(x+a*scale),int(y+b*scale)) for a,b in points]
        d.ellipse((*local([(-74,-7)])[0],*local([(75,22)])[0]),fill=(29,31,30))
        d.polygon(local([(-72,1),(-69,-25),(-37,-34),(-24,-57),(30,-54),(52,-33),(68,-27),(79,-2),(64,6),(-63,8)]),fill=(35,40,39),outline=(103,76,56))
        d.polygon(local([(-31,-35),(-21,-53),(1,-52),(0,-35)]),fill=(86,71,60))
        d.polygon(local([(7,-35),(6,-52),(28,-50),(46,-34)]),fill=(105,78,60))
        d.line(local([(-65,-24),(63,-24)]),fill=(94,72,57),width=max(1,int(scale*2)))
        for dx in [-45,52]:
            d.ellipse((*local([(dx-12,-10)])[0],*local([(dx+12,13)])[0]),fill=(23,26,26),outline=(60,53,45))
    # Wall carcasses and steel in the near field.
    for x, y, side in [(0,276,1),(1440,260,-1)]:
        silhouette=[(0,0),(40,9),(57,40),(84,46),(91,99),(136,114),(131,163),(180,170),(192,237),(236,241),(241,316),(291,366),(312,524),(0,524)]
        d.polygon([(x+a*side,y+b) for a,b in silhouette],fill=(22,29,31))
        for k in range(80):
            dx=rng.randrange(15,230)
            dy=rng.randrange(115+int(dx*.78),520)
            xx=x+dx*side
            d.line((xx,y+dy,xx+side*rng.randrange(5,27),y+dy-2),fill=rng.choice([(31,38,38),(39,44,43),(45,46,41)]))
    # Paint the same infected cast into the briefings, with colors affected by distance.
    lineups = [
        ("drifter","runner","bulwark","alpha","gate"),
        ("cinder","drifter","runner","bulwark","furnace"),
        ("spitter","split","drifter","oracle","mire"),
        ("static","runner","husk","warden","signal"),
        ("frost","leech","lurker","winter","zero"),
    ]
    specs = {spec["id"]:spec for spec in json.loads(
        (PROJECT / "src" / "data" / "enemies.json").read_text(encoding="utf-8"))}
    roster = lineups[index]
    poses = {name: [enemy_frame(specs[name], phase) for phase in range(8)] for name in roster}
    distant_actors = [(rng.randint(670,1140),rng.randint(530,626),rng.randint(23,53)) for _ in range(18)]
    near_actors = [(709,673,104),(1055,653,78),(876,630,69),(1195,721,130),(958,773,169)]
    figures = [(x,y,h,roster[i%4]) for i,(x,y,h) in enumerate(distant_actors)]
    figures.extend((x,y,h,roster[i]) for i,(x,y,h) in enumerate(near_actors))
    for i,(x,y,h,name) in enumerate(sorted(figures,key=lambda row:row[1])):
        sprite = poses[name][i%8]
        sprite = sprite.crop(sprite.getbbox())
        w = round(sprite.width * h / sprite.height)
        sprite = sprite.resize((w,h), Image.Resampling.LANCZOS)
        fog = min(.64, .42+(100-h)/350)
        graded = Image.blend(sprite.convert("RGB"), Image.new("RGB",sprite.size,
            blend((22,25,35),horizon,.23)), fog)
        shadow_mask = Image.new("L",(W,H))
        ImageDraw.Draw(shadow_mask).ellipse((x-w*.42,y-h*.085,x+w*.77,y+h*.06),fill=95)
        im.paste((25,24,32),(0,0,W,H),shadow_mask.filter(ImageFilter.GaussianBlur(max(1,h*.022))))
        im.paste(graded,(x-w//2,y-h), sprite.getchannel("A"))
    sparks=Image.new('RGBA',(W,H))
    p=ImageDraw.Draw(sparks)
    for _ in range(230):
        x=int(rng.triangular(70,W,1040))
        y=rng.randint(154,780)
        v=rng.randrange(2,6)
        p.line((x,y,x+v,y-v//2),fill=(255,rng.randint(106,177),65,rng.randint(60,196)),width=rng.choice([1,1,2]))
    im=Image.alpha_composite(im.convert('RGBA'), sparks).convert('RGB')
    grain=Image.new('L',(W,H))
    grain.putdata(rng.choices(range(86,171),k=W*H))
    grain=grain.convert('RGB')
    im=Image.blend(im, ImageChops.soft_light(im,grain),.39)
    grades=[None,(120,78,51),(44,109,102),(72,72,112),(54,99,125)]
    if index:
        im=Image.blend(im,ImageChops.soft_light(im,Image.new('RGB',(W,H),grades[index])),.62)
    name='checkpoint.webp' if index == 0 else f'briefing-{index+1}.webp'
    im.save(ROOT/name, quality=89, method=6)

if __name__ == '__main__':
    for index in range(5):
        rng.seed(726 + index * 79)
        hero(index)
    emblem=Image.new('RGB',(48,48),(31,27,22))
    mark=ImageDraw.Draw(emblem)
    mark.polygon([(24,7),(38,13),(36,29),(31,35),(24,41),(17,35),(12,29),(10,13)],outline=(229,174,106),width=3)
    mark.polygon([(26,14),(20,24),(24,24),(21,34),(30,21),(25,21)],fill=(240,189,120))
    emblem.save(ROOT/'emblem.png')
    paint_combat()
