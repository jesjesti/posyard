from datetime import datetime
from printer_utils import (
    bold,
    cut_paper,
    feed,
    format_key_value,
    format_row,
    get_line_width,
    reset_printer,
    safe_encode,
    safe_text,
    send_raw_to_printer,
    set_alignment,
    set_text_size,
    underline,
    wrap_text,
)

DEFAULT_CONFIG = {
    "business_name": "PosYard",
    "subtitle": "",
    "phone": "",
    "pass_title": "GATE PASS [NOT INVOICE]",
    "paper_width": "58mm",
    "show_date": True,
    "show_time": False,
    "show_invoice": True,
    "show_vehicle": True,
    "show_customer": True,
    "show_driver": True,
    "show_unit": True,
    "show_notes": True,
    "copies_count": 2,
    "copy_1_label": "OPERATOR COPY (LOADING)",
    "copy_2_label": "CUSTOMER COPY (REFERENCE)",
    "footer_line_1": "Kindly present this pass at the delivery point",
    "footer_line_2": "Thank you for your business!",
    "feed_lines": 4,
    "cut_paper": True,
}


def merge_config(raw_config=None):
    cfg = dict(DEFAULT_CONFIG)
    if isinstance(raw_config, dict):
        for key, value in raw_config.items():
            if key in cfg and value is not None:
                cfg[key] = value
    return cfg


def normalize_items(raw_items, show_unit=True):
    """Accept either [{name, quantity, unit}] dicts or legacy [name, qty] tuples."""
    normalized = []
    for item in raw_items or []:
        if isinstance(item, dict):
            name = safe_text(item.get("name") or item.get("product_name") or "").strip()
            qty = safe_text(item.get("quantity") if item.get("quantity") is not None else item.get("qty", "")).strip()
            unit = safe_text(item.get("unit") or "").strip()
            qty_str = f"{qty} {unit}".strip() if (show_unit and unit) else qty
            normalized.append((name or "Item", qty_str))
        elif isinstance(item, (list, tuple)) and len(item) >= 2:
            name = safe_text(item[0]).strip()
            qty = safe_text(item[1]).strip()
            unit = safe_text(item[2]).strip() if len(item) >= 3 else ""
            qty_str = f"{qty} {unit}".strip() if (show_unit and unit) else qty
            normalized.append((name or "Item", qty_str))
    return normalized


def resolve_copy_labels(payload, cfg):
    explicit = payload.get("copy_labels")
    if isinstance(explicit, list) and len(explicit) > 0:
        return [safe_text(label).strip() for label in explicit]

    single_label = payload.get("copy_label")
    if single_label:
        return [safe_text(single_label).strip()]

    copies_count = int(cfg.get("copies_count") or 1)
    if copies_count >= 2:
        return [
            safe_text(cfg.get("copy_1_label") or "OPERATOR COPY (LOADING)").strip(),
            safe_text(cfg.get("copy_2_label") or "CUSTOMER COPY (REFERENCE)").strip(),
        ]
    label = safe_text(cfg.get("copy_1_label") or "").strip()
    return [label] if label else [""]


def is_customer_copy(copy_label, cfg):
    label = safe_text(copy_label).strip().lower()
    if not label:
        return False
    copy_2 = safe_text(cfg.get("copy_2_label") or "").strip().lower()
    return (copy_2 and label == copy_2) or "customer" in label


def build_gate_pass_lines(payload, cfg, copy_label=""):
    """Build structured preview lines (usable for both text preview and diagnostics)."""
    width = get_line_width(cfg.get("paper_width", "58mm"))
    sep = "-" * width
    lines = []

    def add_center(text):
        for ln in wrap_text(text, width):
            lines.append(("center", ln, False))

    if cfg.get("business_name"):
        lines.append(("center", safe_text(cfg["business_name"]).strip()[:width], True))
    if cfg.get("subtitle"):
        add_center(cfg["subtitle"])
    if cfg.get("phone"):
        add_center(f"Ph: {cfg['phone']}")
    if cfg.get("pass_title"):
        lines.append(("center", safe_text(cfg["pass_title"]).strip()[:width], True))
    if copy_label:
        lines.append(("center", f"[ {copy_label} ]", True))

    lines.append(("left", sep, False))

    vehicle = payload.get("vehicle_number") or payload.get("vehicleNumber") or ""
    if cfg.get("show_date", True) and payload.get("date"):
        for ln in format_key_value("Date", payload["date"], width):
            lines.append(("left", ln, False))
    if cfg.get("show_time", False):
        time_val = payload.get("time") or datetime.now().strftime("%I:%M %p")
        for ln in format_key_value("Time", time_val, width):
            lines.append(("left", ln, False))
    if cfg.get("show_invoice", True) and payload.get("invoice"):
        for ln in format_key_value("Invoice", payload["invoice"], width):
            lines.append(("left", ln, False))
    if cfg.get("show_vehicle", True) and vehicle:
        for ln in format_key_value("Vehicle", vehicle, width):
            lines.append(("left", ln, False))
    if cfg.get("show_driver", True) and payload.get("driver_name"):
        for ln in format_key_value("Driver", payload["driver_name"], width):
            lines.append(("left", ln, False))
    if cfg.get("show_customer", True) and payload.get("customer_name"):
        for ln in format_key_value("Customer", payload["customer_name"], width):
            lines.append(("left", ln, False))

    lines.append(("left", sep, False))

    qty_col = 12 if width <= 32 else 16
    name_col = width - qty_col
    lines.append(("left", format_row(["Item", "Qty"], [name_col, qty_col], ["left", "right"]), True))
    lines.append(("left", sep, False))

    items = normalize_items(payload.get("items"), show_unit=cfg.get("show_unit", True))
    for name, qty_str in items:
        qty_display = qty_str[:qty_col]
        wrapped_names = wrap_text(name, max(8, name_col - 1)) or ["Item"]
        first_row = format_row([wrapped_names[0], qty_display], [name_col, qty_col], ["left", "right"])
        lines.append(("left", first_row, False))
        for cont in wrapped_names[1:]:
            lines.append(("left", cont, False))

    lines.append(("left", sep, False))

    if cfg.get("show_notes", True) and payload.get("notes"):
        for ln in format_key_value("Notes", payload["notes"], width, label_width=6):
            lines.append(("left", ln, False))
        lines.append(("left", sep, False))

    if cfg.get("footer_line_1") and not is_customer_copy(copy_label, cfg):
        add_center(cfg["footer_line_1"])
    if cfg.get("footer_line_2"):
        add_center(cfg["footer_line_2"])
    lines.append(("center", "************", False))

    return lines


def build_gate_pass_bytes(payload, cfg, copy_label=""):
    """Compose raw ESC/POS bytes for a single gate pass copy."""
    width = get_line_width(cfg.get("paper_width", "58mm"))
    sep = "-" * width
    qty_col = 12 if width <= 32 else 16
    name_col = width - qty_col

    output = b""
    output += reset_printer()

    # Header
    output += set_alignment("center")
    if cfg.get("business_name"):
        output += bold(True)
        # Double size fits nicely up to half line width
        biz = safe_text(cfg["business_name"]).strip()
        if len(biz) <= width // 2:
            output += set_text_size(2, 2)
        else:
            output += set_text_size(1, 2)
        output += safe_encode(biz) + b"\n"
        output += set_text_size(1, 1)
        output += bold(False)

    if cfg.get("subtitle"):
        for ln in wrap_text(cfg["subtitle"], width):
            output += safe_encode(ln) + b"\n"

    if cfg.get("phone"):
        for ln in wrap_text(f"Ph: {cfg['phone']}", width):
            output += safe_encode(ln) + b"\n"

    if cfg.get("pass_title"):
        output += b"\n"
        output += bold(True)
        output += safe_encode(safe_text(cfg["pass_title"]).strip()) + b"\n"
        output += bold(False)

    # Copy label (plain bold with brackets for crisp readability on thermal paper)
    if copy_label:
        output += b"\n"
        output += bold(True)
        for ln in wrap_text(f"[ {copy_label} ]", width):
            output += safe_encode(ln + "\n")
        output += bold(False)

    # Metadata block
    output += set_alignment("left")
    output += safe_encode(sep + "\n")

    vehicle = payload.get("vehicle_number") or payload.get("vehicleNumber") or ""
    meta_rows = []
    if cfg.get("show_date", True) and payload.get("date"):
        meta_rows.append(("Date", payload["date"]))
    if cfg.get("show_time", False):
        time_val = payload.get("time") or datetime.now().strftime("%I:%M %p")
        meta_rows.append(("Time", time_val))
    if cfg.get("show_invoice", True) and payload.get("invoice"):
        meta_rows.append(("Invoice", payload["invoice"]))
    if cfg.get("show_vehicle", True) and vehicle:
        meta_rows.append(("Vehicle", vehicle))
    if cfg.get("show_driver", True) and payload.get("driver_name"):
        meta_rows.append(("Driver", payload["driver_name"]))
    if cfg.get("show_customer", True) and payload.get("customer_name"):
        meta_rows.append(("Customer", payload["customer_name"]))

    for label, val in meta_rows:
        for ln in format_key_value(label, val, width):
            if label in ("Vehicle", "Invoice"):
                output += bold(True)
                output += safe_encode(ln + "\n")
                output += bold(False)
            else:
                output += safe_encode(ln + "\n")

    # Items table
    output += safe_encode(sep + "\n")
    output += bold(True)
    output += safe_encode(format_row(["Item", "Qty"], [name_col, qty_col], ["left", "right"]) + "\n")
    output += bold(False)
    output += safe_encode(sep + "\n")

    items = normalize_items(payload.get("items"), show_unit=cfg.get("show_unit", True))
    for name, qty_str in items:
        qty_display = qty_str[:qty_col]
        wrapped_names = wrap_text(name, max(8, name_col - 1)) or ["Item"]
        output += safe_encode(
            format_row([wrapped_names[0], qty_display], [name_col, qty_col], ["left", "right"]) + "\n"
        )
        for cont in wrapped_names[1:]:
            output += safe_encode(cont + "\n")

    output += safe_encode(sep + "\n")

    if cfg.get("show_notes", True) and payload.get("notes"):
        for ln in format_key_value("Notes", payload["notes"], width, label_width=6):
            output += safe_encode(ln + "\n")
        output += safe_encode(sep + "\n")

    # Footer
    output += set_alignment("center")
    if cfg.get("footer_line_1") and not is_customer_copy(copy_label, cfg):
        for ln in wrap_text(cfg["footer_line_1"], width):
            output += safe_encode(ln + "\n")
    if cfg.get("footer_line_2"):
        for ln in wrap_text(cfg["footer_line_2"], width):
            output += safe_encode(ln + "\n")
    output += b"************\n"

    output += feed(cfg.get("feed_lines", 4))
    if cfg.get("cut_paper", True):
        output += cut_paper(partial=True)

    return output


def print_sale(printer_name, payload):
    cfg = merge_config(payload.get("config"))
    copy_labels = resolve_copy_labels(payload, cfg)

    printed_copies = []
    for label in copy_labels:
        raw_bytes = build_gate_pass_bytes(payload, cfg, copy_label=label)
        send_raw_to_printer(printer_name, raw_bytes)
        printed_copies.append(label or "DEFAULT")

    return {
        "copies_printed": len(printed_copies),
        "copy_labels": printed_copies,
        "paper_width": cfg.get("paper_width", "58mm"),
    }


def printer_test(printer_name, raw_config=None):
    cfg = merge_config(raw_config)
    width = get_line_width(cfg.get("paper_width", "58mm"))
    sep_eq = "=" * width
    sep_dash = "-" * width
    now_str = datetime.now().strftime("%d-%m-%Y %I:%M %p")

    output = b""
    output += reset_printer()

    output += set_alignment("center")
    output += bold(True)
    output += set_text_size(2, 2) if width >= 32 else set_text_size(1, 2)
    output += b"PRINTER TEST\n"
    output += set_text_size(1, 1)
    output += bold(False)
    output += safe_encode(sep_eq + "\n")

    output += set_alignment("left")
    output += bold(True)
    for ln in format_key_value("Status", "OK (PosYard Agent v2.0)", width, label_width=8):
        output += safe_encode(ln + "\n")
    for ln in format_key_value("Time", now_str, width, label_width=8):
        output += safe_encode(ln + "\n")
    for ln in format_key_value("Paper", f"{cfg.get('paper_width', '58mm')} ({width} chars)", width, label_width=8):
        output += safe_encode(ln + "\n")
    for ln in format_key_value("Printer", printer_name, width, label_width=8):
        output += safe_encode(ln + "\n")
    output += bold(False)

    output += safe_encode(sep_dash + "\n")
    output += set_alignment("center")
    output += safe_encode("This is a sample test print.\n")
    output += safe_encode("All printer functions normal.\n\n")

    output += set_alignment("left")
    output += underline(True)
    output += safe_encode("Checkpoints:\n")
    output += underline(False)
    output += safe_encode("- Text Size & Bold\n")
    output += safe_encode("- Column Alignment\n")
    output += safe_encode("- Line Wrapping\n")
    output += safe_encode("- Copy Label Clarity\n")
    output += safe_encode("- Feed & Paper Cut\n\n")

    output += set_alignment("center")
    output += bold(True)
    output += safe_encode("[ OPERATOR COPY (SAMPLE) ]\n")
    output += bold(False)

    output += safe_encode("\n" + sep_dash + "\n")
    if cfg.get("business_name"):
        output += bold(True)
        output += safe_encode(safe_text(cfg["business_name"]) + "\n")
        output += bold(False)
    output += safe_encode("Thank you for using PosYard!\n")
    output += safe_encode(sep_eq + "\n")

    output += feed(cfg.get("feed_lines", 4))
    if cfg.get("cut_paper", True):
        output += cut_paper(partial=True)

    send_raw_to_printer(printer_name, output)
    return {"paper_width": cfg.get("paper_width", "58mm"), "line_width": width}
