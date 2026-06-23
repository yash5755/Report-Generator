"""Generate DOCX reports in exact VVCE OEE format matching the reference PDF"""
from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.section import WD_SECTION_START
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from pathlib import Path
from data_models import ProjectData
import os
import re


# Semester number to Roman numeral mapping
SEMESTER_ROMAN = {
    "1": "I", "2": "II", "3": "III", "4": "IV",
    "5": "V", "6": "VI", "7": "VII", "8": "VIII"
}

STANDARD_BOOKMARKS = {
    "abstract": "Bookmark_Abstract",
    "introduction": "Bookmark_Introduction",
    "objectives": "Bookmark_Objectives",
    "system_analysis": "Bookmark_SystemAnalysis",
    "algorithm": "Bookmark_Implementation",
    "technologies": "Bookmark_Technologies",
    "database_schema": "Bookmark_ERDiagram",
    "screenshots": "Bookmark_Screenshots",
    "conclusion": "Bookmark_Conclusion",
    "future_scope": "Bookmark_FutureScope",
    "references": "Bookmark_References"
}

# ── Colors matching reference PDF exactly ──
NAVY_BLUE = (0x00, 0x1f, 0x5e)      # #001f5e - college name, titles, headings
LINK_BLUE = (0x00, 0x6d, 0xbf)      # #006dbf - subtitle "(Autonomous...)"
DARK_RED  = (0x99, 0x00, 0x00)      # #990000 - department name
RED       = (0xbf, 0x00, 0x00)      # #bf0000 - "Submitted by:", "Under the guidance of:"
GREY      = (0x7d, 0x7d, 0x7d)      # #7d7d7d - "P a g e" footer text

IMAGE_TAG_RE = re.compile(r'\[IMAGE:\s*([^|\]\s][^|\]]*?)(?:\s*\|\s*([^\]]*?))?\s*\]')


class VVCEReportGenerator:
    """Generate VVCE-formatted DOCX reports matching exact college OEE format"""

    FONT_NAME = 'Times New Roman'
    LOGO_PATH = os.path.join(os.path.dirname(__file__), 'reports', 'vvce_logo.jpeg')

    def __init__(self):
        self.doc = None
        self._bookmark_id = 1000
        self.fig_counter = 1
        self.project_data = None

    # ─── helpers ───────────────────────────────────────────────────────

    def _get_section_info(self, rc, section_id):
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
                
        bookmark_name = STANDARD_BOOKMARKS.get(section_id, f"Bookmark_{section_id}")
        return title, content, has_content, is_list, bookmark_name

    def _run(self, paragraph, text, size=14, bold=False, color=None, font=None):
        """Add a formatted run to a paragraph."""
        run = paragraph.add_run(text)
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.name = font or self.FONT_NAME
        run._element.rPr.rFonts.set(qn('w:eastAsia'), font or self.FONT_NAME)
        if color:
            run.font.color.rgb = RGBColor(*color)
        return run

    def _centered_para(self, text='', size=14, bold=False, color=None, space_after=0, space_before=0):
        """Add a centered paragraph."""
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        pf = p.paragraph_format
        pf.space_after = Pt(space_after)
        pf.space_before = Pt(space_before)
        if text:
            self._run(p, text, size=size, bold=bold, color=color)
        return p

    def _set_cell_text(self, cell, text, size=14, bold=True, alignment=None):
        """Set cell text with formatting."""
        cell.text = ''
        p = cell.paragraphs[0]
        if alignment is not None:
            p.alignment = alignment
        run = p.add_run(text)
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.name = self.FONT_NAME
        run._element.rPr.rFonts.set(qn('w:eastAsia'), self.FONT_NAME)
        # Reduce cell margins for compact table
        tc = cell._element
        tcPr = tc.get_or_add_tcPr()
        tcMar = OxmlElement('w:tcMar')
        for edge in ('top', 'bottom'):
            el = OxmlElement(f'w:{edge}')
            el.set(qn('w:w'), '20')
            el.set(qn('w:type'), 'dxa')
            tcMar.append(el)
        tcPr.append(tcMar)

    def _add_page_borders(self, section):
        """Add double black border around the page (matching reference)."""
        sectPr = section._sectPr
        pgBorders = OxmlElement('w:pgBorders')
        pgBorders.set(qn('w:offsetFrom'), 'page')

        for edge in ('top', 'bottom', 'left', 'right'):
            border = OxmlElement(f'w:{edge}')
            border.set(qn('w:val'), 'double')
            border.set(qn('w:sz'), '6')
            border.set(qn('w:space'), '24')
            border.set(qn('w:color'), '000000')
            pgBorders.append(border)

        sectPr.append(pgBorders)

    def _add_bottom_border(self, paragraph, color_hex="BF0000", sz="12", space="1"):
        """Add a bottom border to a paragraph (native OOXML)."""
        pPr = paragraph._element.get_or_add_pPr()
        pBdr = pPr.find(qn('w:pBdr'))
        if pBdr is None:
            pBdr = OxmlElement('w:pBdr')
            pPr.append(pBdr)
        bottom = OxmlElement('w:bottom')
        bottom.set(qn('w:val'), 'single')
        bottom.set(qn('w:sz'), sz)  # 12 means 1.5 pt
        bottom.set(qn('w:space'), space)
        bottom.set(qn('w:color'), color_hex)
        pBdr.append(bottom)

    def _add_bookmark(self, paragraph, name):
        """Add a bookmark at the start of a paragraph."""
        p = paragraph._element
        pPr = p.get_or_add_pPr()
        
        self._bookmark_id += 1
        bm_id = str(self._bookmark_id)
        
        bookmarkStart = OxmlElement('w:bookmarkStart')
        bookmarkStart.set(qn('w:id'), bm_id)
        bookmarkStart.set(qn('w:name'), name)
        
        bookmarkEnd = OxmlElement('w:bookmarkEnd')
        bookmarkEnd.set(qn('w:id'), bm_id)
        
        idx = 0
        if p.find(qn('w:pPr')) is not None:
            idx = 1
        p.insert(idx, bookmarkStart)
        p.append(bookmarkEnd)

    def _add_page_number_footer(self, section):
        """Add 'X | P a g e' style page numbering in the footer."""
        footer = section.footer
        footer.is_linked_to_previous = False
        footer_para = footer.paragraphs[0]
        footer_para.text = ""
        footer_para.alignment = WD_ALIGN_PARAGRAPH.RIGHT

        run = footer_para.add_run()
        run.font.size = Pt(11)
        run.font.name = self.FONT_NAME

        # PAGE field
        fldChar1 = OxmlElement('w:fldChar')
        fldChar1.set(qn('w:fldCharType'), 'begin')
        run._r.append(fldChar1)

        instrText = OxmlElement('w:instrText')
        instrText.set(qn('xml:space'), 'preserve')
        instrText.text = "PAGE"
        run._r.append(instrText)

        fldChar2 = OxmlElement('w:fldChar')
        fldChar2.set(qn('w:fldCharType'), 'end')
        run._r.append(fldChar2)

        # " | P a g e" text
        run2 = footer_para.add_run(' | ')
        run2.font.size = Pt(11)
        run2.font.bold = True
        run2.font.name = self.FONT_NAME

        run3 = footer_para.add_run('P a g e')
        run3.font.size = Pt(11)
        run3.font.name = self.FONT_NAME
        run3.font.color.rgb = RGBColor(*GREY)

    def _add_segmented_content(self, content_str, justify=True, style=None) -> None:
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
                    self._add_text_paragraphs(text_part, justify, style)
            
            # Add image tag content
            img_path = match.group(1).strip()
            caption = match.group(2).strip() if match.group(2) else ""
            self._add_inline_image(img_path, caption)
            last_end = end
            
        # Add remaining text
        if last_end < len(content_str):
            text_part = content_str[last_end:].strip()
            if text_part:
                self._add_text_paragraphs(text_part, justify, style)

    def _add_text_paragraphs(self, text, justify=True, style=None):
        """Add text as paragraphs, splitting on newlines and formatting runs."""
        paragraphs = [p.strip() for p in text.split('\n') if p.strip()]
        for text_para in paragraphs:
            if style:
                p = self.doc.add_paragraph(text_para, style=style)
            else:
                p = self.doc.add_paragraph()
                
            if justify:
                p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_after = Pt(4)
            
            if not p.runs:
                self._run(p, text_para)
            else:
                for run in p.runs:
                    run.font.name = self.FONT_NAME
                    run.font.size = Pt(12)
                    run._element.rPr.rFonts.set(qn('w:eastAsia'), self.FONT_NAME)

    def _add_inline_image(self, img_path, caption):
        """Centrally insert inline image and captioned figure number."""
        if not os.path.exists(img_path):
            print(f"Warning: inline image file not found at: {img_path}")
            return
            
        try:
            # Centered image paragraph
            p_img = self.doc.add_paragraph()
            p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p_img.paragraph_format.space_before = Pt(6)
            p_img.paragraph_format.space_after = Pt(4)
            
            run_img = p_img.add_run()
            # Set width to 4.5 inches to look neat
            run_img.add_picture(img_path, width=Inches(4.5))
            
            # Caption paragraph
            p_cap = self.doc.add_paragraph()
            p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p_cap.paragraph_format.space_before = Pt(4)
            p_cap.paragraph_format.space_after = Pt(12)
            
            fig_text = f"Fig. {self.fig_counter}"
            if caption:
                fig_text += f": {caption}"
            
            run_cap = p_cap.add_run(fig_text)
            run_cap.font.name = self.FONT_NAME
            run_cap.font.size = Pt(11)
            run_cap.font.italic = True
            run_cap.font.bold = True
            
            self.fig_counter += 1
        except Exception as e:
            print(f"Error adding inline image: {e}")

    # ─── title page ───────────────────────────────────────────────────

    def add_title_page(self, project: ProjectData) -> None:
        """Add VVCE OEE title page matching exact reference format with colors."""

        # ── College name (navy blue) ──
        self._centered_para(
            "VIDYAVARDHAKA COLLEGE OF ENGINEERING",
            size=18, bold=True, color=NAVY_BLUE, space_after=4
        )

        # Subtitle (lighter blue)
        p = self._centered_para(size=10, space_after=8)
        self._run(p, "(", size=11, bold=True, color=LINK_BLUE)
        self._run(p, "Autonomous, affiliated to VTU", size=10, bold=True, color=LINK_BLUE)
        self._run(p, ")", size=11, bold=True, color=LINK_BLUE)

        # ── College logo ──
        if os.path.exists(self.LOGO_PATH):
            logo_para = self._centered_para(space_after=8)
            logo_run = logo_para.add_run()
            logo_run.add_picture(self.LOGO_PATH, width=Inches(0.8))

        # ── Department (dark red) ──
        dept_upper = f"DEPARTMENT OF {project.department.upper()}"
        self._centered_para(dept_upper, size=13, bold=True, color=DARK_RED, space_after=36)

        # ── Report type (navy blue) ──
        self._centered_para(
            "Open Ended Experiment Report",
            size=16, bold=True, color=NAVY_BLUE, space_after=4
        )

        # "On" — offset right like reference (navy blue)
        on_para = self.doc.add_paragraph()
        on_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        on_para.paragraph_format.space_after = Pt(6)
        run_on = on_para.add_run("                                                       On")
        run_on.font.size = Pt(16)
        run_on.font.bold = True
        run_on.font.name = self.FONT_NAME
        run_on.font.color.rgb = RGBColor(*NAVY_BLUE)

        # ── Project title in quotes (navy blue) ──
        title_text = f"\u201c{project.project_title.upper()}\u201d"
        self._centered_para(title_text, size=18, bold=True, color=NAVY_BLUE, space_after=10)

        # ── Submission line (black, normal) ──
        semester_roman = SEMESTER_ROMAN.get(project.semester, project.semester)
        p = self._centered_para(size=12, space_after=6)
        self._run(
            p,
            f"Submitted in partial fulfillment of the requirement for the completion of {semester_roman} semester of",
            size=12, bold=False
        )

        # "BACHELOR OF ENGINEERING" (navy blue)
        self._centered_para(
            "BACHELOR OF ENGINEERING",
            size=15, bold=True, color=NAVY_BLUE, space_after=16
        )

        # ── Submitted by (red, with native red line) ──
        p_sub = self.doc.add_paragraph()
        p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_sub.paragraph_format.space_before = Pt(8)
        p_sub.paragraph_format.space_after = Pt(2)
        p_sub.paragraph_format.left_indent = Inches(2.25)
        p_sub.paragraph_format.right_indent = Inches(2.25)
        self._run(p_sub, "Submitted by:", size=14, bold=True, color=RED)
        self._add_bottom_border(p_sub, color_hex="BF0000", sz="12", space="1")

        # ── USN / Name header (navy blue) ──
        p_header = self.doc.add_paragraph()
        p_header.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_header.paragraph_format.space_after = Pt(4)
        p_header.paragraph_format.space_before = Pt(10)
        self._run(p_header, "USN", size=14, bold=True, color=NAVY_BLUE)
        self._run(p_header, "                                     ", size=14)
        self._run(p_header, "Name", size=14, bold=True, color=NAVY_BLUE)

        # ── Student rows (black) ──
        for student in project.students:
            p_stu = self.doc.add_paragraph()
            p_stu.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p_stu.paragraph_format.space_after = Pt(2)
            p_stu.paragraph_format.space_before = Pt(2)
            usn_padded = student.usn.ljust(40)
            self._run(p_stu, f"{usn_padded}{student.name}", size=14, bold=True)

        # ── Spacing before metadata table ──
        for _ in range(4):
            sp = self.doc.add_paragraph()
            sp.paragraph_format.space_after = Pt(2)
            sp.paragraph_format.space_before = Pt(2)

        # ── Metadata table (black text, bordered) ──
        metadata_rows = [
            ("Academic Year", project.academic_year),
            ("Course Name", project.subject_name),
            ("Course Code", project.subject_code),
            ("CO", project.course_outcome),
            ("PO", ", ".join(project.program_outcomes) if project.program_outcomes else ""),
            ("PSO", project.pso),
            ("SDG", project.sdg),
        ]

        table = self.doc.add_table(rows=len(metadata_rows), cols=2)
        table.style = 'Table Grid'
        table.alignment = WD_TABLE_ALIGNMENT.CENTER

        for row_idx, (label, value) in enumerate(metadata_rows):
            row = table.rows[row_idx]
            self._set_cell_text(row.cells[0], label, size=14, bold=True)
            self._set_cell_text(row.cells[1], value, size=14, bold=True)
            row.cells[0].width = Inches(2.0)
            row.cells[1].width = Inches(4.0)

        # ── Spacing before guide ──
        for _ in range(3):
            sp = self.doc.add_paragraph()
            sp.paragraph_format.space_after = Pt(2)
            sp.paragraph_format.space_before = Pt(2)

        # ── Guide section (red label, black content, native red line) ──
        p_guide = self.doc.add_paragraph()
        p_guide.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_guide.paragraph_format.space_before = Pt(8)
        p_guide.paragraph_format.space_after = Pt(2)
        p_guide.paragraph_format.left_indent = Inches(2.1)
        p_guide.paragraph_format.right_indent = Inches(2.1)
        self._run(p_guide, "Under the guidance of:", size=14, bold=True, color=RED)
        self._add_bottom_border(p_guide, color_hex="BF0000", sz="12", space="1")

        self._centered_para(f"Prof. {project.guide.name}", size=14, bold=True, space_after=4, space_before=10)
        self._centered_para(project.guide.designation, size=14, bold=False, space_after=4)
        self._centered_para(f"Dept. of {self._dept_abbreviation(project.department)}", size=14, bold=False, space_after=8)

        # Page break
        self.doc.add_page_break()

    def _dept_abbreviation(self, department: str) -> str:
        """Convert full department name to abbreviation."""
        abbrevs = {
            "Computer Science & Engineering": "CSE",
            "Information Science & Engineering": "ISE",
            "Electronics & Communication Engineering": "ECE",
            "Mechanical Engineering": "ME",
            "Civil Engineering": "CE",
        }
        return abbrevs.get(department, department)

    # ─── INDEX (Table of Contents) ────────────────────────────────────

    def add_toc_section(self) -> None:
        """Add dynamic Table of Contents (INDEX) using bookmarks and PAGEREF fields."""
        self._centered_para("INDEX", size=14, bold=True, color=NAVY_BLUE, space_after=12)

        rc = self.project_data.report_content
        toc_items = []

        def clean_title(title_str):
            title_str = title_str.strip()
            # If all uppercase (default), convert to Title Case for TOC. Otherwise keep exactly as entered.
            if title_str.isupper():
                return title_str.title()
            return title_str

        # Build TOC entries dynamically based on sections_order
        for section_id in rc.sections_order:
            title, content, has_content, is_list, bookmark_name = self._get_section_info(rc, section_id)
            if not has_content:
                continue
            
            indent_prefix = "    " if section_id == "database_schema" else ""
            toc_title = indent_prefix + clean_title(title)
            toc_items.append((toc_title, bookmark_name))

        for title, bookmark_name in toc_items:
            p = self.doc.add_paragraph()
            p.paragraph_format.space_after = Pt(4)
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.line_spacing = 1.15

            # Set tab stop at the right margin (6.5 inches) for dot leader
            tab_stops = p.paragraph_format.tab_stops
            tab_stops.add_tab_stop(Inches(6.5), alignment=WD_TAB_ALIGNMENT.RIGHT, leader=WD_TAB_LEADER.DOTS)

            # Level-based formatting and indentation
            if title.startswith("    "):
                p.paragraph_format.left_indent = Inches(0.4)
                run = p.add_run(title.strip())
                run.font.size = Pt(12)
                run.font.name = self.FONT_NAME
            else:
                run = p.add_run(title)
                run.font.size = Pt(13)
                run.font.bold = True
                run.font.name = self.FONT_NAME

            # Add tab for dot leader
            p.add_run("\t")

            # Insert PAGEREF field code
            run_field = p.add_run()
            run_field.font.name = self.FONT_NAME
            if not title.startswith("    "):
                run_field.font.bold = True

            fldChar1 = OxmlElement('w:fldChar')
            fldChar1.set(qn('w:fldCharType'), 'begin')
            instrText = OxmlElement('w:instrText')
            instrText.set(qn('xml:space'), 'preserve')
            instrText.text = f'PAGEREF {bookmark_name} \\h'
            fldChar2 = OxmlElement('w:fldChar')
            fldChar2.set(qn('w:fldCharType'), 'separate')

            # Placeholder number "1"
            t = OxmlElement('w:t')
            t.text = '1'

            fldChar3 = OxmlElement('w:fldChar')
            fldChar3.set(qn('w:fldCharType'), 'end')

            run_field._r.append(fldChar1)
            run_field._r.append(instrText)
            run_field._r.append(fldChar2)
            run_field._r.append(t)
            run_field._r.append(fldChar3)

        self.doc.add_page_break()

    # ─── content sections ─────────────────────────────────────────────

    def add_section(self, heading: str, content: str, bookmark_name: str = None) -> None:
        """Add a report section with dynamic bookmarking and justified text."""
        h = self.doc.add_heading(heading, level=1)
        h.alignment = WD_ALIGN_PARAGRAPH.LEFT
        for run in h.runs:
            run.font.size = Pt(14)
            run.font.bold = True
            run.font.name = self.FONT_NAME
            run._element.rPr.rFonts.set(qn('w:eastAsia'), self.FONT_NAME)

        if bookmark_name:
            self._add_bookmark(h, bookmark_name)

        self._add_segmented_content(content, justify=True)
        self.doc.add_paragraph()

    def add_list_section(self, heading: str, items: list, bookmark_name: str = None, style: str = "List Bullet") -> None:
        """Add section with bulleted/numbered list segments and dynamic bookmarks."""
        h = self.doc.add_heading(heading, level=1)
        h.alignment = WD_ALIGN_PARAGRAPH.LEFT
        for run in h.runs:
            run.font.size = Pt(14)
            run.font.bold = True
            run.font.name = self.FONT_NAME
            run._element.rPr.rFonts.set(qn('w:eastAsia'), self.FONT_NAME)

        if bookmark_name:
            self._add_bookmark(h, bookmark_name)

        for item in items:
            if item.strip():
                self._add_segmented_content(item, justify=True, style=style)

        self.doc.add_paragraph()

    def add_abstract(self, content: str, title: str = None) -> None:
        """Add abstract section on page 3."""
        rc = self.project_data.report_content
        heading_title = title if title else rc.abstract_title
        h = self.doc.add_heading(heading_title.upper(), level=1)
        h.alignment = WD_ALIGN_PARAGRAPH.CENTER
        self._add_bookmark(h, "Bookmark_Abstract")
        for run in h.runs:
            run.font.size = Pt(14)
            run.font.bold = True
            run.font.name = self.FONT_NAME
            run._element.rPr.rFonts.set(qn('w:eastAsia'), self.FONT_NAME)

        self._add_segmented_content(content, justify=True)
        self.doc.add_paragraph()
        self.doc.add_page_break()

    # ─── main generator ──────────────────────────────────────────────

    def generate_report(self, project: ProjectData, output_path: str) -> bool:
        """Generate complete VVCE OEE report in exact format."""
        try:
            self.doc = Document()
            self._bookmark_id = 1000
            self.fig_counter = 1
            self.project_data = project

            # Set default font to Times New Roman
            style = self.doc.styles['Normal']
            style.font.name = self.FONT_NAME
            style.font.size = Pt(12)
            style_element = style.element
            rPr = style_element.get_or_add_rPr()
            rFonts = OxmlElement('w:rFonts')
            rFonts.set(qn('w:ascii'), self.FONT_NAME)
            rFonts.set(qn('w:hAnsi'), self.FONT_NAME)
            rFonts.set(qn('w:eastAsia'), self.FONT_NAME)
            rFonts.set(qn('w:cs'), self.FONT_NAME)
            rPr.append(rFonts)

            # Set margins and page formatting for Section 1 (first 3 pages)
            # Section 1 contains Title, INDEX, and ABSTRACT (which has no page numbers)
            first_section = self.doc.sections[0]
            first_section.top_margin = Inches(0.5)
            first_section.bottom_margin = Inches(0.5)
            first_section.left_margin = Inches(1)
            first_section.right_margin = Inches(1)
            self._add_page_borders(first_section)

            # ── Build Section 1 ──
            self.add_title_page(project)
            self.add_toc_section()

            rc = project.report_content
            if "abstract" in rc.sections_order:
                title, content, has_content, is_list, bookmark_name = self._get_section_info(rc, "abstract")
                self.add_abstract(content if has_content else "Project abstract description.", title)

            # ── Section break for Section 2 (Introduction onwards) ──
            content_section = self.doc.add_section(WD_SECTION_START.NEW_PAGE)
            content_section.top_margin = Inches(0.5)
            content_section.bottom_margin = Inches(0.5)
            content_section.left_margin = Inches(1)
            content_section.right_margin = Inches(1)

            # Add borders and active page number footer
            self._add_page_borders(content_section)
            content_section.footer.is_linked_to_previous = False
            self._add_page_number_footer(content_section)

            # Configure page numbering to start at 1
            sectPr = content_section._sectPr
            pgNumType = OxmlElement('w:pgNumType')
            pgNumType.set(qn('w:start'), '1')
            sectPr.append(pgNumType)

            # ── Build Section 2 Content dynamically using dynamic titles ──
            for section_id in rc.sections_order:
                if section_id == "abstract":
                    continue
                
                title, content, has_content, is_list, bookmark_name = self._get_section_info(rc, section_id)
                if not has_content:
                    continue
                
                if is_list:
                    list_style = "List Number" if section_id == "references" else "List Bullet"
                    self.add_list_section(title.upper(), content, bookmark_name, list_style)
                else:
                    self.add_section(title.upper(), content, bookmark_name)

            # Save document
            self.doc.save(output_path)
            return True

        except Exception as e:
            print(f"Error generating report: {e}")
            import traceback
            traceback.print_exc()
            return False
