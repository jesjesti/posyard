# PosYard Local Print Agent (v2.0)

This lightweight Python service runs on the yard PC connected to your thermal receipt printer (USB or network) so the PosYard web app can print **Gate Passes** directly from the browser.

## What It Supports
- **Windows** (`win32print` raw ESC/POS printing)
- **macOS & Linux** (CUPS `lpstat` / `lp -o raw`)
- **58mm (32 chars)** and **80mm (48 chars)** thermal printers
- **2-Copy Gate Passes** (`OPERATOR COPY (LOADING)` + `CUSTOMER COPY (REFERENCE)`)
- **Customizable receipt content** controlled directly from PosYard **Settings → Thermal Printer**
- **LAN access** (another PC or tablet on the same Wi-Fi can print through the host PC's IP)
- **Chrome Private Network Access** header support

---

## Quick Setup (Recommended)

### Windows
1. Install **Python 3** from https://www.python.org/downloads/ (check **"Add Python to PATH"**).
2. Extract this ZIP folder to a permanent location (e.g., `C:\PosYardAgent`).
3. Double-click **`setup_and_run.bat`**.
   - On future days, just double-click **`run.bat`** (or create a shortcut on the Desktop / Startup folder).
4. Note the **Network IP** shown in the black console window (for example `192.168.1.25`).
5. Keep that window open while printing from PosYard.

### macOS / Linux
1. Make sure Python 3 is installed (`python3 --version`).
2. Extract this ZIP folder.
3. Open Terminal inside the folder and run:
   ```bash
   bash setup_and_run.sh
   ```
   - On future days, run `bash run.sh`.
4. Note the **Network IP** shown in the terminal.

---

## Connecting PosYard to the Agent
1. Open PosYard in your browser.
2. Go to **User Menu (top right) → Settings → Thermal Printer**.
3. Enter the **Agent IP / Hostname**:
   - Use `localhost` if PosYard runs on the **same PC** as the printer.
   - Use the LAN IP (e.g., `192.168.1.25`) if using PosYard from **another PC/tablet** on the same Wi-Fi.
4. Keep **Port** as `8000` (unless you changed `POSYARD_AGENT_PORT`).
5. Click **Check Connection**, select your printer from the dropdown, and click **Test Print**.
6. Customize the Gate Pass header, fields, copy labels, and footer, then click **Save Settings**.

---

## Manual Setup (Advanced)

```bash
python -m venv app_env

# Windows:
app_env\Scripts\activate
pip install -r requirements-common.txt -r requirements-windows.txt

# macOS / Linux:
source app_env/bin/activate
pip install -r requirements-common.txt

# Start the agent:
python main.py
```

To run on a different port:
```bash
# Windows (cmd)
set POSYARD_AGENT_PORT=8085 && python main.py

# macOS / Linux
POSYARD_AGENT_PORT=8085 python main.py
```

---

## Troubleshooting
- **Browser shows "Agent Offline" from another PC**: Allow port `8000` (TCP) in Windows Defender Firewall on the printer PC and confirm both devices are on the same Wi-Fi/LAN.
- **No printers listed on Windows**: Make sure the thermal printer driver is installed and visible in *Settings → Bluetooth & devices → Printers & scanners*.
- **No printers listed on macOS/Linux**: Add your printer via System Settings / CUPS (`http://localhost:631`).
- **Garbled characters**: Standard ESC/POS printers handle ASCII/Windows-1252. Non-English scripts require printer-specific font packs or bitmap printing.
