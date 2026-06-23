"""Data models for VVCE Report Generator"""
from dataclasses import dataclass, field, asdict
from typing import List, Optional
from datetime import datetime


@dataclass
class Student:
    """Student information"""
    name: str = ""
    usn: str = ""
    section: str = ""

    def to_dict(self):
        return asdict(self)

    @staticmethod
    def from_dict(data):
        return Student(**data)


@dataclass
class Guide:
    """Guide/Teacher information"""
    name: str = ""
    designation: str = "Assistant Professor"
    department: str = "Computer Science & Engineering"

    def to_dict(self):
        return asdict(self)

    @staticmethod
    def from_dict(data):
        return Guide(**data)


@dataclass
class ReportContent:
    """Report content sections with customizable titles"""
    abstract: str = ""
    abstract_title: str = "ABSTRACT"
    
    introduction: str = ""
    introduction_title: str = "1. INTRODUCTION"
    
    objectives: List[str] = field(default_factory=list)
    objectives_title: str = "OBJECTIVES"
    
    system_analysis: str = ""
    system_analysis_title: str = "2. SYSTEM ANALYSIS AND DESIGN"
    
    algorithm: str = ""
    algorithm_title: str = "3. IMPLEMENTATION"
    
    technologies: List[str] = field(default_factory=list)
    technologies_title: str = "TECHNOLOGIES USED"
    
    database_schema: str = ""
    database_schema_title: str = "ER DIAGRAM AND DATABASE SCHEMA"
    
    screenshots: str = ""
    screenshots_title: str = "4. SCREENSHOTS AND DISCUSSION"
    
    conclusion: str = ""
    conclusion_title: str = "5. CONCLUSION AND FUTURE SCOPE"
    
    future_scope: str = ""
    future_scope_title: str = "FUTURE SCOPE"
    
    references: List[str] = field(default_factory=list)
    references_title: str = "6. REFERENCES"

    # Dynamic sections reordering & addition
    sections_order: List[str] = field(default_factory=lambda: [
        "abstract", "introduction", "objectives", "system_analysis", "algorithm",
        "technologies", "database_schema", "screenshots", "conclusion", "future_scope", "references"
    ])
    custom_sections: dict = field(default_factory=dict) # {custom_id: {title: "...", content: "..."}}

    def to_dict(self):
        return asdict(self)

    @staticmethod
    def from_dict(data):
        return ReportContent(
            abstract=data.get("abstract", ""),
            abstract_title=data.get("abstract_title", "ABSTRACT"),
            introduction=data.get("introduction", ""),
            introduction_title=data.get("introduction_title", "1. INTRODUCTION"),
            objectives=data.get("objectives", []),
            objectives_title=data.get("objectives_title", "OBJECTIVES"),
            system_analysis=data.get("system_analysis", ""),
            system_analysis_title=data.get("system_analysis_title", "2. SYSTEM ANALYSIS AND DESIGN"),
            algorithm=data.get("algorithm", ""),
            algorithm_title=data.get("algorithm_title", "3. IMPLEMENTATION"),
            technologies=data.get("technologies", []),
            technologies_title=data.get("technologies_title", "TECHNOLOGIES USED"),
            database_schema=data.get("database_schema", ""),
            database_schema_title=data.get("database_schema_title", "ER DIAGRAM AND DATABASE SCHEMA"),
            screenshots=data.get("screenshots", ""),
            screenshots_title=data.get("screenshots_title", "4. SCREENSHOTS AND DISCUSSION"),
            conclusion=data.get("conclusion", ""),
            conclusion_title=data.get("conclusion_title", "5. CONCLUSION AND FUTURE SCOPE"),
            future_scope=data.get("future_scope", ""),
            future_scope_title=data.get("future_scope_title", "FUTURE SCOPE"),
            references=data.get("references", []),
            references_title=data.get("references_title", "6. REFERENCES"),
            sections_order=data.get("sections_order", [
                "abstract", "introduction", "objectives", "system_analysis", "algorithm",
                "technologies", "database_schema", "screenshots", "conclusion", "future_scope", "references"
            ]),
            custom_sections=data.get("custom_sections", {})
        )


@dataclass
class ProjectData:
    """Complete project information"""
    # Project Info
    project_title: str = ""
    subject_name: str = ""
    subject_code: str = ""
    department: str = "Computer Science & Engineering"
    semester: str = "6"
    academic_year: str = ""
    course_outcome: str = ""
    program_outcomes: List[str] = field(default_factory=list)
    pso: str = ""
    sdg: str = ""

    # Guide Info
    guide: Guide = field(default_factory=Guide)

    # Students (2-4)
    students: List[Student] = field(default_factory=list)

    # Report Content
    report_content: ReportContent = field(default_factory=ReportContent)

    # Media paths
    images: dict = field(default_factory=dict)  # {section_name: file_path}

    # Metadata
    created_date: str = ""
    last_modified: str = ""

    def __post_init__(self):
        if not self.created_date:
            self.created_date = datetime.now().isoformat()
        if not self.last_modified:
            self.last_modified = datetime.now().isoformat()
        if not self.academic_year:
            self.academic_year = f"{datetime.now().year}-{datetime.now().year + 1}"

    def to_dict(self):
        return {
            "project_title": self.project_title,
            "subject_name": self.subject_name,
            "subject_code": self.subject_code,
            "department": self.department,
            "semester": self.semester,
            "academic_year": self.academic_year,
            "course_outcome": self.course_outcome,
            "program_outcomes": self.program_outcomes,
            "pso": self.pso,
            "sdg": self.sdg,
            "guide": self.guide.to_dict(),
            "students": [s.to_dict() for s in self.students],
            "report_content": self.report_content.to_dict(),
            "images": self.images,
            "created_date": self.created_date,
            "last_modified": datetime.now().isoformat(),
        }

    @staticmethod
    def from_dict(data):
        guide_data = data.get("guide", {})
        students_data = data.get("students", [])
        content_data = data.get("report_content", {})

        return ProjectData(
            project_title=data.get("project_title", ""),
            subject_name=data.get("subject_name", ""),
            subject_code=data.get("subject_code", ""),
            department=data.get("department", "Computer Science & Engineering"),
            semester=data.get("semester", "6"),
            academic_year=data.get("academic_year", ""),
            course_outcome=data.get("course_outcome", ""),
            program_outcomes=data.get("program_outcomes", []),
            pso=data.get("pso", ""),
            sdg=data.get("sdg", ""),
            guide=Guide.from_dict(guide_data),
            students=[Student.from_dict(s) for s in students_data],
            report_content=ReportContent.from_dict(content_data),
            images=data.get("images", {}),
            created_date=data.get("created_date", ""),
            last_modified=data.get("last_modified", ""),
        )
