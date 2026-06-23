from http.server import BaseHTTPRequestHandler
import json, os, sys, tempfile

# The website/ directory IS the working root on Vercel (rootDirectory = "website")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

try:
    from data_models import ProjectData
    from docx_generator import VVCEReportGenerator
    from pdf_generator import ReportLabPDFGenerator
    READY = True
except ImportError as e:
    READY = False
    IMPORT_ERR = str(e)



class handler(BaseHTTPRequestHandler):

    def do_POST(self):
        from urllib.parse import parse_qs, urlparse
        params = parse_qs(urlparse(self.path).query)
        fmt = params.get("format", ["pdf"])[0]

        if fmt not in ("pdf", "docx"):
            self._json(400, {"error": "Invalid format. Must be 'pdf' or 'docx'."})
            return

        if not READY:
            self._json(500, {"error": "Python modules not available.", "details": IMPORT_ERR})
            return

        try:
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length))
            project = ProjectData.from_dict(body)

            suffix = f".{fmt}"
            with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
                out = tmp.name

            try:
                if fmt == "docx":
                    ok = VVCEReportGenerator().generate_report(project, out)
                    ct = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    fname = "report.docx"
                else:
                    ok = ReportLabPDFGenerator.generate_pdf(project, out)
                    ct = "application/pdf"
                    fname = "report.pdf"

                if not ok or not os.path.exists(out):
                    raise RuntimeError("Generator returned failure — output file missing.")

                data = open(out, "rb").read()
                self.send_response(200)
                self.send_header("Content-Type", ct)
                self.send_header("Content-Disposition", f'attachment; filename="{fname}"')
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            finally:
                try:
                    os.unlink(out)
                except Exception:
                    pass

        except Exception as e:
            import traceback
            self._json(500, {"error": str(e), "trace": traceback.format_exc()})

    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
