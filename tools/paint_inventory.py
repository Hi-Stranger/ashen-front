"""Paint the original inventory icons and extract portraits from the combat atlas."""

import argparse
import json
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageColor, ImageDraw

ART = Path(__file__).resolve().parents[1] / "public" / "art"
OUT = ART / "inventory"
SIZE = 128
INK = "#14191a"
STEEL = "#505b57"
LIGHT = "#a4a28a"
DARK = "#293232"
TRIM = "#b98042"


class Icon:
    def __init__(self):
        self.image = Image.new("RGBA", (SIZE * 2, SIZE * 2))
        self.draw = ImageDraw.Draw(self.image)

    def poly(self, points, fill, edge=INK, width=2):
        points = [(x * 2, y * 2) for x, y in points]
        self.draw.polygon(points, fill=fill)
        if edge:
            self.draw.line([*points, points[0]], fill=edge, width=width * 2, joint="curve")

    def line(self, points, fill, width=1):
        self.draw.line([(x * 2, y * 2) for x, y in points], fill=fill, width=width * 2, joint="curve")

    def ellipse(self, bounds, fill):
        self.draw.ellipse(tuple(v * 2 for v in bounds), fill=fill)

    def bolt(self, x, y):
        self.ellipse((x - 2, y - 2, x + 2, y + 2), INK)
        self.ellipse((x - 1, y - 1, x, y), LIGHT)

    def save(self, name, wear=False):
        if wear:
            rng = random.Random(name)
            for _ in range(210):
                x, y = rng.randrange(14, 112), rng.randrange(14, 110)
                r, g, b, a = self.image.getpixel((x * 2, y * 2))
                if a and r > 60:
                    offset = rng.choice((-22, -14, 18, 31))
                    rgb = tuple(max(0, min(255, c + offset)) for c in (r, g, b))
                    self.line([(x, y), (x + 1, y)], (*rgb, a))
        self.image.resize((SIZE, SIZE), Image.Resampling.LANCZOS).save(OUT / (name + ".webp"), quality=89)


def head(a):
    a.poly([(14, 60), (23, 32), (42, 18), (70, 14), (94, 22), (109, 48), (111, 76), (98, 101), (64, 111), (39, 100), (20, 86)], DARK, width=3)
    a.poly([(14, 60), (23, 32), (42, 18), (70, 14), (94, 22), (109, 48), (98, 68), (68, 73), (44, 65), (28, 72)], STEEL)
    a.poly([(24, 34), (43, 20), (69, 17), (92, 25), (75, 31), (44, 31), (22, 47)], LIGHT, None)
    a.poly([(32, 54), (57, 43), (102, 46), (98, 66), (64, 80), (37, 72)], "#101c20")
    a.poly([(37, 55), (60, 47), (97, 49), (94, 56), (64, 67), (38, 64)], "#698e87", None)
    a.line([(40, 56), (60, 49), (95, 51)], "#c6d9b6", 2)
    a.poly([(20, 66), (34, 64), (55, 79), (60, 104), (42, 101), (24, 88)], "#777a65")
    a.poly([(67, 83), (97, 71), (104, 77), (94, 96), (69, 106)], STEEL)
    a.line([(69, 88), (88, 81)], TRIM, 4)
    for x, y in [(30, 75), (47, 91), (95, 88)]:
        a.bolt(x, y)


def chest(a):
    a.poly([(14, 36), (34, 22), (48, 18), (55, 31), (75, 31), (84, 19), (105, 30), (115, 41), (101, 62), (96, 103), (79, 113), (45, 111), (30, 101), (26, 64)], DARK, width=3)
    a.poly([(16, 36), (35, 23), (48, 20), (53, 34), (43, 49), (25, 57)], LIGHT)
    a.poly([(77, 32), (84, 21), (103, 30), (112, 41), (102, 54), (86, 48)], STEEL)
    a.poly([(45, 43), (65, 37), (88, 44), (100, 60), (89, 79), (67, 85), (37, 74), (29, 59)], STEEL)
    a.line([(31, 58), (46, 44), (65, 39), (86, 46)], LIGHT, 3)
    a.poly([(46, 52), (65, 47), (83, 52), (79, 61), (54, 62)], TRIM)
    a.poly([(33, 77), (64, 86), (91, 80), (89, 97), (66, 104), (40, 98)], "#70745f")
    a.line([(41, 91), (65, 97), (87, 90)], INK, 2)
    for x, y in [(34, 34), (94, 38), (40, 67), (90, 66), (50, 99)]:
        a.bolt(x, y)


def legs(a):
    for x, y, shadow in [(36, 16, True), (17, 27, False)]:
        def plate(points, color, edge=INK):
            a.poly([(x + px, y + py) for px, py in points], color, edge)
        plate([(21, 0), (59, 4), (67, 21), (55, 48), (52, 71), (43, 86), (21, 87), (12, 73), (16, 46), (8, 28)], DARK)
        plate([(24, 4), (54, 6), (62, 20), (51, 41), (24, 43), (12, 27)], STEEL if shadow else "#81816b")
        plate([(25, 6), (52, 8), (57, 17), (26, 14), (15, 25)], LIGHT, None)
        plate([(24, 43), (51, 43), (54, 56), (43, 70), (20, 65), (16, 54)], STEEL)
        plate([(22, 47), (50, 47), (47, 54), (20, 54)], TRIM, None)
        plate([(22, 69), (43, 72), (40, 83), (24, 83)], "#74735f")
        a.bolt(x + 23, y + 58)


def arms(a):
    for x, y, shadow in [(39, 16, True), (12, 31, False)]:
        def plate(points, color, edge=INK):
            a.poly([(x + px, y + py) for px, py in points], color, edge)
        plate([(43, 1), (63, 14), (64, 30), (47, 51), (34, 73), (20, 80), (5, 65), (4, 54), (13, 32), (22, 13)], DARK)
        plate([(41, 4), (59, 15), (59, 26), (42, 46), (31, 67), (18, 73), (8, 62), (15, 38), (26, 17)], STEEL if shadow else "#858371")
        plate([(41, 5), (50, 11), (29, 23), (14, 52), (13, 42), (26, 17)], LIGHT, None)
        plate([(31, 25), (47, 22), (49, 29), (34, 49), (22, 58), (17, 54)], "#373f38")
        a.line([(x + 31, y + 32), (x + 22, y + 49)], TRIM, 4)
        a.bolt(x + 53, y + 23)
        a.bolt(x + 22, y + 65)


def hands(a):
    a.poly([(33, 106), (23, 86), (25, 70), (14, 51), (21, 42), (33, 50), (41, 57), (48, 20), (55, 15), (64, 19), (70, 11), (80, 14), (84, 23), (95, 21), (100, 29), (98, 41), (107, 39), (111, 47), (101, 75), (87, 97), (67, 114)], DARK, width=3)
    a.poly([(28, 75), (42, 57), (60, 45), (86, 49), (98, 63), (85, 87), (63, 105), (38, 99)], STEEL)
    a.poly([(42, 64), (59, 51), (80, 51), (91, 61), (79, 75), (59, 81), (40, 77)], LIGHT)
    a.poly([(40, 86), (60, 85), (72, 94), (61, 105), (43, 102)], TRIM)
    for x, y in [(52, 29), (71, 24), (88, 32), (97, 51)]:
        a.line([(x, y), (x - 3, y + 9)], LIGHT, 5)
    a.line([(38, 70), (59, 56), (77, 55)], "#d1bc95", 2)
    a.bolt(55, 94)


def feet(a):
    for x, y, shadow in [(47, 10, True), (9, 26, False)]:
        def plate(points, color, edge=INK):
            a.poly([(x + px, y + py) for px, py in points], color, edge)
        plate([(23, 2), (48, 2), (62, 14), (57, 45), (66, 58), (66, 70), (51, 82), (21, 85), (7, 75), (7, 63), (19, 43)], DARK)
        plate([(24, 4), (46, 4), (58, 15), (51, 47), (30, 56), (18, 49)], STEEL if shadow else "#787b6a")
        plate([(25, 6), (46, 6), (54, 15), (35, 18), (22, 14)], LIGHT, None)
        plate([(21, 51), (48, 47), (58, 53), (62, 66), (47, 76), (22, 78), (10, 69)], "#595e51")
        a.line([(x + 13, y + 67), (x + 25, y + 70), (x + 44, y + 67), (x + 58, y + 60)], LIGHT, 2)
        a.line([(x + 26, y + 28), (x + 47, y + 24)], TRIM, 4)
        a.line([(x + 25, y + 40), (x + 44, y + 35)], INK, 3)


PALETTES = [
    ("#363c3c", "#717e77", "#b4b7a3"),
    ("#163d36", "#3a9d6b", "#b2f4a4"),
    ("#243a71", "#4784d0", "#b9e9ff"),
    ("#482254", "#9657ce", "#f4cbff"),
    ("#633518", "#db863e", "#fff0ab"),
]


def crystal(a, tier):
    dark, middle, light = PALETTES[tier]
    if tier >= 3:
        a.poly([(18, 74), (12, 49), (24, 31), (40, 51), (38, 86), (30, 102)], dark)
        a.poly([(18, 53), (24, 33), (29, 66), (27, 91)], middle, None)
    if tier >= 1:
        a.poly([(88, 88), (91, 51), (111, 39), (117, 59), (106, 92), (86, 109)], dark)
        a.poly([(95, 54), (110, 41), (108, 65), (96, 88)], middle, None)
        a.line([(96, 55), (110, 42)], light, 2)
    tip = (64, 13 - tier)
    left, right = (31 - tier, 48), (89 + tier * 2, 38)
    belt, point = (63, 55), (64, 113)
    a.poly([tip, right, (92, 79), point, (35, 94), left], dark, width=3)
    a.poly([tip, left, (49, 65), belt], light, None)
    a.poly([tip, right, belt], middle, None)
    a.poly([left, (35, 94), point, (49, 65)], middle, None)
    a.poly([(49, 65), belt, (73, 91), point], light, None)
    a.poly([belt, right, (92, 79), (73, 91)], middle, None)
    a.line([left, tip, (64, 31), belt, (49, 65), (35, 94)], light, 2)
    if tier >= 2:
        for x, y, length in [(100, 24, 7), (23, 30, 4), (104, 100, 4)]:
            a.line([(x - length, y), (x + length, y)], light)
            a.line([(x, y - length), (x, y + length)], light)


def facility(a, kind):
    a.poly([(12, 83), (62, 60), (117, 84), (116, 96), (65, 119), (12, 95)], DARK)
    a.poly([(12, 83), (62, 60), (117, 84), (65, 106)], STEEL)
    a.line([(15, 85), (65, 105), (114, 85)], LIGHT, 2)
    a.line([(33, 101), (52, 108)], TRIM, 3)
    if kind == "firepower":
        for x, y in [(33, 34), (62, 23), (88, 39)]:
            a.poly([(x - 4, y + 33), (x + 5, y + 31), (x + 5, y + 57), (x - 4, y + 59)], DARK)
            a.poly([(x - 12, y + 18), (x - 6, y + 13), (x - 7, y + 4), (x + 2, y), (x + 10, y + 5), (x + 9, y + 14), (x + 15, y + 20), (x + 13, y + 38), (x - 12, y + 43)], LIGHT)
            a.ellipse((x - 6, y + 18, x + 9, y + 32), "#704b39")
            a.ellipse((x - 2, y + 22, x + 5, y + 29), "#e0a267")
    elif kind == "barrier":
        for x, y in [(58, 38), (35, 48), (12, 58)]:
            a.poly([(x, y + 15), (x + 9, y), (x + 24, y + 4), (x + 31, y + 22), (x + 31, y + 37), (x + 13, y + 48), (x, y + 41)], DARK)
            a.poly([(x, y + 15), (x + 9, y), (x + 19, y + 4), (x + 13, y + 21), (x + 13, y + 48), (x, y + 41)], LIGHT)
            a.line([(x + 4, y + 24), (x + 10, y + 18)], TRIM, 3)
        a.line([(81, 40), (82, 21), (91, 14)], LIGHT, 3)
        a.ellipse((87, 10, 96, 17), "#e4a560")
    elif kind == "arsenal":
        a.poly([(24, 70), (30, 27), (72, 11), (104, 25), (104, 63), (66, 88)], DARK)
        a.poly([(31, 28), (73, 13), (94, 25), (65, 38), (64, 76), (29, 63)], STEEL)
        a.poly([(37, 33), (60, 40), (61, 62), (34, 54)], "#364d4d")
        a.line([(38, 48), (45, 45), (49, 53), (56, 46)], "#a5dbbb", 2)
        for x, y in [(75, 45), (84, 41), (93, 36)]:
            a.line([(x, y), (x + 1, y + 16)], LIGHT, 3)
            a.bolt(x, y + 22)
        a.line([(32, 29), (73, 15), (91, 24)], LIGHT, 2)
    elif kind == "mercenary":
        for x, y, uniform in [(75, 23, STEEL), (42, 29, "#7a7c64")]:
            a.poly([(x - 7, y + 36), (x + 9, y + 40), (x + 8, y + 70), (x + 4, y + 79), (x - 2, y + 78), (x - 6, y + 55), (x - 11, y + 74), (x - 20, y + 73), (x - 16, y + 54)], DARK)
            a.poly([(x - 20, y + 18), (x - 8, y + 15), (x + 7, y + 16), (x + 17, y + 27), (x + 11, y + 42), (x - 14, y + 47), (x - 24, y + 35)], uniform)
            a.poly([(x - 13, y + 15), (x - 16, y + 5), (x - 11, y - 3), (x + 2, y - 5), (x + 10, y + 4), (x + 6, y + 15), (x - 2, y + 21)], LIGHT)
            a.line([(x - 12, y + 7), (x + 7, y + 5)], DARK, 4)
            a.line([(x - 16, y + 34), (x + 12, y + 22)], TRIM, 4)
    elif kind == "mech":
        for x, y in [(70, 41), (26, 53)]:
            a.poly([(x, y), (x + 22, y), (x + 23, y + 18), (x + 15, y + 27), (x + 16, y + 39), (x + 3, y + 46), (x - 9, y + 39), (x - 5, y + 29), (x + 1, y + 16)], STEEL)
            a.line([(x + 3, y + 11), (x + 11, y + 18), (x + 4, y + 30)], LIGHT, 3)
            a.bolt(x + 9, y + 18)
        a.poly([(19, 36), (36, 19), (75, 12), (103, 27), (107, 49), (74, 62), (47, 70), (21, 57)], DARK)
        a.poly([(24, 37), (37, 21), (75, 15), (98, 28), (71, 37), (44, 47)], LIGHT)
        a.poly([(24, 39), (43, 48), (47, 65), (25, 54)], STEEL)
        a.line([(56, 48), (80, 40), (95, 35)], "#a5dbbb", 4)
        a.line([(30, 46), (38, 48)], TRIM, 4)
    else:
        a.poly([(23, 39), (43, 24), (84, 20), (104, 36), (102, 69), (87, 90), (38, 92), (24, 74)], DARK)
        a.poly([(25, 39), (43, 24), (84, 20), (103, 36), (86, 48), (49, 50)], LIGHT)
        a.poly([(38, 43), (42, 24), (56, 9), (77, 12), (89, 34), (80, 61), (68, 80), (52, 72)], "#43706a")
        a.poly([(56, 11), (74, 15), (84, 34), (66, 52), (43, 39)], "#8fbc9e")
        a.poly([(56, 12), (66, 52), (51, 69), (43, 39)], "#bfe5bd", None)
        a.line([(25, 43), (39, 51), (39, 76), (51, 88)], LIGHT, 4)
        a.line([(103, 40), (89, 53), (87, 75)], TRIM, 4)


def cut_frame(atlas, data, key):
    frame = data["frames"][key]["frame"]
    x, y, width, height = (frame[k] for k in ("x", "y", "w", "h"))
    return atlas.crop((x, y, x + width, y + height)).convert("RGBA")


def turret_preview(atlas, data, name, color):
    base = cut_frame(atlas, data, "turret-base")
    turret = cut_frame(atlas, data, "turret-head")
    accent = cut_frame(atlas, data, "turret-accent")
    tinted = ImageChops.multiply(accent, Image.new("RGBA", accent.size, ImageColor.getrgb(color) + (255,)))
    turret.alpha_composite(tinted)
    turret = turret.rotate(90, expand=True)
    canvas = Image.new("RGBA", (128, 128))
    canvas.alpha_composite(base, (8, 15))
    canvas.alpha_composite(turret, (32, -18))
    canvas.save(OUT / f"skin-{name}.webp", quality=90)


def paint_enemy_icons(atlas, data):
    variants = {name for forms in data.get("variants", {}).values() for name in forms[1:]}
    for enemy, poses in data["animations"].items():
        if enemy not in variants:
            cut_frame(atlas, data, poses[0]).save(OUT / f"enemy-{enemy}.webp", quality=90)


def main():
    OUT.mkdir(exist_ok=True)
    for paint in (head, chest, legs, arms, hands, feet):
        icon = Icon()
        paint(icon)
        icon.save("gear-" + paint.__name__, wear=True)
    for tier in range(len(PALETTES)):
        icon = Icon()
        crystal(icon, tier)
        icon.save(f"gem-{tier}")

    progression = json.loads((ART.parents[1] / "src" / "data" / "progression.json").read_text(encoding="utf-8"))
    for name, *_ in progression["upgrades"]:
        icon = Icon()
        facility(icon, name)
        icon.save(f"facility-{name}", wear=True)

    with Image.open(ART / "combat.webp") as atlas:
        data = json.loads((ART / "combat.json").read_text(encoding="utf-8"))
        paint_enemy_icons(atlas, data)
        for name, _, color, _ in progression["skins"]:
            turret_preview(atlas, data, name, color)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--enemies-only", action="store_true", help="Export the enemy portraits from the atlas")
    args = parser.parse_args()
    if args.enemies_only:
        with Image.open(ART / "combat.webp") as atlas:
            paint_enemy_icons(atlas, json.loads((ART / "combat.json").read_text(encoding="utf-8")))
    else:
        main()
