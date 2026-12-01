"""Original top-down enemy sprites for Ashen Front.

Dark contours and a warm upper-left key match the arenas. Bright accents mark
eyes, weak points and active materials. Bodies carry the identifying shapes.
"""

import math

from PIL import Image, ImageColor, ImageDraw

CELL = 112
WALK_FRAMES = 8
SCALE = 3
INK = (23, 26, 29)
KEY = (251, 227, 184)
TIMED_FORMS = {"static", "signal", "zero"}


def mix(a, b, weight):
    return tuple(round(x + (y - x) * weight) for x, y in zip(a, b))


def lit(color, factor):
    return mix(color, KEY if factor >= 0 else INK, abs(factor))


class Sprite:
    def __init__(self, color, frame):
        self.image = Image.new("RGBA", (CELL * SCALE, CELL * SCALE))
        self.draw = ImageDraw.Draw(self.image)
        self.color = ImageColor.getrgb(color)
        self.phase = frame * math.tau / WALK_FRAMES
        self.step = math.sin(self.phase)
        self.sway = math.cos(self.phase)
        self.weight_shift = self.sway * 1.2

    def point(self, x, y):
        return (round((x + self.weight_shift + CELL / 2) * SCALE), round((y + CELL / 2) * SCALE))

    def line(self, points, color, width=1.4):
        self.draw.line([self.point(*p) for p in points], fill=color, width=round(width * SCALE), joint="curve")

    def plate(self, points, color, edge=INK):
        self.draw.polygon([self.point(*p) for p in points], fill=color, outline=edge, width=round(1.5 * SCALE))
        self.line(points[:2], lit(color, .41))

    def oval(self, x, y, rx, ry, color, edge=INK):
        box = (*self.point(x - rx, y - ry), *self.point(x + rx, y + ry))
        self.draw.ellipse(box, fill=color, outline=edge, width=round(1.5 * SCALE))

    def flesh(self, x, y, rx, ry, color):
        self.oval(x, y, rx, ry, color)
        self.oval(x - rx * .24, y - ry * .28, rx * .53, ry * .37, lit(color, .27), None)

    def limb(self, points, color, width):
        self.line(points, INK, width + 3)
        self.line(points, color, width)
        self.line([(x - 1, y - 1) for x, y in points], lit(color, .29), 1.3)

    def joint(self, x, y, radius, color, core):
        self.oval(x, y, radius, radius, color)
        self.oval(x - 1, y - 1, radius * .40, radius * .40, core, None)


def drifter(p):
    c, s, b = p.color, p.step, p.sway * 2
    p.limb([(-8, 12), (-13, 23 - s * 6), (-17, 32 - s * 7)], (78, 89, 68), 10)
    p.limb([(6, 12), (10, 24 + s * 5), (13, 32 + s * 6)], (83, 87, 64), 10)
    p.limb([(-12, -7), (-23, 9), (-23 + s * 2, 25)], lit(c, -.28), 7)
    p.limb([(12, -8), (24, 0), (22, 15 + s * 4)], lit(c, -.16), 8)
    p.plate([(-15, -12), (10, -15), (17, -4), (11, 20), (4, 16), (-7, 23), (-16, 14)], (105, 108, 74))
    p.line([(-10, -8), (0, 5), (10, 4)], (166, 145, 101), 3)
    p.plate([(-12 + b, -30), (2 + b, -31), (10 + b, -20), (7 + b, -8), (-4 + b, -7), (-12 + b, -16)], lit(c, .19))
    p.line([(-7 + b, -16), (4 + b, -17)], INK, 3)
    p.oval(b, -17, 1.7, 1.4, KEY, None)


def runner(p):
    c, s = p.color, p.step
    p.limb([(-3, -17), (9, -25), (7 + s * 5, -41)], lit(c, -.24), 6)
    for side in (-1, 1):
        t = s * side * 9
        p.limb([(side * 7, -12), (side * 16, -8 - t), (side * 21, 5 - t)], lit(c, -.16), 7)
        p.limb([(side * 9, 3), (side * 19, 12 + t), (side * 12, 27 + t)], lit(c, .03), 8)
    p.plate([(-10, -23), (8, -25), (15, -9), (16, 8), (8, 19), (-8, 19), (-16, 3)], lit(c, -.16))
    p.plate([(-8, -16), (0, -19), (7, -5), (4, 9), (-3, 11)], lit(c, .31))
    p.plate([(-13, 2), (-16, -9), (-6, -3), (7, -3), (16, -9), (13, 12), (7, 24), (-5, 24)], lit(c, .10))
    p.plate([(-6, 18), (3, 15), (8, 22), (3, 28), (-5, 26)], lit(c, -.45))
    p.line([(-9, 12), (-5, 13), (6, 13), (10, 11)], (239, 190, 97), 2.1)


def bulwark(p):
    s, c = p.step, p.color
    p.limb([(-12, 10), (-14, 24 - s * 6), (-17, 35 - s * 6)], lit(c, -.45), 13)
    p.limb([(14, 8), (18, 21 + s * 6), (17, 34 + s * 6)], lit(c, -.40), 13)
    p.plate([(-15, -22), (18, -25), (30, -12), (26, 15), (13, 24), (-12, 22), (-21, 4)], lit(c, -.29))
    p.plate([(9, -18), (24, -19), (32, -7), (26, 6), (13, 2), (7, -9)], lit(c, .14))
    p.plate([(-8, -21), (10, -21), (17, -10), (10, 4), (-7, 4), (-13, -7)], lit(c, .26))
    p.line([(-6, -6), (10, -6)], (48, 66, 67), 3.4)
    x, y = -26, 6 + s * 3
    p.plate([(x-10,y-21),(x+10,y-25),(x+20,y-8),(x+15,y+19),(x+3,y+31),(x-13,y+18),(x-16,y-1)], (97, 122, 118))
    p.plate([(x-7,y-13),(x+6,y-16),(x+13,y-7),(x+10,y+13),(x-1,y+21),(x-8,y+12)], (157, 169, 147))
    p.line([(x-7,y+12),(x+3,y+1),(x+9,y+3)], (60, 83, 83), 2.4)


def cinder(p):
    s, c = p.step, p.color
    ash, ember = (78, 57, 52), (250, 138, 63)
    p.limb([(-9, 10), (-14, 20), (-20, 35 - s * 7)], ash, 10)
    p.limb([(8, 10), (13, 20), (18, 35 + s * 7)], ash, 10)
    p.limb([(-15, -7), (-26, 5), (-26, 24 + s * 3)], lit(c, -.36), 9)
    p.limb([(13, -3), (23, 5), (26, 21 - s * 3)], ash, 10)
    p.plate([(-21, 1), (-16, -17), (-5, -13), (-2, -33), (9, -21), (18, -27), (24, -6), (24, 9), (14, 21), (-9, 23)], ash)
    p.plate([(-13, -10), (8, -15), (18, -4), (12, 9), (6, 6), (-2, 19), (-13, 13), (-8, 1)], lit(c, -.40))
    p.line([(-7, -12), (0, -4), (-5, 2), (3, 8), (-2, 17)], ember, 3.2)
    p.plate([(0, -25), (11, -28), (17, -17), (10, -8), (-2, -14)], lit(c, -.33))
    p.line([(4, -17), (11, -18)], (255, 203, 110), 2.5)
    for i, (x, y) in enumerate([(-14,-25),(6,-38),(20,-32)]):
        p.oval(x + p.sway * 3, y - (i+1) * abs(s) * 3, 1.9, 2.1, ember, None)


def legs(p, rows, middle, tips, color, width):
    for i, y in enumerate(rows):
        for side in (-1, 1):
            swing = math.sin(p.phase + i * 2.6 + (side == 1) * math.pi) * 8
            p.limb([(side * 11, y), (side * middle[i], y - 5 + swing * .4),
                    (side * tips[i], y + 13 + swing)], color, width)


def frost(p):
    c = p.color
    legs(p, [-16, 0, 12], [23, 24, 22], [35, 36, 27], lit(c, -.27), 5)
    p.plate([(-15,-16),(0,-30),(18,-15),(17,13),(6,23),(-9,20),(-19,4)], (68, 103, 123))
    for x, y, w, h in [(-13,-12,11,20),(1,-19,15,25),(14,-3,11,19),(-6,0,11,22)]:
        p.plate([(x-w,y+6),(x-4,y-h),(x+w,y-6),(x+w-2,y+7),(x,y+14)], lit(c, .17))
        p.line([(x-4,y-h+2),(x-2,y+5),(x+w-2,y+7)], (193, 236, 231), 1.7)
    p.plate([(-10,9),(7,8),(14,19),(7,27),(-6,27),(-12,19)], lit(c, -.28))
    p.line([(-7, 19), (8, 19)], (182, 244, 248), 2.6)


def spitter(p):
    c, b = p.color, p.step * 3
    legs(p, [-6, 11], [25, 27], [34, 38], (102, 113, 62), 7)
    p.flesh(0, -11, 23 - b * .35, 23 + b * .40, lit(c, -.27))
    for x, y in [(-11,-23),(3,-28),(12,-17),(-17,-7)]:
        p.oval(x, y, 4.6, 5.2, lit(c, .12), lit(c, -.62))
    p.flesh(0, 11 + b, 21, 13, (133, 147, 81))
    p.oval(0, 21 + b, 14, 11, (61, 76, 46))
    p.oval(0, 23 + b, 6, 5.5, (202, 231, 108), None)
    for x in (-13, 13):
        p.oval(x, 11 + b, 3.8, 3.1, KEY)


def split(p):
    c, b = p.color, p.step * 4
    for side in (-1, 1):
        p.limb([(side * 8, -3), (side * 30, -10 + side * b), (side * 40, -1 + side * b)], lit(c, -.35), 7)
        p.limb([(side * 14, 5), (side * 26, 18 - side * b), (side * 32, 25 - side * b)], lit(c, -.29), 8)
    p.flesh(0, -2, 22, 14, lit(c, -.34))
    for side in (-1, 1):
        x, y = side * 14, -9 + side * b
        p.flesh(x, y, 19, 22, lit(c, -.17 if side == 1 else .02))
        p.line([(x - 8, y - 9), (x - 5, y), (x - 11, y + 8)], lit(c, .41), 2)
        p.oval(x, y + 15, 6, 4, (80, 49, 67))
        p.oval(x - 1, y + 15, 2.2, 1.8, (255, 194, 201), None)


def static(p):
    c, b = p.color, p.step * 3
    for i, x in enumerate((-22, 1, 22)):
        p.limb([(x * .6, 0), (x * 1.15, 14), (x + p.sway * 6, 28 - i * 4)], (84, 79, 114), 5)
    p.plate([(-24,-14+b),(-10,-30+b),(11,-29+b),(24,-13+b),(23,9+b),(9,21+b),(-13,20+b),(-26,6+b)], (106, 100, 143))
    p.oval(0, -4 + b, 15, 16, (62, 57, 89))
    p.oval(0, -4 + b, 8 + abs(b) * .65, 12, lit(c, .32))
    for side in (-1, 1):
        x = side * 22
        p.joint(x, -9 + b, 5.5, (104, 97, 140), (221, 199, 249))
        if p.sway * side >= -.2:
            p.line([(x,-11+b),(x+side*7,-21+b),(x+side*8,-13+b),(x+side*15,-25+b)], (215, 196, 247), 1.7)


def shield(p):
    c = p.color
    legs(p, [-12, 13], [28, 27], [36, 35], lit(c, -.34), 10)
    p.plate([(-29,-19),(-12,-29),(16,-27),(33,-12),(35,9),(22,20),(-23,20),(-34,6)], (110, 119, 82))
    for x, y in [(-20,-9),(16,-12),(-23,4),(20,4)]:
        p.plate([(x-9,y),(x-3,y-10),(x+9,y-5),(x+10,y+5),(x,y+10)], lit(c, -.10))
    for y in [-23, -12, -1, 10]:
        p.plate([(-9,y+5),(0,y-10),(9,y+3),(2,y+9)], lit(c, .17))
    p.plate([(-15,16),(13,15),(18,24),(9,32),(-8,31),(-17,24)], (94, 106, 69))
    p.line([(-9,25),(8,25)], (229, 210, 120), 2.3)


def lurker(p):
    c, s = p.color, p.step
    legs(p, [-19, -5], [25, 26], [33, 36], lit(c, -.37), 5)
    for side in (-1, 1):
        lift = side * s * 6
        p.limb([(side*10,1),(side*26,2+lift),(side*30,18+lift)], lit(c, -.17), 7)
        p.plate([(side*27,8+lift),(side*38,18+lift),(side*30,37+lift),
                 (side*21,31+lift),(side*28,25+lift),(side*23,16+lift)], lit(c, .15))
    p.plate([(-8,-30),(7,-31),(14,-17),(12,7),(7,17),(-8,18),(-14,5),(-14,-17)], lit(c, -.22))
    p.line([(-5,-23),(2,-13),(-4,2)], lit(c, .42), 3)
    p.plate([(-11,3), (10,4), (13,13), (4,23), (-5,22), (-13,13)], lit(c, .10))
    p.line([(-7,14),(-3,16),(4,16),(8,13)], (249, 197, 114), 2)


def leech(p):
    c = p.color
    for i in range(5):
        x = math.sin(p.phase + i * .88) * (11 - i * 1.3)
        y = -27 + i * 11
        p.flesh(x, y, 9 + i * 1.7, 10 + i * .7, lit(c, -.40 + i * .045))
    x = p.step * 5
    for side in (-1, 1):
        p.limb([(x + side * 12, 13), (x + side * 22, 22 + p.sway * 4), (x + side * 26, 31 + p.sway * 3)], lit(c, -.21), 4)
    p.flesh(x, 25, 19, 14, lit(c, .03))
    p.oval(x, 30, 12, 8 + p.sway * 2, (64, 36, 52))
    for strike in (-7, 0, 7):
        p.oval(x + strike, 28, 1.8, 2.3, (236, 197, 173), None)


def husk(p):
    c, s = p.color, p.step
    for side in (-1, 1):
        p.limb([(side*8, 15),(side*15,25+s*side*6),(side*17,38+s*side*6)], (120, 133, 130), 7)
        p.limb([(side*14,-13),(side*26,5+s*side*5),(side*26,23+s*side*5)], lit(c, -.20), 7)
        p.plate([(side*11,-18),(side*24,-17),(side*29,-6),(side*23,0),(side*14,-6)], lit(c, .27))
    p.plate([(-16,-14),(15,-14),(13,8),(7,21),(-7,21),(-13,8)], (76, 88, 88))
    p.oval(0, 0, 8, 15, (33, 40, 41))
    for y in (-8,0,8):
        p.line([(-12,y-3),(-6,y),(5,y+1),(12,y-3)], lit(c, .34), 2.5)
    p.plate([(-7,-38),(7,-38),(11,-28),(7,-16),(-7,-16),(-12,-27)], lit(c, .32))
    p.line([(-6,-25),(6,-25)], (68, 79, 83), 3.5)


def alpha(p):
    c, s = p.color, p.step
    for side in (-1, 1):
        lift = s * side * 8
        p.limb([(side*12,4),(side*21,16-lift),(side*15,35-lift)], lit(c, -.32), 13)
        p.limb([(side*16,-9),(side*32,4+lift),(side*30,22+lift)], lit(c, -.07), 15)
        p.plate([(side*25,15+lift),(side*36,18+lift),(side*34,31+lift),(side*29,26+lift),(side*25,29+lift)], (201, 169, 123))
    p.plate([(-24,-17),(-13,-28),(12,-27),(25,-17),(25,3),(12,17),(-11,16),(-25,3)], (135, 86, 65))
    p.plate([(-19,-9),(-25,-29),(-11,-17),(8,-20),(20,-34),(22,-12),(17,2),(9,10),(-12,8)], lit(c, .12))
    p.plate([(-11,-2),(11,-3),(14,9),(6,17),(-8,16),(-14,8)], (108, 62, 57))
    p.line([(-13,-5),(-7,-2),(8,-2),(14,-6)], (255, 207, 126), 2.7)


def warden(p):
    c = p.color
    legs(p, [-11, 12], [29, 30], [39, 40], lit(c, -.45), 13)
    p.plate([(-29,-20),(-12,-30),(15,-30),(30,-17),(28,16),(11,25),(-14,25),(-30,13)], (92, 121, 119))
    p.plate([(-17,-23),(13,-24),(22,-8),(16,7),(-14,7),(-22,-8)], lit(c, .05))
    p.line([(-12,-15),(11,-16),(15,-7),(-11,-6)], lit(c, .36), 2.3)
    for side in (-1, 1):
        p.plate([(side*8, 1),(side*31,-9),(side*41,3),(side*40,20),(side*25,33),(side*8,23)], lit(c, .18))
        p.line([(side*13,8),(side*28,5),(side*34,10),(side*24,17)], (80, 114, 110), 3)
    p.plate([(-10,9),(9,9),(14,19),(8,28),(-8,28),(-13,19)], (72, 97, 97))
    p.line([(-5,19),(5,19)], (223, 218, 150), 2.6)


def oracle(p):
    c = p.color
    legs(p, [-22, -7, 7, 16], [28, 31, 33, 29], [42, 46, 45, 40], (118, 89, 75), 5)
    p.flesh(0, -13, 24, 24, (129, 104, 91))
    for x, y, r in [(-12,-18,8),(2,-26,7),(12,-15,8),(-2,-11,7),(-13,-5,6),(11,-1,6)]:
        p.flesh(x, y + p.step * 1.6, r, r * 1.20, lit(c, .20))
        p.oval(x + 2, y + 1, 1.8, 2, (141, 86, 84), None)
    p.plate([(-18,0),(17,0),(21,16),(11,28),(-10,28),(-20,17)], (132, 97, 78))
    for x in (-12,-4,4,12):
        p.oval(x, 15, 2.7, 2.5, (246, 167, 99))


def gate(p):
    c, s = p.color, p.step
    for side in (-1, 1):
        p.limb([(side*15,14),(side*20,27+s*side*6),(side*21,36+s*side*6)], (111, 83, 63), 14)
        p.plate([(side*17,-19),(side*43,-16),(side*47,-1),(side*39,18+s*side*4),(side*24,15),(side*19,1)], (142, 107, 76))
        p.line([(side*30,-10),(side*38,-8),(side*35,8+s*side*4)], (205, 152, 99), 3)
    p.plate([(-28,-12),(-25,-30),(-12,-42),(13,-42),(27,-28),(29,-8),(21,19),(8,27),(-12,27),(-24,15)], (147, 111, 77))
    p.plate([(-19,-19),(19,-19),(17,16),(0,22),(-16,15)], (77, 64, 59))
    for x in (-12,-4,4,12):
        p.line([(x,-15),(x,11)], lit(c, -.07), 3.7)
    p.plate([(-14,-33),(10,-35),(16,-25),(9,-15),(-8,-14),(-16,-23)], lit(c, .20))
    p.line([(-8,-22),(9,-22)], (246, 194, 103), 2.9)


def furnace(p):
    c, s = p.color, p.step
    p.limb([(-9,10),(-18,25-s*7),(-19,34-s*6)], (124, 75, 57), 14)
    p.limb([(11,13),(20,24+s*7),(20,35+s*6)], (112, 70, 56), 16)
    p.plate([(-28,-9),(-26,-27),(-12,-34),(8,-29),(25,-16),(30,6),(11,26),(-14,24),(-29,10)], (124, 76, 57))
    p.plate([(-16,-13),(-8,-24),(11,-21),(20,-7),(15,17),(-13,17),(-20,6)], (94, 60, 51))
    for y in (-9,-2,5,12):
        p.line([(-13,y),(12,y-1)], lit(c, .31 + abs(s) * .24), 3)
    p.plate([(-23,-12),(-38,-22),(-45,-15),(-42,8),(-28,11),(-21,2)], (141, 87, 62))
    y = s * 6
    p.plate([(21,-22+y),(40,-28+y),(48,-16+y),(46,14+y),(34,28+y),(20,19+y),(19,-3+y)], (154, 87, 58))
    p.line([(27,-13+y),(39,-15+y),(40,0+y),(32,15+y)], (244, 139, 74), 4)
    p.plate([(-10,-30),(8,-33),(13,-22),(4,-12),(-9,-17)], lit(c, .13))
    p.line([(-7,-21),(7,-22)], (253, 199, 104), 2.5)


def mire(p):
    c, s = p.color, p.step
    legs(p, [-4, 14], [31, 30], [47, 42], (113, 123, 69), 10)
    p.flesh(0, 12, 24, 20, (120, 114, 69))
    p.plate([(-43,-4),(-38,-20),(-24,-33),(5,-39),(31,-31),(43,-16),(45,-4),(31,6),(-26,9)], (126, 143, 78))
    p.plate([(-38,-5),(-28,-22),(-10,-31),(13,-32),(25,-21),(19,-10),(-4,0)], (161, 164, 99))
    for x,y,r in [(-23,-17,7),(-7,-25,6),(13,-22,8),(30,-12,6),(0,-7,5)]:
        p.oval(x, y, r, r * .67, lit(c, .16))
    p.line([(-21,9),(-10,13),(0,10+s*2),(11,13),(21,8)], (216, 189, 113), 3)
    for x in (-10, 9):
        p.oval(x, 19, 3.5, 3, (203, 234, 123))


def signal(p):
    c = p.color
    for side in (-1, 1):
        t = p.step * side * 5
        p.limb([(side*6,-1),(side*26,4+t),(side*39,22+t),(side*43,35+t)], (111, 106, 138), 8)
        p.joint(side*36, 22+t, 5, (102, 91, 131), c)
    p.limb([(0,5),(8,20),(-3+p.sway*5,39)], (99, 94, 124), 9)
    p.plate([(-10,-30),(6,-31),(15,4),(9,20),(-10,20),(-15,5)], (98, 87, 130))
    for y, width in [(-29,13),(-21,22),(-12,26),(1,22)]:
        p.oval(0, y, width, 5.4, (108, 92, 144))
        p.line([(-width+2,y-1),(width-2,y-1)], lit(c, .22), 2.1)
    p.plate([(-2,-47),(4,-45),(7,-27),(-5,-26)], lit(c, -.05))
    x = 18 * p.sway
    p.line([(2,-43),(x*.55,-34),(x*.60,-38),(x,-27)], (230, 209, 249), 2.2)
    p.joint(0, 11, 6, (71, 65, 107), (242, 209, 255))


def winter(p):
    c, s = p.color, p.step
    for side in (-1, 1):
        y = 19 + s * side * 6
        p.plate([(side*4, 5),(side*26,2),(side*35,y),(side*31,y+16),(side*13,y+19),(side*8,y)], (101, 141, 157))
    p.plate([(-31,-15),(-20,-31),(-9,-24),(4,-39),(15,-26),(30,-32),(36,-13),(25,13),(5,20),(-23,15)], (103, 151, 171))
    p.plate([(-20,-27),(-9,-26),(-1,-10),(-7,4),(-24,1),(-30,-12)], lit(c, .14))
    p.plate([(16,-21),(30,-23),(44,-9),(45,11-s*4),(31,23-s*4),(15,7)], (151, 196, 206))
    p.plate([(-24,-11),(-38,-19),(-46,-2),(-37,17+s*4),(-20,13)], (140, 184, 201))
    p.plate([(-13,-16),(0,-35),(15,-17),(12,-1),(3,11),(-10,6)], (174, 212, 217))
    p.line([(-7,-7),(7,-9)], (91, 140, 175), 3.2)


def zero(p):
    c, s = p.color, p.step
    b = s * 4
    for i, (x, y) in enumerate([(-37,-26),(-43,6),(-30,32),(29,29),(43,7),(36,-27)]):
        ripple = math.sin(p.phase + i * .9) * 6
        p.limb([(x*.28,y*.36+b),(x*.62,y*.70+b+ripple*.4),(x,y+ripple)], (137, 77, 77), 7)
        p.plate([(x-4,y+ripple-4),(x+6,y+ripple),(x+4,y+ripple+5),(x-6,y+ripple+4)], (149, 104, 92))
    p.plate([(-9,-39+b),(11,-40+b),(23,-21+b),(26,6+b),(9,29+b),(-10,27+b),(-25,4+b),(-20,-23+b)], (139, 83, 79))
    p.plate([(-7,-34+b),(8,-34+b),(17,-18+b),(17,3+b),(5,22+b),(-8,16+b),(-16,-3+b),(-13,-21+b)], lit(c, .25))
    p.oval(0, -5+b, 9 + abs(s) * 2, 18, (247, 194, 152))
    p.oval(-2, -9+b, 3.8, 10, (255, 229, 185), None)
    p.line([(-14,-9+b),(-8,-6+b),(-12,2+b),(-6,11+b)], (131, 70, 66), 2.2)
    p.line([(15,-18+b),(11,-10+b),(14,-1+b),(8,9+b)], (151, 81, 69), 2.2)


FORMS = {
    "drifter": drifter, "runner": runner, "bulwark": bulwark, "cinder": cinder,
    "frost": frost, "spitter": spitter, "split": split, "static": static,
    "shield": shield, "lurker": lurker, "leech": leech, "husk": husk,
    "alpha": alpha, "warden": warden, "oracle": oracle, "gate": gate,
    "furnace": furnace, "mire": mire, "signal": signal, "winter": winter, "zero": zero,
}


def enemy_frame(spec, frame):
    sprite = Sprite(spec["color"], frame)
    FORMS[spec["id"]](sprite)
    return sprite.image.resize((CELL, CELL), Image.Resampling.BOX)
