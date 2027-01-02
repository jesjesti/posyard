import platform
import shutil
import subprocess
import unicodedata

SYSTEM = platform.system()

if SYSTEM == "Windows":
    try:
        import win32print
    except ImportError:
        win32print = None
else:
    win32print = None

ESC = b"\x1B"
GS = b"\x1D"

PAPER_CHARS = {
    "58mm": 32,
    "80mm": 48,
}


def get_line_width(paper_width="58mm"):
    return PAPER_CHARS.get(str(paper_width).lower().strip(), 32)


def get_printer_backend():
    if SYSTEM == "Windows":
        return "win32print" if win32print is not None else "win32print-missing"
    if shutil.which("lpstat") and shutil.which("lp"):
        return "cups"
    return "unsupported"


def reset_printer():
    return ESC + b"@"


def set_alignment(align="left"):
    codes = {
        "left": ESC + b"a\x00",
        "center": ESC + b"a\x01",
        "right": ESC + b"a\x02",
    }
    return codes.get(align, ESC + b"a\x00")


def set_text_size(width=1, height=1):
    w = max(1, min(8, int(width)))
    h = max(1, min(8, int(height)))
    size = (w - 1) + ((h - 1) << 4)
    return GS + b"!" + bytes([size])


def bold(on=True):
    return ESC + b"E" + (b"\x01" if on else b"\x00")


def underline(on=True):
    return ESC + b"-" + (b"\x01" if on else b"\x00")


def invert(on=True):
    return GS + b"B" + (b"\x01" if on else b"\x00")


def feed(lines=4):
    count = max(0, min(10, int(lines)))
    return b"\n" * count


def cut_paper(partial=True):
    # GS V 65 3 (partial cut with feed) or GS V 66 0 (full cut)
    return GS + b"V" + (b"\x41\x03" if partial else b"\x42\x00")


def safe_text(text):
    """Normalize text for safe thermal printing on standard ESC/POS printers."""
    if text is None:
        return ""
    s = str(text)
    s = s.replace("\u20b9", "Rs.").replace("\u2014", "-").replace("\u2013", "-")
    s = unicodedata.normalize("NFKD", s)
    return s


def safe_encode(text):
    return safe_text(text).encode("cp1252", errors="replace")


def wrap_text(text, width):
    """Word-wrap a string to fit within the given character width."""
    text = safe_text(text).strip()
    if not text:
        return []
    width = max(8, int(width))
    words = text.split()
    lines = []
    current = ""
    for word in words:
        while len(word) > width:
            if current:
                lines.append(current)
                current = ""
            lines.append(word[:width])
            word = word[width:]
        if not current:
            current = word
        elif len(current) + 1 + len(word) <= width:
            current += " " + word
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def format_row(cols, widths, aligns=None):
    if aligns is None:
        aligns = ["left"] * len(cols)
    formatted = []
    for val, width, align in zip(cols, widths, aligns):
        text = safe_text(val)[:width]
        if align == "right":
            formatted.append(text.rjust(width))
        elif align == "center":
            formatted.append(text.center(width))
        else:
            formatted.append(text.ljust(width))
    return "".join(formatted)


def format_key_value(label, value, total_width, label_width=9):
    """Format a key: value pair with wrapping for long values."""
    val_str = safe_text(value).strip()
    prefix = f"{label.ljust(label_width)}: "
    max_val_width = max(8, total_width - len(prefix))
    wrapped = wrap_text(val_str, max_val_width)
    if not wrapped:
        return [f"{prefix}-"]
    lines = [prefix + wrapped[0]]
    indent = " " * len(prefix)
    for extra in wrapped[1:]:
        lines.append(indent + extra)
    return lines


def list_printers():
    """Return list of installed printer names across Windows, macOS, and Linux."""
    if SYSTEM == "Windows":
        if win32print is None:
            raise RuntimeError(
                "pywin32 is not installed. Run: pip install -r requirements-windows.txt"
            )
        flags = win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS
        return [p[2] for p in win32print.EnumPrinters(flags)]

    if shutil.which("lpstat"):
        result = subprocess.run(
            ["lpstat", "-a"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        if result.returncode != 0:
            stderr = (result.stderr or "").strip()
            if "No destinations added" in stderr or not stderr:
                return []
            raise RuntimeError(stderr or "Failed to query CUPS printers via lpstat.")
        printers = []
        for line in result.stdout.splitlines():
            parts = line.split()
            if parts:
                printers.append(parts[0])
        return printers

    raise RuntimeError(f"Listing printers is not supported on this platform ({SYSTEM}).")


def send_raw_to_printer(printer_name, print_data):
    """Send raw ESC/POS bytes to the selected printer."""
    if not printer_name or not str(printer_name).strip():
        raise ValueError("Printer name is required.")

    if SYSTEM == "Windows":
        if win32print is None:
            raise RuntimeError(
                "pywin32 is not installed. Run: pip install -r requirements-windows.txt"
            )
        h_printer = win32print.OpenPrinter(printer_name)
        try:
            win32print.StartDocPrinter(h_printer, 1, ("PosYard Gate Pass", None, "RAW"))
            try:
                win32print.StartPagePrinter(h_printer)
                win32print.WritePrinter(h_printer, print_data)
                win32print.EndPagePrinter(h_printer)
            finally:
                win32print.EndDocPrinter(h_printer)
        finally:
            win32print.ClosePrinter(h_printer)
        return

    if shutil.which("lp"):
        result = subprocess.run(
            ["lp", "-d", printer_name, "-o", "raw"],
            input=print_data,
            capture_output=True,
            timeout=15,
            check=False,
        )
        if result.returncode != 0:
            err = result.stderr.decode("utf-8", errors="replace").strip()
            raise RuntimeError(err or f"Failed to send print job to '{printer_name}'.")
        return

    raise RuntimeError(f"Printing is not supported on this platform ({SYSTEM}).")
