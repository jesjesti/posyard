import win32print

printer_name = "Everycom-58-Series"

# ESC/POS command helpers
ESC = b"\x1B"
GS = b"\x1D"

# Set text formatting
def set_alignment(align="left"):
    codes = {
        "left": ESC + b"\x61\x00",
        "center": ESC + b"\x1B\x61\x01",
        "right": ESC + b"\x61\x02",
    }
    return codes.get(align, ESC + b"\x61\x00")

def set_text_size(width=1, height=1):
    size = (width - 1) + ((height - 1) << 4)
    return GS + b"\x21" + bytes([size])

def bold(on=True):
    return ESC + b"\x45" + (b"\x01" if on else b"\x00")

# Table formatter (simple fixed width)
def format_row(cols, widths):
    return "".join(word.ljust(w) for word, w in zip(cols, widths)) + "\n"

# Compose the print data
output = b""
output += set_alignment("center")
output += bold(True)
output += set_text_size(2, 2)
output += b"POS Yard\n"
output += set_text_size(1, 1)
output += bold(False)
output += b"Your Friendly Store\n"
output += b"\n"
output += set_alignment("left")

output += b"Date: 2025-04-29\n"
output += b"Invoice #: 001234\n"
output += b"------------------------------\n"

output += bold(True)
output += format_row(["Item", "Qty", "Price"], [12, 6, 8]).encode("ascii")
output += bold(False)

items = [
    ("Screws M6", "10", "₹50.00"),
    ("Cement Bag", "2", "₹720.00"),
    ("Paint (1L)", "1", "₹260.00"),
]

for item in items:
    output += format_row(item, [12, 6, 8]).encode("cp437", errors="replace")

output += b"------------------------------\n"
output += bold(True)
output += format_row(["Total", "", "₹1,030.00"], [12, 6, 8]).encode("windows-1252", errors="replace")
output += bold(False)

output += b"\nThank you for shopping!\n\n"

output += b"\n" * 3  # Adds 5 blank lines to push content down

# Cut
output += GS + b"V" + b"\x41" + b"\x03"  # Full cut

# Send to printer
hPrinter = win32print.OpenPrinter(printer_name)
try:
    hJob = win32print.StartDocPrinter(hPrinter, 1, ("POS Sample", None, "RAW"))
    win32print.StartPagePrinter(hPrinter)
    win32print.WritePrinter(hPrinter, output)
    win32print.EndPagePrinter(hPrinter)
    win32print.EndDocPrinter(hPrinter)
finally:
    win32print.ClosePrinter(hPrinter)
