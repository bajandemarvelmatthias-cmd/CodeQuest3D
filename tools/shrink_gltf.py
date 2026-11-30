#!/usr/bin/env python3
"""Shrinks Quaternius glTF models for the game: drops normal and roughness textures (the game uses Lambert), keeps base color only,
resizes it, saves opaque textures as jpg. Usage: shrink_gltf.py SRC_DIR TEXTURE_DIR DST_DIR MAX_PX Name1 Name2 ...
Textures not in SRC_DIR are looked up in TEXTURE_DIR (the props kit keeps them in a separate folder)."""
import json, os, shutil, sys
from PIL import Image

src, texdir, dst, maxpx, *names = sys.argv[1:]
maxpx = int(maxpx)
os.makedirs(dst, exist_ok=True)
done = {}
for n in names:
    d = json.load(open(f"{src}/{n}.gltf"))
    keep, tex, img = {}, [], []
    for m in d["materials"]:
        for k in ("normalTexture", "occlusionTexture"):
            m.pop(k, None)
        pbr = m.setdefault("pbrMetallicRoughness", {})
        pbr.pop("metallicRoughnessTexture", None)
        pbr["metallicFactor"] = 0
        bt = pbr.get("baseColorTexture")
        if bt:
            ti = bt["index"]
            if ti not in keep:
                keep[ti] = len(tex)
                tex.append({"source": len(img)})
                img.append(d["images"][d["textures"][ti]["source"]])
            bt["index"] = keep[ti]
    for im in img:
        f = im["uri"]
        if f not in done:
            p = f"{src}/{f}" if os.path.exists(f"{src}/{f}") else f"{texdir}/{f}"
            I = Image.open(p)
            if I.width > maxpx:
                I = I.resize((maxpx, maxpx), Image.LANCZOS)
            if I.mode == "RGBA" and I.getchannel("A").getextrema()[0] < 255:
                I.save(f"{dst}/{f}", optimize=True)
                done[f] = f
            else:
                j = f[:-4] + ".jpg"
                I.convert("RGB").save(f"{dst}/{j}", quality=80)
                done[f] = j
        im["uri"] = done[f]
        im["mimeType"] = "image/jpeg" if done[f].endswith("jpg") else "image/png"
    d["textures"], d["images"] = tex, img
    d.pop("samplers", None)
    if not tex:
        d.pop("textures"), d.pop("images")
    json.dump(d, open(f"{dst}/{n}.gltf", "w"), separators=(",", ":"))
    for b in d["buffers"]:
        shutil.copy(f"{src}/{b['uri']}", f"{dst}/{b['uri']}")
