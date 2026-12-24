#!/usr/bin/env python3
"""Generate dual-theme (Day + Night) Solstice Precision Physical-Silhouette SVGs.

Produces 48 Day SVGs (icons/ + cbi/) and 48 Night SVGs (icons-dark/ + cbi-dark/)
= 96 SVGs covering 100% of LuCI /luci-static/resources/icons/*.svg and cbi/*.

Design philosophy:
- True physical object silhouettes (NO forced square boxes on non-square objects!)
  - Rectangular hardware keeps its natural form (RJ45 MagJack, 1U Switch, Rack blades)
  - Non-square objects use authentic silhouettes (Wi-Fi arcs, sculpted signal pillars,
    arch bridge, 3D cylinder tunnel, floating VLAN layers, crimson WireGuard dragon,
    tabbed brass folder, folded document, machined key, optical magnifier, etc.)
- Purpose-calibrated Day (brushed silver-aluminum & crisp sapphire/emerald inks)
  and Night (brushed gunmetal-titanium & luminous cyan/emerald/gold accents) palettes.
"""

from __future__ import annotations
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOL = ROOT / "htdocs/luci-static/solstice"

THEMES: dict[str, dict[str, str]] = {
    "day": {
        "metal_top": "#edf2f9",
        "metal_bot": "#cfd9e8",
        "rim": "#7d92b0",
        "rim_off": "#a7b5c9",
        "hi": "#ffffff",
        "hi_op": "0.85",
        "cavity": "#1d293b",
        "cavity_sub": "#2a384e",
        "gold": "#cf9427",
        "gold_fill": "#f4d078",
        "gold_off": "#8896aa",
        "led_on": "#10b981",
        "led_act": "#f59e0b",
        "led_off": "#4d5d75",
        "blue": "#2563eb",
        "blue_soft": "#dbeafe",
        "indigo": "#4f46e5",
        "teal": "#0d9488",
        "cyan": "#0284c7",
        "purple": "#7c3aed",
        "rose": "#e11d48",
        "amber": "#d97706",
        "sky": "#0284c7",
        "red": "#dc2626",
        "slate": "#7c8ca3",
        "slate_soft": "#cbd5e1",
        "ink": "#25344b",
        "cbi_fill": "#e8effa",
    },
    "dark": {
        "metal_top": "#354764",
        "metal_bot": "#1f2c40",
        "rim": "#627da3",
        "rim_off": "#435570",
        "hi": "#ffffff",
        "hi_op": "0.22",
        "cavity": "#09101d",
        "cavity_sub": "#152136",
        "gold": "#e8c068",
        "gold_fill": "#eab308",
        "gold_off": "#5b6d88",
        "led_on": "#34d399",
        "led_act": "#fbbf24",
        "led_off": "#243248",
        "blue": "#60a5fa",
        "blue_soft": "#1e3a5f",
        "indigo": "#818cf8",
        "teal": "#34d399",
        "cyan": "#38bdf8",
        "purple": "#a78bfa",
        "rose": "#fb7185",
        "amber": "#fbbf24",
        "sky": "#38bdf8",
        "red": "#f87171",
        "slate": "#6c7f9c",
        "slate_soft": "#2d3c52",
        "ink": "#dbe7fa",
        "cbi_fill": "#1e2c42",
    },
}


def svg_wrap(body: str, size: int = 32, vb: int = 32, defs: str = "") -> str:
    d = f"<defs>{defs}</defs>" if defs else ""
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" '
        f'viewBox="0 0 {vb} {vb}" fill="none">{d}{body}</svg>\n'
    )


def metal_grad(gid: str, p: dict[str, str], y1: float = 2, y2: float = 30) -> str:
    return (
        f'<linearGradient id="{gid}" x1="16" y1="{y1}" x2="16" y2="{y2}" gradientUnits="userSpaceOnUse">'
        f'<stop stop-color="{p["metal_top"]}"/><stop offset="1" stop-color="{p["metal_bot"]}"/>'
        "</linearGradient>"
    )


def disabled_slash(p: dict[str, str]) -> str:
    return (
        f'<line x1="6" y1="26" x2="26" y2="6" stroke="{p["slate"]}" '
        'stroke-width="2.2" stroke-linecap="round"/>'
    )


# ---------------------------------------------------------------------------
# 1. Precision RJ45 Ethernet & Port Icons (naturally rectangular hardware)
# ---------------------------------------------------------------------------


def make_rj45(p: dict[str, str], gid: str, up: bool = True, pse: bool = False) -> str:
    rim = p["rim"] if up else p["rim_off"]
    pin = p["gold"] if up else p["gold_off"]
    pin_op = "1" if up else "0.52"
    op = "" if up else ' opacity="0.82"'
    cavity = (
        f'<path d="M5.6 6.2h20.8a1.4 1.4 0 0 1 1.4 1.4v8.8a1.4 1.4 0 0 1-1.4 1.4h-3.8v2a.9.9 0 0 1-.9.9h-2.2v1.7a.9.9 0 0 1-.9.9h-5.2a.9.9 0 0 1-.9-.9v-1.7h-2.2a.9.9 0 0 1-.9-.9v-2H5.6a1.4 1.4 0 0 1-1.4-1.4V7.6a1.4 1.4 0 0 1 1.4-1.4Z" '
        f'fill="{p["cavity"]}"/>'
    )
    pins = "".join(
        f'<rect x="{7.0 + i * 2.4:.2f}" y="6.6" width="1.2" height="4.8" rx="0.5"/>'
        for i in range(8)
    )
    if up:
        leds = (
            f'<rect x="4" y="21.9" width="6.2" height="4.4" rx="1.9" fill="{p["led_on"]}" fill-opacity="0.28"/>'
            f'<rect x="5" y="22.8" width="4.2" height="2.6" rx="1.1" fill="{p["led_on"]}"/>'
            f'<rect x="21.8" y="21.9" width="6.2" height="4.4" rx="1.9" fill="{p["led_act"]}" fill-opacity="0.28"/>'
            f'<rect x="22.8" y="22.8" width="4.2" height="2.6" rx="1.1" fill="{p["led_act"]}"/>'
        )
    else:
        leds = (
            f'<rect x="5" y="22.8" width="4.2" height="2.6" rx="1.1" fill="{p["led_off"]}"/>'
            f'<rect x="22.8" y="22.8" width="4.2" height="2.6" rx="1.1" fill="{p["led_off"]}"/>'
        )
    pse_el = ""
    if pse:
        bg = p["amber"] if up else p["slate"]
        pse_el = (
            f'<circle cx="25.2" cy="7.2" r="5.5" fill="{bg}" stroke="{p["metal_bot"]}" stroke-width="1.2"/>'
            '<path d="M25.8 3.9 23 7.6h2l-.5 2.9 2.9-3.7h-2l.4-2.9Z" fill="#ffffff"/>'
        )
    body = (
        f"<g{op}>"
        f'<rect x="1.5" y="3.5" width="29" height="25" rx="6" fill="url(#{gid})" stroke="{rim}" stroke-width="1.3"/>'
        f'<path d="M8 4.7h16" stroke="{p["hi"]}" stroke-opacity="{p["hi_op"]}" stroke-width="1.1" stroke-linecap="round"/>'
        f"{cavity}"
        f'<g fill="{pin}" fill-opacity="{pin_op}">{pins}</g>'
        f"{leds}"
        "</g>"
        f"{pse_el}"
    )
    return svg_wrap(body, defs=metal_grad(gid, p, 3.5, 28.5))


# ---------------------------------------------------------------------------
# 2. True Physical-Silhouette Network / Interface Icons (NO forced boxes!)
# ---------------------------------------------------------------------------


def make_bridge(p: dict[str, str], disabled: bool = False) -> str:
    """Architectural suspension bridge with metallic piers, luminous arch & twin nodes."""
    c = p["slate"] if disabled else p["indigo"]
    c2 = p["slate"] if disabled else p["cyan"]
    g = p["gold_off"] if disabled else p["gold"]
    op = ' opacity="0.68"' if disabled else ""
    body = (
        f"<g{op}>"
        # Metallic piers
        f'<rect x="5.5" y="12.5" width="3.8" height="14" rx="1.6" fill="url(#g_br)" stroke="{p["rim"] if not disabled else p["rim_off"]}" stroke-width="1.15"/>'
        f'<rect x="22.7" y="12.5" width="3.8" height="14" rx="1.6" fill="url(#g_br)" stroke="{p["rim"] if not disabled else p["rim_off"]}" stroke-width="1.15"/>'
        # Bridge deck
        f'<rect x="2.5" y="13.5" width="27" height="3.2" rx="1.6" fill="url(#g_br)" stroke="{c}" stroke-width="1.2"/>'
        # Lower arch span
        f'<path d="M9.3 25.5a7.2 7.2 0 0 1 13.4 0" stroke="{c2}" stroke-width="2" stroke-linecap="round"/>'
        # Twin glowing endpoint nodes & link bus above deck
        f'<path d="M10.2 8.2h11.6" stroke="{g}" stroke-width="1.6" stroke-dasharray="2.2 2.2" stroke-linecap="round"/>'
        f'<circle cx="7.4" cy="8.2" r="2.7" fill="{c2}" fill-opacity="0.22" stroke="{c2}" stroke-width="1.6"/>'
        f'<circle cx="24.6" cy="8.2" r="2.7" fill="{c}" fill-opacity="0.22" stroke="{c}" stroke-width="1.6"/>'
        "</g>"
    )
    return svg_wrap(body, defs=metal_grad("g_br", p, 12, 27))


def make_wifi(p: dict[str, str], disabled: bool = False) -> str:
    """Floating sculpted RF signal waves radiating from a glowing emitter core."""
    c1 = p["slate"] if disabled else p["cyan"]
    c2 = p["slate"] if disabled else p["teal"]
    op = "0.52" if disabled else "1"
    body = (
        f'<g stroke-linecap="round" opacity="{op}">'
        f'<path d="M4.2 12.2a16.8 16.8 0 0 1 23.6 0" stroke="{c1}" stroke-width="2.5"/>'
        f'<path d="M8.2 16.6a11.1 11.1 0 0 1 15.6 0" stroke="{c2}" stroke-width="2.5"/>'
        f'<path d="M12.1 20.8a5.6 5.6 0 0 1 7.8 0" stroke="{c2}" stroke-width="2.5"/>'
        "</g>"
        + (
            f'<circle cx="16" cy="25.2" r="2.3" fill="{p["slate"]}" opacity="0.55"/>' + disabled_slash(p)
            if disabled
            else f'<circle cx="16" cy="25.2" r="4.2" fill="{c2}" fill-opacity="0.22"/>'
                 f'<circle cx="16" cy="25.2" r="2.3" fill="{c2}"/>'
        )
    )
    return svg_wrap(body)


def make_vlan(p: dict[str, str], disabled: bool = False) -> str:
    """Three floating 802.1Q isometric diamond planes (no box)."""
    c1 = p["slate"] if disabled else p["purple"]
    c2 = p["slate"] if disabled else p["cyan"]
    rim = p["rim_off"] if disabled else p["purple"]
    op = ' opacity="0.65"' if disabled else ""
    body = (
        f"<g{op}>"
        # Bottom layer
        f'<path d="M4 21.2 16 27l12-5.8" stroke="{c1}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.62"/>'
        # Middle layer
        f'<path d="M4 16.2 16 22l12-5.8" stroke="{c2}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'
        # Top metallic plane
        f'<path d="M16 5.2 28 11 16 16.8 4 11 16 5.2Z" fill="url(#g_vl)" stroke="{rim}" stroke-width="1.6" stroke-linejoin="round"/>'
        f'<path d="M16 7.5 23.2 11 16 14.5 8.8 11 16 7.5Z" fill="{c1}" fill-opacity="0.24"/>'
        "</g>"
    )
    return svg_wrap(body, defs=metal_grad("g_vl", p, 5, 17))


def make_switch(p: dict[str, str], disabled: bool = False) -> str:
    """Slim 1U rack-mount network switch chassis + switching arrows above."""
    c1 = p["slate"] if disabled else p["blue"]
    c2 = p["slate"] if disabled else p["cyan"]
    rim = p["rim_off"] if disabled else p["rim"]
    l1 = p["led_off"] if disabled else p["led_on"]
    l2 = p["led_off"] if disabled else p["led_on"]
    l3 = p["led_off"] if disabled else p["led_act"]
    l4 = p["led_off"]
    op = ' opacity="0.72"' if disabled else ""
    body = (
        f"<g{op}>"
        # Bidirectional switching arrows above chassis
        f'<path d="M7 7.2h16.5m0 0-3-2.8m3 2.8-3 2.8" stroke="{c2}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
        f'<path d="M25 12.6H8.5m0 0 3-2.8m-3 2.8 3 2.8" stroke="{c1}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
        # Slim horizontal 1U switch faceplate
        f'<rect x="2" y="18.2" width="28" height="9.6" rx="3" fill="url(#g_sw)" stroke="{rim}" stroke-width="1.25"/>'
        f'<path d="M6 19.3h20" stroke="{p["hi"]}" stroke-opacity="{p["hi_op"]}" stroke-width="1" stroke-linecap="round"/>'
        f'<rect x="4.8" y="20.8" width="22.4" height="4.6" rx="1.6" fill="{p["cavity"]}"/>'
        f'<rect x="6.8" y="21.9" width="3.4" height="2.4" rx="0.8" fill="{l1}"/>'
        f'<rect x="11.7" y="21.9" width="3.4" height="2.4" rx="0.8" fill="{l2}"/>'
        f'<rect x="16.6" y="21.9" width="3.4" height="2.4" rx="0.8" fill="{l3}"/>'
        f'<rect x="21.5" y="21.9" width="3.4" height="2.4" rx="0.8" fill="{l4}"/>'
        "</g>"
    )
    return svg_wrap(body, defs=metal_grad("g_sw", p, 18, 28))


def make_tunnel(p: dict[str, str], disabled: bool = False) -> str:
    """3D perspective optical conduit / cylinder with golden packet vector."""
    c1 = p["slate"] if disabled else p["cyan"]
    c2 = p["slate"] if disabled else p["blue"]
    g = p["gold_off"] if disabled else p["gold"]
    op = ' opacity="0.68"' if disabled else ""
    body = (
        f"<g{op}>"
        # Metallic cylinder body
        f'<path d="M9.5 7.5h13.5c2.8 0 5 3.8 5 8.5s-2.2 8.5-5 8.5H9.5" fill="url(#g_tn)" stroke="{c2}" stroke-width="1.6" stroke-linecap="round"/>'
        # Front portal ellipse (dark recessed opening)
        f'<ellipse cx="9.5" cy="16" rx="4.8" ry="8.5" fill="{p["cavity"]}" stroke="{c1}" stroke-width="1.8"/>'
        # Luminous packet vector emerging through tunnel
        f'<path d="M9.5 16h12.5m0 0-3.2-3.2M22 16l-3.2 3.2" stroke="{g}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'
        "</g>"
    )
    return svg_wrap(body, defs=metal_grad("g_tn", p, 7.5, 24.5))


WG_DRAGON_PATH = (
    "M8.155 7.576c2.4-1.47 5.469-.571 6.618 1.638.218.419.246 1.063.108 1.503-.477 1.516-1.601 2.366-3.145 2.728"
    ".455-.39.817-.832.933-1.442a2.112 2.112 0 0 0-.364-1.677 2.14 2.14 0 0 0-2.465-.75c-.95.36-1.47 1.228-1.377 2.294"
    ".087.99.839 1.632 2.245 1.876-.21.111-.372.193-.53.281a5.113 5.113 0 0 0-1.644 1.43c-.143.192-.24.208-.458.075"
    "-2.827-1.729-3.009-6.067.078-7.956z"
    "M6.04 18.258c-.455.116-.895.286-1.359.438.227-1.532 2.021-2.943 3.539-2.782a3.91 3.91 0 0 0-.74 2.072"
    "c-.504.093-.98.155-1.44.272z"
    "M15.703 3.3c.448.017.898.01 1.347.02a2.324 2.324 0 0 1 .334.047 3.249 3.249 0 0 1-.34.434"
    "c-.16.15-.341.296-.573.069-.055-.055-.187-.042-.283-.044-.447-.005-.894-.02-1.34-.003a8.323 8.323 0 0 0-1.154.118"
    "c-.072.013-.178.25-.146.338.078.207.191.435.359.567.619.49 1.277.928 1.9 1.413.604.472 1.167.99 1.51 1.7"
    ".446.928.46 1.9.267 2.877-.322 1.63-1.147 2.98-2.483 3.962-.538.395-1.205.62-1.821.903-.543.25-1.1.465-1.644.712"
    "c-.98.446-1.53 1.51-1.369 2.615.149 1.015 1.04 1.862 2.059 2.037 1.223.21 2.486-.586 2.785-1.83"
    ".336-1.397-.423-2.646-1.845-3.024l-.256-.066c.38-.17.708-.291 1.012-.458q.793-.437 1.558-.925"
    "c.15-.096.231-.096.36.014.977.846 1.56 1.898 1.724 3.187.27 2.135-.74 4.096-2.646 5.101"
    "-2.948 1.555-6.557-.215-7.208-3.484-.558-2.8 1.418-5.34 3.797-5.83 1.023-.211 1.958-.637 2.685-1.425"
    ".47-.508.697-.944.775-1.141a3.165 3.165 0 0 0 .217-1.158 2.71 2.71 0 0 0-.237-.992"
    "c-.248-.566-1.2-1.466-1.435-1.656l-2.24-1.754c-.079-.065-.168-.06-.36-.047-.23.016-.815.048-1.067-.018"
    ".204-.155.76-.38 1-.56-.726-.49-1.554-.314-2.315-.46.176-.328 1.046-.831 1.541-.888a7.323 7.323 0 0 0-.135-.822"
    "c-.03-.111-.154-.22-.263-.283-.262-.154-.541-.281-.843-.434a1.755 1.755 0 0 1 .906-.28 3.385 3.385 0 0 1 .908.088"
    "c.54.123.97.042 1.399-.324-.338-.136-.676-.26-1.003-.407a9.843 9.843 0 0 1-.942-.493"
    "c.85.118 1.671.437 2.54.32l.022-.118-2.018-.47c1.203-.11 2.323-.128 3.384.388.299.146.61.266.897.432"
    ".14.08.233.24.348.365.09.098.164.23.276.29.424.225.89.234 1.366.223l.01-.16c.479.15 1.017.702 1.017 1.105"
    "-.776 0-1.55-.003-2.325.004-.083 0-.165.061-.247.094.078.046.155.128.235.131z"
)


def make_wireguard(p: dict[str, str], disabled: bool = False) -> str:
    """Authentic WireGuard coiled dragon emblem (free-standing silhouette, no box)."""
    c = p["slate"] if disabled else p["rose"]
    op = ' opacity="0.65"' if disabled else ""
    body = (
        f'<g transform="translate(3.4 2.8) scale(1.1)"{op}>'
        f'<path d="{WG_DRAGON_PATH}" fill="{c}"/>'
        "</g>"
    )
    return svg_wrap(body)


def make_alias(p: dict[str, str], disabled: bool = False) -> str:
    """Two offset overlapping virtual interface cards with link arrow."""
    c = p["slate"] if disabled else p["sky"]
    g = p["gold_off"] if disabled else p["gold"]
    op = ' opacity="0.68"' if disabled else ""
    body = (
        f"<g{op}>"
        # Back card
        f'<rect x="11.5" y="4.5" width="15.5" height="15.5" rx="4" fill="{p["cbi_fill"]}" stroke="{c}" stroke-width="1.5" stroke-opacity="0.72"/>'
        # Front metallic card
        f'<rect x="5" y="11.5" width="15.5" height="15.5" rx="4" fill="url(#g_al)" stroke="{c}" stroke-width="1.65"/>'
        f'<path d="M9.6 19.3h6.4m0 0-2.2-2.2m2.2 2.2-2.2 2.2" stroke="{g}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
        "</g>"
    )
    return svg_wrap(body, defs=metal_grad("g_al", p, 11.5, 27))


def make_pppoe(p: dict[str, str], disabled: bool = False) -> str:
    """Broadband dial-up globe with meridian curves, uplink arc, and live status LED."""
    c = p["slate"] if disabled else p["blue"]
    c2 = p["slate"] if disabled else p["cyan"]
    led = p["led_off"] if disabled else p["led_on"]
    op = ' opacity="0.62"' if disabled else ""
    body = (
        f"<g{op}>"
        f'<circle cx="15.5" cy="16.5" r="10.2" fill="url(#g_pppoe)" stroke="{c}" stroke-width="1.5"/>'
        f'<ellipse cx="15.5" cy="16.5" rx="4.8" ry="10.2" stroke="{c2}" stroke-width="1.3"/>'
        f'<path d="M5.6 16.5h19.8M7.4 11.4h16.2M7.4 21.6h16.2" stroke="{c2}" stroke-width="1.2" stroke-opacity="0.82"/>'
        f'<path d="M21.8 6.4a6.8 6.8 0 0 1 4.4 4.4" stroke="{c}" stroke-width="1.7" stroke-linecap="round"/>'
        f'<circle cx="24.5" cy="7.5" r="2.6" fill="{led}"/>'
        "</g>"
    )
    return svg_wrap(body, defs=metal_grad("g_pppoe", p, 6, 27))


def make_vrf(p: dict[str, str], disabled: bool = False) -> str:
    """Two isolated horizontal routing-table blades stacked with independent LEDs."""
    c = p["slate"] if disabled else p["amber"]
    g = p["gold_off"] if disabled else p["gold"]
    l1 = p["led_off"] if disabled else p["led_on"]
    l2 = p["led_off"] if disabled else p["amber"]
    op = ' opacity="0.7"' if disabled else ""
    body = (
        f"<g{op}>"
        # Upper routing blade
        f'<rect x="3" y="5.5" width="26" height="8.5" rx="2.8" fill="url(#g_vrf)" stroke="{c}" stroke-width="1.35"/>'
        f'<rect x="6" y="7.8" width="20" height="3.9" rx="1.4" fill="{p["cavity"]}"/>'
        f'<circle cx="8.8" cy="9.75" r="1.25" fill="{l1}"/>'
        f'<path d="M12.5 9.75h11" stroke="{g}" stroke-width="1.6" stroke-linecap="round"/>'
        # Lower isolated blade
        f'<rect x="3" y="18" width="26" height="8.5" rx="2.8" fill="url(#g_vrf)" stroke="{c}" stroke-width="1.35" stroke-opacity="0.82"/>'
        f'<rect x="6" y="20.3" width="20" height="3.9" rx="1.4" fill="{p["cavity"]}"/>'
        f'<circle cx="8.8" cy="22.25" r="1.25" fill="{l2}"/>'
        f'<path d="M12.5 22.25h8.5" stroke="{c}" stroke-width="1.6" stroke-linecap="round"/>'
        "</g>"
    )
    return svg_wrap(body, defs=metal_grad("g_vrf", p, 5.5, 26.5))


# ---------------------------------------------------------------------------
# 3. Signal Strength (4 sculpted vertical pillars — NO box!)
# ---------------------------------------------------------------------------


def make_signal(p: dict[str, str], level: int | None) -> str:
    bars = [
        (4.5, 20.5, 4.4, 7.0),
        (10.8, 16.0, 4.4, 11.5),
        (17.1, 11.2, 4.4, 16.3),
        (23.4, 5.8, 4.4, 21.7),
    ]
    palette = {4: p["teal"], 3: p["blue"], 2: p["amber"], 1: p["red"], 0: p["slate"], None: p["slate"]}
    active_c = palette[level]
    parts = []
    for idx, (x, y, w, h) in enumerate(bars, start=1):
        on = level is not None and idx <= level
        fill = active_c if on else p["slate_soft"]
        op = "1" if on else "0.55"
        parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="2.1" fill="{fill}" fill-opacity="{op}"/>')
    if level is None:
        parts.append(f'<line x1="5.5" y1="26.5" x2="26.5" y2="5.5" stroke="{p["red"]}" stroke-width="2.3" stroke-linecap="round"/>')
    return svg_wrap("".join(parts))


# ---------------------------------------------------------------------------
# 4. Loading Spinner (clean precision optical ring, no box)
# ---------------------------------------------------------------------------


def make_loading(p: dict[str, str]) -> str:
    body = (
        f'<circle cx="16" cy="16" r="11" stroke="{p["slate_soft"]}" stroke-width="2.8"/>'
        f'<path d="M16 5a11 11 0 0 1 11 11" stroke="{p["cyan"]}" stroke-width="2.8" stroke-linecap="round">'
        '<animateTransform attributeName="transform" type="rotate" from="0 16 16" to="360 16 16" dur="0.85s" repeatCount="indefinite"/>'
        "</path>"
    )
    return svg_wrap(body)


# ---------------------------------------------------------------------------
# 5. CBI Action & File Icons (19 true physical silhouettes — NO forced box!)
# ---------------------------------------------------------------------------


def make_cbi(p: dict[str, str]) -> dict[str, str]:
    s = lambda body, defs="": svg_wrap(body, size=18, vb=24, defs=defs)
    g = metal_grad("gc", p, 3, 21)
    return {
        "file": s(
            f'<path d="M6 3h7.8L19 8.2V20a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20V4.5A1.5 1.5 0 0 1 6 3Z" fill="url(#gc)" stroke="{p["blue"]}" stroke-width="1.6" stroke-linejoin="round"/>'
            f'<path d="M13.5 3.2v5.3h5.3" stroke="{p["blue"]}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<path d="M8.2 13.2h7.6M8.2 16.6h5" stroke="{p["cyan"]}" stroke-width="1.6" stroke-linecap="round"/>',
            g,
        ),
        "folder": s(
            f'<path d="M3 6.8A2 2 0 0 1 5 4.8h4.2l2 2.2H19a2 2 0 0 1 2 2v8.8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6.8Z" fill="{p["gold_fill"]}" fill-opacity="0.34" stroke="{p["gold"]}" stroke-width="1.75" stroke-linejoin="round"/>'
            f'<path d="M3.5 10.5h17" stroke="{p["gold"]}" stroke-opacity="0.45" stroke-width="1.3"/>',
        ),
        "link": s(
            f'<path d="M10.2 13.8a4.2 4.2 0 0 0 6 0l2.6-2.6a4.2 4.2 0 0 0-6-6l-1.4 1.4" stroke="{p["purple"]}" stroke-width="2" stroke-linecap="round"/>'
            f'<path d="M13.8 10.2a4.2 4.2 0 0 0-6 0l-2.6 2.6a4.2 4.2 0 0 0 6 6l1.4-1.4" stroke="{p["cyan"]}" stroke-width="2" stroke-linecap="round"/>',
        ),
        "add": s(
            f'<circle cx="12" cy="12" r="9.2" fill="{p["teal"]}" fill-opacity="0.16" stroke="{p["teal"]}" stroke-width="1.75"/>'
            f'<path d="M12 7.8v8.4M7.8 12h8.4" stroke="{p["teal"]}" stroke-width="2.1" stroke-linecap="round"/>',
        ),
        "fieldadd": s(
            f'<circle cx="12" cy="12" r="9.2" fill="{p["teal"]}" fill-opacity="0.16" stroke="{p["teal"]}" stroke-width="1.75"/>'
            f'<path d="M12 7.8v8.4M7.8 12h8.4" stroke="{p["teal"]}" stroke-width="2.1" stroke-linecap="round"/>',
        ),
        "edit": s(
            f'<path d="M15.8 4.6a2.2 2.2 0 0 1 3.1 3.1l-9.6 9.6-4.4 1.2 1.2-4.4 9.7-9.5Z" fill="{p["blue_soft"]}" stroke="{p["blue"]}" stroke-width="1.75" stroke-linejoin="round"/>'
            f'<path d="m13.8 6.6 3.1 3.1" stroke="{p["gold"]}" stroke-width="1.6" stroke-linecap="round"/>',
        ),
        "remove": s(
            f'<circle cx="12" cy="12" r="9.2" fill="{p["red"]}" fill-opacity="0.15" stroke="{p["red"]}" stroke-width="1.75"/>'
            f'<path d="M8.2 12h7.6" stroke="{p["red"]}" stroke-width="2.2" stroke-linecap="round"/>',
        ),
        "save": s(
            f'<path d="M5.2 3.8h10.5l3.5 3.5V19a1.5 1.5 0 0 1-1.5 1.5H5.2A1.5 1.5 0 0 1 3.7 19V5.3a1.5 1.5 0 0 1 1.5-1.5Z" fill="url(#gc)" stroke="{p["blue"]}" stroke-width="1.65" stroke-linejoin="round"/>'
            f'<rect x="7.8" y="3.8" width="7.2" height="5" rx="0.8" fill="{p["gold"]}" fill-opacity="0.82"/>'
            f'<rect x="7.5" y="13.2" width="9" height="7.2" rx="1" fill="{p["cavity"]}" stroke="{p["cyan"]}" stroke-width="1.3"/>',
            g,
        ),
        "apply": s(
            f'<circle cx="12" cy="12" r="9.2" fill="{p["teal"]}" fill-opacity="0.18" stroke="{p["teal"]}" stroke-width="1.75"/>'
            f'<path d="M8 12.2 10.8 15.2l5.4-6" stroke="{p["teal"]}" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"/>',
        ),
        "reset": s(
            f'<path d="M6.2 9.5a6.6 6.6 0 1 1 .7 6.5" stroke="{p["amber"]}" stroke-width="2" stroke-linecap="round"/>'
            f'<path d="M6 5v4.8h4.8" stroke="{p["amber"]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
        ),
        "reload": s(
            f'<path d="M18.6 9.8A6.8 6.8 0 0 0 6.8 7.4M5.4 14.2a6.8 6.8 0 0 0 11.8 2.4" stroke="{p["cyan"]}" stroke-width="1.95" stroke-linecap="round"/>'
            f'<path d="M19 5.5v4.5h-4.5M5 18.5V14h4.5" stroke="{p["cyan"]}" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"/>',
        ),
        "up": s(
            f'<path d="M6 14.8 12 8.8l6 6" stroke="{p["blue"]}" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>',
        ),
        "down": s(
            f'<path d="M6 9.2 12 15.2l6-6" stroke="{p["blue"]}" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>',
        ),
        "arrow": s(
            f'<path d="M4.8 12h13.6m0 0-4.6-4.6M18.4 12l-4.6 4.6" stroke="{p["blue"]}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
        ),
        "download": s(
            f'<path d="M12 4.2v10.8m0 0-4-4m4 4 4-4M4.8 18.8h14.4" stroke="{p["cyan"]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
        ),
        "find": s(
            f'<circle cx="10.6" cy="10.6" r="6.2" fill="{p["blue_soft"]}" fill-opacity="0.55" stroke="{p["blue"]}" stroke-width="1.9"/>'
            f'<path d="M15.4 15.4 20 20" stroke="{p["gold"]}" stroke-width="2.3" stroke-linecap="round"/>',
        ),
        "help": s(
            f'<circle cx="12" cy="12" r="9.2" fill="{p["blue_soft"]}" fill-opacity="0.55" stroke="{p["blue"]}" stroke-width="1.75"/>'
            f'<path d="M9.6 9.3a2.5 2.5 0 0 1 4.8 1.1c0 1.6-2.4 2-2.4 3.4" stroke="{p["blue"]}" stroke-width="1.9" stroke-linecap="round"/>'
            f'<circle cx="12" cy="16.9" r="1.2" fill="{p["gold"]}"/>',
        ),
        "key": s(
            f'<circle cx="8.2" cy="12" r="4" fill="{p["gold_fill"]}" fill-opacity="0.3" stroke="{p["gold"]}" stroke-width="1.9"/>'
            f'<path d="M12.2 12H20.2M17.2 12v3M19.8 12v2.2" stroke="{p["gold"]}" stroke-width="2" stroke-linecap="round"/>',
        ),
        "user": s(
            f'<circle cx="12" cy="8.2" r="3.7" fill="{p["blue_soft"]}" stroke="{p["blue"]}" stroke-width="1.8"/>'
            f'<path d="M5.2 19.6a6.8 6.8 0 0 1 13.6 0" fill="{p["blue_soft"]}" fill-opacity="0.55" stroke="{p["blue"]}" stroke-width="1.8" stroke-linecap="round"/>',
        ),
    }


def generate_set(mode: str, icons_dir: Path, cbi_dir: Path) -> tuple[int, int]:
    p = THEMES[mode]
    icons_dir.mkdir(parents=True, exist_ok=True)
    cbi_dir.mkdir(parents=True, exist_ok=True)

    icons: dict[str, str] = {
        "ethernet": make_rj45(p, "g_eth", up=True, pse=False),
        "ethernet_disabled": make_rj45(p, "g_ethd", up=False, pse=False),
        "bridge": make_bridge(p, False),
        "bridge_disabled": make_bridge(p, True),
        "wifi": make_wifi(p, False),
        "wifi_disabled": make_wifi(p, True),
        "vlan": make_vlan(p, False),
        "vlan_disabled": make_vlan(p, True),
        "switch": make_switch(p, False),
        "switch_disabled": make_switch(p, True),
        "tunnel": make_tunnel(p, False),
        "tunnel_disabled": make_tunnel(p, True),
        "pppoe": make_pppoe(p, False),
        "pppoe_disabled": make_pppoe(p, True),
        "wireguard": make_wireguard(p, False),
        "wireguard_disabled": make_wireguard(p, True),
        "alias": make_alias(p, False),
        "alias_disabled": make_alias(p, True),
        "vrf": make_vrf(p, False),
        "vrf_disabled": make_vrf(p, True),
        "port_up": make_rj45(p, "g_pu", up=True, pse=False),
        "port_down": make_rj45(p, "g_pd", up=False, pse=False),
        "port_pse_up": make_rj45(p, "g_ppu", up=True, pse=True),
        "port_pse_down": make_rj45(p, "g_ppd", up=False, pse=True),
        "signal-075-100": make_signal(p, 4),
        "signal-050-075": make_signal(p, 3),
        "signal-025-050": make_signal(p, 2),
        "signal-000-025": make_signal(p, 1),
        "signal-000-000": make_signal(p, 0),
        "signal-none": make_signal(p, None),
        "loading": make_loading(p),
    }
    cbis = make_cbi(p)

    for name, content in icons.items():
        (icons_dir / f"{name}.svg").write_text(content, encoding="utf-8")
    for name, content in cbis.items():
        (cbi_dir / f"{name}.svg").write_text(content, encoding="utf-8")

    total_bytes = sum(
        f.stat().st_size for f in list(icons_dir.glob("*.svg")) + list(cbi_dir.glob("*.svg"))
    )
    return len(icons) + len(cbis), total_bytes


def main() -> None:
    n_day, b_day = generate_set("day", SOL / "icons", SOL / "cbi")
    n_dark, b_dark = generate_set("dark", SOL / "icons-dark", SOL / "cbi-dark")
    print(
        f"Generated Day ({n_day} SVGs, {b_day:,}B) + Night ({n_dark} SVGs, {b_dark:,}B) "
        f"= {n_day + n_dark} SVGs ({b_day + b_dark:,}B total)"
    )


if __name__ == "__main__":
    main()
