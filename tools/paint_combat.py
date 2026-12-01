"""Paint the original battle arenas and PixiJS combat atlas with Pillow."""

import argparse
import json
import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageColor, ImageDraw, ImageFilter

PROJECT = Path(__file__).resolve().parents[1]
ART = PROJECT / "public" / "art"
WIDTH, HEIGHT = 720, 1280
CELL = 112
WALK_FRAMES = 8

# Asphalt, shoulder, lamps, painted steel. These share a warm overhead key.
PALETTES = [
    ("#56544b", "#303934", "#ebae64", "#88816a"),
    ("#554741", "#37312f", "#fa9e56", "#927160"),
    ("#435b59", "#223a3d", "#84ded4", "#738e80"),
    ("#474857", "#292d3b", "#b1bfff", "#788397"),
    ("#425263", "#25343e", "#9be7ee", "#7790a1"),
]

# Width, torso height, lean, arm length, outfit, silhouette.
FORMS = {
    "drifter": (15, 22, -2, 20, "#646d4d", "ragged"),
    "runner": (12, 21, 5, 24, "#93815c", "claws"),
    "bulwark": (20, 24, 0, 19, "#627878", "plates"),
    "cinder": (17, 21, -1, 21, "#715547", "embers"),
    "frost": (16, 22, 1, 23, "#4e7182", "crystal"),
    "spitter": (17, 19, 4, 19, "#65704d", "sacs"),
    "split": (21, 20, -2, 18, "#755c72", "brood"),
    "static": (15, 23, -2, 22, "#646184", "coils"),
    "shield": (18, 24, -2, 18, "#686c54", "shield"),
    "lurker": (14, 18, 6, 26, "#6e534c", "claws"),
    "leech": (20, 20, 0, 19, "#755563", "sacs"),
    "husk": (20, 25, 0, 21, "#566771", "plates"),
    "alpha": (19, 24, 6, 24, "#825743", "claws"),
    "warden": (21, 25, -2, 21, "#617978", "shield"),
    "oracle": (22, 23, -3, 21, "#80685e", "brood"),
    "gate": (24, 25, -2, 22, "#7c6450", "gate"),
    "furnace": (23, 25, 1, 23, "#885037", "embers"),
    "mire": (23, 23, -3, 23, "#59744b", "brood"),
    "signal": (16, 26, -3, 21, "#655780", "coils"),
    "winter": (21, 24, -1, 22, "#507387", "crystal"),
    "zero": (21, 25, 2, 22, "#895954", "zero"),
}
INK = (25, 30, 31)
LIGHT = (246, 218, 169)


def mix(a, b, amount):
    return tuple(round(x + (y - x) * amount) for x, y in zip(a, b))


def shade(color, light):
    return mix(color, LIGHT if light >= 0 else INK, abs(light))


def bevel(draw, points, color, rim=INK):
    draw.polygon(points, fill=color, outline=rim, width=1)
    draw.line(points[:2], fill=shade(color, .32), width=1)
    draw.line(points[2:4], fill=shade(color, -.37), width=1)


def panel(draw, x, y, w, h, color, depth=5):
    draw.polygon([(x, y+h), (x+w, y+h), (x+w, y+h+depth), (x+3, y+h+depth)],
                 fill=shade(color, -.62), outline=INK)
    bevel(draw, [(x+3, y), (x+w-3, y), (x+w, y+5), (x+w, y+h-3),
                 (x+w-3, y+h), (x, y+h), (x, y+4)], color)


def glow(image, lamps):
    layer = Image.new("RGBA", image.size)
    draw = ImageDraw.Draw(layer)
    for x, y, radius, tint in lamps:
        draw.ellipse((x-radius, y-radius, x+radius, y+radius), fill=(*tint, 100))
    return Image.alpha_composite(image.convert("RGBA"), layer.filter(ImageFilter.GaussianBlur(15)))


def asphalt(index):
    road, edge, _, _ = (ImageColor.getrgb(value) for value in PALETTES[index])
    rng = random.Random(1802 + index)
    noise = Image.new("L", (32, 56))
    noise.putdata([rng.randrange(55, 204) for _ in range(32 * 56)])
    noise = noise.resize((WIDTH, HEIGHT), Image.Resampling.BICUBIC)
    grain = Image.new("L", (WIDTH, HEIGHT))
    grain.putdata(rng.choices(range(105, 151), k=WIDTH * HEIGHT))
    variation = ImageChops.add(noise, grain, scale=1.4, offset=-51)
    variation = Image.blend(variation, Image.new("L", variation.size, 119), .37)
    light = Image.new("L", (WIDTH, HEIGHT))
    d = ImageDraw.Draw(light)
    d.ellipse((20, -260, 710, 1480), fill=255)
    light = light.filter(ImageFilter.GaussianBlur(120))
    variation = Image.blend(variation, light, .24)
    return Image.composite(Image.new("RGB", variation.size, shade(road, .18)),
                           Image.new("RGB", variation.size, shade(edge, -.27)), variation)


def vehicle(x, y, color, facing=0):
    im = Image.new("RGBA", (92, 146))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((10, 10, 84, 139), 12, fill=(13, 17, 17, 115))
    for a, b in [(10, 27), (61, 27), (10, 102), (61, 102)]:
        d.rounded_rectangle((a, b, a+21, b+24), 4, fill=INK)
    panel(d, 17, 9, 56, 120, shade(color, -.19))
    panel(d, 21, 14, 48, 112, color, 2)
    bevel(d, [(26, 45), (63, 45), (60, 63), (29, 63)], (41, 57, 60))
    d.line((29, 48, 58, 47), fill=(103, 128, 123), width=2)
    d.line((46, 48, 41, 55, 52, 61), fill=(90, 111, 109), width=1)
    bevel(d, [(29, 100), (59, 100), (65, 114), (24, 114)], (37, 49, 51))
    panel(d, 26, 66, 38, 29, shade(color, .14), 2)
    d.line((34, 71, 47, 67, 60, 81), fill=shade(color, -.13), width=2)
    for a in (23, 60):
        d.rounded_rectangle((a, 17, a+7, 22), 1, fill=shade(color, .38))
        d.rectangle((a, 119, a+6, 123), fill=(133, 74, 53))
    d.line((21, 127, 67, 127), fill=shade(color, .38), width=2)
    return im.rotate(facing, Image.Resampling.BICUBIC, expand=True), (x, y)


def platform(draw, x, y, side, region, steel, lamp, rng):
    x0, x1 = sorted((x, x + side * 125))
    y1 = y + rng.randrange(113, 155)
    panel(draw, x0, y, 125, y1-y, shade(steel, -.44), 12)
    for yy in range(y+14, y1-5, 13):
        draw.line((x0+5, yy, x1-5, yy), fill=shade(steel, -.57))
    col = x - side * 10
    draw.line((col, y+4, col, y1+1), fill=INK, width=7)
    draw.line((col+side, y+4, col+side, y1+1), fill=shade(steel, -.03), width=2)
    for yy in range(y+7, y1+8, 24):
        panel(draw, col-4, yy-4, 9, 9, shade(steel, -.18), 2)
    cx = x + side * 39
    if region == 0:
        for px, py in [(cx, y+29), (cx+side*24, y+63), (cx-side*6, y+101)]:
            panel(draw, px-15, py-12, 30, 23, shade(steel, -.10), 3)
            draw.line((px-11, py+8, px+9, py-9), fill=shade(steel, -.47), width=3)
    elif region == 1:
        for i in range(3):
            px = cx + side * i * 20
            draw.line((px, y+16, px, y1-12), fill=INK, width=16)
            draw.line((px, y+14, px, y1-15), fill=shade(steel, -.02), width=12)
            draw.line((px-3, y+14, px-3, y1-15), fill=shade(steel, .22), width=2)
            for yy in range(y+29, y1-18, 31):
                panel(draw, px-8, yy, 17, 8, shade(steel, -.17), 2)
    elif region == 2:
        panel(draw, cx-30, y+18, 61, 83, shade(steel, -.29), 5)
        for yy in range(y+24, y+98, 7):
            draw.line((cx-26, yy, cx+26, yy), fill=INK, width=3)
            draw.line((cx-24, yy+2, cx+24, yy+2), fill=shade(steel, .07))
        draw.line((cx, y+22, cx, y+97), fill=shade(steel, .19), width=3)
    elif region == 3:
        for yy in (y+20, y+66):
            panel(draw, cx-27, yy, 54, 40, shade(steel, -.13))
            draw.rectangle((cx-21, yy+6, cx+20, yy+32), fill=(36, 48, 67), outline=INK)
            for offset in range(-19, 21, 7):
                draw.line((cx+offset, yy+7, cx+offset, yy+31), fill=shade(steel, -.24))
            draw.line((cx-20, yy+18, cx+20, yy+18), fill=shade(steel, .18))
    else:
        for px in (cx-15, cx+17):
            draw.rounded_rectangle((px-12, y+11, px+12, y1-14), 11, fill=INK)
            draw.rounded_rectangle((px-9, y+16, px+8, y1-24), 8, fill=shade(steel, -.14))
            draw.rounded_rectangle((px-5, y+25, px+4, y1-32), 4, fill=shade(lamp, -.60))
            draw.line((px-3, y+31, px-3, y1-36), fill=shade(lamp, -.22), width=2)
    panel(draw, col-7, y+8, 14, 10, shade(steel, -.1), 2)
    draw.line((col-4, y+12, col+4, y+12), fill=lamp, width=2)
    return col, y+12, 22, lamp


def terrain(index):
    road, edge, lamp, steel = (ImageColor.getrgb(value) for value in PALETTES[index])
    rng = random.Random(291 + index)
    im = asphalt(index)
    d = ImageDraw.Draw(im)
    lamps = []
    for x, side in [(69, -1), (WIDTH-69, 1)]:
        end = x+side*94
        d.polygon([(end, 0), (x-side*21, 0), (x+side*6, 1042), (end, 1042)],
                  fill=shade(edge, -.13))
        d.line((x-side*21, 0, x+side*6, 1042), fill=shade(edge, -.45), width=13)
        d.line((x-side*23, 0, x+side*4, 1042), fill=shade(steel, -.46), width=3)
        for y in range(81, 1030, 24):
            curb = x + side * (-22 + y * .027)
            d.line((curb-5, y, curb+4, y-2), fill=shade(steel, -.32), width=1)
        for y in range(128+side*56, 1005, 207):
            lamps.append(platform(d, x, y, side, index, steel, lamp, rng))

    # Broken seams, patched aggregate and sparse rubble leave the lane readable.
    for i in range(54):
        x = rng.randrange(94, 627)
        y = rng.randrange(28, 1035)
        if i < 15:
            y = rng.choice((182, 393, 611, 818, 988)) + rng.randint(-30, 30)
        path = [(x, y)]
        for _ in range(rng.randint(2, 5)):
            x += rng.randrange(-22, 23)
            y += rng.randrange(3, 15)
            path.append((x, y))
        d.line([(xx+1, yy+2) for xx, yy in path], fill=shade(road, .12), width=1)
        d.line(path, fill=shade(road, -.37), width=rng.choice((1, 1, 2)))
    for _ in range(1700):
        x, y = rng.randrange(WIDTH), rng.randrange(1040)
        base = im.getpixel((x, y))
        d.line((x, y, x+rng.randrange(1, 5), y+rng.choice((0, 0, 1))),
               fill=shade(base, rng.uniform(-.26, .25)), width=1)
    lane_markings(d, index, road, steel, rng)

    puddle_color = (30, 63, 65) if index == 2 else shade(road, -.40)
    for x, y in [(141, 507), (572, 397), (493, 833), (210, 953)]:
        points = [(x-47, y-10), (x-18, y-24), (x+39, y-18), (x+49, y+1),
                  (x+21, y+13), (x-23, y+11), (x-51, y+3)]
        d.polygon(points, fill=puddle_color, outline=shade(road, .15))
        for _ in range(11):
            xx, yy = x+rng.randrange(-30, 26), y+rng.randrange(-13, 6)
            d.line((xx, yy, xx+rng.randrange(4, 19), yy),
                   fill=mix(puddle_color, lamp, rng.uniform(.07, .26)))

    for y in (100, 1008):
        for x in range(114, 615, 34):
            d.line((x, y, x+14, y), fill=shade(steel, -.13), width=2)
    if index in (0, 2, 3):
        for x, y, angle in [(22, 370, -12), (638, 732, 16)]:
            car, pos = vehicle(x, y, shade(steel, -.16), angle)
            im.paste(car, pos, car)

    d.rectangle((0, 1054, WIDTH, HEIGHT), fill=shade(edge, -.27))
    for row in range(1070, HEIGHT, 39):
        for x in range(-49+(row//39%2)*46, WIDTH, 92):
            panel(d, x, row, 91, 37, shade(edge, rng.uniform(-.21, .06)), 2)
    d.rectangle((0, 1037, WIDTH, 1102), fill=shade(edge, -.62))
    for x in range(0, WIDTH, 90):
        panel(d, x+2, 1038, 86, 53, shade(steel, -.21), 6)
        d.rectangle((x+7, 1044, x+80, 1061), fill=shade(steel, -.02))
        d.line((x+8, 1044, x+78, 1044), fill=shade(steel, .4), width=2)
        d.rectangle((x+8, 1065, x+81, 1085), fill=shade(edge, -.48))
        for dx in range(9, 65, 13):
            d.polygon([(x+dx, 1068), (x+dx+7, 1068), (x+dx+16, 1082),
                       (x+dx+9, 1082)], fill=shade(lamp, -.36))
        for dx in (7, 78):
            d.ellipse((x+dx, 1048, x+dx+5, 1053), fill=INK)
        if x not in (270, 360):
            d.line((x+35, 1093, x+54, 1093), fill=lamp, width=2)
            lamps.append((x+44, 1093, 19, lamp))
    d.line((0, 1042, WIDTH, 1042), fill=shade(steel, .24), width=1)
    for x in (255, 463):
        d.line((x-45, 1125, x, 1125, x+13, 1138, x+13, 1192),
               fill=shade(steel, -.43), width=2)
    for x in (288, 430):
        d.line((x, 1103, x, 1175), fill=shade(lamp, -.59), width=3)
    return glow(im, lamps).convert("RGB")


def lane_markings(draw, index, road, steel, rng):
    paint = shade(mix(road, steel, .46), .045)
    seam = shade(road, -.34)
    if index == 1:
        for x in (288, 432):
            draw.line((x, 0, x, 1040), fill=seam, width=6)
            draw.line((x-2, 0, x-2, 1040), fill=paint, width=2)
            for y in range(115, 1010, 36):
                draw.line((x-9, y, x+9, y), fill=seam, width=3)
    elif index == 2:
        for x in (122, 598):
            draw.line((x, 102, x, 1004), fill=shade(road, -.29), width=9)
            for y in range(121, 1000, 64):
                draw.rectangle((x-7, y, x+7, y+12), fill=seam, outline=paint)
    elif index in (3, 4):
        for y in range(130, 1010, 92):
            draw.line((91, y+6, 237, y+6, 257, y, 465, y, 483, y+6, 631, y+6), fill=seam, width=2)
            if index == 4:
                for x in (202, 518):
                    panel(draw, x-10, y-10, 20, 14, shade(road, .015), 1)
                    draw.line((x-5, y-4, x+5, y-4), fill=shade(steel, -.25), width=2)
    if index == 0 or index == 2:
        for y in range(98, 1010, 108):
            for x in (348, 366):
                draw.polygon([(x-2, y), (x+2, y+1), (x+3, y+48), (x-3, y+50)], fill=paint)
                for _ in range(13):
                    xx, yy = x+rng.randint(-3, 3), y+rng.randint(0, 48)
                    draw.point((xx, yy), fill=shade(paint, rng.uniform(-.34, .05)))


def limb(draw, joints, color, width):
    draw.line(joints, fill=INK, width=width+3, joint="curve")
    draw.line(joints, fill=color, width=width, joint="curve")
    draw.line([(x-2, y-1) for x, y in joints], fill=shade(color, .25), width=2)
    x, y = joints[-1]
    draw.ellipse((x-width/2, y-width/2, x+width/2, y+width/2), fill=INK)
    draw.ellipse((x-width/2+1, y-width/2, x+width/2-1, y+width/2-1), fill=shade(color, -.10))


def growths(draw, x, y, width, form, color, accent):
    if form in ("ragged", "claws"):
        return
    if form in ("sacs", "brood"):
        for dx, dy, radius in [(-width+2, -2, 8), (width-1, 1, 9), (-10, -8, 7), (8, -6, 6)]:
            xx, yy = x+dx, y+dy
            draw.ellipse((xx-radius, yy-radius, xx+radius, yy+radius), fill=shade(accent, -.38), outline=INK, width=2)
            draw.arc((xx-radius+3, yy-radius+3, xx+radius-3, yy+radius-3), 180, 290, fill=shade(accent, .28), width=2)
        return
    if form in ("coils", "crystal", "zero"):
        for side in (-1, 1):
            xx = x+width*side
            for shift, length in [(0, 17), (7, 11)]:
                bevel(draw, [(xx-side*6, y+8+shift), (xx+side*4, y-length+shift),
                             (xx+side*9, y+4+shift), (xx+side*4, y+13+shift)], shade(accent, -.21))
                draw.line((xx+side*3, y-length+shift+4, xx, y+7+shift), fill=shade(accent, .36), width=2)
        return
    for side in (-1, 1):
        xx = x+side*width
        spike = 14 if form in ("shield", "gate") else 6
        bevel(draw, [(xx-side*8, y-1), (xx+side*(spike//2), y-9),
                     (xx+side*spike, y+2), (xx+side*8, y+13),
                     (xx-side*9, y+16)], shade(color, .12))
        edge = shade(accent, .11)
        draw.line((xx-side*6, y+2, xx+side*5, y-2, xx+side*(spike-2), y+3), fill=edge, width=2)


def enemy_frame(spec, frame):
    width, torso, lean, reach, outfit, form = FORMS[spec["id"]]
    base = ImageColor.getrgb(outfit)
    accent = ImageColor.getrgb(spec["color"])
    skin = mix(accent, (184, 162, 126), .28)
    phase = frame * math.tau / WALK_FRAMES
    step = math.sin(phase)
    shift = round(math.cos(phase) * 1.4)
    x, y = CELL//2 + shift, 49 + round(abs(step) * 2) - (torso-22)
    image = Image.new("RGBA", (CELL, CELL))
    d = ImageDraw.Draw(image)

    for side in (-1, 1):
        stride = round(step * side * 9)
        hip = (x+side*8, y+18)
        knee = (x+side*(10+abs(stride)//4), y+24+stride*.37)
        toe = (x+side*10+shift, 82+stride)
        limb(d, [hip, knee, toe], shade(base, -.27), 10 + (width > 19) * 2)
        d.line((toe[0]-3, toe[1], toe[0]+3, toe[1]-2), fill=shade(base, .18), width=2)

    for side in (-1, 1):
        swing = round(6*step*side)
        heavy = spec["id"] == "furnace" and side == 1
        shoulder = (x+side*(width-2), y+5)
        elbow = (x+side*(width+4+4*heavy), y+reach*.48+swing*.4)
        fist = (x+side*(width+6+7*heavy)+lean/2, y+reach+swing+lean*.35)
        limb(d, [shoulder, elbow, fist], shade(skin, -.30 if side == 1 else -.12), 9+7*heavy)
        limb(d, [shoulder, elbow], shade(base, .03), 11+7*heavy)
        if heavy or form == "claws":
            for i in range(3):
                fx = fist[0]-5+i*4
                bevel(d, [(fx-1, fist[1]-1), (fx+3, fist[1]), (fx+2, fist[1]+7+3*heavy)], shade(accent, .24))

    outline = [(x-width+4, y-5), (x+width-2, y-7), (x+width, y+4), (x+width-6, y+torso-4),
               (x+3, y+torso), (x-width+6, y+torso-3), (x-width, y+6)]
    bevel(d, outline, base)
    d.polygon([(x-width+2, y+5), (x-8, y+4), (x-2, y+torso-1), (x-width+7, y+torso-3)],
              fill=shade(base, .13))
    d.polygon([(x+6, y-1), (x+width-3, y+4), (x+width-7, y+torso-4), (x+8, y+torso-1)],
              fill=shade(base, -.24))
    d.line((x-width+7, y+torso-3, x+width-8, y+torso-3), fill=shade(base, -.62), width=4)
    d.line((x-3, y+torso-4, x+3, y+torso-4), fill=shade(accent, -.05), width=2)
    growths(d, x, y, width, form, base, accent)

    if form in ("gate", "embers", "coils", "zero"):
        bevel(d, [(x-8, y+7), (x+8, y+7), (x+6, y+14), (x, y+17), (x-5, y+13)], shade(accent, -.44))
        d.line((x-4, y+9, x, y+13, x+4, y+9), fill=shade(accent, .30), width=2)
    else:
        d.line((x-10, y+4, x+8, y+15), fill=shade(base, -.50), width=3)
        d.line((x-9, y+4, x+7, y+14), fill=shade(accent, -.13), width=1)

    head_x = x+lean
    head_y = y-3 + max(0, lean-1)
    radius = 9 + (width >= 20)
    bevel(d, [(head_x-radius+3, head_y-12), (head_x+radius-4, head_y-12),
              (head_x+radius, head_y-8), (head_x+radius, head_y+1),
              (head_x+5, head_y+8), (head_x-6, head_y+7),
              (head_x-radius, head_y+1), (head_x-radius, head_y-7)], skin)
    d.polygon([(head_x-radius+2, head_y-7), (head_x+1, head_y-10),
               (head_x+2, head_y-6), (head_x-radius+2, head_y-2)], fill=shade(skin, .24))
    d.line((head_x-6, head_y, head_x+6, head_y), fill=shade(skin, -.68), width=3)
    for dx in (-5, 3):
        d.line((head_x+dx, head_y, head_x+dx+2, head_y), fill=shade(accent, .36), width=2)
    d.line((head_x-3, head_y+5, head_x+4, head_y+5), fill=shade(skin, -.62))
    return image


def turret_parts():
    base = Image.new("RGBA", (CELL, CELL))
    d = ImageDraw.Draw(base)
    steel = (117, 116, 96)
    d.ellipse((4, 24, 108, 96), fill=(11, 17, 19, 150))
    panel(d, 8, 18, 96, 70, (58, 68, 67), 7)
    panel(d, 14, 21, 84, 61, steel, 5)
    for x in (20, 92):
        for y in (31, 75):
            d.ellipse((x-4, y-3, x+4, y+4), fill=INK)
            d.line((x-1, y-2, x+2, y-2), fill=shade(steel, .36))
    d.ellipse((26, 24, 86, 87), fill=INK)
    d.ellipse((28, 26, 84, 84), fill=(76, 86, 84), outline=shade(steel, .36), width=2)
    d.ellipse((33, 31, 79, 79), fill=(43, 51, 50), outline=INK, width=2)

    head = Image.new("RGBA", (128, 64))
    d = ImageDraw.Draw(head)
    panel(d, 6, 16, 51, 25, (88, 100, 97), 5)
    panel(d, 32, 21, 43, 17, (131, 129, 105), 4)
    panel(d, 58, 25, 60, 10, (102, 118, 115), 3)
    panel(d, 106, 22, 17, 16, (71, 84, 85), 2)
    d.line((81, 28, 104, 28), fill=(179, 184, 158), width=2)
    panel(d, 11, 20, 24, 17, (54, 73, 70), 3)
    for x in (40, 46, 52, 58):
        d.line((x, 24, x, 32), fill=(65, 70, 61), width=2)
    accent = Image.new("RGBA", head.size)
    lights = ImageDraw.Draw(accent)
    lights.rounded_rectangle((15, 24, 29, 29), 2, fill=(255, 255, 255))
    lights.line((109, 26, 119, 26), fill=(255, 255, 255), width=2)
    return {"turret-base": base, "turret-head": head, "turret-accent": accent}


def contact_shadow():
    shadow = Image.new("RGBA", (64, 40))
    ImageDraw.Draw(shadow).ellipse((6, 8, 57, 32), fill=(14, 20, 21, 157))
    return shadow.filter(ImageFilter.GaussianBlur(4))


def write_atlas():
    specs = json.loads((PROJECT / "src" / "data" / "enemies.json").read_text(encoding="utf-8"))
    frames = {
        f"{spec['id']}-{i}": enemy_frame(spec, i)
        for spec in specs for i in range(WALK_FRAMES)
    }
    frames.update(turret_parts())
    frames["contact-shadow"] = contact_shadow()
    stride, columns = 132, 14
    height = math.ceil(len(frames) / columns) * (CELL + 4)
    sheet = Image.new("RGBA", (columns*stride, height))
    data = {"frames": {}, "animations": {}, "meta": {"image": "combat.webp", "scale": "1",
            "size": {"w": sheet.width, "h": sheet.height}}}
    for index, (name, frame) in enumerate(frames.items()):
        x = (index % columns)*stride + 2
        y = (index // columns)*(CELL+4) + 2
        sheet.paste(frame, (x, y))
        data["frames"][name] = {"frame": {"x": x, "y": y, "w": frame.width, "h": frame.height}}
    for spec in specs:
        data["animations"][spec["id"]] = [f"{spec['id']}-{i}" for i in range(WALK_FRAMES)]
    sheet.save(ART / "combat.webp", lossless=True, method=6)
    (ART / "combat.json").write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")


def preview(path):
    specs = json.loads((PROJECT / "src" / "data" / "enemies.json").read_text(encoding="utf-8"))
    image = terrain(0).convert("RGBA")
    for index, (x, y) in enumerate([(290, 382), (455, 508), (218, 592), (374, 660), (435, 778)]):
        spec = specs[(0, 1, 2, 15, 0)[index]]
        size = 1.9 if spec["rank"] == "boss" else 1
        frame = enemy_frame(spec, index)
        frame = frame.resize((round(CELL*size), round(CELL*size)), Image.Resampling.LANCZOS)
        image.alpha_composite(contact_shadow(), (x-32, y+3))
        image.alpha_composite(frame, (x-frame.width//2, y-frame.height//2))
    parts = turret_parts()
    image.alpha_composite(parts["turret-base"], (304, 1024))
    head = parts["turret-head"].copy()
    head.alpha_composite(parts["turret-accent"])
    pivoted = Image.new("RGBA", (204, 204))
    pivoted.alpha_composite(head, (71, 70))
    image.alpha_composite(pivoted.rotate(90), (258, 978))
    image.convert("RGB").save(path, quality=90)


def paint_combat(first_sector=False):
    ART.mkdir(parents=True, exist_ok=True)
    write_atlas()
    for index in range(1 if first_sector else len(PALETTES)):
        terrain(index).save(ART / f"sector-{index+1}.webp", quality=89, method=6)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--first-sector", action="store_true", help="Paint the atlas and only the first arena")
    parser.add_argument("--preview", type=Path, help="Write a battle composition preview")
    args = parser.parse_args()
    if args.preview:
        preview(args.preview)
    else:
        paint_combat(args.first_sector)
