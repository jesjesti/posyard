# Check agent health & info
curl --location 'http://localhost:8000/agent/health'

# List available printers
curl --location 'http://localhost:8000/agent/printers'

# Test print (with optional paper width config)
curl --location 'http://localhost:8000/agent/printer/test' \
--header 'Content-Type: application/json' \
--data '{
    "printer_name": "Everycom-58-Series",
    "config": {
        "business_name": "SB SANDS",
        "paper_width": "58mm",
        "cut_paper": true
    }
}'

# Print 2-copy gate pass (Operator Loading Copy + Customer Reference Copy)
curl --location 'http://localhost:8000/agent/print' \
--header 'Content-Type: application/json' \
--data '{
    "printer_name": "Everycom-58-Series",
    "date": "10-12-2025",
    "invoice": "INV-20251210-001",
    "vehicle_number": "KL-72-E-5885",
    "customer_name": "Walk-in Customer",
    "driver_name": "Rajan",
    "items": [
        { "name": "M-Sand", "quantity": "150", "unit": "Foot" },
        { "name": "P-Sand", "quantity": "150", "unit": "Foot" },
        { "name": "6MM Aggregate", "quantity": "100", "unit": "Foot" }
    ],
    "config": {
        "business_name": "SB SANDS",
        "subtitle": "Kaniyaram, Mananthavady",
        "pass_title": "GATE PASS [NOT INVOICE]",
        "paper_width": "58mm",
        "copies_count": 2,
        "copy_1_label": "OPERATOR COPY (LOADING)",
        "copy_2_label": "CUSTOMER COPY (REFERENCE)"
    }
}'

# Preview rendered lines without printing
curl --location 'http://localhost:8000/agent/print/preview' \
--header 'Content-Type: application/json' \
--data '{
    "printer_name": "Everycom-58-Series",
    "date": "10-12-2025",
    "invoice": "INV-20251210-001",
    "vehicle_number": "KL-72-E-5885",
    "items": [
        { "name": "M-Sand", "quantity": "150", "unit": "Foot" }
    ]
}'
