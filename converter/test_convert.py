"""Test del modulo 1 (conversione). Esegui da converter/:  python -m pytest -q"""
import json, os, struct, tempfile
import numpy as np
import pytest
import convert as C

STEP = os.path.join(os.path.dirname(__file__), "..", "data", "morsetto", "Morsetto_ginocchiera.step")


def test_root_matrix_z_up():
    M = C.root_matrix("Z")
    p = M @ np.array([10, 20, 300, 1.0])
    assert np.allclose(p[:3], [0.01, 0.3, -0.02])          # Z del CAD -> Y della scena, mm -> m
    assert np.isclose(np.linalg.det(M[:3, :3]), 1e-9)      # rotazione propria (destrorsa) per scala 0,001^3


def test_root_matrix_y_up():
    assert np.allclose(C.root_matrix("Y"), np.diag([0.001, 0.001, 0.001, 1]))


def test_tolerance_rules():
    assert C.tolerance_for("Vite_ISO_4026_-_M8x35_-_45H") == 0.5
    assert C.tolerance_for("Base") == C.DEFAULT_TOL


@pytest.fixture(scope="module")
def out():
    d = tempfile.mkdtemp()
    info = C.convert(STEP, d, up="Y", versione="test")
    return d, info, json.load(open(os.path.join(d, "axes.json"), encoding="utf-8"))


def test_glb_valid_and_instanced(out):
    d, info, cat = out
    with open(os.path.join(d, "model.glb"), "rb") as f:
        magic, ver, length = struct.unpack("<III", f.read(12))
        jl, jt = struct.unpack("<II", f.read(8))
        g = json.loads(f.read(jl))
    assert magic == 0x46546C67 and ver == 2
    assert info["occorrenze"] == 22
    assert len(g["meshes"]) == 13                            # istanze condivise: 13 componenti, non 21 solidi
    names = [n["name"] for n in g["nodes"]]
    assert len(set(names)) == len(names)                     # nomi univoci: il descrittore si aggancia a questi
    root = g["nodes"][g["scenes"][0]["nodes"][0]]
    assert root["name"] == "CAD" and np.isclose(root["matrix"][0], 0.001)


def test_axes_catalog(out):
    d, info, cat = out
    A = [a for a in cat["assi"] if a["parte"] == "Base:1" and abs(a["raggio"] - 3) < 1e-6]
    centers = sorted(tuple(round(c, 3) for c in a["centro"][:2]) for a in A)
    assert centers == [(-55.0, 27.0), (-40.0, 36.0), (0.0, 36.0)]   # i tre fori Ø6 della base
    for a in A:
        assert np.allclose(np.abs(a["direzione"]), [0, 0, 1])
        assert a["lunghezza"] > 20                                   # due semifori uniti in un asse solo
    ids = [a["id"] for a in cat["assi"]]
    assert len(set(ids)) == len(ids)
