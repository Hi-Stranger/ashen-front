"""Paint compact inventory portraits from the game's original combat silhouettes."""

import math
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "public" / "art" / "skills"
SIZE = (96, 62)
SCALE = 3
INK = "#111c22"
GOLD = "#efc58a"
ICE = "#a2edff"
FIRE = "#ff9d53"
ARC = "#b4a3ff"
WIND = "#bcebd3"


class Portrait:
    def __init__(self):
        self.image = Image.new("RGBA", tuple(n * SCALE for n in SIZE))
        self.draw = ImageDraw.Draw(self.image)

    def path(self, points):
        return [(round(x * SCALE), round(y * SCALE)) for x, y in points]

    def plate(self, points, color, edge=INK):
        self.draw.polygon(self.path(points), fill=color, outline=edge, width=round(1.6 * SCALE))

    def line(self, points, color, width):
        self.draw.line(self.path(points), fill=color, width=round(width * SCALE), joint="curve")

    def oval(self, x, y, rx, ry, color):
        self.draw.ellipse(self.path([(x-rx,y-ry),(x+rx,y+ry)]), fill=color)


def rifle(p):
    p.plate([(14,40),(30,31),(38,33),(65,19),(86,16),(88,21),(70,26),(58,35),(44,42),(35,40),(21,49)], "#a4a184")
    p.plate([(40,35),(48,36),(51,47),(46,51),(41,44)], "#657474")
    p.plate([(19,39),(31,34),(35,40),(22,48),(18,48)], "#596660")
    p.line([(37,35),(59,26),(70,22),(84,19)], GOLD, 2)
    p.line([(47,29),(51,20),(62,19)], "#b2c2ad", 4)


def ember(p):
    p.plate([(18,50),(32,33),(44,37),(40,44),(58,49),(31,52)], "#ab4c32", None)
    p.plate([(24,46),(41,30),(56,19),(68,21),(74,29),(69,38),(44,49),(31,51)], "#69706b")
    p.plate([(45,27),(58,20),(65,24),(51,39),(44,36)], FIRE)
    p.line([(31,44),(42,38)], "#e7bf86", 2.5)
    p.oval(72, 23, 4, 3, "#ffe099")


def rime(p):
    p.plate([(29,39),(43,14),(70,9),(75,28),(62,43),(43,54)], "#69bacf")
    p.plate([(43,14),(70,9),(57,32),(29,39)], "#deffff")
    p.plate([(57,32),(75,28),(61,43),(43,54)], "#477f9c")
    for x, y in [(20,43),(29,54),(77,15)]:
        p.plate([(x-3,y),(x,y-5),(x+5,y),(x,y+4)], ICE)


def needle(p):
    p.line([(13,48),(58,29),(77,18)], "#6555a8", 5)
    p.line([(21,53),(55,37),(79,26)], "#7864c8", 3)
    p.plate([(27,40),(65,19),(85,16),(75,29),(34,46)], "#a897dd")
    p.line([(35,41),(74,21),(84,17)], "#f9eeff", 2.5)


def pitch(p):
    p.oval(48, 48, 30, 6, "#874731")
    for x, y, h in [(29,47,25),(48,50,42),(67,47,23)]:
        p.plate([(x-11,y),(x-13,y-h*.42),(x-4,y-h*.5),(x+3,y-h),(x+11,y-h*.45),(x+11,y-4)], "#ed6939")
        p.plate([(x-5,y),(x+3,y-h*.61),(x+8,y-4)], "#ffdf93", None)


def crawler(p):
    for x in (24, 57):
        p.plate([(x,20),(x+13,18),(x+15,22),(x+15,49),(x+2,52),(x-1,49)], "#4a5453")
        for y in (25,30,35,40,45):
            p.line([(x+1,y),(x+13,y-2)], "#909489", 2.5)
    p.plate([(34,20),(64,20),(60,44),(37,45)], "#76806c")
    p.plate([(33,12),(64,12),(72,21),(58,25),(38,24),(25,21)], GOLD)
    p.line([(43,36),(49,29),(55,35)], "#e0ca9b", 3.5)


def vortex(p):
    for shift, color, width in [(0,"#709e92",7),(5,WIND,3)]:
        points = []
        for i in range(61):
            t = i / 60
            a = t * math.tau * 2.6
            r = 4 + (1 - t) * (24 + shift)
            points.append((50 + r * math.cos(a), 16 + t * 35 + math.sin(a) * r * .22))
        p.line(points, color, width)
    p.plate([(22,31),(28,30),(29,34),(23,36)], GOLD)


def hail(p):
    for x,y,r in [(36,19,10),(49,17,13),(63,22,10)]:
        p.oval(x, y, r, r * .66, "#8cbaca")
    p.line([(28,26),(70,26)], "#d0f5fa", 3)
    for x, y in [(32,41),(43,49),(56,39),(66,48)]:
        p.line([(x+3,y-12),(x+1,y-4)], "#77c2d6", 2.5)
        p.plate([(x-4,y),(x,y-5),(x+4,y),(x+1,y+6)], ICE)


def beam(p):
    p.plate([(13,45),(71,15),(86,14),(75,25),(15,51)], "#9e4c36", None)
    p.line([(13,48),(82,18)], FIRE, 7)
    p.line([(13,48),(82,18)], "#fff0ad", 3)
    p.line([(29,46),(62,32),(72,25)], "#ee6c3f", 2)


def lance(p):
    p.plate([(15,45),(64,17),(73,19),(73,25),(65,29)], "#7861c1", None)
    p.line([(17,45),(71,21)], "#eae2ff", 2)
    for x, y, sx, sy in [(57,12,1,1),(82,12,-1,1),(57,33,1,-1),(82,33,-1,-1)]:
        p.line([(x+7*sx,y),(x,y),(x,y+5*sy)], ARC, 2)


def drone(p):
    for x, y in [(29,36),(48,21),(66,35)]:
        p.plate([(x-15,y+4),(x-8,y-5),(x,y-6),(x+8,y-5),(x+15,y+4),(x+4,y+2),(x,y+7),(x-4,y+2)], "#7f9e9c")
        p.oval(x, y+1, 3, 3, "#c3fff1")
        p.line([(x-9,y+7),(x-11,y+13)], "#73d0ca", 2)


def drop(p):
    p.line([(21,13),(37,22),(51,35)], "#bc6a45", 4)
    p.plate([(29,13),(42,16),(63,30),(66,41),(61,45),(52,44),(35,27),(26,19)], "#6d7a79")
    p.plate([(48,23),(57,29),(50,36),(44,31)], FIRE)
    p.plate([(55,38),(62,34),(66,41),(61,45)], "#eac291")
    p.line([(66,49),(73,49),(73,54)], GOLD, 2)
    p.line([(55,50),(50,50),(50,55)], GOLD, 2)


def shear(p):
    for i in range(3):
        a = math.tau * i / 3 - .4
        c, s = math.cos(a), math.sin(a)
        points = [(48+x*c-y*s,32+x*s+y*c) for x,y in [(5,1),(16,-9),(28,-5),(25,7),(15,13),(5,8)]]
        p.plate(points, "#a3ceb9")
        p.line(points[1:4], "#e2ffee", 2)
    p.oval(48, 32, 7, 7, "#5f8a84")
    p.line([(17,34),(25,24),(29,21)], WIND, 2)


def arc(p):
    main = [(18,48),(40,37),(35,29),(57,25),(55,18),(79,12)]
    p.line(main, "#6959c1", 11)
    p.line(main, ARC, 6)
    p.line(main, "#f0eeff", 2.5)
    p.line([(40,37),(52,43),(60,38),(73,43)], ARC, 3)
    p.line([(57,25),(68,30),(80,25)], "#d5c6ff", 2.5)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for paint in (rifle, ember, rime, needle, pitch, crawler, vortex, hail, beam, lance, drone, drop, shear, arc):
        portrait = Portrait()
        paint(portrait)
        portrait.image.resize(SIZE, Image.Resampling.BOX).save(OUT / (paint.__name__ + ".webp"), lossless=True)
