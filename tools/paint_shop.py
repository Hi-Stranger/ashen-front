"""Paint the original resource shop's crate and item sprites."""

import random
from PIL import Image, ImageDraw, ImageFilter

from paint_inventory import Icon, OUT


def chest(name, palette):
    panel, shade, metal, edge, glow, light = palette
    image = Image.new('RGBA', (740, 474))
    draw = ImageDraw.Draw(image)

    def polygon(points, color, outline='#1b1a20', width=2):
        points = [(x * 2, y * 2) for x, y in points]
        draw.polygon(points, fill=color)
        if outline:
            draw.line([*points, points[0]], fill=outline, width=width * 2, joint='curve')

    def line(points, color, width=2):
        draw.line([(x * 2, y * 2) for x, y in points], fill=color, width=width * 2, joint='curve')

    draw.ellipse((40, 374, 675, 454), fill=(12, 9, 13, 178))
    image = image.filter(ImageFilter.GaussianBlur(15))
    draw = ImageDraw.Draw(image)
    polygon([(29, 88), (91, 43), (272, 20), (344, 49), (350, 76), (343, 169), (302, 200),
             (102, 220), (41, 191), (24, 169)], shade, width=4)
    polygon([(103, 105), (346, 70), (343, 169), (302, 200), (102, 220)], panel)
    polygon([(115, 126), (325, 97), (324, 165), (297, 184), (113, 204)], shade)
    polygon([(123, 133), (315, 106), (314, 159), (292, 170), (123, 188)], panel)
    polygon([(33, 106), (93, 131), (91, 201), (46, 180), (34, 162)], panel)
    polygon([(46, 124), (80, 139), (79, 184), (49, 171)], shade)
    polygon([(29, 88), (91, 43), (272, 20), (344, 49), (307, 78), (109, 105), (27, 76)], metal, width=3)
    polygon([(60, 68), (102, 48), (268, 26), (309, 43), (276, 65), (112, 86)], panel)
    line([(64, 66), (103, 48), (270, 26)], edge, 2)
    polygon([(165, 58), (178, 47), (228, 40), (247, 46), (232, 56), (181, 65)], shade)
    line([(178, 47), (229, 40), (247, 46)], edge)
    polygon([(96, 103), (306, 75), (345, 49), (349, 76), (314, 103), (100, 134), (25, 105), (27, 77)], metal, width=3)
    line([(33, 81), (100, 107), (309, 78), (340, 55)], edge, 3)
    line([(107, 133), (306, 105)], '#252129', 4)
    for x, y in [(94, 101), (294, 73)]:
        polygon([(x, y), (x + 25, y - 5), (x + 21, y + 109), (x + 4, y + 118), (x - 7, y + 108),
                 (x - 4, y + 12)], metal)
        line([(x + 2, y + 7), (x + 13, y + 4), (x + 11, y + 109)], edge, 3)
        polygon([(x + 2, y + 34), (x + 17, y + 30), (x + 16, y + 44), (x + 1, y + 48)], shade)
        polygon([(x + 2, y + 39), (x + 16, y + 35), (x + 16, y + 40), (x + 2, y + 44)], glow, None)
    polygon([(169, 107), (231, 98), (241, 109), (238, 155), (225, 168), (174, 175),
             (158, 161), (158, 123)], shade, width=3)
    polygon([(175, 113), (228, 104), (235, 112), (231, 152), (222, 161), (178, 168), (165, 156), (165, 126)], metal)
    polygon([(179, 123), (218, 117), (226, 125), (222, 145), (208, 157), (187, 153), (174, 139)], glow)
    polygon([(179, 123), (218, 117), (209, 130), (189, 135)], light, None)
    polygon([(189, 135), (209, 130), (222, 145), (208, 157)], edge, None)
    line([(43, 139), (56, 145), (57, 165), (69, 172)], glow, 3)
    line([(127, 176), (150, 172)], edge)
    line([(255, 161), (283, 157)], edge)
    for x, y in [(46, 101), (79, 116), (118, 118), (144, 113), (254, 98), (278, 95), (326, 75),
                 (106, 203), (306, 173), (51, 178), (176, 159), (224, 151)]:
        draw.ellipse((x * 2 - 5, y * 2 - 5, x * 2 + 5, y * 2 + 5), fill='#1a1a23')
        draw.ellipse((x * 2 - 3, y * 2 - 4, x * 2 + 2, y * 2 + 1), fill=edge)
    rng = random.Random(name)
    for _ in range(820):
        x, y = rng.randrange(55, 690), rng.randrange(42, 428)
        r, g, b, a = image.getpixel((x, y))
        if a == 255 and max(r, g, b) > 52:
            shift = rng.choice([-17, -10, 12, 23])
            color = tuple(max(0, min(255, channel + shift)) for channel in (r, g, b))
            draw.line((x, y, x + rng.randint(1, 5), y - 1), fill=(*color, a))
    image.resize((370, 237), Image.Resampling.LANCZOS).save(OUT / f'shop-{name}.webp', quality=91)


def opened_chest(name, palette):
    panel, dark, metal, edge, jewel, bright = palette
    image = Image.new('RGBA', (740, 600))
    draw = ImageDraw.Draw(image)
    draw.ellipse((38, 485, 700, 579), fill=(8, 5, 13, 205))
    shadow = image.filter(ImageFilter.GaussianBlur(19))
    image = Image.new('RGBA', shadow.size)
    draw = ImageDraw.Draw(image)

    def facet(points, fill, outline='#201b26', width=2):
        shape = [(x * 2, y * 2) for x, y in points]
        draw.polygon(shape, fill=fill)
        if outline:
            draw.line([*shape, shape[0]], fill=outline, width=width * 2, joint='curve')

    # Raised lid and its inner plates.
    facet([(49, 144), (51, 87), (80, 43), (126, 24), (295, 18), (327, 37), (322, 86), (296, 115), (97, 162)], metal, width=4)
    facet([(70, 135), (75, 86), (97, 52), (136, 41), (305, 32), (299, 77), (277, 97), (107, 142)], dark)
    facet([(90, 117), (97, 79), (140, 54), (277, 46), (288, 62), (267, 82), (115, 127)], panel)
    facet([(76, 42), (126, 24), (295, 18), (311, 29), (144, 37), (101, 52)], edge, None)
    facet([(166, 25), (220, 20), (233, 37), (212, 59), (181, 58), (161, 42)], dark)
    facet([(173, 30), (213, 26), (224, 37), (206, 51), (186, 51), (169, 40)], jewel)
    facet([(173, 30), (213, 26), (201, 37), (169, 40)], bright, None)
    lid, image = image, shadow
    draw = ImageDraw.Draw(image)

    # Open rim, illuminated contents, and the original crate's front styling.
    facet([(30, 155), (84, 128), (290, 91), (343, 119), (351, 155), (345, 237), (299, 266), (106, 286), (44, 254), (24, 229)], dark, width=4)
    facet([(29, 155), (84, 128), (290, 91), (343, 119), (300, 151), (105, 185)], metal)
    facet([(51, 152), (92, 133), (290, 101), (323, 119), (288, 143), (105, 173)], '#523427')
    facet([(63, 151), (111, 140), (151, 123), (246, 111), (294, 107), (313, 119), (278, 135), (105, 165)], edge, None)
    for x, y, size in [(94, 138, 16), (146, 125, 26), (189, 117, 34), (234, 114, 26), (277, 110, 17)]:
        facet([(x, y - size), (x + size, y - 7), (x + size - 4, y + 12), (x - 6, y + 16), (x - size, y + 2)], jewel)
        facet([(x, y - size), (x + size, y - 7), (x - 6, y + 4), (x - size, y + 2)], bright, None)
    facet([(107, 175), (349, 137), (345, 237), (299, 266), (107, 286)], panel)
    facet([(123, 200), (325, 165), (323, 232), (287, 250), (122, 269)], dark)
    facet([(134, 207), (312, 178), (310, 224), (283, 237), (134, 253)], panel)
    facet([(29, 173), (96, 199), (96, 274), (48, 250), (30, 228)], panel)
    facet([(38, 189), (82, 206), (80, 251), (47, 235)], dark)
    facet([(25, 155), (103, 175), (296, 142), (343, 119), (351, 141), (308, 166), (104, 201), (26, 176)], metal, width=3)
    facet([(34, 156), (104, 177), (298, 144), (340, 122), (324, 138), (300, 151), (103, 185)], edge, None)
    for x, y in [(91, 181), (288, 147)]:
        facet([(x, y), (x + 27, y - 5), (x + 24, y + 89), (x + 9, y + 99), (x - 1, y + 86)], metal)
        facet([(x + 4, y + 10), (x + 12, y + 8), (x + 11, y + 79), (x + 5, y + 84)], edge, None)
        facet([(x + 7, y + 35), (x + 19, y + 33), (x + 19, y + 49), (x + 7, y + 52)], jewel)
    facet([(166, 179), (223, 168), (242, 181), (232, 233), (208, 249), (178, 248), (157, 229), (157, 192)], metal, width=3)
    facet([(174, 189), (225, 180), (228, 199), (217, 223), (194, 234), (171, 219)], dark)
    facet([(184, 191), (219, 184), (222, 198), (207, 216), (192, 219), (179, 208)], jewel)
    facet([(184, 191), (219, 184), (202, 199), (179, 208)], bright, None)
    facet([(46, 203), (65, 211), (67, 231), (79, 236), (78, 242), (61, 236), (58, 215), (44, 209)], jewel, None)
    for part, layer in [('lid', lid), ('open', image)]:
        layer.resize((370, 300), Image.Resampling.LANCZOS).save(OUT / f'shop-{name}-{part}.webp', quality=92)


def key(name, metal, shade, jewel, light):
    a = Icon()
    a.poly([(15, 104), (21, 88), (36, 94), (64, 59), (58, 46), (66, 23), (89, 15), (109, 28),
            (112, 51), (94, 70), (77, 69), (48, 103), (42, 119), (29, 115), (24, 119)], metal, width=3)
    a.poly([(72, 65), (81, 67), (47, 112), (42, 119), (33, 116)], shade, None)
    a.line([(24, 96), (35, 100), (65, 64)], light, 3)
    a.poly([(69, 30), (88, 22), (104, 32), (106, 50), (92, 64), (74, 60), (64, 47)], shade)
    a.poly([(73, 35), (88, 29), (98, 36), (101, 47), (91, 56), (77, 53), (71, 45)], jewel)
    a.poly([(73, 35), (88, 29), (98, 36), (85, 39), (71, 45)], light, None)
    a.save(f'shop-{name}')


def book(name, cover, paper, line_color):
    a = Icon()
    a.poly([(17, 36), (84, 16), (109, 31), (115, 87), (100, 105), (34, 118), (17, 98)], cover, width=3)
    a.poly([(28, 39), (88, 24), (104, 36), (107, 84), (94, 96), (36, 110)], paper)
    a.line([(30, 46), (38, 102), (95, 89), (103, 81)], line_color)
    for x, y in [(44, 59), (48, 71), (50, 83)]:
        a.line([(x, y), (x + 37, y - 10)], line_color, 3)
    a.line([(60, 49), (72, 46), (77, 56), (65, 59), (60, 49)], line_color, 3)
    a.save(f'shop-{name}', wear=True)


def ticket(name, background, border, emblem):
    a = Icon()
    a.poly([(14, 39), (104, 18), (117, 38), (110, 48), (116, 70), (111, 92), (23, 111), (9, 94),
            (16, 82), (10, 62)], border, width=3)
    a.poly([(21, 43), (101, 26), (110, 39), (104, 50), (109, 69), (105, 85), (27, 103), (17, 92),
            (22, 81), (17, 64)], background)
    a.line([(87, 36), (98, 80)], border, 3)
    if emblem == 'person':
        a.ellipse((38, 48, 65, 75), border)
        a.poly([(32, 91), (37, 77), (62, 70), (76, 79), (77, 84)], border, None)
        a.line([(34, 54), (62, 47)], '#f7e5b7', 4)
    else:
        a.poly([(30, 53), (63, 42), (74, 52), (70, 73), (56, 88), (38, 76)], border)
        a.line([(48, 59), (60, 56), (53, 74)], '#fff0cc', 4)
    a.save(f'shop-{name}', wear=True)


def vial(name, fluid):
    a = Icon()
    a.poly([(24, 95), (56, 32), (56, 23), (66, 13), (94, 19), (104, 32), (99, 44), (91, 49),
            (65, 111), (56, 117), (34, 113)], '#c3bdab', width=3)
    a.poly([(40, 93), (64, 43), (84, 47), (61, 103)], fluid)
    a.poly([(45, 90), (68, 46), (75, 47), (53, 94)], '#fff0bd', None)
    a.line([(61, 25), (72, 32), (93, 35)], '#f0e7cb', 4)
    a.line([(36, 101), (47, 108), (60, 108)], '#f0e7cb', 4)
    a.save(f'shop-{name}', wear=True)


def misc():
    a = Icon()
    a.ellipse((18, 18, 114, 113), '#422713')
    a.ellipse((17, 16, 106, 106), '#efb74c')
    a.ellipse((23, 22, 100, 100), '#fff0a8')
    a.ellipse((28, 27, 95, 96), '#bc761f')
    a.ellipse((32, 30, 90, 92), '#e7a932')
    a.line([(63, 41), (41, 55), (42, 76), (63, 83), (80, 67), (79, 48), (63, 41), (57, 65), (64, 76)], '#fff0a8', 5)
    a.save('shop-coins', wear=True)

    a = Icon()
    for x, y, metal in [(20, 16, '#677a6f'), (34, 41, '#ad804d'), (11, 63, '#8b9f89')]:
        a.poly([(x, y + 11), (x + 71, y), (x + 86, y + 12), (x + 87, y + 29), (x + 15, y + 44), (x, y + 32)], metal)
        a.poly([(x, y + 11), (x + 71, y), (x + 86, y + 12), (x + 16, y + 25)], '#bec5a5')
        a.line([(x + 18, y + 30), (x + 72, y + 18)], '#d5b883', 3)
    a.save('shop-construction', wear=True)


def new_supplies():
    a = Icon()
    a.poly([(17, 101), (31, 78), (46, 76), (58, 40), (67, 29), (79, 44), (95, 79), (111, 100), (87, 111), (41, 111)], '#a3793f')
    a.poly([(26, 99), (44, 83), (64, 39), (74, 49), (73, 85), (97, 101), (61, 106)], '#d5a950', None)
    a.line([(37, 94), (53, 76), (67, 44)], '#f3d88a', 3)
    a.save('shop-powder', wear=True)

    a = Icon()
    a.poly([(12, 91), (24, 56), (45, 44), (55, 18), (76, 23), (84, 43), (105, 44), (116, 77), (101, 105), (43, 113)], '#315369')
    a.poly([(24, 56), (45, 44), (55, 18), (67, 34), (60, 68), (38, 81)], '#64aec5')
    a.poly([(67, 69), (84, 43), (105, 44), (116, 77), (94, 90)], '#5fcad8')
    a.poly([(43, 113), (38, 81), (60, 68), (77, 93), (68, 109)], '#376c9a')
    a.line([(53, 26), (59, 25), (63, 35), (56, 63)], '#bbf3ed', 2)
    a.save('shop-forge', wear=True)

    a = Icon()
    a.poly([(34, 70), (63, 49), (90, 24), (93, 13), (108, 11), (117, 22), (110, 32), (98, 34), (61, 78)], '#e3ccb3')
    a.poly([(15, 70), (28, 52), (47, 47), (69, 55), (78, 72), (74, 89), (55, 107), (32, 112), (17, 101), (9, 87)], '#a34039', width=3)
    a.poly([(17, 71), (32, 57), (48, 54), (63, 61), (66, 78), (54, 95), (36, 103), (22, 94)], '#dd775c')
    a.line([(23, 69), (34, 62), (48, 61), (57, 66)], '#f5b492', 4)
    a.save('shop-stamina', wear=True)
    book('weapon', '#55453e', '#cb8249', '#f5d9b1')


def diamond_bundles():
    with Image.open(OUT / 'gem-2.webp') as source:
        gem = source.convert('RGBA')
    with Image.open(OUT / 'shop-brilliant.webp') as source:
        crate = source.convert('RGBA')
    for tier in range(1, 7):
        result = Image.new('RGBA', (128, 128))
        if tier >= 3:
            box = crate.resize((118, 76), Image.Resampling.LANCZOS)
            result.alpha_composite(box, (5, 42 - tier * 2))
        placements = [(24, 25, 80)] if tier == 1 else [(27, 10, 71), (4, 48, 47), (66, 53, 53)]
        if tier >= 3:
            placements = [(30, 8, 59), (60, 17, 56), (3, 70, 42), (85, 72, 41)]
        if tier >= 5:
            placements.extend([(8, 23, 44), (76, 6, 41), (44, 77, 49)])
        for x, y, size in placements:
            result.alpha_composite(gem.resize((size, size), Image.Resampling.LANCZOS), (x, y))
        result.save(OUT / f'shop-diamond-{tier}.webp', quality=92)


if __name__ == '__main__':
    for name, palette in {
        'standard': ('#3c6078', '#233349', '#7897a9', '#bce1ed', '#54c9f2', '#e7ffff'),
        'brilliant': ('#745137', '#392537', '#c18b45', '#ffd482', '#c783f2', '#ffedff'),
    }.items():
        chest(name, palette)
        opened_chest(name, palette)
    key('standardKeys', '#9abfca', '#3d6682', '#50b5dd', '#e0f7ff')
    key('brilliantKeys', '#e7be58', '#8f5638', '#b05bd8', '#fff0ab')
    book('blueprint', '#2d456a', '#4d83ad', '#b3e8ef')
    book('manual', '#725941', '#e0c99a', '#77644d')
    ticket('recruit', '#e2ba85', '#914b35', 'person')
    ticket('defense', '#aaa3bc', '#563955', 'shield')
    vial('reagent', '#b85bca')
    vial('regularReagent', '#e78647')
    vial('supplement', '#489cbd')
    misc()
    new_supplies()
    diamond_bundles()
