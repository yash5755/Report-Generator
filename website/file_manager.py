"""File management for saving and loading project data"""
import json
import os
from pathlib import Path
from typing import Optional
from data_models import ProjectData


class FileManager:
    """Handles project save/load operations"""

    def __init__(self):
        self.projects_dir = Path("./projects")
        self.reports_dir = Path("./reports")
        self.uploads_dir = Path("./uploads")
        
        # Create directories if they don't exist
        self.projects_dir.mkdir(exist_ok=True)
        self.reports_dir.mkdir(exist_ok=True)
        self.uploads_dir.mkdir(exist_ok=True)

    def save_project(self, project: ProjectData, filename: str) -> bool:
        """Save project data to JSON file"""
        try:
            filepath = self.projects_dir / f"{filename}.json"
            with open(filepath, 'w') as f:
                json.dump(project.to_dict(), f, indent=2)
            return True
        except Exception as e:
            print(f"Error saving project: {e}")
            return False

    def load_project(self, filename: str) -> Optional[ProjectData]:
        """Load project data from JSON file"""
        try:
            filepath = self.projects_dir / f"{filename}.json"
            if not filepath.exists():
                return None
            
            with open(filepath, 'r') as f:
                data = json.load(f)
            return ProjectData.from_dict(data)
        except Exception as e:
            print(f"Error loading project: {e}")
            return None

    def get_projects_list(self) -> list:
        """Get list of all saved projects"""
        try:
            projects = []
            for file in self.projects_dir.glob("*.json"):
                projects.append(file.stem)
            return sorted(projects)
        except Exception as e:
            print(f"Error listing projects: {e}")
            return []

    def delete_project(self, filename: str) -> bool:
        """Delete a saved project"""
        try:
            filepath = self.projects_dir / f"{filename}.json"
            if filepath.exists():
                filepath.unlink()
                return True
            return False
        except Exception as e:
            print(f"Error deleting project: {e}")
            return False

    def save_uploaded_file(self, file_path: str, section: str) -> str:
        """Save uploaded image file"""
        try:
            filename = Path(file_path).name
            dest_path = self.uploads_dir / section
            dest_path.mkdir(exist_ok=True)
            
            dest_file = dest_path / filename
            # Copy file
            with open(file_path, 'rb') as src:
                with open(dest_file, 'wb') as dst:
                    dst.write(src.read())
            
            return str(dest_file)
        except Exception as e:
            print(f"Error saving uploaded file: {e}")
            return ""

    def get_report_path(self, filename: str, format: str = "docx") -> str:
        """Get path for generated report"""
        return str(self.reports_dir / f"{filename}.{format}")
