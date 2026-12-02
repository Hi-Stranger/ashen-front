"""Paint the original 2.5D zombie sprites for Ashen Front.

The camera looks down the street. All forms face the barricade, with a pale
face and exposed hands above dirty fabric. Each enemy has its own anatomy
and motion. The atlas retains the existing enemy IDs and eight poses.
"""

import math
from dataclasses import dataclass

from PIL import Image, ImageColor, ImageDraw

from animation_paint import paint, silhouette

CELL = 112
WALK_FRAMES = 8
SCALE = 3
INK = (32, 29, 38)
LIGHT = (244, 224, 198)
BLOOD = (91, 45, 43)
TEETH = (225, 221, 197)
TIMED_FORMS = {"static", "signal", "zero"}
VARIANTS = {
    "drifter": ["drifter-longcoat", "drifter-worker"],
    "runner": ["runner-hood", "runner-tracksuit"],
}


@dataclass(frozen=True)
class Look:
    coat: str
    pants: str
    skin: str
    gear: str = ""
    hair: str = "#483931"


LOOKS = {
    "drifter": Look("#657c77", "#524d4a", "#83b6ad", hair="#473a30"),
    "drifter-longcoat": Look("#716c53", "#4c5350", "#9bbbab", "parka"),
    "drifter-worker": Look("#727f69", "#3d494d", "#88a397", "apron"),
    "runner": Look("#ad5843", "#354044", "#9ec4b0", hair="#352b29"),
    "runner-hood": Look("#85574a", "#474244", "#819e94", "hoodie"),
    "runner-tracksuit": Look("#a96849", "#4f4541", "#a4c4b2", "stripes"),
    "bulwark": Look("#77744e", "#474943", "#a6b5a0", "harness"),
    "cinder": Look("#6c5147", "#443d3a", "#a88a82", "burn", "#392e2c"),
    "frost": Look("#657985", "#3f4e58", "#a5cbd1", "frost"),
    "spitter": Look("#7d8759", "#545144", "#a4c793", "throat"),
    "split": Look("#8b6d73", "#45404b", "#bc9b9b", "split"),
    "static": Look("#6c6382", "#403d53", "#b3b1cf", "wire"),
    "shield": Look("#777b51", "#565040", "#a0b2a3", "shield"),
    "lurker": Look("#846455", "#3b3d36", "#a9a3a0", hair="#603d2e"),
    "leech": Look("#a5977f", "#524149", "#b9afa7", "medic", "#643b32"),
    "husk": Look("#838780", "#4c5655", "#c2c2b6", "harness"),
    "alpha": Look("#985748", "#4a423b", "#aa9184", "stripes"),
    "warden": Look("#566b67", "#414947", "#8ea9a5", "riot"),
    "oracle": Look("#8b7862", "#57464a", "#b5a994", "split"),
    "gate": Look("#7c6351", "#494440", "#b1a286", "chain"),
    "furnace": Look("#824f42", "#483d3b", "#bb8b7b", "burn"),
    "mire": Look("#727b47", "#4c5140", "#a7c785", "throat"),
    "signal": Look("#766587", "#454250", "#b2b2ca", "wire"),
    "winter": Look("#718d9a", "#475d66", "#a5ced1", "frost"),
    "zero": Look("#90645e", "#564047", "#d2b8b1", "patient", "#705049"),
}


@dataclass(frozen=True)
class Anatomy:
    # Positions in atlas pixels. Limbs are listed left then right.
    head: tuple
    torso: tuple
    shoulders: tuple
    elbows: tuple
    hands: tuple
    knees: tuple
    feet: tuple
    stride: float
    swing: float
    face: str
    arm_widths: tuple = (1, 1)
    leg_width: float = 1


ANATOMY = {
    "drifter": Anatomy((-5,-25,1.13,1.13,-3), (0,-3,.74,1.12),
        ((-10,-11),(12,-15)), ((-19,2),(23,-5)), ((-15,22),(11,21)),
        ((-8,19),(7,15)), ((-13,38),(8,34)), 7, .70, "bob", (.78,.85), .74),
    "drifter-longcoat": Anatomy((3,-29,.97,1.10,4), (0,-1,.85,1.37),
        ((-13,-16),(14,-16)), ((-26,-3),(24,-7)), ((-32,10),(19,13)),
        ((-9,21),(10,22)), ((-11,37),(12,36)), 5, .40, "hood", (.73,.81), .7),
    "drifter-worker": Anatomy((4,-18,1.13,1.02,-2), (1,2,1.12,1.01),
        ((-19,-7),(20,-10)), ((-25,9),(30,7)), ((-26,26),(16,21)),
        ((-13,20),(13,21)), ((-17,32),(15,33)), 5, .58, "cap", (1.11,.96), 1.08),
    "runner": Anatomy((9,-9,.92,.98,4), (-2,-2,.77,.75),
        ((-12,-11),(9,-10)), ((-25,-13),(22,9)), ((-21,2),(8,25)),
        ((-12,14),(15,21)), ((-20,19),(20,31)), 14, .9, "cap", (.69,.72), .78),
    "runner-hood": Anatomy((-5,6,1.02,.98,-3), (0,-8,.89,.70),
        ((-14,-14),(13,-13)), ((-28,-6),(24,-20)), ((-23,14),(28,-10)),
        ((-10,11),(12,16)), ((-14,18),(15,31)), 12, .86, "hood", (.72,.82), .74),
    "runner-tracksuit": Anatomy((6,-22,.95,1.06,5), (0,-4,.74,.97),
        ((-13,-13),(11,-14)), ((-23,4),(21,-4)), ((-11,21),(28,10)),
        ((-9,17),(14,19)), ((-16,35),(16,26)), 11, 1.01, "cracked", (.65,.73), .71),
    "bulwark": Anatomy((2,-27,.85,.86,0), (0,-1,1.35,1.16),
        ((-21,-13),(21,-13)), ((-30,0),(27,2)), ((-25,15),(24,17)),
        ((-15,23),(14,22)), ((-17,33),(16,33)), 5, .30, "respirator", (1.28,1.25), 1.22),
    "cinder": Anatomy((-10,-22,.76,.94,-3), (0,-3,.77,1),
        ((-11,-14),(12,-9)), ((-23,8),(20,3)), ((-24,30),(20,3)),
        ((-6,21),(12,14)), ((-3,38),(15,31)), 6, .55, "charred", (.83,.85), .80),
    "frost": Anatomy((0,-27,1.00,1.05,0), (0,-2,.94,1.10),
        ((-16,-12),(15,-12)), ((-18,6),(17,7)), ((-6,7),(5,9)),
        ((-6,21),(6,22)), ((-6,39),(7,39)), 4, .28, "hood", (.92,.92), .84),
    "spitter": Anatomy((0,1,1.14,1.13,0), (0,-8,.97,1.12),
        ((-14,-17),(15,-17)), ((-26,-7),(26,-7)), ((-31,13),(31,13)),
        ((-7,13),(8,16)), ((-13,32),(13,30)), 2, 1.45, "gullet", (.74,.74), .72),
    "split": Anatomy((9,-24,.83,1.01,1), (1,-2,1.18,.95),
        ((-18,-12),(19,-11)), ((-32,4),(26,-2)), ((-34,24),(23,25)),
        ((-13,18),(8,21)), ((-16,34),(10,37)), 6, .58, "cracked", (.90,1.15), .95),
    "static": Anatomy((3,-30,.66,1.04,2), (0,-6,.56,1.18),
        ((-8,-17),(9,-17)), ((-24,-15),(20,-24)), ((-32,2),(33,-25)),
        ((-4,16),(8,19)), ((-3,33),(15,29)), 3, 1.70, "bandage", (.56,.53), .52),
    "shield": Anatomy((10,-24,.80,.90,2), (1,-1,1.01,1.05),
        ((-14,-10),(18,-12)), ((-23,3),(31,2)), ((-24,14),(33,18)),
        ((-12,20),(12,20)), ((-14,35),(13,35)), 5, .42, "helmet", (1,1.08), 1.05),
    "lurker": Anatomy((4,6,.82,.77,3), (0,-9,.88,.62),
        ((-12,-11),(13,-10)), ((-26,-3),(25,4)), ((-36,23),(33,25)),
        ((-14,-13),(16,-12)), ((-22,-25),(19,-28)), 8, 1.16, "blind", (.88,.96), .78),
    "leech": Anatomy((-4,-32,.78,1.19,-2), (0,3,.74,1.38),
        ((-11,-15),(12,-13)), ((-23,-1),(19,0)), ((-33,11),(30,19)),
        ((-9,21),(8,19)), ((-12,37),(10,36)), 4, .40, "veil", (.67,.68), .66),
    "husk": Anatomy((1,-27,.89,.94,-1), (0,-3,.91,1.17),
        ((-14,-15),(15,-15)), ((-30,0),(30,-1)), ((-18,20),(21,21)),
        ((-10,21),(10,21)), ((-12,39),(12,38)), 5, .74, "skull", (.72,.72), .72),
    "alpha": Anatomy((-5,-2,.99,.92,-4), (-2,-11,1.29,.72),
        ((-19,-15),(20,-15)), ((-33,-8),(29,-3)), ((-34,16),(34,28)),
        ((-11,9),(13,11)), ((-15,27),(18,31)), 9, .92, "jaw", (1.48,1.54), 1.02),
    "warden": Anatomy((-7,-21,.91,.86,-1), (-1,-3,1.22,1.05),
        ((-18,-14),(19,-14)), ((-28,2),(32,0)), ((-29,18),(31,20)),
        ((-13,20),(13,21)), ((-16,36),(16,36)), 4, .36, "visor", (1.30,1.24), 1.16),
    "oracle": Anatomy((10,-10,.73,1.02,2), (2,-4,.93,1.12),
        ((-15,-16),(16,-15)), ((-23,-4),(30,-4)), ((-21,23),(34,16)),
        ((-8,16),(18,14)), ((-12,32),(23,30)), 5, .55, "veil", (.77,.84), .85),
    "gate": Anatomy((0,-16,1.06,.89,0), (0,-3,1.78,1.26),
        ((-25,-17),(25,-17)), ((-37,-3),(37,-3)), ((-36,22),(36,19)),
        ((-16,20),(17,21)), ((-20,35),(21,36)), 5, .45, "jaw", (1.45,1.45), 1.35),
    "furnace": Anatomy((-15,-27,.81,.92,-1), (-10,-1,1.12,1.08),
        ((-26,-11),(9,-13)), ((-32,4),(28,-7)), ((-25,27),(37,8)),
        ((-17,19),(11,17)), ((-19,34),(15,32)), 5, .45, "charred", (1.09,1.75), 1.14),
    "mire": Anatomy((0,0,1.04,.83,0), (0,-5,1.52,1.10),
        ((-23,-12),(23,-11)), ((-34,-1),(35,-1)), ((-34,20),(36,23)),
        ((-14,16),(14,19)), ((-21,31),(21,34)), 4, .70, "gullet", (1.07,1.12), 1.1),
    "signal": Anatomy((3,-24,.78,1.05,0), (0,-6,.83,1.34),
        ((-11,-17),(13,-18)), ((-27,-6),(25,-12)), ((-37,6),(38,-3)),
        ((-10,17),(10,20)), ((-11,39),(11,38)), 4, 1.20, "bandage", (.83,.85), .83),
    "winter": Anatomy((0,-2,.93,.84,0), (0,-7,1.55,1.02),
        ((-22,-15),(22,-15)), ((-34,0),(33,0)), ((-41,14),(39,21)),
        ((-13,19),(13,20)), ((-17,32),(18,33)), 4, .62, "mask", (1.37,1.35), 1.28),
    "zero": Anatomy((0,-33,.70,1.13,0), (0,-5,.62,1.39),
        ((-10,-17),(10,-17)), ((-28,-18),(28,-18)), ((-43,-12),(43,-12)),
        ((-5,15),(8,20)), ((-5,34),(15,29)), 2, 1.60, "blank", (.57,.57), .59),
}

def mix(a, b, amount):
    return tuple(round(x + (y - x) * amount) for x, y in zip(a, b))


def shade(color, amount):
    return mix(color, LIGHT if amount >= 0 else INK, abs(amount))


class Zombie:
    def __init__(self, spec, frame):
        self.look = look = LOOKS[spec["id"]]
        self.kind = spec["id"]
        self.rig = ANATOMY[self.kind]
        self.coat = ImageColor.getrgb(look.coat)
        self.pants = ImageColor.getrgb(look.pants)
        self.skin = ImageColor.getrgb(look.skin)
        self.hair = ImageColor.getrgb(look.hair)
        self.accent = ImageColor.getrgb(spec["color"])
        self.phase = frame * math.tau / WALK_FRAMES
        self.step = math.sin(self.phase)
        self.sway = math.cos(self.phase)
        self.image = Image.new("RGBA", (CELL * SCALE, CELL * SCALE))
        self.draw = ImageDraw.Draw(self.image)

    def point(self, x, y):
        return tuple(round((value + CELL / 2) * SCALE) for value in (x, y))

    def line(self, points, color, width=1):
        self.draw.line([self.point(*p) for p in points], fill=color, width=round(width * SCALE), joint="curve")

    def shape(self, points, color, outline=None, width=1):
        pixels = [self.point(*p) for p in points]
        span = min(max(axis)-min(axis) for axis in zip(*pixels))
        if span < 8:
            self.draw.polygon(pixels, fill=color, outline=outline, width=round(width * SCALE))
            return
        paint(self.image, pixels, color, outline, round(width*SCALE),
              radius=SCALE * (1.35 if outline else .85))

    def oval(self, x, y, rx, ry, color):
        pixels = [self.point(x-rx,y-ry), self.point(x+rx,y+ry)]
        if min(rx,ry) < 2 or color == INK:
            self.draw.ellipse((*pixels[0],*pixels[1]), fill=color)
            return
        paint(self.image, pixels, color, oval=True)

    def segment(self, start, end, start_width, end_width, color):
        x, y = start
        ex, ey = end
        length = max(1, math.hypot(ex - x, ey - y))
        nx, ny = (ey - y) / length, (x - ex) / length
        a = (x + nx * start_width, y + ny * start_width)
        b = (ex + nx * end_width, ey + ny * end_width)
        self.shape([a, b, (ex - nx * end_width, ey - ny * end_width),
                    (x - nx * start_width, y - ny * start_width)], color, INK, 1.1)
        crease = ((a[0]*.77+b[0]*.23, a[1]*.77+b[1]*.23),
                  (a[0]*.31+b[0]*.69, a[1]*.31+b[1]*.69))
        self.line(crease, shade(color, .22), 1.05)

    def leg(self, side, x, y, stride):
        rig = self.rig
        sign = -1 if side == 0 else 1
        cloth = shade(self.pants, .10 if side == 0 else -.21)
        width = rig.leg_width
        tx, ty, sx, sy = rig.torso
        kx, ky = rig.knees[side]
        fx, fy = rig.feet[side]
        knee = (kx + x * .6, ky + stride * .50)
        foot = (fx - self.sway * sign * min(3, rig.stride * .25), fy + stride)
        self.segment((tx + x + sign * 6 * sx, ty + 9 * sy + y), knee, 5.8*width, 4.8*width, cloth)
        self.oval(*knee, 4.4*width, 4.4*width, cloth)
        self.segment(knee, foot, 4.6*width, 3.2*width, shade(cloth, -.12))
        fx, fy = foot
        self.shape([(fx-4*width,fy-3),(fx+3*width,fy-3),(fx+5*width,fy+5),
                    (fx+2*width,fy+8),(fx-5*width,fy+6)], shade(cloth, -.53), INK)
        self.line([(fx-3*width,fy+1),(fx+3*width,fy+1)], shade(cloth, .26), 1.2)

    def arm(self, shoulder, elbow, wrist, side):
        width = self.rig.arm_widths[side]
        coat = shade(self.coat, .06 if side == 0 else -.21)
        skin = shade(self.skin, -.12 if side == 0 else -.31)
        self.segment(shoulder, elbow, 6*width, 4.2*width, coat)
        self.oval(*elbow, 3.9*width, 3.9*width, skin)
        if elbow == wrist:
            self.oval(*elbow, 2.1, 2.6, BLOOD)
            return
        self.segment(elbow, wrist, 4.1*width, 2.9*width, skin)
        x, y = wrist
        if width > 1.3:
            self.oval(x, y+3, 6*width, 5.8*width, INK)
            self.oval(x-1, y+1.5, 4.6*width, 4.5*width, skin)
            self.line([(x-3*width,y),(x+3*width,y-1)], shade(skin,.20), 2)
            return
        fingers = [(-3,-3),(2,-3),(5,2),(4,5),(2,3),(1,8),(-1,8),(-2,5),(-4,6),(-4,1)]
        self.shape([(x+a*width,y+b*min(width,1.15)) for a,b in fingers], skin, INK)
        self.line([(x-1,y-3),(x-2,y),(x-1,y+3)], shade(skin, .42), 1.2)
        self.line([(x-2,y+4),(x-1,y+3),(x+1,y+3)], shade(skin, -.36), .8)

    def body(self, x, y):
        tx, ty, sx, sy = self.rig.torso
        x, y = x + tx, y + ty
        def poly(points, color, outline=None):
            self.shape([(x+a*sx, y+b*sy) for a, b in points], color, outline)

        def mark(points, color, width=1):
            self.line([(x+a*sx, y+b*sy) for a, b in points], color, width)

        c = self.coat
        poly([(-17,-13),(-11,-18),(2,-17),(15,-14),(18,-7),(14,6),(10,14),
              (5,12),(1,17),(-4,13),(-11,16),(-15,9),(-17,0)], c, INK)
        poly([(-16,-12),(-9,-16),(-7,-10),(-12,-3),(-14,6),(-16,1)], shade(c, .31))
        poly([(4,-14),(15,-11),(16,-5),(11,11),(6,13),(4,7),(7,-4)], shade(c, -.33))
        poly([(-6,-14),(5,-15),(7,-10),(1,-1),(-5,-6)], shade(self.skin, -.28), INK)
        mark([(-10,-9),(-7,-4),(-4,0),(-6,7),(-3,13)], shade(c, .32), 1.5)
        mark([(-14,4),(-10,5),(-11,8),(-6,9)], shade(c, -.45), 1.85)
        mark([(4,3),(9,4),(8,7),(12,8)], shade(c, .22), 1.3)
        poly([(-5,7),(-2,4),(0,7),(4,7),(1,11),(1,14),(-3,12)], BLOOD)

        mark([(-13,-11),(-9,-13),(-6,-12)], shade(c,.41), 1.2)
        mark([(8,-4),(11,-2),(14,-3)], shade(c,-.30), 1.05)
        mark([(-9,10),(-8,12),(-6,12)], shade(c,.36), 1.1)
        mark([(4,11),(7,8),(11,9)], shade(c,-.43), 1)
        gear = self.look.gear
        if gear in {"riot", "shield", "harness"}:
            plate = shade(c, -.18)
            poly([(-12,-10),(-7,-7),(6,-7),(11,-11),(12,6),(8,11),(-9,11),(-13,5)], plate, INK)
            mark([(-11,-8),(-8,6),(-5,10)], shade(c, .35), 2.3)
            mark([(9,-8),(7,7),(3,10)], shade(c, .23), 2.5)
            mark([(-5,4),(5,4)], shade(self.accent, -.26), 2)
        elif gear in {"medic", "stripes", "chain", "patient", "apron", "parka", "hoodie"}:
            mark([(-13,-6),(-8,-1),(7,8)], shade(self.accent, .24), 2.9)
            if gear == "medic":
                mark([(6,-3),(12,-3)], TEETH, 2.2)
                mark([(9,-6),(9,0)], TEETH, 2.2)
            elif gear == "chain":
                for a, b in [(-11,-5),(-7,-1),(-3,2),(1,5),(6,8)]:
                    self.oval(x+a,y+b,2.45,1.8,INK)
                    self.oval(x+a-.3,y+b-.35,1.3,.75,shade(self.accent,.26))
            elif gear == "patient":
                poly([(8,-8),(14,-7),(12,-3),(7,-4)], TEETH, INK)
            elif gear == "apron":
                poly([(-5,-11),(4,-10),(8,0),(11,11),(6,16),(-9,13),(-8,3)], shade(c,-.24),INK)
                mark([(-4,-6),(-6,6),(-5,11)], shade(c,.36), 2)
            elif gear in {"parka", "hoodie"}:
                mark([(0,-12),(-2,-3),(0,10),(1,15)], shade(c,.47), 2.1)
        elif gear == "burn":
            poly([(-14,-8),(-9,-10),(-7,-5),(-8,3),(-5,5),(-9,10),(-14,7)], shade(c, -.50))
            mark([(-13,-7),(-10,-3),(-13,1),(-9,5)], shade(self.accent, -.12), 1.7)
            mark([(7,5),(10,1),(13,1)], shade(self.accent, -.25), 1.4)
        elif gear == "frost":
            poly([(-15,-12),(-8,-15),(-4,-9),(-10,-6),(0,-3),(-10,4),(-15,0)], shade(self.accent, .25))
            mark([(10,-11),(13,-8),(9,-5),(13,-2)], shade(self.accent, .40), 2.4)
            if self.kind == "winter":
                poly([(-24,-12),(-21,-23),(-17,-18),(-10,-23),(-8,-12),
                      (-13,-6),(-22,-7)], shade(self.accent, -.12), INK)
                mark([(-21,-20),(-18,-13),(-11,-12)], shade(self.accent,.46), 2.1)
        elif gear == "split":
            for a, b, r in [(-12,-8,5),(-14,-2,4),(-9,3,3),(10,0,4)]:
                self.oval(x+a,y+b,r,r * .8,shade(self.skin,-.28))
                self.oval(x+a-1,y+b-1,r * .55,r * .42,shade(self.accent,.22))
        elif gear == "wire":
            mark([(-14,-10),(-8,-5),(-8,5),(0,11),(6,9),(10,2),(10,-10)], INK, 3)
            mark([(-14,-10),(-8,-5),(-8,5),(0,11),(6,9),(10,2),(10,-10)], self.accent, 1.2)
        elif gear == "throat":
            poly([(-6,-12),(3,-13),(7,-4),(5,2),(-2,5),(-7,-2)], shade(self.skin,-.20), INK)
            mark([(-3,-8),(-1,-2),(-3,1)], shade(self.accent,.18), 2.8)

    def head(self, x, y, sx, sy, tilt, face):
        def points(coords):
            return [(x + a*sx + tilt*b/12, y + b*sy) for a,b in coords]

        def poly(coords, color, outline=None):
            self.shape(points(coords), color, outline)

        def line(coords, color, width=1.3):
            self.line(points(coords), color, width)

        c = self.skin
        if face in {"bob", "veil", "hood"}:
            backing = shade(self.coat, -.40) if face == "hood" else shade(self.hair, -.20)
            poly([(-13,-4),(-10,-13),(1,-16),(10,-11),(13,-2),(11,14),
                  (6,17),(-1,12),(-12,16),(-15,8)], backing, INK)
            line([(-12,1),(-10,-8),(-5,-12)], shade(backing,.34), 2)
        if face == "jaw":
            outline = [(-9,-10),(1,-12),(9,-10),(12,0),(13,7),(8,13),(-7,13),(-13,6),(-12,-3)]
        elif face == "gullet":
            outline = [(-11,-10),(2,-13),(11,-8),(13,1),(10,13),(4,17),(-7,15),(-13,6),(-12,-3)]
        elif face in {"skull", "blank", "bandage"}:
            outline = [(-8,-10),(-2,-13),(5,-12),(9,-8),(10,-2),(6,5),
                       (5,12),(0,15),(-5,10),(-6,5),(-10,0)]
        else:
            outline = [(-8,-9),(-4,-12),(3,-12),(8,-9),(10,-3),(9,3),
                       (6,10),(2,13),(-4,12),(-8,7),(-10,0)]
        poly(outline, c, INK)
        poly([(0,-10),(6,-9),(8,-6),(9,2),(5,10),(1,11),(2,6),(5,2),(3,-1)], shade(c, -.30))
        poly([(-8,-7),(-5,-10),(1,-10),(3,-7),(-4,-5),(-7,-1)], shade(c, .34))
        poly([(-9,1),(-5,1),(-3,4),(-5,8),(-8,6)], shade(c,.20))
        poly([(3,1),(7,0),(8,3),(5,6),(2,5)], shade(c,-.13))
        if face == "blank":
            line([(-4,1),(3,1)], shade(c,-.40), 1.7)
            line([(-2,7),(1,8)], BLOOD, 1.9)
            return
        if face == "bandage":
            for offset in (-8,-2,4):
                poly([(-9,offset),(-3,offset+2),(9,offset-1),(8,offset+3),
                      (-5,offset+5),(-9,offset+3)], shade(c,.19), INK)
            line([(-4,0),(3,-1)], self.accent, 1.6)
            return
        if face in {"cap", "helmet", "visor"}:
            helmet = self.hair if face == "cap" else shade(self.coat,-.35)
            poly([(-11,-2),(-11,-8),(-6,-13),(5,-13),(9,-9),(12,-4),(7,-3)], helmet, INK)
            line([(-9,-6),(-5,-10),(2,-11)], shade(helmet,.37), 2)
            if face == "visor":
                poly([(-10,-3),(9,-4),(9,4),(4,8),(-7,6)], shade(helmet,-.12), INK)
                line([(-7,-1),(-1,0),(6,-1)], shade(self.accent,.19), 2.4)
                line([(1,0),(0,3),(3,6)], shade(helmet,.38), 1.2)
                return
            if face == "cap":
                poly([(-2,-6),(9,-8),(17,-4),(14,-1),(4,-2)], shade(self.coat,.10), INK)
        elif face in {"bob", "veil"}:
            poly([(-10,-5),(-8,-11),(-3,-13),(5,-11),(7,-8),(3,-7),
                  (-5,-3),(-8,2),(-9,8)], shade(self.hair,.12), INK)
            line([(-10,-4),(-7,-10),(-3,-12),(3,-11)], shade(self.hair,.52), 1.4)
            line([(-12,8),(-11,3),(-10,1)], shade(self.hair,.45), 1.2)
        elif face == "charred":
            poly([(-10,-5),(-5,-11),(0,-12),(-2,-5),(1,1),(-3,7),(-8,5)], shade(c,-.65))
            line([(-7,-7),(-4,-4),(-5,0),(-3,3)], shade(self.accent,.30), 1.6)
        elif face == "cracked":
            line([(4,-11),(1,-6),(4,-3),(0,2),(2,6)], BLOOD, 1.9)

        if face in {"mask", "respirator"}:
            poly([(-10,-5),(8,-6),(10,3),(6,10),(-6,10),(-10,4)], shade(self.coat,-.30), INK)
            line([(-7,-2),(-1,-1),(6,-3)], shade(self.accent,.30), 2.3)
            for offset in (-4, 0, 4):
                line([(offset,3),(offset,7)], shade(self.coat,.43), 1.6)
            return
        if face == "blind":
            poly([(-10,-3),(-4,-5),(8,-5),(10,-1),(3,2),(-7,3)], shade(c,-.52), INK)
        else:
            poly([(-8,-3),(-4,-5),(-1,-3),(-.5,0),(-3,2),(-6,1)], shade(c,-.72))
            poly([(1,-2),(5,-4),(8,-3),(7,0),(4,2),(1,1)], shade(c,-.69))
            poly([(-6.8,-2),(-4,-3),(-2.3,-1.5),(-3.4,.5),(-5.8,.3)], TEETH)
            line([(-4,-2),(-4,-.8)], INK, 1.05)
            if face not in {"charred","cracked"}:
                poly([(2.2,-1.6),(5.6,-2.7),(6.6,-1.1),(4.4,.4),(2.5,.1)], shade(TEETH,-.15))
                line([(4.8,-2),(4.8,-.8)], INK, 1.05)
            line([(-.7,-.6),(-1.8,2),(-.2,3)], shade(c,.37), 1.15)
            line([(1.1,2.2),(.2,3.7),(-1.2,3.6)], shade(c,-.48), .95)
        if face == "gullet":
            poly([(-10,4),(-3,2),(7,1),(10,5),(7,13),(1,16),(-6,12)], shade(c,-.65), INK)
            line([(-6,5),(-1,6),(5,4)], shade(self.accent,.41), 2.5)
            line([(2,10),(4,14),(3,19)], self.accent, 2.5)
        elif face in {"jaw", "blind", "skull"}:
            poly([(-8,5),(-4,3),(5,4),(9,7),(4,11),(-4,10)], INK)
            for tooth in (-5,-2,1,4):
                line([(tooth,5),(tooth+1,8)], TEETH, 1.35)
        else:
            poly([(-6,6),(-2,5),(4,5),(5,7),(2,9),(-2,10)], shade(BLOOD,-.34))
            line([(-3,6),(2,6)], TEETH, 1.15)
            line([(-2,10),(1,10),(3,9)], shade(c,.36), 1)
            line([(-6,3),(-6.5,4.3)], shade(c,.44), .9)

    def growth(self, x, y, rx, ry):
        self.oval(x, y, rx+1, ry+1, INK)
        self.oval(x, y, rx, ry, shade(self.coat,-.10))
        self.oval(x-rx*.20,y-ry*.25,rx*.71,ry*.64,shade(self.accent,-.10))
        self.line([(x-rx*.53,y-ry*.33),(x-rx*.18,y-ry*.60),(x+rx*.16,y-ry*.58)],
                  shade(self.accent,.29), 1.8)

    def back_details(self, x, y):
        if self.kind in {"oracle", "mire"}:
            clusters = {
                "oracle": [(-11,-29,13,14),(-24,-22,10,12),(-35,-11,7,10),(-13,-5,10,12)],
                "mire": [(-27,-18,11,15),(-14,-30,13,15),(6,-29,13,16),(24,-21,13,14),(33,-8,10,11)],
            }[self.kind]
            for gx,gy,rx,ry in clusters:
                self.growth(x+gx, y+gy+self.sway*1.2, rx, ry)
        elif self.kind == "signal":
            for side, height in [(-1,30),(1,20)]:
                pole = x + side*18
                self.line([(pole,y-8),(pole+side*4,y-26),(pole+side*2,y-16-height)], INK, 4)
                self.line([(pole+side*2,y-19),(pole+side*2,y-16-height)], self.accent, 1.8)
                self.line([(pole-side*6,y-7-height),(pole+side*9,y-10-height)], shade(self.accent,.34), 2.7)
        elif self.kind == "winter":
            self.shape([(x-41,y-9),(x-32,y-25),(x-23,y-43),(x-18,y-30),(x-7,y-38),
                        (x+1,y-20),(x+15,y-34),(x+25,y-28),(x+36,y-39),
                        (x+44,y-13),(x+26,y-4),(x-24,y+1)], shade(self.accent,-.23), INK, 1.4)
            self.line([(x-36,y-11),(x-24,y-37),(x-24,y-17),(x-8,y-25),
                       (x-3,y-11),(x+18,y-27),(x+21,y-13),(x+37,y-29)], shade(self.accent,.43), 2.5)
        elif self.kind == "zero":
            for side in (-1,1):
                for offset in (0, 8):
                    sway = self.step * 6 * side
                    self.line([(x+side*6,y-14),(x+side*(15+offset),y+3),
                               (x+side*(13+offset)+sway,y+20),(x+side*(23+offset)+sway,y+42-offset)], INK, 4)
                    self.line([(x+side*6,y-14),(x+side*(15+offset),y+3),
                               (x+side*(13+offset)+sway,y+20),(x+side*(23+offset)+sway,y+42-offset)],
                              shade(self.accent,-.18), 2)
        elif self.kind == "leech":
            self.shape([(x-11,y-13),(x+10,y-13),(x+16,y+13),(x+22,y+36),(x+14,y+33),
                        (x+9,y+41),(x+1,y+34),(x-9,y+41),(x-11,y+33),(x-22,y+36),(x-17,y+15)],
                       shade(self.coat,-.21), INK)
            self.line([(x-13,y+12),(x-18,y+32)], shade(self.coat,.24), 2.2)
        elif self.kind == "husk":
            for side in (-1,1):
                for index in range(3):
                    sx, sy = x+side*12, y-17+index*8
                    self.shape([(sx,sy+6),(sx+side*(15-index*2),sy-8),
                                (sx+side*(16-index*2),sy-3),(sx+side*4,sy+8)],
                               shade(self.skin,.16-index*.08), INK)

    def front_details(self, x, y):
        if self.kind == "split":
            self.growth(x-17,y-11,10,11)
            self.head(x-15,y-18,.72,.75,-4,"skull")
        elif self.kind == "shield":
            sx, sy = x-22, y+6-self.step*2
            self.shape([(sx-15,sy-23),(sx+9,sy-25),(sx+16,sy-14),(sx+12,sy+22),
                        (sx+2,sy+29),(sx-15,sy+21),(sx-19,sy-12)], shade(self.coat,-.14), INK, 1.6)
            self.line([(sx-14,sy-16),(sx-11,sy+19),(sx+1,sy+23)], shade(self.coat,.53), 3)
            self.line([(sx-14,sy-11),(sx+11,sy-13)], LIGHT, 3.4)
        elif self.kind == "furnace":
            sx, sy = x+32, y+5+self.sway*3
            self.shape([(sx-13,sy-14),(sx-5,sy-22),(sx+9,sy-18),(sx+16,sy-8),(sx+13,sy+10),
                        (sx+5,sy+22),(sx-10,sy+19),(sx-16,sy+9)], shade(self.skin,-.23), INK, 2)
            self.shape([(sx-12,sy-11),(sx-4,sy-18),(sx+6,sy-15),(sx+11,sy-8),
                        (sx+7,sy+6),(sx-6,sy+9)], shade(self.skin,.07))
            self.line([(sx-7,sy-14),(sx+1,sy-8),(sx-4,sy-2),(sx+3,sy+2),(sx-1,sy+13)],
                      shade(self.accent,.32), 3.4)
        elif self.kind == "warden":
            for side in (-1,1):
                sx, sy = x+side*26, y-8+side*self.step*2
                self.shape([(sx-side*6,sy-11),(sx+side*7,sy-12),(sx+side*14,sy-5),
                            (sx+side*11,sy+7),(sx+side*3,sy+10),(sx-side*7,sy+4)],
                           shade(self.coat,-.05),INK,1.7)
                self.line([(sx-side*4,sy-8),(sx+side*7,sy-8),(sx+side*10,sy-5)],
                          shade(self.accent,.21),2.5)
        elif self.kind == "gate":
            for side in (-1, 1):
                sx = x + side*27
                self.shape([(sx-side*7,y-16),(sx-side*3,y-27),(sx+side*7,y-25),
                            (sx+side*12,y-17),(sx+side*5,y-10),(sx-side*6,y-11)],
                           shade(self.coat,-.15), INK, 1.5)
                self.line([(sx-side*2,y-24),(sx+side*6,y-22)], shade(self.accent,.26), 2.8)
            for i in range(-4, 5):
                cx = x + i*6
                cy = y + 14 + (4-abs(i))*2 + i*self.step*.8
                self.oval(cx,cy,4.1,3.1,INK)
                self.oval(cx,cy-.35,2.6,1.6,shade(self.accent,.30))
                self.oval(cx,cy+.4,1.35,.75,shade(self.coat,-.49))
        elif self.kind == "drifter":
            self.shape([(x-3,y-16),(x+3,y-13),(x+2,y+4),(x-4,y+8),(x-7,y+4)],
                       shade(self.coat,.30),INK)
        elif self.kind == "runner":
            self.line([(x-11,y-6),(x-7,y+5),(x+6,y+6)], shade(self.accent,.55), 3.0)

    def paint(self):
        rig = self.rig
        x = self.sway * (1.1 if rig.leg_width > 1.1 else 2)
        y = abs(self.step) * (2.5 if self.kind in {"runner","lurker"} else 1.4)
        if self.kind in TIMED_FORMS or self.kind == "spitter":
            y = self.step * 2.5
        stride = self.step * rig.stride
        far = 0 if stride > 0 else 1
        self.back_details(x, y)
        for side in (far, 1-far):
            self.leg(side, x, y, stride if side else -stride)

        def draw_arm(side):
            swing = (stride if side == 0 else -stride) * rig.swing
            sx, sy = rig.shoulders[side]
            ex, ey = rig.elbows[side]
            wx, wy = rig.hands[side]
            elbow = (x+ex, y+ey+swing*.65)
            wrist = (x+wx, y+wy+swing)
            if (wx,wy) == (ex,ey):
                wrist = elbow
            self.arm((x+sx,y+sy), elbow, wrist, side)

        draw_arm(far)
        self.body(x, y)
        draw_arm(1-far)
        self.front_details(x, y)
        hx, hy, sx, sy, tilt = rig.head
        self.head(x+hx, y+hy, sx, sy, tilt+self.sway*1.6, rig.face)
        return silhouette(self.image, INK).resize((CELL, CELL), Image.Resampling.LANCZOS)


def enemy_frame(spec, frame, variant=None):
    return Zombie(spec if variant is None else {**spec, "id": variant}, frame).paint()
