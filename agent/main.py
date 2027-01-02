import os
import platform
import socket
from typing import Any, Dict, List, Optional, Tuple, Union

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from print_jobs import build_gate_pass_lines, merge_config, print_sale, printer_test, resolve_copy_labels
from printer_utils import get_printer_backend, list_printers

AGENT_VERSION = "2.0.0"
AGENT_PORT = int(os.environ.get("POSYARD_AGENT_PORT", "8000"))

app = FastAPI(title="PosYard Local Print Agent", version=AGENT_VERSION)

# Allow browser requests from local dev and cloud-hosted PosYard origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_private_network_header(request: Request, call_next):
    """Support Chrome Private Network Access (HTTPS cloud app -> local HTTP LAN agent)."""
    response = await call_next(request)
    if request.headers.get("access-control-request-private-network"):
        response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response


def get_local_ip():
    """Return the primary LAN IP address excluding 127.0.0.1."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
    except Exception:
        ip = "127.0.0.1"
    finally:
        s.close()
    return ip


def model_to_dict(model):
    if hasattr(model, "model_dump"):
        return model.model_dump()
    return model.dict()


class PrintItem(BaseModel):
    name: str
    quantity: Union[str, int, float]
    unit: Optional[str] = ""


class PrintConfig(BaseModel):
    business_name: Optional[str] = None
    subtitle: Optional[str] = None
    phone: Optional[str] = None
    pass_title: Optional[str] = None
    paper_width: Optional[str] = "58mm"
    show_date: Optional[bool] = True
    show_time: Optional[bool] = False
    show_invoice: Optional[bool] = True
    show_vehicle: Optional[bool] = True
    show_customer: Optional[bool] = True
    show_driver: Optional[bool] = True
    show_unit: Optional[bool] = True
    show_notes: Optional[bool] = True
    copies_count: Optional[int] = 2
    copy_1_label: Optional[str] = None
    copy_2_label: Optional[str] = None
    footer_line_1: Optional[str] = None
    footer_line_2: Optional[str] = None
    feed_lines: Optional[int] = 4
    cut_paper: Optional[bool] = True


class PrintRequest(BaseModel):
    printer_name: str
    date: str
    time: Optional[str] = None
    invoice: str
    vehicleNumber: Optional[str] = None
    vehicle_number: Optional[str] = None
    customer_name: Optional[str] = None
    driver_name: Optional[str] = None
    notes: Optional[str] = None
    items: List[Union[PrintItem, Tuple[str, str], Tuple[str, str, str]]] = Field(default_factory=list)
    copy_label: Optional[str] = None
    copy_labels: Optional[List[str]] = None
    config: Optional[PrintConfig] = None


class PrintTestRequest(BaseModel):
    printer_name: str
    config: Optional[PrintConfig] = None


@app.get("/agent/health")
def health():
    printers_count = 0
    printers_error = None
    try:
        printers_count = len(list_printers())
    except Exception as exc:
        printers_error = str(exc)

    return {
        "status": "ok",
        "service": "posyard-print-agent",
        "version": AGENT_VERSION,
        "platform": platform.system(),
        "hostname": socket.gethostname(),
        "local_ip": get_local_ip(),
        "port": AGENT_PORT,
        "printer_backend": get_printer_backend(),
        "printers_count": printers_count,
        "printers_error": printers_error,
    }


@app.get("/agent/printers")
def printers():
    backend = get_printer_backend()
    try:
        items = list_printers()
        return {"printers": items, "count": len(items), "backend": backend}
    except Exception as exc:
        return {"printers": [], "count": 0, "backend": backend, "error": str(exc)}


@app.post("/agent/print")
def print_api(req: PrintRequest):
    try:
        payload = model_to_dict(req)
        result = print_sale(req.printer_name, payload)
        return {"status": "printed", **result}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/agent/print/preview")
def preview_api(req: PrintRequest):
    """Render plain-text preview lines without sending anything to a physical printer."""
    payload = model_to_dict(req)
    cfg = merge_config(payload.get("config"))
    copy_labels = resolve_copy_labels(payload, cfg)
    previews: List[Dict[str, Any]] = []
    for label in copy_labels:
        lines = build_gate_pass_lines(payload, cfg, copy_label=label)
        previews.append(
            {
                "copy_label": label,
                "lines": [{"align": a, "text": t, "bold": b} for a, t, b in lines],
            }
        )
    return {"status": "ok", "paper_width": cfg.get("paper_width"), "copies": previews}


@app.post("/agent/printer/test")
def printer_test_api(req: PrintTestRequest):
    try:
        cfg_dict = model_to_dict(req.config) if req.config is not None else None
        result = printer_test(req.printer_name, cfg_dict)
        return {"status": "printed", **result}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


if __name__ == "__main__":
    import uvicorn

    ip = get_local_ip()
    print("=" * 56)
    print(f"  PosYard Local Print Agent v{AGENT_VERSION}")
    print("=" * 56)
    print(f"  OS / Backend : {platform.system()} ({get_printer_backend()})")
    print(f"  This PC URL  : http://localhost:{AGENT_PORT}")
    print(f"  Network IP   : http://{ip}:{AGENT_PORT}")
    print(f"  Health Check : http://{ip}:{AGENT_PORT}/agent/health")
    try:
        found = list_printers()
        print(f"  Printers ({len(found)}) : {', '.join(found) if found else 'None found'}")
    except Exception as err:
        print(f"  Printers     : Error - {err}")
    print("=" * 56)
    print("  Keep this window open while using PosYard billing.")
    print("=" * 56)

    uvicorn.run("main:app", host="0.0.0.0", port=AGENT_PORT)
