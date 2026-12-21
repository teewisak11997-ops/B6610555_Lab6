"""FET DC bias and Q-point analyzer for Lab 06 (EE01-EE09).

Covers N-channel JFET, depletion MOSFET, and enhancement MOSFET with
Fixed, Self, Voltage-Divider, and Drain-to-Gate Feedback bias.
Units (lab): V, kOhm, mA, K in mA/V^2.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

ZERO_TOL = 1e-9


def _is_num(value: Any) -> bool:
    return isinstance(value, (int, float)) and math.isfinite(float(value))


def _f(value: Any, name: str) -> float:
    if not _is_num(value):
        raise ValueError(f"{name} must be a finite number")
    return float(value)


def _g6(value: float | None) -> str:
    if value is None or not math.isfinite(value):
        return "—"
    text = f"{value:.6g}"
    return text


CASES: dict[str, dict[str, Any]] = {
    "EE01": {"device": "jfet", "bias": "fixed", "label": "JFET Fixed Bias"},
    "EE02": {"device": "jfet", "bias": "self", "label": "JFET Self-Bias"},
    "EE03": {"device": "jfet", "bias": "divider", "label": "JFET Voltage-Divider Bias"},
    "EE04": {"device": "dmos", "bias": "fixed", "label": "d-MOSFET Fixed Bias"},
    "EE05": {"device": "dmos", "bias": "self", "label": "d-MOSFET Self-Bias"},
    "EE06": {"device": "dmos", "bias": "divider", "label": "d-MOSFET Voltage-Divider Bias"},
    "EE07": {"device": "emos", "bias": "fixed", "label": "e-MOSFET Fixed Bias"},
    "EE08": {"device": "emos", "bias": "divider", "label": "e-MOSFET Voltage-Divider Bias"},
    "EE09": {"device": "emos", "bias": "feedback", "label": "e-MOSFET Drain-to-Gate Feedback"},
}

DEVICE_NAMES = {
    "jfet": "N-channel JFET",
    "dmos": "N-channel Depletion MOSFET",
    "emos": "N-channel Enhancement MOSFET",
}
BIAS_NAMES = {
    "fixed": "Fixed Bias",
    "self": "Self-Bias",
    "divider": "Voltage-Divider Bias",
    "feedback": "Drain-to-Gate Feedback Bias",
}


def default_inputs(case_id: str = "EE02") -> dict[str, float]:
    # Common defaults aligned with lab reference cases.
    base = {
        "vdd_v": 15.0,
        "rd_kohm": 2.0,
        "rs_kohm": 1.0,
        "rg_kohm": 1000.0,
        "r1_kohm": 400.0,
        "r2_kohm": 100.0,
        "idss_ma": 8.0,
        "vp_v": -4.0,
        "vt_v": 2.0,
        "k_mav2": 1.0,
        "vg_v": -2.0,
        "vgg_v": 0.0,
    }
    presets = {
        "EE01": {"vdd_v": 16.0, "rd_kohm": 2.0, "rs_kohm": 0.0, "idss_ma": 8.0, "vp_v": -4.0, "vgg_v": -2.0},
        "EE02": {"vdd_v": 15.0, "rd_kohm": 2.0, "rs_kohm": 1.0, "idss_ma": 8.0, "vp_v": -4.0},
        "EE03": {"vdd_v": 15.0, "rd_kohm": 1.0, "rs_kohm": 1.0, "idss_ma": 8.0, "vp_v": -4.0, "r1_kohm": 400.0, "r2_kohm": 100.0},
        "EE04": {"vdd_v": 15.0, "rd_kohm": 0.5, "rs_kohm": 0.0, "idss_ma": 8.0, "vp_v": -4.0, "vgg_v": 1.0},
        "EE05": {"vdd_v": 15.0, "rd_kohm": 1.0, "rs_kohm": 0.5, "idss_ma": 8.0, "vp_v": -4.0},
        "EE06": {"vdd_v": 15.0, "rd_kohm": 0.5, "rs_kohm": 0.2, "idss_ma": 8.0, "vp_v": -4.0, "r1_kohm": 400.0, "r2_kohm": 100.0},
        "EE07": {"vdd_v": 15.0, "rd_kohm": 2.0, "rs_kohm": 0.0, "vt_v": 2.0, "k_mav2": 1.0, "vgg_v": 4.0},
        "EE08": {"vdd_v": 15.0, "rd_kohm": 2.0, "rs_kohm": 0.5, "vt_v": 2.0, "k_mav2": 0.5, "r1_kohm": 200.0, "r2_kohm": 100.0},
        "EE09": {"vdd_v": 12.0, "rd_kohm": 2.0, "rs_kohm": 0.0, "vt_v": 2.0, "k_mav2": 1.0, "rg_kohm": 10000.0},
    }
    base.update(presets.get(case_id, presets["EE02"]))
    return base
def required_fields(device: str, bias: str) -> list[str]:
    fields = ["vdd_v", "rd_kohm", "rs_kohm", "rg_kohm"]
    if bias == "divider":
        fields += ["r1_kohm", "r2_kohm"]
    if bias in ("fixed",):
        fields += ["vgg_v"]
    if device in ("jfet", "dmos"):
        fields += ["idss_ma", "vp_v"]
    if device == "emos":
        fields += ["vt_v", "k_mav2"]
    # self uses vg=0 implicit; feedback has no extra beyond device params
    return fields


def _pick_device_model(device: str, p: dict[str, float]):
    if device in ("jfet", "dmos"):
        idss = p["idss_ma"]
        vp = p["vp_v"]
        def id_of_vgs(vgs: float) -> float:
            if vgs <= vp:
                return 0.0
            return idss * (1.0 - vgs / vp) ** 2
        def vgs_range():
            # show useful range; dmos can go positive
            vmin = vp * 1.2 if vp < 0 else -5.0
            vmax = max(0.0, abs(vp) * 0.6) if device == "dmos" else 0.0
            return vmin, vmax
        def sat_limit(vgs: float) -> float:
            return vgs - vp
        def sat_ok(vgs: float, vds: float) -> bool:
            return vds + ZERO_TOL >= (vgs - vp)
        def in_model(vgs: float) -> bool:
            if vgs <= vp:
                return True  # cutoff (model gives 0)
            if device == "jfet" and vgs > ZERO_TOL:
                return False  # reverse-biased gate not allowed in this basic model
            return True
        name = "Shockley: I_D = I_DSS(1 - V_GS/V_P)^2"
        return {
            "name": name,
            "short": "Shockley",
            "id_of_vgs": id_of_vgs,
            "vgs_range": vgs_range,
            "sat_limit": sat_limit,
            "sat_ok": sat_ok,
            "in_model": in_model,
            "cutoff_vgs": vp,
            "cutoff_cond": "V_GS <= V_P",
            "param_desc": f"I_DSS={_g6(idss)} mA, V_P={_g6(vp)} V",
        }
    # emos
    vt = p["vt_v"]
    k = p["k_mav2"]
    def id_of_vgs(vgs: float) -> float:
        if vgs <= vt:
            return 0.0
        return k * (vgs - vt) ** 2
    def vgs_range():
        return min(0.0, vt - 1.0), vt + 5.0
    def sat_limit(vgs: float) -> float:
        return vgs - vt
    def sat_ok(vgs: float, vds: float) -> bool:
        return vds + ZERO_TOL >= (vgs - vt)
    def in_model(vgs: float) -> bool:
        return True  # below VT is cutoff (handled), above is model
    name = "Square-law: I_D = K(V_GS - V_T)^2"
    return {
        "name": name,
        "short": "Square-law",
        "id_of_vgs": id_of_vgs,
        "vgs_range": vgs_range,
        "sat_limit": sat_limit,
        "sat_ok": sat_ok,
        "in_model": in_model,
        "cutoff_vgs": vt,
        "cutoff_cond": "V_GS <= V_T",
        "param_desc": f"V_T={_g6(vt)} V, K={_g6(k)} mA/V^2",
    }
def _solve_quadratic(a: float, b: float, c: float) -> list[float]:
    if abs(a) <= ZERO_TOL:
        if abs(b) <= ZERO_TOL:
            return []
        return [-c / b]
    disc = b * b - 4 * a * c
    if disc < -1e-7:
        return []
    disc = max(disc, 0.0)
    s = math.sqrt(disc)
    return [(-b + s) / (2 * a), (-b - s) / (2 * a)]


def _pick_physical(roots: list[float], valid_fn) -> float | None:
    phys = [r for r in roots if valid_fn(r)]
    if not phys:
        return None
    # for these circuits the smaller/larger choice depends; pick the one giving sensible VGS (closest to 0 / most conduction-consistent)
    # prefer root with larger VGS? actually choose the one whose VGS is within range and gives smallest magnitude id? We'll select by scoring later.
    return phys[0]


def analyze(payload: dict[str, Any]) -> dict[str, Any]:
    case_id = str(payload.get("case_id", "EE02")).upper()
    case = CASES.get(case_id)
    if case is None:
        return {"ok": False, "errors": [f"Unknown case_id '{case_id}' (expected EE01-EE09)"]}

    device = case["device"]
    bias = case["bias"]
    p = default_inputs(case_id)
    # overlay provided numeric inputs
    for k in list(p.keys()):
        if k in payload and _is_num(payload[k]):
            p[k] = float(payload[k])

    errors: list[str] = []
    vdd = p["vdd_v"]
    rd = p["rd_kohm"]
    rs = p["rs_kohm"]
    rg = p["rg_kohm"]
    r1 = p.get("r1_kohm", 0.0)
    r2 = p.get("r2_kohm", 0.0)
    vgg = p.get("vgg_v", 0.0)

    if vdd <= 0:
        errors.append("V_DD must be > 0 V")
    if rd < 0:
        errors.append("R_D must be >= 0 kOhm")
    if rs < 0:
        errors.append("R_S must be >= 0 kOhm")
    if rg < 0:
        errors.append("R_G must be >= 0 kOhm")
    if bias == "divider":
        if r1 <= 0 or r2 <= 0:
            errors.append("R1 and R2 must be > 0 kOhm for voltage-divider bias")
    if device in ("jfet", "dmos"):
        if p["idss_ma"] <= 0:
            errors.append("I_DSS must be > 0 mA")
        if p["vp_v"] >= 0:
            errors.append("V_P (V_GS(off)) must be < 0 V for N-channel JFET/d-MOSFET")
    if device == "emos":
        if p["vt_v"] <= 0:
            errors.append("V_T must be > 0 V for N-channel e-MOSFET")
        if p["k_mav2"] <= 0:
            errors.append("K must be > 0 mA/V^2")
    if errors:
        return {"ok": False, "errors": errors, "case_id": case_id}

    model = _pick_device_model(device, p)
    id_of_vgs = model["id_of_vgs"]
    sat_limit = model["sat_limit"]
    sat_ok = model["sat_ok"]
    in_model = model["in_model"]

    vg = None
    bias_eq = ""
    vgs_expr = ""
    id_ma = None
    vgs_v = None
    status = "OK"
    reason = ""
    warnings: list[str] = []
    solution_note = ""

    def finalize_from_vgs(vgs_candidate: float, vg_val: float | None, note: str = ""):
        nonlocal id_ma, vgs_v, vg, status, reason, solution_note
        vg = vg_val
        vgs_v = vgs_candidate
        id_ma = id_of_vgs(vgs_candidate)
        solution_note = note
        # model range checks
        if device == "jfet" and vgs_candidate > ZERO_TOL:
            status = "INVALID"
            reason = f"JFET N-channel requires V_GS <= 0 for reverse-biased gate (got V_GS={_g6(vgs_candidate)} V)."
            return
        if device in ("jfet", "dmos"):
            vp = p["vp_v"]
            if vgs_candidate <= vp + ZERO_TOL:
                id_ma = 0.0
                status = "CUTOFF"
                reason = f"Cutoff: V_GS ({_g6(vgs_candidate)} V) <= V_P ({_g6(vp)} V) => I_D = 0 mA."
                return
        if device == "emos":
            vt = p["vt_v"]
            if vgs_candidate <= vt + ZERO_TOL:
                id_ma = 0.0
                status = "CUTOFF"
                reason = f"Cutoff: V_GS ({_g6(vgs_candidate)} V) <= V_T ({_g6(vt)} V) => I_D = 0 mA (square-law not active)."
                return
        status = "OK"
        reason = "Operating point computed from device equation and bias relation."

    # ----- bias-specific solve -----
    if bias == "fixed":
        # V_G fixed by supply VGG (or VG), source grounded unless RS given
        vg = vgg
        # V_S = I_D*RS, V_GS = VG - I_D*RS. Solve for VGS with ID(VGS).
        bias_eq = "Fixed bias: V_G = V_GG (fixed), V_S = I_D*R_S, V_GS = V_G - I_D*R_S"
        if rs <= ZERO_TOL:
            vgs_candidate = vg
            vgs_expr = "V_GS = V_GG (R_S = 0)"
            finalize_from_vgs(vgs_candidate, vg, "Direct fixed-bias solution (R_S=0).")
        else:
            # Solve V_GS = VG - RS * ID(VGS)
            # => ID(VGS) = (VG - V_GS)/RS
            # Shockley: I_DSS(1 - VGS/VP)^2 = (VG - VGS)/RS
            # EMOS: K(VGS-VT)^2 = (VG - VGS)/RS
            if device in ("jfet", "dmos"):
                idss = p["idss_ma"]; vp = p["vp_v"]
                # I_DSS*(1 - 2x/VP + x^2/VP^2) + x/RS - VG/RS = 0
                a = idss / (vp * vp)
                b = (-2.0 * idss / vp) + (1.0 / rs)
                c = idss - (vg / rs)
                roots = _solve_quadratic(a, b, c)
                # physical: for jfet vgs in [vp,0], for dmos >=vp (can be >0)
                def ok(v):
                    if v < vp - 1e-6:
                        return False
                    if device == "jfet" and v > 1e-6:
                        return False
                    # also current non-negative
                    return id_of_vgs(v) >= -1e-6
                phys = [r for r in roots if ok(r)]
                if not phys:
                    # maybe cutoff
                    vgs_candidate = vg - 0.0
                    finalize_from_vgs(min(vgs_candidate, p["vp_v"]), vg, "No physical Shockley root; evaluating cutoff/boundary.")
                else:
                    # prefer root closest to 0 but within range (usual conduction root)
                    vgs_candidate = max(phys, key=lambda x: x) if device == "dmos" else max(phys)
                    # but ensure in [vp,0] for jfet
                    if device == "jfet":
                        phys2 = [r for r in phys if r <= 1e-6]
                        vgs_candidate = max(phys2) if phys2 else max(phys)
                    finalize_from_vgs(vgs_candidate, vg, "Solved quadratic from Shockley + fixed-bias relation.")
            else:
                vt = p["vt_v"]; k = p["k_mav2"]
                # K*(vgs-vt)^2 + (vgs - vg)/RS = 0
                # K*vgs^2 + (-2K*vt + 1/RS)*vgs + (K*vt^2 - vg/RS) = 0
                a = k
                b = (-2.0 * k * vt) + (1.0 / rs)
                c = k * vt * vt - (vg / rs)
                roots = _solve_quadratic(a, b, c)
                phys = [r for r in roots if r > vt - 1e-6 and id_of_vgs(r) >= -1e-6]
                if not phys:
                    # cutoff
                    vgs_candidate = min(vg, vt)  # will be <=vt
                    finalize_from_vgs(vgs_candidate, vg, "No conduction root; V_GS at/below V_T => cutoff.")
                else:
                    # choose root giving smaller current? for fixed+RS usually the valid one is >VT but smaller
                    # pick the one with smaller vgs (>vt) which is physically consistent
                    vgs_candidate = min(phys)
                    finalize_from_vgs(vgs_candidate, vg, "Solved quadratic from square-law + fixed-bias relation.")
            vgs_expr = "V_GS = V_G - I_D*R_S (with R_S != 0)"

    elif bias == "self":
        vg = 0.0
        bias_eq = "Self-bias: V_G = 0 (via R_G), V_S = I_D*R_S, V_GS = -I_D*R_S"
        vgs_expr = "V_GS = -I_D*R_S"
        if rs <= ZERO_TOL:
            # degenerate: VGS=0
            finalize_from_vgs(0.0, 0.0, "R_S=0 gives V_GS=0.")
        else:
            if device in ("jfet", "dmos"):
                idss = p["idss_ma"]; vp = p["vp_v"]
                # IDSS(1 - vgs/vp)^2 + vgs/RS = 0
                a = idss / (vp * vp)
                b = (-2.0 * idss / vp) + (1.0 / rs)
                c = idss
                roots = _solve_quadratic(a, b, c)
                def ok(v):
                    if v < vp - 1e-6: return False
                    if device == "jfet" and v > 1e-6: return False
                    # self-bias implies vgs <= 0
                    if v > 1e-6: return False
                    return True
                phys = [r for r in roots if ok(r)]
                if not phys:
                    finalize_from_vgs(vp, 0.0, "No physical self-bias root; cutoff.")
                else:
                    # root closer to 0 (less negative) is the physical one
                    vgs_candidate = max(phys)
                    finalize_from_vgs(vgs_candidate, 0.0, "Solved quadratic from Shockley + self-bias line.")
            else:
                # e-MOSFET self-bias not typical / cannot turn on
                # VGS = -ID*RS <= 0 but needs > VT>0 => impossible
                vgs_candidate = 0.0
                finalize_from_vgs(vgs_candidate, 0.0, "e-MOSFET self-bias cannot produce V_GS > V_T (non-conduction).")

    elif bias == "divider":
        vg = vdd * r2 / (r1 + r2)
        bias_eq = "Voltage-divider: V_G = V_DD*R2/(R1+R2), V_S = I_D*R_S, V_GS = V_G - I_D*R_S"
        vgs_expr = "V_GS = V_G - I_D*R_S"
        if rs <= ZERO_TOL:
            finalize_from_vgs(vg, vg, "R_S=0 gives V_GS = V_G.")
        else:
            if device in ("jfet", "dmos"):
                idss = p["idss_ma"]; vp = p["vp_v"]
                a = idss / (vp * vp)
                b = (-2.0 * idss / vp) + (1.0 / rs)
                c = idss - (vg / rs)
                roots = _solve_quadratic(a, b, c)
                def ok(v):
                    if v < vp - 1e-6: return False
                    if device == "jfet" and v > 1e-6: return False
                    return True
                phys = [r for r in roots if ok(r)]
                if not phys:
                    finalize_from_vgs(min(vg, vp), vg, "No physical root; cutoff/boundary.")
                else:
                    vgs_candidate = max(phys) if device == "dmos" else max([r for r in phys if r <= 1e-6] or phys)
                    finalize_from_vgs(vgs_candidate, vg, "Solved quadratic from Shockley + divider bias relation.")
            else:
                vt = p["vt_v"]; k = p["k_mav2"]
                a = k
                b = (-2.0 * k * vt) + (1.0 / rs)
                c = k * vt * vt - (vg / rs)
                roots = _solve_quadratic(a, b, c)
                phys = [r for r in roots if r > vt - 1e-6]
                if not phys:
                    finalize_from_vgs(min(vg, vt), vg, "No conduction root; cutoff.")
                else:
                    vgs_candidate = min(phys)  # the physically valid smaller-VGS root
                    finalize_from_vgs(vgs_candidate, vg, "Solved quadratic from square-law + divider bias relation.")

    elif bias == "feedback":
        # Drain-to-gate feedback (e-MOSFET). RG connects D to G, IG~0 => VG=VD.
        # Source grounded (RS may be 0). VGS = VG - VS = VD - ID*RS = VDD - ID*RD - ID*RS.
        bias_eq = "Drain-to-Gate feedback: V_G = V_D (I_G≈0), V_S = I_D*R_S, V_GS = V_D - V_S = V_DD - I_D*(R_D+R_S)"
        vgs_expr = "V_GS = V_DD - I_D*(R_D + R_S)"
        rtot = rd + rs
        if rtot <= ZERO_TOL:
            # no drop, VGS=VDD
            finalize_from_vgs(vdd, vdd, "R_D+R_S=0 gives V_GS=V_DD.")
            vg = vdd
        else:
            if device == "emos":
                vt = p["vt_v"]; k = p["k_mav2"]
                # VGS = VDD - K*(VGS-VT)^2 * RTOT
                # K*RTOT*VGS^2 + (1 - 2*K*RTOT*VT)*VGS + (K*RTOT*VT^2 - VDD) = 0
                a = k * rtot
                b = 1.0 - 2.0 * k * rtot * vt
                c = k * rtot * vt * vt - vdd
                roots = _solve_quadratic(a, b, c)
                # valid: VGS > VT and VGS <= VDD (and gives positive ID)
                phys = [r for r in roots if r > vt - 1e-6 and r <= vdd + 1e-6]
                if not phys:
                    # maybe cutoff if cannot reach VT
                    finalize_from_vgs(min(vdd, vt), None, "No conduction root for feedback bias.")
                    vg = vgs_v
                else:
                    # smaller VGS (closer to VT) is the valid one (larger would mean negative VD weirdness)
                    vgs_candidate = min(phys)
                    # VG = VD = VGS (source grounded) in common case; more generally VG=VD
                    vd_candidate = vdd - id_of_vgs(vgs_candidate) * rd
                    vg_candidate = vd_candidate  # gate tied to drain
                    finalize_from_vgs(vgs_candidate, vg_candidate, "Solved quadratic from square-law + drain feedback relation.")
                    # but vg should be VD
                    vg = vg_candidate
            else:
                # feedback not in required set for JFET/dmos, but handle generically
                idss = p["idss_ma"]; vp = p["vp_v"]
                a = k_coeff = idss / (vp * vp)
                # IDSS*(1 - vgs/vp)^2 = (VDD - vgs)/rtot
                a = idss / (vp * vp)
                b = (-2.0 * idss / vp) + (1.0 / rtot)
                c = idss - (vdd / rtot)
                roots = _solve_quadratic(a, b, c)
                phys = [r for r in roots if r >= vp - 1e-6]
                vgs_candidate = max(phys) if phys else vp
                finalize_from_vgs(vgs_candidate, None, "Solved feedback for depletion device.")
                vg = vdd - (id_ma or 0) * rd
    else:
        return {"ok": False, "errors": [f"Unsupported bias '{bias}'"], "case_id": case_id}

    # node voltages
    vs = (id_ma or 0.0) * rs
    vd = vdd - (id_ma or 0.0) * rd
    if vg is None:
        vg = (vgs_v or 0.0) + vs
    # for feedback, vg ~ vd (source grounded) - keep computed
    vds = vd - vs

    # saturation / model checks
    limit = None
    sat_pass = None
    region = "—"
    if vgs_v is not None and id_ma is not None:
        limit = sat_limit(vgs_v)
        if status == "CUTOFF":
            region = "Cutoff"
            sat_pass = False
        elif status == "INVALID":
            region = "Invalid"
            sat_pass = False
        else:
            sat_pass = sat_ok(vgs_v, vds)
            if sat_pass:
                region = "Saturation (model-valid)"
                status = "VALID_SATURATION"
                reason = f"PASS: V_DS ({_g6(vds)} V) >= limit ({_g6(limit)} V)."
            else:
                region = "Not in saturation / model limit"
                status = "REGION_FAIL"
                reason = f"FAIL: V_DS ({_g6(vds)} V) < { _g6(limit)} V (limit = V_GS - {'V_P' if device!='emos' else 'V_T'}). Q-point not model-valid."

    # invalid numeric guard
    for val_name, val in [("I_DQ", id_ma), ("V_GSQ", vgs_v), ("V_DSQ", vds)]:
        if val is not None and not math.isfinite(val):
            status = "INVALID"
            reason = f"Non-finite result for {val_name}."
            region = "Invalid"

    # equation summary
    eqs = {
        "device": model["name"],
        "bias": bias_eq,
        "vgs_relation": vgs_expr,
        "load": "V_D = V_DD - I_D*R_D, V_S = I_D*R_S, V_DS = V_D - V_S = V_DD - I_D*(R_D+R_S)",
        "saturation_condition": ("V_DS >= V_GS - V_P" if device != "emos" else "V_DS >= V_GS - V_T"),
    }

    result = {
        "ok": True,
        "case_id": case_id,
        "device": device,
        "device_name": DEVICE_NAMES[device],
        "bias": bias,
        "bias_name": BIAS_NAMES[bias],
        "label": case["label"],
        "inputs": p,
        "qpoint": {
            "id_ma": id_ma,
            "vgs_v": vgs_v,
            "vds_v": vds,
            "vg_v": vg,
            "vs_v": vs,
            "vd_v": vd,
            "region": region,
            "status": status,
            "reason": reason,
            "saturation_pass": sat_pass,
            "saturation_limit_v": limit,
            "is_valid": status == "VALID_SATURATION",
        },
        "equations": eqs,
        "solution_note": solution_note,
        "warnings": warnings,
        "meta": {
            "model": model["short"],
            "cutoff_condition": model["cutoff_cond"],
            "param_desc": model["param_desc"],
        },
    }
    result["curves"] = generate_curves(result)
    return result
def generate_curves(result: dict[str, Any], points: int = 220) -> dict[str, Any]:
    if not result.get("ok"):
        return {}
    device = result["device"]
    p = result["inputs"]
    q = result["qpoint"]
    model = _pick_device_model(device, p)
    id_of_vgs = model["id_of_vgs"]
    vdd = p["vdd_v"]
    rd = p["rd_kohm"]
    rs = p["rs_kohm"]
    r1 = p.get("r1_kohm", 0.0)
    r2 = p.get("r2_kohm", 0.0)
    vgg = p.get("vgg_v", 0.0)
    bias = result["bias"]
    vp = p.get("vp_v", -4.0)
    vt = p.get("vt_v", 2.0)

    # VGS sweep range
    if device == "emos":
        vmin = min(-1.0, vt - 1.0)
        vmax = max(vt + 6.0, (q.get("vgs_v") or vt) + 2.0, vdd)
    else:
        vmin = min(vp * 1.2, -5.0)
        vmax = max(1.0, abs(vp) * 0.6) if device == "dmos" else 0.5
        if q.get("vgs_v") is not None:
            vmax = max(vmax, q["vgs_v"] + 0.5)
    # clamp
    if vmax <= vmin:
        vmax = vmin + 1.0
    vgs_vals = [vmin + (vmax - vmin) * i / (points - 1) for i in range(points)]
    id_transfer = [max(0.0, id_of_vgs(v)) for v in vgs_vals]

    # bias line in transfer plane (ID vs VGS)
    bias_line = []
    if bias == "fixed":
        # VGS = VG - ID*RS => ID = (VG - VGS)/RS (or vertical line if RS=0)
        vg_fixed = vgg
        if rs <= ZERO_TOL:
            # vertical line at VGS = VG
            for idv in [0.0, max(id_transfer + [q.get("id_ma") or 0, 1.0]) * 1.1]:
                bias_line.append({"vgs_v": vg_fixed, "id_ma": idv})
        else:
            for v in vgs_vals:
                bias_line.append({"vgs_v": v, "id_ma": (vg_fixed - v) / rs})
    elif bias == "self":
        for v in vgs_vals:
            bias_line.append({"vgs_v": v, "id_ma": (-v) / rs if rs > ZERO_TOL else (0.0 if abs(v) < 1e-6 else float('nan'))})
    elif bias == "divider":
        vg_fixed = vdd * r2 / (r1 + r2)
        if rs <= ZERO_TOL:
            for idv in [0.0, max(id_transfer + [q.get("id_ma") or 0, 1.0]) * 1.1]:
                bias_line.append({"vgs_v": vg_fixed, "id_ma": idv})
        else:
            for v in vgs_vals:
                bias_line.append({"vgs_v": v, "id_ma": (vg_fixed - v) / rs})
    elif bias == "feedback":
        rtot = rd + rs
        if rtot <= ZERO_TOL:
            for idv in [0.0, max(id_transfer + [q.get("id_ma") or 0, 1.0]) * 1.1]:
                bias_line.append({"vgs_v": vdd, "id_ma": idv})
        else:
            for v in vgs_vals:
                bias_line.append({"vgs_v": v, "id_ma": (vdd - v) / rtot})
    # clamp bias line y
    y_max_t = max(id_transfer + [b["id_ma"] for b in bias_line if math.isfinite(b["id_ma"])] + [q.get("id_ma") or 0, 1.0])
    y_max_t = max(y_max_t * 1.15, 1.0)
    bias_line = [{"vgs_v": b["vgs_v"], "id_ma": b["id_ma"]} for b in bias_line if math.isfinite(b["id_ma"]) and b["id_ma"] >= -y_max_t*0.1 and b["id_ma"] <= y_max_t*1.5]

    # Drain load line (ID vs VDS): ID = (VDD - VDS)/(RD+RS)
    rtot_load = rd + rs
    vds_max = max(vdd * 1.1, (q.get("vds_v") or 0) + 2, 1.0)
    vds_vals = [vds_max * i / (points - 1) for i in range(points)]
    load_line = []
    for vds in vds_vals:
        if rtot_load <= ZERO_TOL:
            idv = 0.0
        else:
            idv = (vdd - vds) / rtot_load
        load_line.append({"vds_v": vds, "id_ma": idv})
    load_line_vis = [pt for pt in load_line if pt["id_ma"] >= -0.5 and pt["id_ma"] <= y_max_t*1.5]

    # saturation boundary on output plane? optional but useful; give load line endpoints
    return {
        "transfer": {
            "vgs_v": vgs_vals,
            "id_ma": id_transfer,
            "bias_line": bias_line,
            "y_max": y_max_t,
            "x_min": vmin,
            "x_max": vmax,
        },
        "output": {
            "vds_v": vds_vals,
            "load_line": load_line_vis,
            "vds_max": vds_max,
            "y_max": y_max_t,
        },
    }
