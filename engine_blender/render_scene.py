#!/usr/bin/env python3
"""
Engine B: Headless Blender 4.2+ Cycles CPU renderer for Aura Roblox Shorts.
Zero external Python packages (uses bpy, bmesh, mathutils, bundled numpy).
Inspired by MIT-licensed yuzhang-zhong/roblox-style-video & CocajolaOffical/town-story-engine.

Usage:
  blender --background --python engine_blender/render_scene.py -- \
    --timings work/timings.json --out-dir frames --start 0 --end 29 --samples 20
"""
import argparse
import json
import math
import os
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Vector, Euler


# World space (+X right, +Y up, +Z toward cam) -> Blender (+X right, -Y toward cam, +Z up)
def to_bl(x, y=0.0, z=0.0):
    return Vector((float(x), -float(z), float(y)))


def clamp(v, lo, hi):
    return lo if v < lo else hi if v > hi else v


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(t):
    u = clamp(t, 0.0, 1.0)
    return u * u * (3.0 - 2.0 * u)


def hex_lin(h):
    h = h.lstrip("#")
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), 1.0)


# ---------------- Deterministic debris physics (mirrors sceneData.ts) ----------------
def make_debris_seeds(count=24):
    out = []
    s = 1337
    def rnd():
        nonlocal s
        s = (s * 16807) % 2147483647
        return s / 2147483647.0
    for i in range(count):
        angle = (i / count) * math.pi * 2 + (rnd() - 0.5) * 0.25
        radius = 2.0 + rnd() * 2.2
        speed = 2.1 + rnd() * 3.0
        out.append({
            "angle": angle,
            "radius": radius,
            "vx": math.cos(angle) * speed,
            "vz": math.sin(angle) * speed,
            "vy": 4.4 + rnd() * 4.8,
            "rx": (rnd() - 0.5) * 6.0,
            "ry": (rnd() - 0.5) * 6.0,
            "rz": (rnd() - 0.5) * 6.0,
            "sx": 0.28 + rnd() * 0.34,
            "sy": 0.14 + rnd() * 0.18,
            "sz": 0.28 + rnd() * 0.32,
        })
    return out


def eval_debris(d, t, stomp_t):
    dt = max(0.0, t - stomp_t)
    g = 13.5
    y0 = 0.08
    x0 = math.cos(d["angle"]) * d["radius"]
    z0 = math.sin(d["angle"]) * d["radius"]
    if dt <= 0.0:
        return (x0, y0, z0), (0.0, d["angle"], 0.0)
    t_land = (d["vy"] + math.sqrt(d["vy"] ** 2 + 2 * g * y0)) / g
    if dt <= t_land:
        return (
            (x0 + d["vx"] * dt, max(0.1, y0 + d["vy"] * dt - 0.5 * g * dt * dt), z0 + d["vz"] * dt),
            (d["rx"] * dt, d["angle"] + d["ry"] * dt, d["rz"] * dt),
        )
    dt2 = dt - t_land
    vy2 = 0.34 * d["vy"]
    t_land2 = (2 * vy2) / g
    b_dt = min(dt2, t_land2)
    st = t_land + b_dt
    return (
        (x0 + d["vx"] * (t_land + b_dt * 0.45), max(0.1, 0.1 + vy2 * b_dt - 0.5 * g * b_dt * b_dt), z0 + d["vz"] * (t_land + b_dt * 0.45)),
        (d["rx"] * st * 0.8, d["angle"] + d["ry"] * st * 0.8, d["rz"] * st * 0.8),
    )


# ---------------- Procedural PBR Shaders ----------------
def make_pbr_mat(name, base_hex, kind="knit", roughness=0.72, metallic=0.0, bump_str=0.35):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = hex_lin(base_hex)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_str
    bump.inputs["Distance"].default_value = 0.03

    if kind == "cable":
        wave = nt.nodes.new("ShaderNodeTexWave")
        wave.wave_type = "BANDS"
        wave.bands_direction = "X"
        wave.inputs["Scale"].default_value = 14.0
        wave.inputs["Distortion"].default_value = 3.2
        wave.inputs["Detail"].default_value = 2.0
        nt.links.new(tex_coord.outputs["Object"], wave.inputs["Vector"])
        nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    elif kind == "knit":
        wave = nt.nodes.new("ShaderNodeTexWave")
        wave.wave_type = "BANDS"
        wave.bands_direction = "DIAGONAL"
        wave.inputs["Scale"].default_value = 26.0
        wave.inputs["Distortion"].default_value = 1.4
        nt.links.new(tex_coord.outputs["Object"], wave.inputs["Vector"])
        nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    elif kind == "hair":
        wave = nt.nodes.new("ShaderNodeTexWave")
        wave.wave_type = "BANDS"
        wave.bands_direction = "Z"
        wave.inputs["Scale"].default_value = 18.0
        wave.inputs["Distortion"].default_value = 2.5
        nt.links.new(tex_coord.outputs["Object"], wave.inputs["Vector"])
        nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    elif kind == "cobble":
        brick = nt.nodes.new("ShaderNodeTexBrick")
        brick.inputs["Color1"].default_value = hex_lin(base_hex)
        brick.inputs["Color2"].default_value = hex_lin("#2b3044")
        brick.inputs["Mortar"].default_value = hex_lin("#141724")
        brick.inputs["Scale"].default_value = 1.15
        brick.inputs["Mortar Size"].default_value = 0.03
        brick.inputs["Brick Width"].default_value = 0.85
        brick.inputs["Row Height"].default_value = 0.45
        nt.links.new(tex_coord.outputs["Object"], brick.inputs["Vector"])
        nt.links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    elif kind in ("stone", "armor", "denim", "leather"):
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 16.0 if kind in ("denim", "leather") else 6.5
        noise.inputs["Detail"].default_value = 6.0
        nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_emissive_mat(name, base_hex, strength=6.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    col = hex_lin(base_hex)
    bsdf.inputs["Base Color"].default_value = col
    bsdf.inputs["Emission Color"].default_value = col
    bsdf.inputs["Emission Strength"].default_value = strength
    bsdf.inputs["Roughness"].default_value = 0.15
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat, bsdf


# ---------------- Geometry Helpers ----------------
def make_bevel_box(name, size_xyz, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), bevel_w=0.05):
    sx, sy, sz = size_xyz
    mesh = bpy.data.meshes.new(name + "_m")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sz   # world Z -> Blender Y depth
        v.co.z *= sy   # world Y -> Blender Z height
    if bevel_w > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel_w, min(sx, sy, sz) * 0.25), segments=2, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.location = to_bl(*loc)
    obj.rotation_euler = Euler((rot[0], rot[2], rot[1]), "XYZ")
    return obj


def make_empty(name, parent=None, loc=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    if parent:
        e.parent = parent
    e.location = to_bl(*loc)
    return e


def make_sphere(name, radius, mat, parent=None, loc=(0, 0, 0), scale=(1, 1, 1)):
    mesh = bpy.data.meshes.new(name + "_m")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=radius)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.location = to_bl(*loc)
    obj.scale = (scale[0], scale[2], scale[1])
    return obj


def make_cone(name, r1, r2, depth, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), segs=6):
    mesh = bpy.data.meshes.new(name + "_m")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.location = to_bl(*loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    return obj


def make_ring(name, r_in, r_out, z_up, mat, segs=64):
    mesh = bpy.data.meshes.new(name + "_m")
    bm = bmesh.new()
    verts_in, verts_out = [], []
    for i in range(segs):
        a = (i / segs) * math.pi * 2
        verts_in.append(bm.verts.new((math.cos(a) * r_in, math.sin(a) * r_in, 0.0)))
        verts_out.append(bm.verts.new((math.cos(a) * r_out, math.sin(a) * r_out, 0.0)))
    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new((verts_in[i], verts_out[i], verts_out[ni], verts_in[ni]))
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.location = Vector((0, 0, z_up))
    return obj


# ---------------- Numpy Dynamic Face Painter (Zero PIL Dependency) ----------------
def make_face_image(name, size=128):
    img = bpy.data.images.new(name, width=size, height=size, alpha=False)
    return img


def draw_rect(buf, x0, y0, x1, y1, col):
    h, w, _ = buf.shape
    ix0, ix1 = max(0, int(x0)), min(w, int(x1))
    iy0, iy1 = max(0, int(y0)), min(h, int(y1))
    if ix1 > ix0 and iy1 > iy0:
        buf[iy0:iy1, ix0:ix1, :] = col


def draw_ellipse(buf, cx, cy, rx, ry, col):
    h, w, _ = buf.shape
    yy, xx = np.ogrid[:h, :w]
    mask = ((xx - cx) / max(rx, 0.5)) ** 2 + ((yy - cy) / max(ry, 0.5)) ** 2 <= 1.0
    buf[mask] = col


def draw_line(buf, x0, y0, x1, y1, thick, col):
    h, w, _ = buf.shape
    yy, xx = np.mgrid[:h, :w]
    dx, dy = x1 - x0, y1 - y0
    l2 = dx * dx + dy * dy + 1e-6
    t = np.clip(((xx - x0) * dx + (yy - y0) * dy) / l2, 0.0, 1.0)
    px = x0 + t * dx
    py = y0 + t * dy
    dist2 = (xx - px) ** 2 + (yy - py) ** 2
    buf[dist2 <= (thick * 0.5) ** 2] = col


def paint_face_img(img, skin_hex, expr, talk, blink, is_king=False, brow_hex="#241612", blush=False):
    S = img.size[0]
    skin = np.array(hex_lin(skin_hex)[:4], dtype=np.float32)
    # Use sRGB values since Blender Image buffer with Non-Color or sRGB expects 0..1
    def hx(h):
        h = h.lstrip("#")
        return np.array([int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0, 1.0], dtype=np.float32)

    buf = np.empty((S, S, 4), dtype=np.float32)
    buf[:, :, :] = hx(skin_hex)
    if blush:
        draw_ellipse(buf, S * 0.24, S * 0.42, 10, 5.5, np.array([0.92, 0.45, 0.50, 1.0], dtype=np.float32))
        draw_ellipse(buf, S * 0.76, S * 0.42, 10, 5.5, np.array([0.92, 0.45, 0.50, 1.0], dtype=np.float32))

    # NOTE: Blender image row 0 is BOTTOM, row S-1 is TOP!
    dark = hx("#141016")
    white = hx("#f8f9fc")
    brow = hx(brow_hex)
    iris = hx("#1e2640")
    mouth_bg = hx("#280e14")
    tongue = hx("#d95e6a")

    ey = S * 0.55
    lx, rx = S * 0.34, S * 0.66

    # Brows
    b_slope = 0.0
    b_lift = 0.0
    if expr == "angry":
        b_slope = -5.5
        b_lift = -4.0
    elif expr in ("smirk", "grin"):
        b_slope = -2.0
        b_lift = 2.0
    elif expr in ("wow", "shock", "scared"):
        b_slope = 3.5
        b_lift = 9.0
    elif expr == "worried":
        b_slope = 5.0
        b_lift = 4.0

    bw = 8.0 if is_king else 5.5
    draw_line(buf, lx - 12, ey + 17 + b_lift - b_slope, lx + 11, ey + 17 + b_lift + b_slope, bw, brow)
    draw_line(buf, rx - 11, ey + 17 + b_lift + b_slope, rx + 12, ey + 17 + b_lift - b_slope, bw, brow)

    # Eyes
    if is_king:
        # Dark recessed sockets behind 3D glowing gold eyes
        draw_rect(buf, lx - 16, ey - 10, lx + 16, ey + 10, hx("#11131e"))
        draw_rect(buf, rx - 16, ey - 10, rx + 16, ey + 10, hx("#11131e"))
    elif blink:
        draw_line(buf, lx - 9, ey, lx + 9, ey, 4.0, dark)
        draw_line(buf, rx - 9, ey, rx + 9, ey, 4.0, dark)
    else:
        big = expr in ("wow", "shock", "scared")
        erx, ery = (10.5, 13.0) if big else (8.5, 10.5)
        draw_ellipse(buf, lx, ey, erx + 2, ery + 2, dark)
        draw_ellipse(buf, rx, ey, erx + 2, ery + 2, dark)
        draw_ellipse(buf, lx, ey, erx, ery, white)
        draw_ellipse(buf, rx, ey, erx, ery, white)
        prx, pry = (3.6, 4.8) if big else (4.8, 6.2)
        draw_ellipse(buf, lx, ey, prx, pry, iris)
        draw_ellipse(buf, rx, ey, prx, pry, iris)
        draw_ellipse(buf, lx - 2.5, ey + 3.0, 2.2, 2.2, white)
        draw_ellipse(buf, rx - 2.5, ey + 3.0, 2.2, 2.2, white)

    # Mouth (expression + lip sync)
    my = S * 0.27
    open_k = clamp(float(talk), 0.0, 1.0)
    if open_k > 0.14:
        mw = (20 if is_king else 13) + open_k * 7
        mh = 5 + open_k * 12
        draw_ellipse(buf, S * 0.5, my, mw + 2, mh + 2, dark)
        draw_ellipse(buf, S * 0.5, my, mw, mh, mouth_bg)
        if open_k > 0.25:
            draw_rect(buf, S * 0.5 - mw * 0.6, my + mh * 0.35, S * 0.5 + mw * 0.6, my + mh * 0.78, white)
        if open_k > 0.45:
            draw_ellipse(buf, S * 0.5, my - mh * 0.45, mw * 0.45, mh * 0.32, tongue)
    elif expr in ("grin", "smile"):
        w_sp = 15 if expr == "grin" else 11
        draw_line(buf, S * 0.5 - w_sp, my + 2, S * 0.5, my - 5, 4.5, dark)
        draw_line(buf, S * 0.5, my - 5, S * 0.5 + w_sp, my + 2, 4.5, dark)
    elif expr == "smirk":
        draw_line(buf, S * 0.40, my - 1, S * 0.52, my - 2, 4.0, dark)
        draw_line(buf, S * 0.52, my - 2, S * 0.62, my + 4, 4.0, dark)
    elif expr in ("wow", "shock", "scared"):
        rx_m, ry_m = (18, 11) if is_king else (9.5, 11.5)
        draw_ellipse(buf, S * 0.5, my, rx_m + 2, ry_m + 2, dark)
        draw_ellipse(buf, S * 0.5, my, rx_m, ry_m, mouth_bg)
    elif expr == "angry":
        draw_line(buf, S * 0.34, my - 4, S * 0.5, my + 4, 5.0, dark)
        draw_line(buf, S * 0.5, my + 4, S * 0.66, my - 4, 5.0, dark)
    else:
        draw_line(buf, S * 0.40, my, S * 0.60, my, 4.0, dark)

    img.pixels.foreach_set(buf.ravel())
    img.update()


def make_face_plane(name, size, img, parent, loc):
    mesh = bpy.data.meshes.new(name + "_m")
    hw = size * 0.5
    # Facing -Y in Blender (toward camera at +Z in world space!)
    verts = [(-hw, 0, -hw), (hw, 0, -hw), (hw, 0, hw), (-hw, 0, hw)]
    faces = [(0, 1, 2, 3)]
    mesh.from_pydata(verts, [], faces)
    uv = mesh.uv_layers.new(name="UVMap")
    uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
    for i, loop in enumerate(mesh.loops):
        uv.data[i].uv = uvs[i]
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = to_bl(*loc)

    mat = bpy.data.materials.new(name + "_mat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.58
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    obj.data.materials.append(mat)
    return obj


# ---------------- Character Builder ----------------
def build_character(cid, scale, skin, top, top_kind, pants, boots, hair, scarf=None, cape=None, gold=None, orbs=None, is_king=False):
    root = make_empty(cid)
    root.scale = (scale, scale, scale)

    top_mat = make_pbr_mat(f"{cid}_top", top, top_kind, roughness=0.42 if is_king else 0.80, metallic=0.32 if is_king else 0.0, bump_str=0.55 if is_king else 0.42)
    pants_mat = make_pbr_mat(f"{cid}_pants", pants, "armor" if is_king else "denim", roughness=0.45 if is_king else 0.84, bump_str=0.32)
    boot_mat = make_pbr_mat(f"{cid}_boot", boots, "leather", roughness=0.42, bump_str=0.25)
    skin_mat = make_pbr_mat(f"{cid}_skin", skin, "skin", roughness=0.58, bump_str=0.05)
    hair_mat = make_pbr_mat(f"{cid}_hair", hair, "hair", roughness=0.52, bump_str=0.36)
    gold_mat = make_pbr_mat(f"{cid}_gold", gold or "#f5b832", "armor", roughness=0.22, metallic=0.88, bump_str=0.12)

    # Legs (Roblox proportions!)
    legs = []
    for side, x in (("L", -0.22), ("R", 0.22)):
        lg = make_empty(f"{cid}_leg{side}", root, (x, 0.88, 0))
        make_bevel_box(f"{cid}_thigh{side}", (0.41, 0.62, 0.42), pants_mat, lg, (0, -0.31, 0), bevel_w=0.05)
        make_bevel_box(f"{cid}_boot{side}", (0.45, 0.30, 0.52), boot_mat, lg, (0, -0.73, 0.05), bevel_w=0.06)
        legs.append(lg)

    torso = make_empty(f"{cid}_torso", root, (0, 0.90, 0))
    cw, ch, cd = (1.18, 0.96, 0.64) if is_king else (0.88, 0.86, 0.46)
    make_bevel_box(f"{cid}_chest", (cw, ch, cd), top_mat, torso, (0, ch * 0.5, 0), bevel_w=0.07)
    make_bevel_box(f"{cid}_belt", (cw + 0.05, 0.13, cd + 0.05), gold_mat if is_king else boot_mat, torso, (0, 0.09, 0), bevel_w=0.02)

    # Arms
    arms = []
    for side, sx in (("L", -1), ("R", 1)):
        ag = make_empty(f"{cid}_arm{side}", torso, (sx * (cw * 0.5 + 0.21), ch - 0.10, 0))
        make_bevel_box(f"{cid}_sleeve{side}", (0.44 if is_king else 0.37, 0.68, 0.46 if is_king else 0.39), top_mat, ag, (0, -0.32, 0), bevel_w=0.06)
        make_bevel_box(f"{cid}_hand{side}", (0.40 if is_king else 0.32, 0.22, 0.40 if is_king else 0.32), skin_mat, ag, (0, -0.74, 0), bevel_w=0.06)
        if is_king:
            make_bevel_box(f"{cid}_pauldron{side}", (0.56, 0.24, 0.56), gold_mat, ag, (0, 0.04, 0), bevel_w=0.06)
        arms.append(ag)

    scarf_tail = None
    if scarf:
        sc_mat = make_pbr_mat(f"{cid}_scarf", scarf, "knit", roughness=0.82, bump_str=0.45)
        make_bevel_box(f"{cid}_collar", (cw + 0.12, 0.18, cd + 0.18), sc_mat, torso, (0, ch + 0.02, 0.02), bevel_w=0.06)
        scarf_tail = make_bevel_box(f"{cid}_scarf_tail", (0.20, 0.56, 0.09), sc_mat, torso, (0.22, ch - 0.12, -(cd * 0.5 + 0.14)), rot=(0.45, 0, 0), bevel_w=0.02)

    if cape:
        cp_mat = make_pbr_mat(f"{cid}_cape", cape, "denim", roughness=0.72, bump_str=0.35)
        make_bevel_box(f"{cid}_cape_mesh", (cw + 0.22, 1.55, 0.10), cp_mat, torso, (0, ch - 0.68, -(cd * 0.5 + 0.08)), rot=(0.14, 0, 0), bevel_w=0.02)
        make_sphere(f"{cid}_medal", 0.16, gold_mat, torso, (0, ch * 0.62, cd * 0.5 + 0.03), scale=(1.0, 1.0, 0.35))

    orb_objs = []
    if orbs:
        orb_mat, _ = make_emissive_mat(f"{cid}_orb_mat", orbs, strength=8.0)
        for sx in (-1, 1):
            orb_objs.append(make_sphere(f"{cid}_orb_{sx}", 0.14, orb_mat, torso, (sx * 0.72, ch + 0.18, -0.05)))
        ol = bpy.data.lights.new(f"{cid}_orb_light", "POINT")
        ol.color = hex_lin(orbs)[:3]
        ol.energy = 14.0
        olo = bpy.data.objects.new(f"{cid}_orb_light", ol)
        bpy.context.scene.collection.objects.link(olo)
        olo.parent = torso
        olo.location = to_bl(0, ch + 0.35, -0.45)

    # Head + face image plane
    head = make_empty(f"{cid}_head", torso, (0, ch + 0.06, 0))
    hs = 0.80 if is_king else 0.68
    make_bevel_box(f"{cid}_head_box", (hs, hs, hs), skin_mat, head, (0, hs * 0.5, 0), bevel_w=0.13)
    face_img = make_face_image(f"{cid}_face_img", size=128)
    paint_face_img(face_img, skin, "neutral", 0.0, False, is_king=is_king, brow_hex=hair, blush=(cid == "mira"))
    make_face_plane(f"{cid}_face_plane", hs * 0.86, face_img, head, (0, hs * 0.5, hs * 0.5 + 0.009))

    eye_bsdf = None
    flames = []
    if is_king:
        eye_mat, eye_bsdf = make_emissive_mat("king_eye_glow", "#ffbe2e", strength=12.0)
        pup_mat, _ = make_emissive_mat("king_pupil", "#ffffff", strength=20.0)
        for sx in (-1, 1):
            make_bevel_box(f"king_eye_{sx}", (0.16, 0.095, 0.03), eye_mat, head, (sx * 0.145, hs * 0.53, hs * 0.5 + 0.02), bevel_w=0.015)
            make_sphere(f"king_pup_{sx}", 0.028, pup_mat, head, (sx * 0.145, hs * 0.53, hs * 0.5 + 0.036))

        beard_mat = make_pbr_mat("king_beard", "#52586a", "stone", roughness=0.82, bump_str=0.55)
        for i in range(-2, 3):
            th = 0.36 if i == 0 else 0.28 if abs(i) == 1 else 0.20
            make_cone(f"king_beard_{i}", 0.095, 0.01, th, beard_mat, head, (i * 0.13, 0.05, hs * 0.44), rot=(math.pi, 0, 0), segs=4)

        make_bevel_box("king_hair_back", (hs + 0.18, hs + 0.08, 0.42), hair_mat, head, (0, hs * 0.52, -0.26), bevel_w=0.07)

        # Golden 8-spire candle crown
        band = make_cone("king_crown_band", hs * 0.51, hs * 0.56, 0.22, gold_mat, head, (0, hs + 0.05, 0), segs=16)
        fl_mat, _ = make_emissive_mat("king_crown_flame", "#ffc94d", strength=16.0)
        for i in range(8):
            a = (i / 8.0) * math.pi * 2
            r = hs * 0.47
            make_cone(f"king_spire_{i}", 0.065, 0.008, 0.30, gold_mat, head, (math.cos(a) * r, hs + 0.28, math.sin(a) * r), segs=5)
            flames.append(make_sphere(f"king_flame_{i}", 0.055, fl_mat, head, (math.cos(a) * r, hs + 0.48, math.sin(a) * r), scale=(0.7, 1.5, 0.7)))

        cl = bpy.data.lights.new("king_crown_light", "POINT")
        cl.color = hex_lin("#ffaa22")[:3]
        cl.energy = 1400.0
        clo = bpy.data.objects.new("king_crown_light", cl)
        bpy.context.scene.collection.objects.link(clo)
        clo.parent = head
        clo.location = to_bl(0, hs + 0.65, 0.35)
    else:
        make_bevel_box(f"{cid}_hair_cap", (hs + 0.12, 0.26, hs + 0.14), hair_mat, head, (0, hs - 0.04, -0.02), bevel_w=0.08)
        make_bevel_box(f"{cid}_hair_back", (hs + 0.10, hs * 0.72, 0.24), hair_mat, head, (0, hs * 0.48, -hs * 0.44), bevel_w=0.07)
        for i in range(-2, 3):
            make_bevel_box(f"{cid}_bang_{i}", (0.16, 0.16 + (0.05 if i % 2 == 0 else 0.0), 0.18), hair_mat, head, (i * 0.125, hs - 0.12, hs * 0.43), rot=(0.28, -i * 0.08, 0), bevel_w=0.04)
        if cid == "mira":
            for sx in (-1, 1):
                make_bevel_box(f"mira_pigtail_{sx}", (0.22, 0.56, 0.22), hair_mat, head, (sx * (hs * 0.58), hs * 0.44, -0.14), rot=(0, -sx * 0.22, 0), bevel_w=0.07)

    return {
        "root": root,
        "torso": torso,
        "head": head,
        "armL": arms[0],
        "armR": arms[1],
        "legL": legs[0],
        "legR": legs[1],
        "face_img": face_img,
        "eye_bsdf": eye_bsdf,
        "flames": flames,
        "orbs": orb_objs,
        "scarf_tail": scarf_tail,
        "skin": skin,
        "hair": hair,
        "is_king": is_king,
        "blush": (cid == "mira"),
    }


def setup_scene(samples=20):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.08
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    scene.cycles.max_bounces = 2
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 1
    scene.cycles.transparent_max_bounces = 2
    scene.render.use_persistent_data = True
    # Render 540x960 in Cycles CPU (~4x faster on free runners), then upscale + burn sharp 1080x1920 captions!
    scene.render.resolution_x = 540
    scene.render.resolution_y = 960
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.exposure = 0.35

    # Deep indigo night sky world with subtle ember horizon tint
    world = bpy.data.worlds.new("AuraNight")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.95
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = hex_lin("#4a2520")
    ramp.color_ramp.elements[1].position = 0.45
    ramp.color_ramp.elements[1].color = hex_lin("#0b112c")
    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Compositor FOG_GLOW bloom for eyes, candle crown, rune circle & orbs!
    scene.use_nodes = True
    cnt = scene.node_tree
    cnt.nodes.clear()
    rl = cnt.nodes.new("CompositorNodeRLayers")
    glare = cnt.nodes.new("CompositorNodeGlare")
    glare.glare_type = "FOG_GLOW"
    glare.quality = "MEDIUM"
    glare.threshold = 1.25
    glare.mix = -0.25
    glare.size = 7
    comp = cnt.nodes.new("CompositorNodeComposite")
    cnt.links.new(rl.outputs["Image"], glare.inputs["Image"])
    cnt.links.new(glare.outputs["Image"], comp.inputs["Image"])
    return scene


def build_world():
    floor_mat = make_pbr_mat("cobble_floor", "#393f56", "cobble", roughness=0.46, bump_str=0.65)
    make_bevel_box("arena_floor", (70, 0.4, 70), floor_mat, loc=(0, -0.2, 0), bevel_w=0.0)

    pillar_mat = make_pbr_mat("stone_pillar", "#3f445c", "stone", roughness=0.72, bump_str=0.55)
    lamp_mat, _ = make_emissive_mat("lantern_glow", "#ffb733", strength=10.0)
    for i in range(10):
        a = (i / 10.0) * math.pi * 2 + 0.25
        r = 13.5
        px, pz = math.cos(a) * r, math.sin(a) * r
        p = make_bevel_box(f"pillar_{i}", (2.1, 13.5, 2.1), pillar_mat, loc=(px, 6.75, pz), rot=(0, -a, 0), bevel_w=0.10)
        am = a + math.pi / 10.0
        make_bevel_box(f"beam_{i}", (8.5, 1.8, 2.0), pillar_mat, loc=(math.cos(am) * r, 13.6, math.sin(am) * r), rot=(0, -am + math.pi / 2, 0), bevel_w=0.08)
        make_bevel_box(f"lamp_{i}", (0.55, 0.75, 0.55), lamp_mat, loc=(math.cos(a) * (r - 1.3), 4.6, math.sin(a) * (r - 1.3)), bevel_w=0.08)

    # Glowing golden rune circle
    rune_mat, _ = make_emissive_mat("rune_gold", "#ffbc38", strength=10.5)
    outer = make_ring("rune_outer", 1.78, 2.02, 0.03, rune_mat, segs=64)
    inner = make_ring("rune_inner", 1.22, 1.32, 0.032, rune_mat, segs=64)
    cl = bpy.data.lights.new("circle_light", "POINT")
    cl.color = hex_lin("#ffaa33")[:3]
    cl.energy = 320.0
    clo = bpy.data.objects.new("circle_light", cl)
    bpy.context.scene.collection.objects.link(clo)
    clo.location = to_bl(0, 0.65, 0)

    # Kai's igniting amber foot aura ring (shot 6 & 7)
    aura_mat, aura_bsdf = make_emissive_mat("kai_aura_mat", "#ff8811", strength=0.0)
    aura = make_ring("kai_aura", 0.65, 1.15, 0.055, aura_mat, segs=40)

    # Debris slabs (deterministic ballistic arcs)
    rock_mat = make_pbr_mat("rock_slab", "#575d72", "stone", roughness=0.82, bump_str=0.65)
    seeds = make_debris_seeds(24)
    debris = []
    for idx, sd in enumerate(seeds):
        debris.append((make_bevel_box(f"debris_{idx}", (sd["sx"], sd["sy"], sd["sz"]), rock_mat, bevel_w=0.03), sd))

    # Sky lightning bolts
    bolt_mat, bolt_bsdf = make_emissive_mat("lightning_bolt", "#d8ecff", strength=0.0)
    bolt_pts = [(-6.8, 23, -15), (-5.2, 17, -14.5), (-6.5, 12, -14), (-4.0, 7, -13.5), (-5.2, 2.5, -13)]
    bolts = []
    for i in range(len(bolt_pts) - 1):
        p0, p1 = to_bl(*bolt_pts[i]), to_bl(*bolt_pts[i + 1])
        mid = (p0 + p1) * 0.5
        dv = p1 - p0
        seg = make_cone(f"bolt_{i}", 0.14, 0.14, dv.length, bolt_mat, segs=6)
        seg.location = mid
        seg.rotation_mode = "QUATERNION"
        seg.rotation_quaternion = dv.to_track_quat("Z", "Y")
        bolts.append(seg)

    return {"outer": outer, "inner": inner, "circle_light": cl, "aura": aura, "aura_bsdf": aura_bsdf, "debris": debris, "bolt_bsdf": bolt_bsdf, "bolts": bolts}


def point_at(obj, target_vec):
    direction = target_vec - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--timings", required=True)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--end", type=int, default=299)
    ap.add_argument("--samples", type=int, default=20)
    args = ap.parse_args(argv)

    os.makedirs(args.out_dir, exist_ok=True)
    with open(args.timings, "r", encoding="utf-8") as f:
        data = json.load(f)
    story = data["story"]
    shots = story["shots"]
    fps = float(data["fps"])
    mouth_env = data.get("mouth_env", {})

    scene = setup_scene(samples=args.samples)
    world = build_world()

    kai = build_character("kai", 1.0, "#f0c8a8", "#2f6b3c", "cable", "#5c4a32", "#3c2818", "#3e271b", scarf="#b82c2c")
    king = build_character("king", 3.85, "#7c8090", "#2c2f44", "armor", "#282c3e", "#1b1d28", "#2d3145", cape="#7a1d24", gold="#f5b832", is_king=True)
    mira = build_character("mira", 0.96, "#f2cab0", "#2a8c8f", "knit", "#263244", "#1f2430", "#4a3022", scarf="#7dd3fc", orbs="#22e3ff")

    kai["root"].location = to_bl(0, 0, 0)
    king["root"].location = to_bl(-0.25, 0, -6.2)
    mira["root"].location = to_bl(2.85, 0, -0.7)
    mira["root"].rotation_euler = Euler((0, 0, -0.55), "XYZ")

    # Camera + 45° Face Key + Rim light tracking target (Drive Ep4 R3/R4!)
    cam_data = bpy.data.cameras.new("Cam")
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    cam_data.clip_end = 150.0

    key_data = bpy.data.lights.new("FaceKey", "AREA")
    key_data.color = hex_lin("#ffe6c4")[:3]
    key_data.energy = 850.0
    key_data.size = 3.2
    key_obj = bpy.data.objects.new("FaceKey", key_data)
    scene.collection.objects.link(key_obj)

    rim_data = bpy.data.lights.new("RimLight", "AREA")
    rim_data.color = hex_lin("#6bb4ff")[:3]
    rim_data.energy = 700.0
    rim_data.size = 4.0
    rim_obj = bpy.data.objects.new("RimLight", rim_data)
    scene.collection.objects.link(rim_obj)

    def get_shot(t):
        for s in shots:
            if s["start"] <= t < s["end"]:
                return s
        return shots[-1]

    def get_talk(cid, fr):
        arr = mouth_env.get(cid, [])
        return float(arr[fr]) if 0 <= fr < len(arr) else 0.0

    stomp_t = 4.78
    for fr in range(args.start, args.end + 1):
        t = fr / fps
        shot = get_shot(t)
        st = clamp((t - shot["start"]) / max(0.01, shot["end"] - shot["start"]), 0.0, 1.0)

        # Rune rotation + circle light
        world["outer"].rotation_euler = Euler((0, 0, t * 0.35), "XYZ")
        world["inner"].rotation_euler = Euler((0, 0, -t * 0.45), "XYZ")
        foot_aura = bool(shot.get("foot_aura"))
        world["circle_light"].energy = 320.0 + math.sin(t * 5.0) * 55.0 + (260.0 if foot_aura else 0.0)

        # Kai igniting foot aura
        world["aura_bsdf"].inputs["Emission Strength"].default_value = 18.0 if foot_aura else 0.0
        sc_a = 1.0 + math.sin(t * 14.0) * 0.16
        world["aura"].scale = (sc_a, sc_a, 1.0) if foot_aura else (0.01, 0.01, 1.0)

        # Lightning flashes
        la = (1.0 - (t - 4.78) / 0.32 if 4.78 <= t < 5.10 else 0.0) + (1.0 - (t - 8.95) / 0.40 if 8.95 <= t < 9.35 else 0.0)
        la = clamp(la, 0.0, 1.0)
        world["bolt_bsdf"].inputs["Emission Strength"].default_value = 35.0 * la
        for b in world["bolts"]:
            b.hide_render = la <= 0.02

        # Debris ballistic physics
        for obj, sd in world["debris"]:
            (px, py, pz), (rx, ry, rz) = eval_debris(sd, t, stomp_t)
            obj.location = to_bl(px, py, pz)
            obj.rotation_euler = Euler((rx, rz, ry), "XYZ")

        # Faces + lip sync + delayed Mira reaction (~6 frames late!)
        mira_expr = "worried" if 4.78 <= t < 4.98 else shot["mira_expr"]
        for ch, cid, ex, phase in ((kai, "kai", shot["kai_expr"], 0.3), (king, "king", shot["king_expr"], 1.4), (mira, "mira", mira_expr, 0.9)):
            blink = ((t + phase) % 3.1) > 2.98
            paint_face_img(ch["face_img"], ch["skin"], ex, get_talk(cid, fr), blink, is_king=ch["is_king"], brow_hex=ch["hair"], blush=ch["blush"])

        # King glowing eyes & crown flames
        if king["eye_bsdf"]:
            king["eye_bsdf"].inputs["Emission Strength"].default_value = 26.0 if shot["king_expr"] == "shock" else 16.0 if shot["king_expr"] == "angry" else 10.0
        for idx, fl in enumerate(king["flames"]):
            fl.scale = (0.7, 0.7, 1.35 + math.sin(t * 14.0 + idx * 1.9) * 0.25)

        # Body animation
        kai["armL"].rotation_euler = Euler((math.sin(t * 2.5) * 0.05, 0, 0), "XYZ")
        kai["armR"].rotation_euler = Euler((-math.sin(t * 2.5) * 0.05, 0, 0), "XYZ")
        kai["torso"].location = to_bl(0, 0.90 + math.sin(t * 2.2) * 0.015, 0)
        if kai["scarf_tail"]:
            kai["scarf_tail"].rotation_euler = Euler((0.42 + math.sin(t * 7.5) * 0.18, 0, 0), "XYZ")

        if shot["id"] == "s4_stomp":
            dt = t - shot["start"]
            if dt < 0.18:
                king["legR"].rotation_euler = Euler((-0.65 * (dt / 0.18), 0, 0), "XYZ")
                king["torso"].location = to_bl(0, 0.98, 0)
            else:
                slam = smooth((dt - 0.18) / 0.14)
                king["legR"].rotation_euler = Euler((lerp(-0.65, 0.08, slam), 0, 0), "XYZ")
                king["torso"].location = to_bl(0, lerp(0.98, 0.86, slam), 0)
            king["armL"].rotation_euler = Euler((-0.35, 0, 0), "XYZ")
            king["armR"].rotation_euler = Euler((-0.35, 0, 0), "XYZ")
        else:
            king["legR"].rotation_euler = Euler((0, 0, 0), "XYZ")
            king["torso"].location = to_bl(0, 0.90 + math.sin(t * 1.4) * 0.02, 0)
            ex_a = -0.55 if shot["id"] == "s7_shock" else 0.08
            king["armL"].rotation_euler = Euler((ex_a, 0, 0), "XYZ")
            king["armR"].rotation_euler = Euler((ex_a, 0, 0), "XYZ")

        if shot["id"] == "s5_mira":
            mira["armL"].rotation_euler = Euler((-1.65, 0.35, 0), "XYZ")
            mira["armR"].rotation_euler = Euler((-1.65, -0.35, 0), "XYZ")
        else:
            mira["armL"].rotation_euler = Euler((-0.15, 0, 0), "XYZ")
            mira["armR"].rotation_euler = Euler((-0.15, 0, 0), "XYZ")

        # Cameras (matching Engine A Round 2 shot-for-shot!)
        cam_kind = shot["camera"]
        if cam_kind == "topdown":
            pos, tgt, fov = (lerp(0.6, 0.0, st), lerp(11.4, 8.8, st), lerp(5.2, 3.8, st)), (0, 0.4, -1.0), lerp(52, 46, st)
        elif cam_kind == "king_cu":
            pos, tgt, fov = (lerp(0.9, 0.35, st), lerp(8.5, 8.8, st), lerp(2.8, 1.4, st)), (-0.25, 9.0, -6.2), lerp(48, 42, st)
        elif cam_kind == "kai_cu":
            pos, tgt, fov = (lerp(0.45, 0.16, st), lerp(2.05, 2.02, st), lerp(3.4, 2.85, st)), (0, 1.92, 0), lerp(40, 36, st)
        elif cam_kind == "stomp_low":
            pos, tgt, fov = (lerp(3.6, 3.1, st), lerp(1.35, 1.55, st), lerp(3.2, 4.1, st)), (-0.15, 2.2, -3.5), 58
        elif cam_kind == "mira_cu":
            pos, tgt, fov = (lerp(1.4, 1.65, st), lerp(1.98, 1.94, st), lerp(2.3, 1.85, st)), (2.85, 1.88, -0.7), lerp(42, 37, st)
        elif cam_kind == "kai_low":
            pos, tgt, fov = (lerp(-0.65, -0.30, st), lerp(0.85, 1.20, st), lerp(4.1, 3.3, st)), (0, 1.35, 0), lerp(48, 42, st)
        else:
            pos, tgt, fov = (lerp(0.4, 0.0, st), lerp(2.4, 4.8, st), lerp(5.8, 10.6, st)), (-0.1, 4.2, -3.4), lerp(54, 60, st)

        sx = sy = 0.0
        if shot.get("shake") and stomp_t <= t < stomp_t + 0.55:
            k = (1.0 - (t - stomp_t) / 0.55) * float(shot["shake"])
            sx, sy = math.sin(t * 95.0) * k, math.cos(t * 112.0) * k

        cam_obj.location = to_bl(pos[0] + sx, pos[1] + sy, pos[2])
        cam_data.lens_unit = "FOV"
        cam_data.angle = math.radians(fov)
        cam_data.sensor_fit = "VERTICAL"
        tgt_bl = to_bl(*tgt)
        point_at(cam_obj, tgt_bl)

        key_obj.location = to_bl(tgt[0] + 4.5, tgt[1] + 5.0, tgt[2] + 5.0)
        key_data.energy = 850.0 + la * 1200.0
        point_at(key_obj, tgt_bl)
        rim_obj.location = to_bl(tgt[0] - 4.0, tgt[1] + 3.5, tgt[2] - 6.0)
        point_at(rim_obj, tgt_bl)

        scene.render.filepath = os.path.join(args.out_dir, f"frame_{fr:05d}.png")
        bpy.ops.render.render(write_still=True)

    print(f"Rendered Blender frames {args.start}..{args.end} into {args.out_dir}")


if __name__ == "__main__":
    main()
