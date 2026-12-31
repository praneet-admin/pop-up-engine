"""
Pop-Up Engine story scene: a handcrafted miniature street at dusk.

Builds the whole scene from code (no external assets), animates one continuous
camera move through the six story chapters, renders frames, and exports the
screen position of each callout anchor for every frame.

Run from the project folder (Blender 5.x):
  Blender -b --factory-startup -P tools/blender/scene.py -- --frames 0,24,72 --out /tmp/stills
  Blender -b --factory-startup -P tools/blender/scene.py -- --all --framing desktop --out assets/story/desktop
Options:
  --frames a,b,c   render only these frames      --all       render every frame
  --framing desktop|portrait                     --scale N   resolution percentage
  --samples N      EEVEE samples                 --anchors-only   skip rendering
"""
import bpy, bmesh, math, sys, os, json, random
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def opt(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
FRAMING = opt('--framing', 'desktop')
OUT = os.path.abspath(opt('--out', 'render'))
SAMPLES = int(opt('--samples', '48'))
SCALE = int(opt('--scale', '100'))
FRAMES = [int(f) for f in opt('--frames', '0').split(',')] if '--all' not in argv else None
ANCHORS_ONLY = '--anchors-only' in argv
CHAPTER = 24                      # frames per chapter transition
LAST_FRAME = CHAPTER * 5          # six resting frames: 0, 24, 48, 72, 96, 120
random.seed(7)

# ---------------------------------------------------------------- reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection

# ---------------------------------------------------------------- materials
def mat(name, color, rough=0.6, metal=0.0, emit=None, emit_strength=0.0, bump=None, bump_scale=8.0, bump_strength=0.15, alpha=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit:
        bsdf.inputs['Emission Color'].default_value = (*emit, 1)
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    if bump:
        tex = nt.nodes.new('ShaderNodeTexNoise') if bump == 'noise' else nt.nodes.new('ShaderNodeTexVoronoi')
        tex.inputs['Scale'].default_value = bump_scale
        b = nt.nodes.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = bump_strength
        nt.links.new(tex.outputs[0 if bump == 'noise' else 'Distance'], b.inputs['Height'])
        nt.links.new(b.outputs['Normal'], bsdf.inputs['Normal'])
    if alpha is not None:
        bsdf.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: pass
    return m

def brick_mat(name, c1, c2, mortar, scale=6.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes.get('Principled BSDF')
    co = nt.nodes.new('ShaderNodeTexCoord')
    br = nt.nodes.new('ShaderNodeTexBrick')
    br.inputs['Color1'].default_value = (*c1, 1); br.inputs['Color2'].default_value = (*c2, 1)
    br.inputs['Mortar'].default_value = (*mortar, 1); br.inputs['Scale'].default_value = scale
    br.inputs['Mortar Size'].default_value = 0.018
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (math.radians(90), 0, 0)
    nt.links.new(co.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], br.inputs['Vector'])
    nt.links.new(br.outputs['Color'], bsdf.inputs['Base Color'])
    b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.35
    nt.links.new(br.outputs['Fac'], b.inputs['Height']); nt.links.new(b.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.85
    return m

def plank_mat(name, c1, c2, scale=3.0, rot=False):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes.get('Principled BSDF')
    co = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (0.25, 2.2, 1) if not rot else (2.2, 0.25, 1)
    br = nt.nodes.new('ShaderNodeTexBrick')
    br.inputs['Color1'].default_value = (*c1, 1); br.inputs['Color2'].default_value = (*c2, 1)
    br.inputs['Mortar'].default_value = (c2[0] * 0.5, c2[1] * 0.5, c2[2] * 0.5, 1)
    br.inputs['Scale'].default_value = scale; br.inputs['Mortar Size'].default_value = 0.006
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 40
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['Factor'].default_value = 0.12
    nt.links.new(co.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], br.inputs['Vector'])
    nt.links.new(br.outputs['Color'], mix.inputs['A']); nt.links.new(nz.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.45
    return m

M = {
    'plaster':  mat('plaster', (0.78, 0.70, 0.58), 0.9, bump='noise', bump_scale=30, bump_strength=0.08),
    'plaster2': mat('plaster2', (0.42, 0.47, 0.55), 0.9, bump='noise', bump_scale=30, bump_strength=0.08),
    'plaster3': mat('plaster3', (0.64, 0.52, 0.40), 0.9, bump='noise', bump_scale=30, bump_strength=0.08),
    'cafe':     mat('cafe', (0.10, 0.22, 0.24), 0.5),
    'trim':     mat('trim', (0.86, 0.82, 0.72), 0.5),
    'dark':     mat('dark', (0.05, 0.05, 0.06), 0.6),
    'slate':    mat('slate', (0.16, 0.17, 0.21), 0.7, bump='voronoi', bump_scale=14, bump_strength=0.3),
    'brick':    brick_mat('brick', (0.47, 0.17, 0.09), (0.36, 0.13, 0.07), (0.55, 0.50, 0.44)),
    'brick2':   brick_mat('brick2', (0.30, 0.18, 0.14), (0.24, 0.15, 0.12), (0.45, 0.42, 0.38)),
    'floor':    plank_mat('floor', (0.42, 0.25, 0.13), (0.34, 0.20, 0.10)),
    'wood':     plank_mat('wood', (0.55, 0.36, 0.20), (0.48, 0.30, 0.16), 6, True),
    'road':     mat('road', (0.06, 0.07, 0.09), 0.16, bump='voronoi', bump_scale=7, bump_strength=0.18),
    'kerb':     mat('kerb', (0.46, 0.45, 0.43), 0.8, bump='noise', bump_scale=20),
    'pave':     mat('pave', (0.30, 0.29, 0.29), 0.35, bump='voronoi', bump_scale=3.5, bump_strength=0.4),
    'gold':     mat('gold', (0.95, 0.72, 0.36), 0.3, 1.0),
    'brass':    mat('brass', (0.80, 0.58, 0.30), 0.35, 1.0),
    'cream':    mat('cream', (0.93, 0.88, 0.78), 0.6),
    'teal':     mat('teal', (0.16, 0.45, 0.43), 0.7),
    'glass':    mat('glass', (0.55, 0.62, 0.68), 0.05, alpha=0.08),
    'warmwin':  mat('warmwin', (0.2, 0.12, 0.05), 0.2, emit=(1.0, 0.52, 0.22), emit_strength=1.3),
    'dimwin':   mat('dimwin', (0.05, 0.05, 0.07), 0.3, emit=(0.95, 0.60, 0.34), emit_strength=0.7),
    'darkwin':  mat('darkwin', (0.04, 0.05, 0.08), 0.15, 0.0),
    'bulb':     mat('bulb', (1, 0.8, 0.5), 0.4, emit=(1.0, 0.72, 0.42), emit_strength=25.0),
    'oven':     mat('oven', (0.2, 0.05, 0.0), 0.5, emit=(1.0, 0.36, 0.08), emit_strength=6.0),
    'leaf':     mat('leaf', (0.13, 0.25, 0.12), 0.8, bump='voronoi', bump_scale=9, bump_strength=0.6),
    'bark':     mat('bark', (0.20, 0.13, 0.08), 0.9),
    'dough':    mat('dough', (0.92, 0.84, 0.68), 0.7),
    'loaf':     mat('loaf', (0.62, 0.34, 0.12), 0.65, bump='noise', bump_scale=12, bump_strength=0.2),
    'flour':    mat('flour', (0.96, 0.95, 0.92), 0.9),
    'chalk':    mat('chalk', (0.08, 0.10, 0.10), 0.9),
    'chalktext':mat('chalktext', (0.95, 0.95, 0.9), 0.9),
    'skin1':    mat('skin1', (0.80, 0.58, 0.42), 0.5),
    'skin2':    mat('skin2', (0.52, 0.34, 0.22), 0.5),
    'skin3':    mat('skin3', (0.92, 0.72, 0.58), 0.5),
    'skin4':    mat('skin4', (0.35, 0.22, 0.14), 0.5),
    'apron':    mat('apron', (0.90, 0.86, 0.78), 0.8),
    'haze':     mat('haze', (0.20, 0.22, 0.34), 0.9),
}
CLOTH = [mat('cloth%d' % i, c, 0.85) for i, c in enumerate([
    (0.62, 0.20, 0.16), (0.18, 0.30, 0.52), (0.82, 0.62, 0.22), (0.24, 0.44, 0.34),
    (0.55, 0.40, 0.58), (0.86, 0.48, 0.30), (0.30, 0.30, 0.34), (0.70, 0.66, 0.58)])]
SKIN = [M['skin1'], M['skin2'], M['skin3'], M['skin4']]

# ---------------------------------------------------------------- geometry helpers
def finish(obj, m, bevel=0.0, smooth=False):
    if m: obj.data.materials.append(m)
    if bevel:
        b = obj.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 3; b.limit_method = 'ANGLE'
    if smooth:
        for p in obj.data.polygons: p.use_smooth = True
    return obj

def box(name, x0, x1, y0, y1, z0, z1, m=None, bevel=0.02, parent=None):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); col.objects.link(o)
    o.scale = ((x1 - x0), (y1 - y0), (z1 - z0)); o.location = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    bpy.context.view_layer.update()
    o.data.transform(o.matrix_basis); o.matrix_basis.identity()
    if parent: o.parent = parent
    return finish(o, m, bevel)

def cyl(name, x, y, z0, z1, r, m=None, verts=24, r2=None, parent=None, bevel=0.0):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=z1 - z0)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); col.objects.link(o)
    o.location = (x, y, (z0 + z1) / 2)
    if parent: o.parent = parent
    return finish(o, m, bevel, True)

def sphere(name, x, y, z, r, m=None, sx=1, sy=1, sz=1, parent=None, segs=24):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=segs // 2, radius=r)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); col.objects.link(o)
    o.location = (x, y, z); o.scale = (sx, sy, sz)
    if parent: o.parent = parent
    return finish(o, m, 0, True)

def text(name, body, x, y, z, size, m, align='CENTER', extrude=0.02, rot=(math.pi / 2, 0, 0), parent=None):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = body; cu.size = size
    cu.align_x = align; cu.align_y = 'CENTER'; cu.extrude = extrude; cu.bevel_depth = extrude * 0.3
    o = bpy.data.objects.new(name, cu); col.objects.link(o)
    o.location = (x, y, z); o.rotation_euler = rot
    if parent: o.parent = parent
    o.data.materials.append(m)
    return o

def empty(name, loc):
    o = bpy.data.objects.new(name, None); col.objects.link(o); o.location = loc; return o

def group(name):
    return empty(name, (0, 0, 0))

def point_light(name, loc, energy, color=(1.0, 0.72, 0.45), radius=0.08):
    l = bpy.data.lights.new(name, 'POINT'); l.energy = energy; l.color = color; l.shadow_soft_size = radius
    o = bpy.data.objects.new(name, l); col.objects.link(o); o.location = loc; return o

def area_light(name, loc, energy, size, color=(1.0, 0.75, 0.5), rot=(0, 0, 0)):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = energy; l.color = color; l.size = size
    o = bpy.data.objects.new(name, l); col.objects.link(o); o.location = loc; o.rotation_euler = rot; return o

# ---------------------------------------------------------------- people (carved figures)
def figure(name, x, y, facing, seated=False, cloth=None, skin=None, apron=False, height=1.0, parent=None, arms_fwd=True, cap=False):
    """A simple carved-wood style figure. facing: radians around Z (0 = looking +Y)."""
    g = empty(name, (x, y, 0)); g.rotation_euler = (0, 0, facing)
    if parent: g.parent = parent
    cloth = cloth or random.choice(CLOTH); skin = skin or random.choice(SKIN)
    h = height
    hip = 0.47 if seated else 0.86
    if seated:
        box(name + '_thigh', -0.13, 0.13, 0.0, 0.40, hip - 0.06, hip + 0.08, M['dark'], 0.05, g)
        box(name + '_shin', -0.13, 0.13, 0.32, 0.44, 0.15, hip, M['dark'], 0.04, g)
    else:
        box(name + '_legs', -0.13, 0.13, -0.08, 0.08, 0.15, hip, M['dark'], 0.05, g)
    torso = cyl(name + '_torso', 0, 0, hip, hip + 0.56 * h, 0.19, cloth, 20, r2=0.15, parent=g)
    torso.scale = (1, 0.72, 1)
    if apron:
        box(name + '_apron', -0.15, 0.15, 0.10, 0.13, hip - 0.25, hip + 0.42, M['apron'], 0.01, g)
    sphere(name + '_head', 0, 0, hip + 0.56 * h + 0.17, 0.13, skin, 1, 1, 1.1, g)
    hair = random.choice([M['dark'], M['bark'], M['loaf'], CLOTH[6]])
    sphere(name + '_hair', 0, -0.02, hip + 0.56 * h + 0.22, 0.135, hair, 1.02, 1.02, 0.75, g)
    if cap:
        cyl(name + '_cap', 0, 0, hip + 0.56 * h + 0.24, hip + 0.56 * h + 0.46, 0.12, M['flour'], 20, r2=0.15, parent=g)
        sphere(name + '_cap_top', 0, 0, hip + 0.56 * h + 0.47, 0.16, M['flour'], 1, 1, 0.45, g)
    for side in (-1, 1):
        a = cyl(name + '_arm%d' % side, 0, 0, 0, 0.46, 0.055, cloth, 12, parent=g)
        a.location = (side * 0.21, 0.12 if arms_fwd else 0.0, hip + 0.34)
        a.rotation_euler = (math.radians(-60 if arms_fwd else -8), 0, 0)
        sphere(name + '_hand%d' % side, side * 0.21, 0.40 if arms_fwd else 0.02, hip + 0.18 if arms_fwd else hip - 0.08, 0.055, skin, parent=g)
    return g

# ---------------------------------------------------------------- street
STREET = group('street')
box('road', -40, 40, -40, -2.4, -0.2, 0.0, M['road'], 0)
box('kerb', -40, 40, -2.4, -2.15, -0.2, 0.16, M['kerb'], 0.03)
box('pavement', -40, 40, -2.15, 0.0, -0.2, 0.15, M['pave'], 0)
for i in range(-36, 40, 4):  # road markings
    box('mark%d' % i, i, i + 2, -8.2, -8.05, 0.0, 0.004, M['cream'], 0)

def facade_with_openings(prefix, x0, x1, z_top, wall_m, openings, depth=0.3):
    """Front wall at y in [-depth, 0] with rectangular openings [(ox0, ox1, oz0, oz1)]."""
    xs = sorted(set([x0, x1] + [o[0] for o in openings] + [o[1] for o in openings]))
    for i in range(len(xs) - 1):
        a, b = xs[i], xs[i + 1]
        holes = sorted([(o[2], o[3]) for o in openings if o[0] <= a and o[1] >= b])
        z = 0.15
        for (h0, h1) in holes:
            if h0 > z: box('%s_w%d_%g' % (prefix, i, z), a, b, -depth, 0, z, h0, wall_m, 0.01)
            z = h1
        if z_top > z: box('%s_w%d_%g' % (prefix, i, z), a, b, -depth, 0, z, z_top, wall_m, 0.01)

def window_frame(prefix, x0, x1, z0, z1, m, mullions=2, glass=True, y=-0.15):
    t = 0.06
    box(prefix + '_fl', x0, x0 + t, y - 0.05, y + 0.05, z0, z1, m, 0.01)
    box(prefix + '_fr', x1 - t, x1, y - 0.05, y + 0.05, z0, z1, m, 0.01)
    box(prefix + '_fb', x0, x1, y - 0.08, y + 0.05, z0, z0 + t, m, 0.01)
    box(prefix + '_ft', x0, x1, y - 0.05, y + 0.05, z1 - t, z1, m, 0.01)
    for k in range(1, mullions + 1):
        mx = x0 + (x1 - x0) * k / (mullions + 1)
        box(prefix + '_m%d' % k, mx - 0.025, mx + 0.025, y - 0.03, y + 0.03, z0, z1, m, 0.005)
    if glass:
        box(prefix + '_glass', x0, x1, y - 0.005, y + 0.005, z0, z1, M['glass'], 0)

# ---- Café (Kettle & Crumb): x -6..2
CX0, CX1 = -6.0, 2.0
WIN = (-5.3, 0.1, 0.75, 3.15)
DOOR = (0.55, 1.6, 0.15, 2.7)
facade_with_openings('cafe', CX0, CX1, 4.2, M['cafe'], [WIN, DOOR])
box('cafe_upper', CX0, CX1, -0.3, 0, 4.2, 8.0, M['plaster'], 0.01)
box('cafe_cornice', CX0 - 0.1, CX1 + 0.1, -0.45, 0.05, 4.1, 4.3, M['trim'], 0.03)
box('cafe_cornice2', CX0 - 0.15, CX1 + 0.15, -0.5, 0.05, 7.9, 8.15, M['trim'], 0.03)
box('cafe_roof', CX0 - 0.2, CX1 + 0.2, -0.6, 8.2, 8.15, 8.35, M['slate'], 0.02)
window_frame('cafe_win', *WIN, M['trim'], 2)
window_frame('cafe_door', DOOR[0], DOOR[1], DOOR[2], DOOR[3], M['trim'], 0)
box('cafe_sign', -5.3, 0.1, -0.42, -0.3, 3.5, 4.05, M['cafe'], 0.02)
box('cafe_sign_edge', -5.35, 0.15, -0.36, -0.3, 3.45, 4.1, M['gold'], 0.01)
text('cafe_sign_text', 'Kettle & Crumb', -2.6, -0.44, 3.8, 0.38, M['gold'])
text('cafe_sign_small', 'CAFÉ  ·  EST. 1998', -2.6, -0.44, 3.58, 0.1, M['cream'])
for i, ux in enumerate([-4.6, -2.2, 0.4]):  # upper windows
    box('cafe_upwin%d' % i, ux - 0.6, ux + 0.6, -0.32, -0.28, 5.0, 6.6, M['warmwin'] if i == 1 else (M['dimwin'] if i == 0 else M['darkwin']), 0)
    window_frame('cafe_upf%d' % i, ux - 0.65, ux + 0.65, 4.95, 6.65, M['trim'], 1, False, -0.32)
    box('cafe_sill%d' % i, ux - 0.75, ux + 0.75, -0.48, -0.28, 4.85, 4.95, M['trim'], 0.02)
# awning: tilted striped canopy
# awning: striped canopy hinged under the sign, sloping out over the pavement
AW_W = (0.1 + 5.5) / 12
for i in range(12):
    x = -5.5 + i * AW_W
    st = box('awning%d' % i, x, x + AW_W, -1.25, 0.0, -0.03, 0.03, M['cream'] if i % 2 else M['teal'], 0.005)
    st.location = (0, -0.32, 3.42); st.rotation_euler = (math.radians(24), 0, 0)
    box('valance%d' % i, x, x + AW_W, -1.52, -1.48, 2.7, 2.93, M['cream'] if i % 2 else M['teal'], 0.005)

# Café interior: floor, walls, ceiling, counter, tables, lamps
INT = (CX0 + 0.3, CX1 - 0.3, 0.0, 7.0)
box('cafe_floor', CX0, CX1, 0, 7.2, 0.0, 0.15, M['floor'], 0)
box('cafe_back', CX0, CX1, 7.0, 7.3, 0.15, 4.2, M['plaster3'], 0)
box('cafe_left', CX0, CX0 + 0.3, 0, 7.3, 0.15, 4.2, M['plaster3'], 0)
box('cafe_right', CX1 - 0.3, CX1, 0, 7.3, 0.15, 4.2, M['plaster3'], 0)
box('cafe_ceiling', CX0, CX1, 0, 7.3, 3.9, 4.2, M['plaster'], 0)
box('wainscot', CX0 + 0.3, CX1 - 0.3, 6.92, 7.0, 0.15, 1.2, M['cafe'], 0.01)
for k in range(3):  # shelves with jars on back wall
    z = 1.9 + k * 0.55
    box('shelf%d' % k, -5.2, -1.6, 6.65, 7.0, z, z + 0.05, M['wood'], 0.01)
    for j in range(7):
        jx = -5.0 + j * 0.5 + random.uniform(-0.05, 0.05)
        cyl('jar%d_%d' % (k, j), jx, 6.83, z + 0.05, z + 0.05 + random.uniform(0.2, 0.35), 0.09, random.choice([M['cream'], M['teal'], M['loaf'], M['brass']]), 16, bevel=0.01)
box('menu_board', -0.9, 1.3, 6.95, 7.0, 1.6, 3.1, M['chalk'], 0.02)
box('menu_frame', -0.95, 1.35, 6.97, 7.0, 1.55, 3.15, M['wood'], 0.01)
for k in range(5):
    box('menu_line%d' % k, -0.6, 0.9 - (k % 2) * 0.4, 6.94, 6.945, 2.75 - k * 0.22, 2.78 - k * 0.22, M['chalktext'], 0)
# counter on the right
box('counter', -0.4, 1.6, 4.3, 5.1, 0.15, 1.15, M['wood'], 0.03)
box('counter_top', -0.5, 1.7, 4.2, 5.2, 1.15, 1.22, M['cream'], 0.02)
box('till', 0.9, 1.3, 4.5, 4.8, 1.22, 1.45, M['dark'], 0.02)
cyl('cake_stand', 0.1, 4.6, 1.22, 1.45, 0.18, M['cream'], 24, bevel=0.01)
sphere('cake', 0.1, 4.6, 1.52, 0.16, M['loaf'], 1, 1, 0.55)
cyl('coffee_machine', -0.15, 4.9, 1.22, 1.7, 0.16, M['brass'], 24, bevel=0.01)
# tables and chairs (three long workshop tables)
TABLES = [(-4.3, 2.6), (-2.4, 2.6), (-3.35, 4.6)]
def chair(name, x, y, facing):
    g = empty(name, (x, y, 0)); g.rotation_euler = (0, 0, facing)
    box(name + '_seat', -0.2, 0.2, -0.2, 0.2, 0.55, 0.6, M['wood'], 0.01, g)
    box(name + '_back', -0.2, 0.2, -0.22, -0.18, 0.6, 1.05, M['wood'], 0.01, g)
    for lx in (-0.17, 0.17):
        for ly in (-0.17, 0.17):
            box(name + '_leg%g%g' % (lx, ly), lx - 0.02, lx + 0.02, ly - 0.02, ly + 0.02, 0.15, 0.55, M['wood'], 0, g)
    return g
for t, (tx, ty) in enumerate(TABLES):
    box('table%d' % t, tx - 0.75, tx + 0.75, ty - 0.45, ty + 0.45, 0.9, 0.97, M['wood'], 0.02)
    for lx in (-0.68, 0.68):
        for ly in (-0.38, 0.38):
            box('tleg%d_%g_%g' % (t, lx, ly), tx + lx - 0.03, tx + lx + 0.03, ty + ly - 0.03, ty + ly + 0.03, 0.15, 0.9, M['dark'], 0)
    for side in (-1, 1):
        for cx in (-0.4, 0.4):
            chair('chair%d_%d_%g' % (t, side, cx), tx + cx, ty + side * 0.72, 0 if side < 0 else math.pi)
# pendant lamps
for i, (lx, ly) in enumerate([(-4.3, 2.6), (-2.4, 2.6), (-3.35, 4.6), (0.6, 4.7)]):
    cyl('cord%d' % i, lx, ly, 2.8, 3.9, 0.01, M['dark'], 8)
    cyl('shade%d' % i, lx, ly, 2.55, 2.85, 0.28, M['brass'], 32, r2=0.06)
    sphere('bulb%d' % i, lx, ly, 2.55, 0.08, M['bulb'])
    point_light('lamp%d' % i, (lx, ly, 2.45), 140)
area_light('cafe_fill', (-2.0, 3.5, 3.85), 260, 4.5, (1.0, 0.78, 0.55), (0, 0, 0))

# Pop-up layer: appears for the workshop chapters
POPUP = group('popup')
seat_spots = []
for t, (tx, ty) in enumerate(TABLES):
    for side in (-1, 1):
        for cx in (-0.4, 0.4):
            seat_spots.append((tx + cx, ty + side * 0.72, 0 if side < 0 else math.pi))
random.shuffle(seat_spots)
for i, (sx, sy, f) in enumerate(seat_spots[:11]):
    fig = figure('guest%d' % i, sx, sy, f, seated=True, parent=POPUP, apron=(i % 3 == 0))
for t, (tx, ty) in enumerate(TABLES):  # boards, dough, flour
    for k in range(4):
        dx = tx - 0.45 + k * 0.3
        box('board%d_%d' % (t, k), dx - 0.12, dx + 0.12, ty - 0.12, ty + 0.12, 0.97, 0.99, M['wood'], 0.005, POPUP)
        sphere('dough%d_%d' % (t, k), dx, ty, 1.03, 0.08, M['dough'], 1.2, 1, 0.6, POPUP)
    sphere('flour%d' % t, tx + 0.5, ty + 0.1, 0.98, 0.12, M['flour'], 1.6, 1, 0.12, POPUP)
baker_in = figure('baker_in', -3.35, 5.75, math.pi, cloth=CLOTH[6], skin=M['skin2'], apron=True, parent=POPUP, height=1.08, cap=True)
box('demo_table', -4.1, -2.6, 5.15, 5.55, 0.9, 0.97, M['wood'], 0.02, POPUP)
for k in range(3):
    sphere('demo_loaf%d' % k, -3.8 + k * 0.45, 5.35, 1.05, 0.13, M['loaf'], 1.5, 1, 0.75, POPUP)
box('banner', -4.6, -2.1, 6.9, 6.93, 2.9, 3.4, M['cream'], 0.01, POPUP)
text('banner_text', 'SOURDOUGH CLASS TODAY', -3.35, 6.88, 3.15, 0.16, M['cafe'], parent=POPUP)
# A-board outside
ab = empty('aboard', (2.15, -1.35, 0.15)); ab.parent = POPUP
box('aboard_l', -0.32, 0.32, -0.05, 0.05, 0.0, 1.0, M['chalk'], 0.02, ab).rotation_euler = (math.radians(12), 0, 0)
text('aboard_t', 'POP-UP\nTODAY', 0, -0.2, 0.62, 0.15, M['chalktext'], parent=ab)
# string lights across the café window when busy
for k in range(14):
    x = -5.2 + k * 0.4
    sag = 0.12 * math.sin(math.pi * k / 13)
    sphere('festoon%d' % k, x, -0.75, 3.28 - sag, 0.045, M['bulb'], parent=POPUP)

# ---- Neighbour: x 2..7
facade_with_openings('nb', 2.0, 7.0, 6.2, M['plaster2'], [(2.6, 3.6, 0.15, 2.6), (4.4, 6.4, 0.8, 2.6)])
box('nb_back', 2.0, 7.0, 3.0, 3.3, 0.15, 6.2, M['plaster2'], 0)
box('nb_inner', 2.0, 7.0, 0.0, 3.0, 0.0, 0.15, M['floor'], 0)
box('nb_glassfill', 4.4, 6.4, -0.2, -0.1, 0.8, 2.6, M['darkwin'], 0)
box('nb_door', 2.6, 3.6, -0.2, -0.1, 0.15, 2.6, M['dark'], 0.01)
box('nb_cornice', 1.95, 7.05, -0.45, 0.05, 6.1, 6.35, M['trim'], 0.03)
box('nb_roof', 1.9, 7.1, -0.6, 3.4, 6.35, 6.5, M['slate'], 0.02)
for i, ux in enumerate([3.2, 5.6]):
    box('nb_up%d' % i, ux - 0.55, ux + 0.55, -0.32, -0.28, 3.6, 5.2, M['darkwin'], 0)
    window_frame('nb_upf%d' % i, ux - 0.6, ux + 0.6, 3.55, 5.25, M['trim'], 1, False, -0.32)

# ---- Bakery (Hearth Street Bakery): x 7..14
BX0, BX1 = 7.0, 14.0
BWIN = (7.8, 11.6, 0.75, 3.0)
BDOOR = (12.2, 13.3, 0.15, 2.7)
facade_with_openings('bk', BX0, BX1, 5.8, M['brick'], [BWIN, BDOOR])
window_frame('bk_win', *BWIN, M['cream'], 2)
window_frame('bk_door', *BDOOR, M['cream'], 0)
# gable
gable = bpy.data.meshes.new('gable'); bm = bmesh.new()
v = [bm.verts.new(p) for p in [(BX0, -0.3, 5.8), (BX1, -0.3, 5.8), ((BX0 + BX1) / 2, -0.3, 8.6), (BX0, 0, 5.8), (BX1, 0, 5.8), ((BX0 + BX1) / 2, 0, 8.6)]]
bm.faces.new([v[0], v[1], v[2]]); bm.faces.new([v[5], v[4], v[3]]); bm.faces.new([v[0], v[3], v[4], v[1]]); bm.faces.new([v[1], v[4], v[5], v[2]]); bm.faces.new([v[2], v[5], v[3], v[0]])
bm.to_mesh(gable); bm.free(); go = bpy.data.objects.new('gable', gable); col.objects.link(go); go.data.materials.append(M['brick'])
rf = bpy.data.meshes.new('bk_roof'); bm = bmesh.new()
mx = (BX0 + BX1) / 2
pts = [(BX0 - 0.35, -0.6, 5.55), (mx, -0.6, 8.85), (BX1 + 0.35, -0.6, 5.55), (BX1 + 0.35, 5.4, 5.55), (mx, 5.4, 8.85), (BX0 - 0.35, 5.4, 5.55)]
vv = [bm.verts.new(q) for q in pts]
bm.faces.new([vv[0], vv[1], vv[4], vv[5]]); bm.faces.new([vv[1], vv[2], vv[3], vv[4]])
bm.faces.new([vv[0], vv[1], vv[2]]); bm.faces.new([vv[3], vv[4], vv[5]])
bm.to_mesh(rf); bm.free()
ro = bpy.data.objects.new('bk_roof', rf); col.objects.link(ro); ro.data.materials.append(M['slate'])
so = ro.modifiers.new('thick', 'SOLIDIFY'); so.thickness = 0.16
box('chimney', 12.2, 12.8, 1.5, 2.1, 6.5, 9.6, M['brick2'], 0.02)
box('bk_sign', 7.8, 11.6, -0.42, -0.3, 3.3, 3.95, M['cream'], 0.02)
text('bk_sign_text', 'Hearth Street', 9.7, -0.44, 3.72, 0.3, M['brick2'])
text('bk_sign_small', 'BAKERY', 9.7, -0.44, 3.45, 0.14, M['brick2'])
box('bk_upwin', 9.9, 11.1, -0.32, -0.28, 6.1, 7.4, M['dimwin'], 0)
window_frame('bk_upf', 9.85, 11.15, 6.05, 7.45, M['cream'], 1, False, -0.32)
# bakery interior
box('bk_floor', BX0, BX1, 0, 5.2, 0.0, 0.15, M['floor'], 0)
box('bk_back', BX0, BX1, 5.0, 5.3, 0.15, 5.8, M['brick2'], 0)
box('bk_ceil', BX0, BX1, 0, 5.3, 3.5, 3.8, M['plaster'], 0)
box('bk_l', BX0, BX0 + 0.3, 0, 5.3, 0.15, 5.8, M['brick2'], 0)
box('bk_r', BX1 - 0.3, BX1, 0, 5.3, 0.15, 5.8, M['brick2'], 0)
# oven: brick dome with glowing mouth
sphere('oven_dome', 9.7, 4.4, 1.0, 1.15, M['brick2'], 1.2, 0.8, 0.9)
box('oven_base', 8.3, 11.1, 3.6, 5.0, 0.15, 1.0, M['brick2'], 0.02)
sphere('oven_mouth', 9.7, 3.55, 1.35, 0.42, M['oven'], 1.1, 0.25, 0.75)
point_light('oven_glow', (9.7, 3.0, 1.4), 420, (1.0, 0.45, 0.15), 0.4)
for k in range(3):  # racks of loaves
    z = 1.0 + k * 0.6
    box('rack%d' % k, 11.8, 13.6, 4.4, 4.9, z, z + 0.04, M['wood'], 0.01)
    for j in range(5):
        sphere('rack_loaf%d_%d' % (k, j), 12.0 + j * 0.35, 4.65, z + 0.12, 0.13, M['loaf'], 1.3, 0.9, 0.7)
box('bk_table', 8.6, 10.8, 1.6, 2.5, 0.9, 0.98, M['wood'], 0.02)
for lx in (8.7, 10.7):
    for ly in (1.7, 2.4):
        box('bk_tleg%g%g' % (lx, ly), lx - 0.03, lx + 0.03, ly - 0.03, ly + 0.03, 0.15, 0.9, M['dark'], 0)
sphere('bk_dough', 9.6, 2.05, 1.06, 0.16, M['dough'], 1.5, 1.1, 0.55)
sphere('bk_flour', 10.3, 2.1, 0.99, 0.18, M['flour'], 1.5, 1, 0.1)
baker = figure('baker', 9.6, 2.85, math.pi, cloth=CLOTH[6], skin=M['skin2'], apron=True, height=1.08, cap=True)
for i, lx in enumerate([8.6, 10.8]):
    cyl('bk_cord%d' % i, lx, 2.0, 2.6, 3.5, 0.01, M['dark'], 8)
    cyl('bk_shade%d' % i, lx, 2.0, 2.35, 2.62, 0.24, M['dark'], 24, r2=0.05)
    sphere('bk_bulb%d' % i, lx, 2.0, 2.35, 0.07, M['bulb'])
    point_light('bk_lamp%d' % i, (lx, 2.0, 2.25), 110)

# ---- Flanking buildings for depth
def townhouse(prefix, x0, x1, height, m, lit=(), seed=0):
    rnd = random.Random(seed)
    box(prefix + '_body', x0, x1, -0.3, 6.0, 0.15, height, m, 0.01)
    box(prefix + '_cornice', x0 - 0.05, x1 + 0.05, -0.45, 0.05, height - 0.1, height + 0.12, M['trim'], 0.03)
    box(prefix + '_roof', x0 - 0.1, x1 + 0.1, -0.6, 6.0, height + 0.12, height + 0.28, M['slate'], 0.02)
    cols = max(2, int((x1 - x0) / 2.1))
    k = 0
    for row, z in enumerate(range(1, int(height - 1), 2)):
        for c in range(cols):
            wx = x0 + (x1 - x0) * (c + 0.5) / cols
            lit_now = (k in lit) or rnd.random() < 0.3
            box('%s_win%d' % (prefix, k), wx - 0.45, wx + 0.45, -0.32, -0.29, z + 0.1, z + 1.45, M['warmwin'] if lit_now and row > 0 else (M['dimwin'] if lit_now else M['darkwin']), 0)
            window_frame('%s_wf%d' % (prefix, k), wx - 0.5, wx + 0.5, z + 0.05, z + 1.5, M['trim'], 0, False, -0.33)
            k += 1
townhouse('tA', -12.5, -6.0, 9.0, M['brick2'], lit=(2,), seed=1)
townhouse('tB', -19.0, -12.5, 7.5, M['plaster3'], seed=2)
townhouse('tC', 14.0, 19.5, 8.5, M['plaster2'], lit=(4,), seed=3)
townhouse('tD', 19.5, 26.0, 10.0, M['brick'], seed=4)
townhouse('tE', -26.0, -19.0, 9.5, M['plaster2'], seed=5)
# far row across the canal / behind the street (background silhouettes)
for i in range(16):
    x = -40 + i * 5.2
    h = random.uniform(8, 12)
    box('far%d' % i, x, x + 5.0, 22, 26, 0, h, M['haze'], 0.02)

# street lamps, trees, bench
def street_lamp(name, x):
    cyl(name + '_pole', x, -1.85, 0.15, 3.6, 0.05, M['dark'], 12)
    box(name + '_arm', x - 0.03, x + 0.03, -1.85, -1.35, 3.5, 3.56, M['dark'], 0)
    cyl(name + '_cage', x, -1.35, 3.05, 3.5, 0.16, M['dark'], 6, r2=0.1)
    sphere(name + '_glow', x, -1.35, 3.25, 0.1, M['bulb'])
    point_light(name + '_light', (x, -1.35, 3.15), 220, (1.0, 0.7, 0.4), 0.15)
for i, x in enumerate([-8.0, 4.5, 16.5, -20.0, 27.0]):
    street_lamp('lamp_st%d' % i, x)
def tree(name, x, y, s=1.0):
    cyl(name + '_trunk', x, y, 0.15, 2.4 * s, 0.11 * s, M['bark'], 10)
    for k in range(5):
        sphere(name + '_leaf%d' % k, x + random.uniform(-0.6, 0.6) * s, y + random.uniform(-0.4, 0.4) * s, (2.6 + random.uniform(0, 1.2)) * s, random.uniform(0.7, 1.0) * s, M['leaf'], segs=12)
tree('tree0', -10.5, -1.4)
tree('tree1', 6.4, -1.45, 0.9)
tree('tree2', 18.0, -1.4, 1.05)
box('bench_seat', 5.0, 6.2, -1.2, -0.8, 0.55, 0.6, M['wood'], 0.01)
box('bench_back', 5.0, 6.2, -0.82, -0.76, 0.6, 1.0, M['wood'], 0.01)
for lx in (5.1, 6.1):
    box('bench_leg%g' % lx, lx - 0.03, lx + 0.03, -1.2, -0.8, 0.15, 0.55, M['dark'], 0)
# passers-by on the street (always present)
figure('walker0', -1.0, -1.3, math.radians(80), arms_fwd=False)
figure('walker1', 13.6, -1.1, math.radians(-95), arms_fwd=False)
figure('walker2', 21.0, -1.5, math.radians(100), arms_fwd=False)

# ---------------------------------------------------------------- world & sun
world = bpy.data.worlds.new('dusk'); scene.world = world; world.use_nodes = True
wn = world.node_tree.nodes; wl = world.node_tree.links
bg = wn.get('Background')
tco = wn.new('ShaderNodeTexCoord'); sep = wn.new('ShaderNodeSeparateXYZ')
ramp = wn.new('ShaderNodeValToRGB')
els = ramp.color_ramp.elements
els[0].position = 0.0; els[0].color = (1.0, 0.50, 0.30, 1)       # horizon glow
els[1].position = 0.42; els[1].color = (0.035, 0.05, 0.16, 1)    # deep evening blue
mid = els.new(0.10); mid.color = (0.62, 0.34, 0.42, 1)            # dusty rose
mid2 = els.new(0.22); mid2.color = (0.20, 0.20, 0.42, 1)          # violet
wl.new(tco.outputs['Generated'], sep.inputs['Vector']); wl.new(sep.outputs['Z'], ramp.inputs['Fac'])
wl.new(ramp.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = 0.9
sun_l = bpy.data.lights.new('sun', 'SUN'); sun_l.energy = 1.1; sun_l.color = (1.0, 0.50, 0.28); sun_l.angle = math.radians(3)
sun = bpy.data.objects.new('sun', sun_l); col.objects.link(sun)
sun.rotation_euler = (math.radians(84), 0, math.radians(-118))
fill_l = bpy.data.lights.new('skyfill', 'SUN'); fill_l.energy = 0.18; fill_l.color = (0.45, 0.55, 0.85)
fill = bpy.data.objects.new('skyfill', fill_l); col.objects.link(fill); fill.rotation_euler = (math.radians(35), 0, math.radians(30))

# ---------------------------------------------------------------- camera path
cam_d = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cam_d); col.objects.link(cam)
scene.camera = cam
target = empty('cam_target', (0, 0, 0))
tc = cam.constraints.new('TRACK_TO'); tc.target = target; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
cam_d.dof.use_dof = True; cam_d.dof.focus_object = target
portrait = FRAMING == 'portrait'
# (frame, camera location, look-at target, lens mm, f-stop)
KEYS = [
    (0,   (-9.5, -11.0, 1.35), (-2.0, 1.5, 2.6), 26, 2.4),   # 1 the café, empty on a Tuesday
    (24,  (10.1, -6.4, 1.7),   (9.8, 2.4, 2.05), 30, 1.8),   # 2 the baker two doors down
    (48,  (4.5, -21.0, 9.5),   (4.0, 1.5, 1.6),  32, 4.0),   # 3 the match: both shops at once
    (60,  (-2.6, -4.0, 1.9),   (-3.0, 3.6, 1.3), 28, 2.4),   #   approach the café window
    (72,  (-2.9, 0.9, 2.05),   (-3.3, 4.2, 1.0), 22, 2.0),   # 4 inside: the pop-up runs
    (96,  (0.95, 1.6, 1.75),   (-2.2, 4.8, 1.15), 24, 2.0),  # 5 what each side gets
    (106, (1.1, -0.9, 1.65),   (-1.6, 4.0, 1.4),  24, 2.6),  #   back out through the door, still facing in
    (120, (3.0, -17.5, 3.2),   (3.5, 2.0, 2.3),  30, 3.2),   # 6 your turn: the street at night
]
# Desktop: the text cards cover the left ~45% of the screen, so the wide shots
# open up and the subject is shifted right (see shift_x below).
DESKTOP_LENS = {48: 21, 120: 20}
DESKTOP_TARGET = {48: (2.5, 1.5, 1.6), 120: (2.2, 2.0, 2.3)}
for f, loc, tgt, lens, fstop in KEYS:
    scene.frame_set(f)
    cam.location = loc; cam.keyframe_insert('location', frame=f)
    target.location = tgt if portrait else DESKTOP_TARGET.get(f, tgt); target.keyframe_insert('location', frame=f)
    cam_d.lens = lens * 0.62 if portrait else DESKTOP_LENS.get(f, lens); cam_d.keyframe_insert('lens', frame=f)
    cam_d.dof.aperture_fstop = fstop; cam_d.dof.keyframe_insert('aperture_fstop', frame=f)

def ease_all(ob):
    ad = ob.animation_data
    if not ad or not ad.action: return
    try:
        curves = ad.action.fcurves
    except AttributeError:  # Blender 5 layered actions
        curves = []
        for layer in ad.action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    curves.extend(bag.fcurves)
    for fc in curves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'BEZIER'; kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
for ob in (cam, target, cam_d):
    ease_all(ob)

# pop-up layer visibility: hidden for chapters 1-3, visible from frame 54
def set_vis(ob, frame, hidden):
    ob.hide_render = hidden; ob.keyframe_insert('hide_render', frame=frame)
    ob.hide_viewport = hidden; ob.keyframe_insert('hide_viewport', frame=frame)
def descendants(root):
    out = []
    for o in bpy.data.objects:
        p = o.parent
        while p is not None:
            if p == root: out.append(o); break
            p = p.parent
    return out
pop = descendants(POPUP)
for o in pop:
    set_vis(o, 0, True); set_vis(o, 53, True); set_vis(o, 54, False)
    ad = o.animation_data
    if ad and ad.action:
        try:
            for fc in ad.action.fcurves:
                for kp in fc.keyframe_points: kp.interpolation = 'CONSTANT'
        except AttributeError:
            pass

# ---------------------------------------------------------------- callout anchors
ANCHORS = {
    'cafeTables':  (-3.35, 3.6, 1.0),    # empty room / later the full room
    'cafeWindow':  (-2.6, -0.2, 3.2),    # hours on the window
    'baker':       (9.6, 2.85, 1.75),
    'oven':        (9.7, 3.6, 1.35),
    'route':       (4.6, -1.5, 0.2),     # between the two doors
    'bakeryDoor':  (12.75, -0.3, 1.5),
    'cafeDoor':    (1.1, -0.3, 1.5),
    'guests':      (-2.4, 2.6, 1.45),
    'bakerInside': (-3.35, 5.75, 1.9),
    'till':        (1.1, 4.65, 1.4),
    'street':      (3.0, -1.0, 2.6),
    'counter':     (0.1, 4.6, 1.6),      # cake stand on the café counter
    'menuBoard':   (0.2, 6.95, 2.5),
}
anchor_objs = {k: empty('anchor_' + k, v) for k, v in ANCHORS.items()}

# ---------------------------------------------------------------- render settings
r = scene.render
r.engine = 'BLENDER_EEVEE'
r.resolution_x, r.resolution_y = (900, 1600) if portrait else (1600, 900)
r.resolution_percentage = SCALE
r.film_transparent = False
FMT = opt('--format', 'WEBP')
r.image_settings.file_format = FMT
r.image_settings.quality = 78 if FMT == 'WEBP' else 82
for prop, val in (('shadow_pool_size', '1024'), ('taa_render_samples', SAMPLES), ('use_raytracing', True), ('use_shadows', True), ('shadow_ray_count', 2), ('use_fast_gi', True)):
    try: setattr(scene.eevee, prop, val)
    except Exception as e: print('eevee', prop, e)
try:
    scene.eevee.ray_tracing_options.resolution_scale = '2'
except Exception: pass
for vt in ('AgX', 'Filmic'):
    try:
        scene.view_settings.view_transform = vt; break
    except Exception: pass
for lk in ('AgX - Medium High Contrast', 'Medium High Contrast', 'Punchy'):
    try: scene.view_settings.look = lk; break
    except Exception: pass
scene.view_settings.exposure = 0.0
scene.frame_start, scene.frame_end = 0, LAST_FRAME
cam_d.sensor_fit = 'AUTO'
if portrait:
    cam_d.shift_y = -0.16   # lift the subject into the top half; the chapter card sits below
else:
    cam_d.shift_x = -0.17   # move the subject right, clear of the text cards on the left

# ---------------------------------------------------------------- anchors per frame
from bpy_extras.object_utils import world_to_camera_view
def export_anchors(path):
    data = {'frames': LAST_FRAME + 1, 'framing': FRAMING, 'chapters': [0, 24, 48, 72, 96, 120], 'anchors': {}}
    for k in ANCHORS: data['anchors'][k] = []
    for f in range(0, LAST_FRAME + 1):
        scene.frame_set(f)
        for k, o in anchor_objs.items():
            p = world_to_camera_view(scene, cam, o.matrix_world.translation)
            visible = p.z > 0 and -0.05 <= p.x <= 1.05 and -0.05 <= p.y <= 1.05
            data['anchors'][k].append([round(p.x, 4), round(1 - p.y, 4)] if visible else None)
    with open(path, 'w') as fh:
        fh.write('window.PopUpFrames = window.PopUpFrames || {};\nwindow.PopUpFrames[%s] = %s;\n' % (json.dumps(FRAMING), json.dumps(data, separators=(',', ':'))))

os.makedirs(OUT, exist_ok=True)
export_anchors(os.path.join(OUT, 'frames.js'))
if '--save-blend' in argv:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'scene.blend'))
if not ANCHORS_ONLY:
    frames = FRAMES if FRAMES is not None else list(range(0, LAST_FRAME + 1))
    for f in frames:
        scene.frame_set(f)
        r.filepath = os.path.join(OUT, 'f%03d.%s' % (f, 'webp' if FMT == 'WEBP' else 'jpg'))
        bpy.ops.render.render(write_still=True)
        print('RENDERED', f, flush=True)
