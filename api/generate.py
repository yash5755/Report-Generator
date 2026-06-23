import json
import sys
import os
import tempfile
import base64
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

# Add parent directory to path for Python modules
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

try:
    from data_models import ProjectData
    from docx_generator import VVCEReportGenerator
    from pdf_generator import ReportLabPDFGenerator
    MODULES_AVAILABLE = True
except ImportError as e:
    MODULES_AVAILABLE = False
    IMPORT_ERROR = str(e)


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)
        fmt = params.get("format", ["pdf"])[0]

        if fmt not in ("pdf", "docx"):
            self.send_response(400)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Invalid format"}).encode())
            return

        if not MODULES_AVAILABLE:
            self.send_response(500)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Python modules unavailable", "details": IMPORT_ERROR}).encode())
            return

        try:
            content_length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(content_length)
            data = json.loads(body)

            project = ProjectData.from_dict(data)

            with tempfile.NamedTemporaryFile(suffix=f".{fmt}", delete=False) as tmp:
                output_path = tmp.name

            try:
                if fmt == "docx":
                    generator = VVCEReportGenerator()
                    success = generator.generate_report(project, output_path)
                    content_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    filename = "report.docx"
                else:
                    success = ReportLabPDFGenerator.generate_pdf(project, output_path)
                    content_type = "application/pdf"
                    filename = "report.pdf"

                if not success or not os.path.exists(output_path):
                    raise Exception("Generation failed — output file not produced")

                with open(output_path, "rb") as f:
                    file_bytes = f.read()

                self.send_response(200)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
                self.send_header("Content-Length", str(len(file_bytes)))
                self.end_headers()
                self.wfile.write(file_bytes)

            finally:
                if os.path.exists(output_path):
                    os.unlink(output_path)

        except Exception as e:
            import traceback
            self.send_response(500)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({
                "error": "Generation failed",
                "details": str(e),
                "trace": traceback.format_exc()
            }).encode())

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
