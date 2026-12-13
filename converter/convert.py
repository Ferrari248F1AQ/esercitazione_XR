"""Modulo 1 - Conversione: STEP -> GLB + catalogo degli assi.

Uso:
    python convert.py ../data/morsetto/Morsetto_ginocchiera.step ../data/morsetto --up Y --versione v1

Uscite nella cartella di destinazione:
    model.glb   la scena: un nodo per occorrenza, una mesh per componente (istanze condivise),
                radice "CAD" con la trasformazione CAD (mm) -> scena (m, Y in alto)
    axes.json   il catalogo degli assi: ogni superficie cilindrica della B-rep, in coordinate CAD (mm)

Nel modulo 1 si implementano le funzioni marcate "DA IMPLEMENTARE".
"""
import argparse, json, os, sys
import numpy as np
from build123d import import_step, Solid, Compound
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRep import BRep_Tool
from OCP.BRepTools import BRepTools
from OCP.BRepLib import BRepLib_ToolTriangulatedShape
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.GeomAbs import GeomAbs_Cylinder
from OCP.TopLoc import TopLoc_Location
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopoDS import TopoDS

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glb import GLBWriter

STEEL = (0.62, 0.64, 0.67, 1.0)

# Regole di tessellazione per componente: (parte del nome, tolleranza di corda in mm).
# La prima regola che corrisponde vince; le altre parti usano DEFAULT_TOL.
DEFAULT_TOL = 0.1
TOL_RULES = [("Vite", 0.5), ("Dado", 0.5), ("Anello", 0.2)]
ANG_TOL = 0.5  # rad


# ----------------------------------------------------------------------------- fornito
def trsf_to_matrix(loc: TopLoc_Location) -> np.ndarray:
    """TopLoc_Location di OpenCascade -> matrice 4x4 numpy."""
    t = loc.Transformation()
    m = np.eye(4)
    for r in range(3):
        for c in range(4):
            m[r, c] = t.Value(r + 1, c + 1)
    return m


def read_assembly(path):
    """Legge lo STEP e restituisce l'albero delle occorrenze.

    Ogni nodo: {"name": nome univoco dell'occorrenza (etichetta:n), "label": nome del componente,
                "matrix": 4x4 rispetto al padre, "shape": solido in coordinate locali o None,
                "color": rgba, "children": [...]}
    """
    root = import_step(path)
    count = {}

    def node(c):
        label = c.label or "senza_nome"
        count[label] = count.get(label, 0) + 1
        loc = c.wrapped.Location()
        n = {"name": f"{label}:{count[label]}", "label": label, "matrix": trsf_to_matrix(loc),
             "shape": None, "color": STEEL, "children": []}
        if isinstance(c, Solid):
            n["shape"] = c.wrapped.Located(TopLoc_Location())
            col = getattr(c, "color", None)
            if col is not None:
                rgba = tuple(col.to_tuple()) if hasattr(col, "to_tuple") else tuple(col)
                if sum(rgba[:3]) > 0.05:  # il nero nello STEP qui significa "nessun colore"
                    n["color"] = rgba
        else:
            n["children"] = [node(k) for k in c.children]
        return n

    return [node(c) for c in root.children]


def tessellate(shape, tol, ang=ANG_TOL):
    """Tessella un solido: vertici (mm), normali, triangoli."""
    BRepTools.Clean_s(shape)
    BRepMesh_IncrementalMesh(shape, tol, False, ang, True)
    V, N, T, off = [], [], [], 0
    exp = TopExp_Explorer(shape, TopAbs_FACE)
    while exp.More():
        f = TopoDS.Face_s(exp.Current()) if hasattr(TopoDS, "Face_s") else TopoDS.Face(exp.Current())
        loc = TopLoc_Location()
        poly = BRep_Tool.Triangulation_s(f, loc)
        if poly is not None:
            BRepLib_ToolTriangulatedShape.ComputeNormals_s(f, poly)
            tr = loc.Transformation()
            rev = f.Orientation() == TopAbs_REVERSED
            for i in range(1, poly.NbNodes() + 1):
                p = poly.Node(i).Transformed(tr)
                d = poly.Normal(i).Transformed(tr)
                V.append((p.X(), p.Y(), p.Z()))
                N.append((-d.X(), -d.Y(), -d.Z()) if rev else (d.X(), d.Y(), d.Z()))
            for i in range(1, poly.NbTriangles() + 1):
                a, b, c = poly.Triangle(i).Get()
                T.append((off + a - 1, off + c - 1, off + b - 1) if rev else (off + a - 1, off + b - 1, off + c - 1))
            off += poly.NbNodes()
        exp.Next()
    return np.array(V), np.array(N), np.array(T, dtype=np.int64)


def cylinders_of(shape):
    """Facce cilindriche di un solido, in coordinate locali:
    lista di (punto sull'asse, direzione, raggio, vmin, vmax) con v misurato lungo l'asse dal punto."""
    out = []
    exp = TopExp_Explorer(shape, TopAbs_FACE)
    while exp.More():
        f = TopoDS.Face_s(exp.Current()) if hasattr(TopoDS, "Face_s") else TopoDS.Face(exp.Current())
        s = BRepAdaptor_Surface(f)
        if s.GetType() == GeomAbs_Cylinder:
            cyl = s.Cylinder(); ax = cyl.Axis()
            p, d = ax.Location(), ax.Direction()
            u0, u1, v0, v1 = BRepTools.UVBounds_s(f)
            out.append((np.array([p.X(), p.Y(), p.Z()]), np.array([d.X(), d.Y(), d.Z()]), cyl.Radius(), v0, v1))
        exp.Next()
    return out


# ----------------------------------------------------------------------------- DA IMPLEMENTARE (modulo 1)
def root_matrix(up: str) -> np.ndarray:
    """Matrice 4x4 che porta le coordinate CAD (mm) nelle coordinate della scena glTF (metri, Y in alto).

    up = "Z": il CAD ha l'asse verticale Z (CATIA V5);  up = "Y": il CAD ha Y in alto (Fusion).
    Deve contenere la scala da millimetri a metri e, se serve, la rotazione che porta Z su Y
    mantenendo il sistema destrorso.
    """
    raise NotImplementedError("Da implementare (modulo 1)")


def tolerance_for(label: str) -> float:
    """Tolleranza di corda (mm) per un componente: la prima regola di TOL_RULES il cui testo
    compare nel nome del componente, altrimenti DEFAULT_TOL."""
    raise NotImplementedError("Da implementare (modulo 1)")


def extract_axes(occ_name: str, shape, world: np.ndarray, tol_mm=1e-3):
    """Catalogo degli assi di una occorrenza.

    shape: solido in coordinate locali; world: 4x4 che porta le coordinate locali in quelle CAD
    dell'assieme. Restituisce una lista di dizionari, uno per asse distinto:
        {"id": f"{occ_name}#{k}", "parte": occ_name, "raggio": r (mm),
         "centro": [x,y,z] (mm, CAD, punto medio del tratto cilindrico),
         "direzione": [dx,dy,dz] (versore, CAD), "lunghezza": mm}
    Le facce cilindriche con lo stesso asse e lo stesso raggio (es. due metà di un foro)
    vanno unite in un solo asse, con il tratto che le comprende tutte.
    Ordine stabile: per raggio crescente, poi per coordinate del centro.
    """
    raise NotImplementedError("Da implementare (modulo 1)")


def build_meshes(tree, writer: GLBWriter):
    """Tessella ogni componente UNA volta sola e aggiunge la mesh al writer.

    Restituisce un dizionario label -> indice della mesh, così che tutte le occorrenze dello
    stesso componente (istanze) usino la stessa mesh. Usa tolerance_for() per la tolleranza.
    Restituisce anche il numero totale di triangoli delle mesh (non delle occorrenze).
    """
    raise NotImplementedError("Da implementare (modulo 1)")


# ----------------------------------------------------------------------------- fornito
def convert(step, out_dir, up="Z", versione="v1"):
    os.makedirs(out_dir, exist_ok=True)
    tree = read_assembly(step)
    w = GLBWriter()
    meshes, tri = build_meshes(tree, w)
    M = root_matrix(up)
    modello = os.path.splitext(os.path.basename(step))[0]
    root = w.add_node("CAD", M, extras={"modello": modello, "versione": versione, "up": up})
    axes, occ, parents = [], [], {}

    def add(n, parent, world, parent_name=None):
        wm = world @ n["matrix"]
        i = w.add_node(n["name"], n["matrix"], meshes.get(n["label"]) if n["shape"] is not None else None,
                       parent, extras={"nome": n["name"], "componente": n["label"]})
        occ.append(n["name"])
        if parent_name:
            parents[n["name"]] = parent_name
        if n["shape"] is not None:
            axes.extend(extract_axes(n["name"], n["shape"], wm))
        for k in n["children"]:
            add(k, i, wm, n["name"])
    for n in tree:
        add(n, root, np.eye(4))
    w.write(os.path.join(out_dir, "model.glb"))
    cat = {"modello": modello, "versione": versione, "unita": "mm", "up": up,
           "cad_to_scene": M.tolist(), "occorrenze": occ, "padri": parents, "assi": axes}
    with open(os.path.join(out_dir, "axes.json"), "w", encoding="utf-8") as f:
        json.dump(cat, f, indent=1, ensure_ascii=False)
    return {"occorrenze": len(occ), "mesh": len(meshes), "triangoli": tri, "assi": len(axes)}


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="STEP -> GLB + catalogo degli assi")
    ap.add_argument("step"); ap.add_argument("out")
    ap.add_argument("--up", default="Z", choices=["Y", "Z"], help="asse verticale del CAD (CATIA: Z, Fusion: Y)")
    ap.add_argument("--versione", default="v1")
    a = ap.parse_args()
    print(convert(a.step, a.out, a.up, a.versione))
