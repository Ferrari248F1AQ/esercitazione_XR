"""Scrittura di un file GLB (glTF 2.0 binario) senza dipendenze esterne.

Modulo fornito: non fa parte del lavoro degli studenti.
Struttura: un nodo per occorrenza dell'assieme, una mesh per componente
(le istanze condividono la mesh), un materiale per mesh.
"""
import json, struct
import numpy as np


class GLBWriter:
    def __init__(self):
        self.bin = bytearray()
        self.gltf = {"asset": {"version": "2.0", "generator": "PAC XR - convertitore didattico"},
                     "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [],
                     "materials": [], "accessors": [], "bufferViews": [], "buffers": []}

    def _view(self, data: bytes, target):
        while len(self.bin) % 4:
            self.bin.append(0)
        off = len(self.bin)
        self.bin += data
        self.gltf["bufferViews"].append({"buffer": 0, "byteOffset": off, "byteLength": len(data), "target": target})
        return len(self.gltf["bufferViews"]) - 1

    def _accessor(self, arr, comp, typ, target, minmax=False):
        v = self._view(arr.tobytes(), target)
        acc = {"bufferView": v, "componentType": comp, "count": int(arr.shape[0]), "type": typ}
        if minmax:
            acc["min"] = arr.min(axis=0).tolist()
            acc["max"] = arr.max(axis=0).tolist()
        self.gltf["accessors"].append(acc)
        return len(self.gltf["accessors"]) - 1

    def add_mesh(self, name, vertices, normals, triangles, rgba):
        """vertices, normals: (n,3) float; triangles: (m,3) int. Ritorna l'indice della mesh."""
        self.gltf["materials"].append({"name": name, "pbrMetallicRoughness": {
            "baseColorFactor": list(rgba), "metallicFactor": 0.3, "roughnessFactor": 0.6}})
        pos = self._accessor(np.asarray(vertices, np.float32), 5126, "VEC3", 34962, True)
        nor = self._accessor(np.asarray(normals, np.float32), 5126, "VEC3", 34962)
        idx = self._accessor(np.asarray(triangles, np.uint32).reshape(-1), 5125, "SCALAR", 34963)
        self.gltf["meshes"].append({"name": name, "primitives": [{
            "attributes": {"POSITION": pos, "NORMAL": nor}, "indices": idx,
            "material": len(self.gltf["materials"]) - 1}]})
        return len(self.gltf["meshes"]) - 1

    def add_node(self, name, matrix=None, mesh=None, parent=None, extras=None):
        """matrix: 4x4 (riga per riga, come numpy). Ritorna l'indice del nodo."""
        node = {"name": name}
        if matrix is not None and not np.allclose(matrix, np.eye(4)):
            node["matrix"] = np.asarray(matrix, float).T.reshape(-1).tolist()  # glTF: colonna per colonna
        if mesh is not None:
            node["mesh"] = mesh
        if extras:
            node["extras"] = extras
        self.gltf["nodes"].append(node)
        i = len(self.gltf["nodes"]) - 1
        if parent is None:
            self.gltf["scenes"][0]["nodes"].append(i)
        else:
            self.gltf["nodes"][parent].setdefault("children", []).append(i)
        return i

    def write(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.gltf["buffers"] = [{"byteLength": len(self.bin)}]
        js = json.dumps(self.gltf, separators=(",", ":")).encode()
        js += b" " * ((4 - len(js) % 4) % 4)
        total = 12 + 8 + len(js) + 8 + len(self.bin)
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, total))
            f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
            f.write(struct.pack("<II", len(self.bin), 0x004E4942)); f.write(self.bin)
