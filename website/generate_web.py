import sys
import json
from pathlib import Path
from data_models import ProjectData
from docx_generator import VVCEReportGenerator
from pdf_generator import ReportLabPDFGenerator

def main():
    if len(sys.argv) < 4:
        print("Usage: python generate_web.py <json_path> <format> <output_path>")
        sys.exit(1)
        
    json_path = sys.argv[1]
    format_type = sys.argv[2]  # "docx" or "pdf"
    output_path = sys.argv[3]
    
    try:
        # Load json data
        with open(json_path, "r", encoding="utf-8") as f:
            data = json.load(f)
            
        project = ProjectData.from_dict(data)
        
        if format_type == "docx":
            generator = VVCEReportGenerator()
            success = generator.generate_report(project, output_path)
        elif format_type == "pdf":
            success = ReportLabPDFGenerator.generate_pdf(project, output_path)
        else:
            success = False
            print(f"Unknown format: {format_type}")
            
        if success:
            print("SUCCESS")
            sys.exit(0)
        else:
            print("FAILED")
            sys.exit(1)
            
    except Exception as e:
        print(f"ERROR: {str(e)}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    main()
