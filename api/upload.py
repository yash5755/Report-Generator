import json
import os
import sys
import tempfile
import base64
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def parse_multipart(body: bytes, boundary: str):
    """Simple multipart parser to extract first file."""
    boundary_bytes = f"--{boundary}".encode()
    parts = body.split(boundary_bytes)
    for part in parts[1:]:
        if b"filename=" not in part:
            continue
        # Split headers from body
        header_end = part.find(b"\r\n\r\n")
        if header_end == -1:
            continue
        headers_raw = part[:header_end].decode(errors="replace")
        file_data = part[header_end + 4:]
        # Strip trailing boundary markers
        if file_data.endswith(b"\r\n"):
            file_data = file_data[:-2]
        # Extract filename
        filename = "upload"
        for segment in headers_raw.split(";"):
            segment = segment.strip()
            if segment.startswith("filename="):
                filename = segment.split("=", 1)[1].strip().strip('"')
        return filename, file_data
    return None, None


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        content_type = self.headers.get("Content-Type", "")
        content_length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(content_length)

        try:
            if "multipart/form-data" in content_type:
                boundary = content_type.split("boundary=")[-1].strip()
                filename, file_data = parse_multipart(body, boundary)

                if not file_data:
                    self.send_response(400)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(json.dumps({"error": "No file found in upload"}).encode())
                    return

                # Save to /tmp (writable on Vercel)
                ext = os.path.splitext(filename or "file")[1] or ".png"
                tmp_name = f"upload_{abs(hash(file_data[:32]))}{ext}"
                tmp_path = os.path.join("/tmp", tmp_name)

                with open(tmp_path, "wb") as f:
                    f.write(file_data)

                # Return a data URL since we can't serve static files from /tmp
                mime = "image/png"
                if ext.lower() in (".jpg", ".jpeg"):
                    mime = "image/jpeg"
                elif ext.lower() == ".gif":
                    mime = "image/gif"
                elif ext.lower() == ".webp":
                    mime = "image/webp"

                b64 = base64.b64encode(file_data).decode()
                data_url = f"data:{mime};base64,{b64}"

                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({
                    "filePath": data_url,
                    "fileName": filename
                }).encode())
            else:
                self.send_response(400)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"error": "Expected multipart/form-data"}).encode())

        except Exception as e:
            import traceback
            self.send_response(500)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({
                "error": "Upload failed",
                "details": str(e),
                "trace": traceback.format_exc()
            }).encode())

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
