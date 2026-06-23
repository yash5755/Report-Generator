"""Convert DOCX to PDF (optional enhancement)"""
from pathlib import Path
import subprocess
import platform


class PDFConverter:
    """Convert DOCX to PDF"""

    @staticmethod
    def convert_docx_to_pdf(docx_path: str, pdf_path: str) -> bool:
        """
        Convert DOCX to PDF using LibreOffice
        Requires LibreOffice to be installed on the system
        """
        try:
            docx_file = Path(docx_path)
            pdf_file = Path(pdf_path)
            
            if not docx_file.exists():
                print(f"DOCX file not found: {docx_path}")
                return False
            
            # Determine command based on OS
            if platform.system() == "Windows":
                cmd = [
                    "soffice",
                    "--headless",
                    "--convert-to", "pdf",
                    "--outdir", str(pdf_file.parent),
                    str(docx_file)
                ]
            else:  # Linux, macOS
                cmd = [
                    "libreoffice",
                    "--headless",
                    "--convert-to", "pdf",
                    "--outdir", str(pdf_file.parent),
                    str(docx_file)
                ]
            
            result = subprocess.run(cmd, capture_output=True, text=True)
            
            if result.returncode == 0:
                # Rename to expected filename
                generated_pdf = pdf_file.parent / f"{docx_file.stem}.pdf"
                if generated_pdf.exists() and generated_pdf != pdf_file:
                    generated_pdf.rename(pdf_file)
                return True
            else:
                print(f"PDF conversion error: {result.stderr}")
                return False
        
        except Exception as e:
            print(f"Error converting to PDF: {e}")
            return False


# ReportLab-based PDF generator matching VVCE OEE format
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    SimpleDocTemplate, BaseDocTemplate, Paragraph, Spacer, PageBreak,
    Table, TableStyle, Image, Frame, PageTemplate
)
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT, TA_JUSTIFY
from data_models import ProjectData
import os
import re


# Semester number to Roman numeral mapping
SEMESTER_ROMAN = {
    "1": "I", "2": "II", "3": "III", "4": "IV",
    "5": "V", "6": "VI", "7": "VII", "8": "VIII"
}

DEPT_ABBREVS = {
    "Computer Science & Engineering": "CSE",
    "Information Science & Engineering": "ISE",
    "Electronics & Communication Engineering": "ECE",
    "Mechanical Engineering": "ME",
    "Civil Engineering": "CE",
}

LOGO_PATH = os.path.join(os.path.dirname(__file__), 'reports', 'vvce_logo.jpeg')

# ── Colors matching reference PDF exactly ──
NAVY_BLUE  = colors.Color(0x00/255, 0x1f/255, 0x5e/255)   # #001f5e
LINK_BLUE  = colors.Color(0x00/255, 0x6d/255, 0xbf/255)   # #006dbf
DARK_RED   = colors.Color(0x99/255, 0x00/255, 0x00/255)    # #990000
RED        = colors.Color(0xbf/255, 0x00/255, 0x00/255)    # #bf0000
GREY       = colors.Color(0x7d/255, 0x7d/255, 0x7d/255)    # #7d7d7d

IMAGE_TAG_RE = re.compile(r'\[IMAGE:\s*([^|\]\s][^|\]]*?)(?:\s*\|\s*([^\]]*?))?\s*\]')


def clean_title(title_str):
    title_str = title_str.strip()
    if title_str.isupper():
        return title_str.title()
    return title_str


class VVCEDocTemplate(SimpleDocTemplate):
    """Custom SimpleDocTemplate to support Table of Contents and multiBuild"""

    def __init__(self, filename, project, **kw):
        super().__init__(filename, **kw)
        self.project = project
        self.toc = TableOfContents()

    def multiBuild(self, flowables, onFirstPage=None, onLaterPages=None, canvasmaker=canvas.Canvas):
        self._calc()
        frameT = Frame(self.leftMargin, self.bottomMargin, self.width, self.height, id='normal')
        self.addPageTemplates([
            PageTemplate(id='First', frames=frameT, onPage=onFirstPage, pagesize=self.pagesize),
            PageTemplate(id='Later', frames=frameT, onPage=onLaterPages, pagesize=self.pagesize)
        ])
        BaseDocTemplate.multiBuild(self, flowables, canvasmaker=canvasmaker)

    def afterFlowable(self, flowable):
        """Intercept headings and notify the TOC flowable dynamically"""
        if isinstance(flowable, Paragraph) and hasattr(flowable, 'toc_info'):
            level, title, offset = flowable.toc_info
            if offset == 0:
                self.notify('TOCEntry', (level, title, 0))
            else:
                self.notify('TOCEntry', (level, title, max(1, self.page - offset)))


def _draw_page_border(canvas, doc):
    """Draw double-line page border on every page and page numbers on content pages."""
    w, h = A4
    canvas.saveState()
    # Outer border
    canvas.setStrokeColor(colors.black)
    canvas.setLineWidth(1.5)
    canvas.rect(20, 20, w - 40, h - 40)
    # Inner border
    canvas.setLineWidth(0.5)
    canvas.rect(24, 24, w - 48, h - 48)

    # Page number footer: only on pages >= 4 (Introduction onwards)
    page_num_actual = canvas.getPageNumber()
    if page_num_actual >= 4:
        page_num = str(page_num_actual - 3)
        canvas.setFont("Times-Bold", 11)
        canvas.setFillColor(colors.black)
        text_x = w - 110
        canvas.drawString(text_x, 30, f"{page_num} | ")
        offset = canvas.stringWidth(f"{page_num} | ", "Times-Bold", 11)
        canvas.setFont("Times-Roman", 11)
        canvas.setFillColor(GREY)
        canvas.drawString(text_x + offset, 30, "P a g e")

    canvas.restoreState()


def _add_segmented_content(story, content_str, body_style, styles, fig_counter):
    """Parse text content for [IMAGE: path|caption] tags and add segments dynamically."""
    if not content_str.strip():
        return
        
    last_end = 0
    for match in IMAGE_TAG_RE.finditer(content_str):
        start, end = match.span()
        # Add text block before the tag
        if start > last_end:
            text_part = content_str[last_end:start].strip()
            if text_part:
                _add_text_paragraphs(story, text_part, body_style)
        
        # Add image tag content
        img_path = match.group(1).strip()
        caption = match.group(2).strip() if match.group(2) else ""
        _add_inline_image(story, img_path, caption, styles, fig_counter)
        last_end = end
        
    # Add remaining text
    if last_end < len(content_str):
        text_part = content_str[last_end:].strip()
        if text_part:
            _add_text_paragraphs(story, text_part, body_style)


def _add_text_paragraphs(story, text, body_style):
    """Add text as paragraphs, splitting on newlines and formatting runs."""
    paragraphs = [p.strip() for p in text.split('\n') if p.strip()]
    for text_para in paragraphs:
        story.append(Paragraph(text_para, body_style))
        story.append(Spacer(1, 4))


def _add_inline_image(story, img_path, caption, styles, fig_counter):
    """Centrally insert inline image and captioned figure number."""
    if not os.path.exists(img_path):
        print(f"Warning: inline image file not found at: {img_path}")
        return
        
    try:
        from reportlab.platypus import Image as RLImage
        # Centered image
        img = RLImage(img_path, width=4.5*inch, height=3.0*inch)
        img.hAlign = 'CENTER'
        story.append(img)
        story.append(Spacer(1, 4))
        
        # Caption
        caption_style = ParagraphStyle(
            'FigCaption',
            parent=styles['Normal'],
            fontName='Times-BoldItalic',
            fontSize=11,
            alignment=TA_CENTER,
            spaceAfter=12,
            textColor=colors.black
        )
        
        fig_text = f"Fig. {fig_counter[0]}"
        if caption:
            fig_text += f": {caption}"
            
        story.append(Paragraph(fig_text, caption_style))
        fig_counter[0] += 1
    except Exception as e:
        print(f"Error adding inline PDF image: {e}")


class ReportLabPDFGenerator:
    """Generate PDF using ReportLab matching VVCE OEE format with exact colors"""

    @staticmethod
    def _get_section_info(rc, section_id):
        is_custom = section_id.startswith("custom_")
        is_list = section_id in ("objectives", "technologies", "references")
        
        if is_custom:
            section_data = rc.custom_sections.get(section_id, {"title": "Custom Section", "content": ""})
            title = section_data.get("title", "Custom Section")
            content = section_data.get("content", "")
            has_content = bool(content.strip())
        else:
            title = getattr(rc, f"{section_id}_title", "")
            if not title:
                defaults = {
                    "abstract": "ABSTRACT", "introduction": "1. INTRODUCTION",
                    "objectives": "OBJECTIVES", "system_analysis": "2. SYSTEM ANALYSIS AND DESIGN",
                    "algorithm": "3. IMPLEMENTATION", "technologies": "TECHNOLOGIES USED",
                    "database_schema": "ER DIAGRAM AND DATABASE SCHEMA", "screenshots": "4. SCREENSHOTS AND DISCUSSION",
                    "conclusion": "5. CONCLUSION AND FUTURE SCOPE", "future_scope": "FUTURE SCOPE",
                    "references": "6. REFERENCES"
                }
                title = defaults.get(section_id, section_id.upper())
            
            content_val = getattr(rc, section_id, "")
            if is_list:
                content = content_val  # it's a list of strings
                has_content = any(item.strip() for item in content)
            else:
                content = str(content_val)
                has_content = bool(content.strip())
                
        level = 1 if section_id == "database_schema" else 0
        offset = 0 if section_id == "abstract" else 3
        return title, content, has_content, is_list, level, offset

    @staticmethod
    def generate_pdf(project: ProjectData, output_path: str) -> bool:
        """Generate PDF report using ReportLab in exact VVCE OEE format"""
        try:
            doc = VVCEDocTemplate(
                output_path,
                project,
                pagesize=A4,
                topMargin=0.6*inch,
                bottomMargin=0.6*inch,
                leftMargin=1*inch,
                rightMargin=1*inch
            )
            story = []
            fig_counter = [1]  # Mutable counter holder for sequential figure numbers

            # ── Styles with exact colors ──
            styles = getSampleStyleSheet()

            # College name - navy blue, 18pt bold
            college_name_style = ParagraphStyle(
                'CollegeName',
                parent=styles['Normal'],
                fontName='Times-Bold',
                fontSize=18,
                alignment=TA_CENTER,
                spaceAfter=6,
                textColor=NAVY_BLUE,
            )

            # Subtitle - lighter blue
            subtitle_style = ParagraphStyle(
                'Subtitle',
                parent=styles['Normal'],
                fontName='Times-Bold',
                fontSize=10,
                alignment=TA_CENTER,
                spaceAfter=10,
                textColor=LINK_BLUE,
            )

            # Department - dark red
            dept_style = ParagraphStyle(
                'Department',
                parent=styles['Normal'],
                fontName='Times-Bold',
                fontSize=13,
                alignment=TA_CENTER,
                spaceAfter=36,
                textColor=DARK_RED,
            )

            # Report type - navy blue
            report_type_style = ParagraphStyle(
                'ReportType',
                parent=styles['Normal'],
                fontName='Times-Bold',
                fontSize=16,
                alignment=TA_CENTER,
                spaceAfter=6,
                textColor=NAVY_BLUE,
            )

            # Project title - navy blue 18pt
            project_title_style = ParagraphStyle(
                'ProjectTitle',
                parent=styles['Normal'],
                fontName='Times-Bold',
                fontSize=18,
                alignment=TA_CENTER,
                spaceAfter=12,
                textColor=NAVY_BLUE,
            )

            # Normal center black
            normal_center = ParagraphStyle(
                'NormalCenter',
                parent=styles['Normal'],
                fontName='Times-Roman',
                fontSize=12,
                alignment=TA_CENTER,
                spaceAfter=8,
                textColor=colors.black,
            )

            # Bold center 14 - navy blue (for USN/Name header)
            bold_center_14_blue = ParagraphStyle(
                'BoldCenter14Blue',
                parent=styles['Normal'],
                fontName='Times-Bold',
                fontSize=14,
                alignment=TA_CENTER,
                spaceAfter=6,
                textColor=NAVY_BLUE,
            )

            # Bold center 14 - red (for Submitted by, Under guidance)
            bold_center_14_red = ParagraphStyle(
                'BoldCenter14Red',
                parent=styles['Normal'],
                fontName='Times-Bold',
                fontSize=14,
                alignment=TA_CENTER,
                spaceAfter=1,
                textColor=RED,
            )

            # Bold center 14 - black (for guide name etc.)
            bold_center_14 = ParagraphStyle(
                'BoldCenter14',
                parent=styles['Normal'],
                fontName='Times-Bold',
                fontSize=14,
                alignment=TA_CENTER,
                spaceAfter=6,
                textColor=colors.black,
            )

            # BACHELOR OF ENGINEERING - navy blue 15pt
            bachelor_style = ParagraphStyle(
                'Bachelor',
                parent=styles['Normal'],
                fontName='Times-Bold',
                fontSize=15,
                alignment=TA_CENTER,
                spaceAfter=18,
                textColor=NAVY_BLUE,
            )

            # Normal center 14 (guide designation)
            normal_center_14 = ParagraphStyle(
                'NormalCenter14',
                parent=styles['Normal'],
                fontName='Times-Roman',
                fontSize=14,
                alignment=TA_CENTER,
                spaceAfter=4,
                textColor=colors.black,
            )

            # Heading style for content sections
            heading_style = ParagraphStyle(
                'VVCEHeading',
                parent=styles['Normal'],
                fontName='Times-Bold',
                fontSize=14,
                spaceAfter=12,
                spaceBefore=12,
                textColor=colors.black,
            )

            # Body style (Justified text)
            body_style = ParagraphStyle(
                'VVCEBody',
                parent=styles['Normal'],
                fontName='Times-Roman',
                fontSize=12,
                spaceAfter=4,
                leading=14,
                alignment=TA_JUSTIFY,
                textColor=colors.black,
            )

            # ════════════════════════ TITLE PAGE ════════════════════════

            # College name (navy blue)
            story.append(Paragraph("VIDYAVARDHAKA COLLEGE OF ENGINEERING", college_name_style))

            # Subtitle (lighter blue)
            story.append(Paragraph("(Autonomous, affiliated to VTU)", subtitle_style))

            # College logo
            if os.path.exists(LOGO_PATH):
                try:
                    logo = Image(LOGO_PATH, width=0.8*inch, height=0.9*inch)
                    logo.hAlign = 'CENTER'
                    story.append(logo)
                    story.append(Spacer(1, 10))
                except Exception:
                    pass

            # Department (dark red)
            dept_upper = f"DEPARTMENT OF {project.department.upper()}"
            story.append(Paragraph(dept_upper, dept_style))

            # Report type (navy blue)
            story.append(Paragraph("Open Ended Experiment Report", report_type_style))
            story.append(Paragraph("On", report_type_style))

            # Project title in quotes (navy blue)
            title_text = f"\u201c{project.project_title.upper()}\u201d"
            story.append(Paragraph(title_text, project_title_style))

            # Submission line (black, normal)
            semester_roman = SEMESTER_ROMAN.get(project.semester, project.semester)
            story.append(Paragraph(
                f"Submitted in partial fulfillment of the requirement for the completion of {semester_roman} semester of",
                normal_center
            ))

            # BACHELOR OF ENGINEERING (navy blue)
            story.append(Paragraph("BACHELOR OF ENGINEERING", bachelor_style))

            # "Submitted by:" (red)
            story.append(Paragraph("Submitted by:", bold_center_14_red))

            # Red decorative line (solid vector line)
            red_line_table = Table([[""]], colWidths=[1.8*inch], rowHeights=[2])
            red_line_table.setStyle(TableStyle([
                ('LINEBELOW', (0, 0), (-1, -1), 1.5, RED),
                ('TOPPADDING', (0, 0), (-1, -1), 0),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 0),
            ]))
            red_line_table.hAlign = 'CENTER'
            story.append(red_line_table)

            story.append(Spacer(1, 4))

            # Student USN/Name header (navy blue)
            student_header = [
                [Paragraph('<b>USN</b>', bold_center_14_blue),
                 Paragraph('<b>Name</b>', bold_center_14_blue)]
            ]
            # Student data rows (black)
            student_style_black = ParagraphStyle(
                'StudentBlack', parent=styles['Normal'],
                fontName='Times-Bold', fontSize=14,
                alignment=TA_CENTER, textColor=colors.black,
            )
            student_data = [
                [Paragraph(s.usn, student_style_black),
                 Paragraph(s.name, student_style_black)]
                for s in project.students
            ]
            all_student_rows = student_header + student_data

            student_table = Table(all_student_rows, colWidths=[2.5*inch, 2.5*inch])
            student_table.setStyle(TableStyle([
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
                ('TOPPADDING', (0, 0), (-1, -1), 3),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
            ]))
            student_table.hAlign = 'CENTER'
            story.append(student_table)
            story.append(Spacer(1, 24))

            # Metadata table (black text, with grid borders)
            metadata_rows = [
                ["Academic Year", project.academic_year],
                ["Course Name", project.subject_name],
                ["Course Code", project.subject_code],
                ["CO", project.course_outcome],
                ["PO", ", ".join(project.program_outcomes) if project.program_outcomes else ""],
                ["PSO", project.pso],
                ["SDG", project.sdg],
            ]

            meta_table = Table(metadata_rows, colWidths=[2*inch, 4*inch])
            meta_table.setStyle(TableStyle([
                ('GRID', (0, 0), (-1, -1), 1, colors.black),
                ('FONTNAME', (0, 0), (-1, -1), 'Times-Bold'),
                ('FONTSIZE', (0, 0), (-1, -1), 14),
                ('TOPPADDING', (0, 0), (-1, -1), 3),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
                ('LEFTPADDING', (0, 0), (-1, -1), 6),
                ('TEXTCOLOR', (0, 0), (-1, -1), colors.black),
            ]))
            meta_table.hAlign = 'CENTER'
            story.append(meta_table)
            story.append(Spacer(1, 30))

            # "Under the guidance of:" (red)
            story.append(Paragraph("Under the guidance of:", bold_center_14_red))

            # Red line (solid vector line)
            red_line_table2 = Table([[""]], colWidths=[2.2*inch], rowHeights=[2])
            red_line_table2.setStyle(TableStyle([
                ('LINEBELOW', (0, 0), (-1, -1), 1.5, RED),
                ('TOPPADDING', (0, 0), (-1, -1), 0),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 0),
            ]))
            red_line_table2.hAlign = 'CENTER'
            story.append(red_line_table2)

            story.append(Spacer(1, 4))

            # Guide name (black, bold)
            guide_name = f"Prof. {project.guide.name}"
            story.append(Paragraph(guide_name, bold_center_14))

            # Guide designation (black, normal)
            story.append(Paragraph(project.guide.designation, normal_center_14))

            # Department abbreviation (black, normal)
            dept_abbr = DEPT_ABBREVS.get(project.guide.department, project.guide.department)
            story.append(Paragraph(f"Dept. of {dept_abbr}", normal_center_14))

            story.append(PageBreak())

            # ════════════════════════ INDEX Page ════════════════════════
            heading_center_navy = ParagraphStyle(
                'IndexHeading', parent=heading_style, alignment=TA_CENTER, textColor=NAVY_BLUE
            )
            story.append(Paragraph("INDEX", heading_center_navy))
            story.append(Spacer(1, 12))

            # Add dynamic TableOfContents flowable
            toc = doc.toc
            toc.dotsMinLevel = 0
            toc.formatter = lambda p: "iii" if p == 0 else str(p)
            toc_level_0_style = ParagraphStyle(
                'TOCLevel0',
                parent=styles['Normal'],
                fontName='Times-Bold',
                fontSize=13,
                leading=22,
                textColor=colors.black
            )
            toc_level_1_style = ParagraphStyle(
                'TOCLevel1',
                parent=styles['Normal'],
                fontName='Times-Roman',
                fontSize=12,
                leading=18,
                leftIndent=24,
                textColor=colors.black
            )
            toc.levelStyles = [toc_level_0_style, toc_level_1_style]

            story.append(toc)
            story.append(PageBreak())

            # ════════════════════════ ABSTRACT Page ════════════════════
            rc = project.report_content

            if "abstract" in rc.sections_order:
                title, content, has_content, is_list, level, offset = ReportLabPDFGenerator._get_section_info(rc, "abstract")
                
                heading_center = ParagraphStyle(
                    'HeadingCenter', parent=heading_style, alignment=TA_CENTER
                )
                p = Paragraph(title.upper(), heading_center)
                p.toc_info = (level, clean_title(title), offset)
                story.append(p)
                _add_segmented_content(story, content if has_content else "Project abstract description.", body_style, styles, fig_counter)
                story.append(Spacer(1, 12))
                story.append(PageBreak())

            # ════════════════════════ CONTENT SECTIONS ═════════════════

            for section_id in rc.sections_order:
                if section_id == "abstract":
                    continue
                
                title, content, has_content, is_list, level, offset = ReportLabPDFGenerator._get_section_info(rc, section_id)
                if not has_content:
                    continue
                
                # Render Section Header
                p = Paragraph(title.upper(), heading_style)
                p.toc_info = (level, clean_title(title), offset)
                story.append(p)
                
                # Render content
                if is_list:
                    # Content is a list of strings
                    for idx, item in enumerate(content, 1):
                        prefix = f"{idx}. " if section_id == "references" else "\u2022 "
                        _add_segmented_content(story, f"{prefix}{item}", body_style, styles, fig_counter)
                else:
                    # Content is a single string
                    _add_segmented_content(story, content, body_style, styles, fig_counter)
                    
                story.append(Spacer(1, 12))

            # Build PDF with page border callback and multiBuild to resolve TOC page numbers
            doc.multiBuild(story, onFirstPage=_draw_page_border, onLaterPages=_draw_page_border)
            return True

        except Exception as e:
            print(f"Error generating PDF: {e}")
            import traceback
            traceback.print_exc()
            return False
