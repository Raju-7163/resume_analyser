from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Dict, Any
import PyPDF2
import pdfplumber
import io
import os
import re
import requests
import json
import shutil
from urllib.parse import quote_plus
from dotenv import load_dotenv
from PIL import Image, ImageOps, ImageFilter

try:
    import pytesseract
except ImportError:
    pytesseract = None

try:
    import pypdfium2 as pdfium
except ImportError:
    pdfium = None

load_dotenv()

app = FastAPI(title="Career GPS API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

SKILL_KEYWORDS = [
    'Python', 'JavaScript', 'TypeScript', 'Java', 'C++', 'C#', 'Go', 'Rust',
    'React', 'Angular', 'Vue', 'Next.js', 'Node.js', 'Express', 'Django', 'Flask',
    'FastAPI', 'Spring Boot', 'HTML', 'CSS', 'Tailwind', 'Redux', 'GraphQL',
    'SQL', 'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Firebase', 'Supabase',
    'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'Jenkins',
    'Git', 'GitHub', 'Linux', 'CI/CD', 'REST API', 'Microservices',
    'Machine Learning', 'AI', 'Data Science', 'Pandas', 'NumPy', 'TensorFlow',
    'PyTorch', 'Power BI', 'Tableau', 'Excel', 'Selenium', 'Playwright',
    'Cypress', 'Jest', 'Pytest', 'React Native', 'Flutter', 'Kotlin', 'Swift',
    'Cybersecurity', 'Networking', 'Penetration Testing'
]

ROLE_PROFILES = {
    "frontend": {
        "titles": ["Frontend Developer", "React Developer", "UI Engineer", "Next.js Developer"],
        "required": ["javascript", "typescript", "react", "html", "css", "git", "rest api", "testing"],
        "nice": ["next.js", "redux", "tailwind", "graphql", "jest", "cypress", "accessibility"],
    },
    "backend": {
        "titles": ["Backend Developer", "API Engineer", "Python Backend Engineer", "Node.js Developer"],
        "required": ["python", "javascript", "node.js", "sql", "rest api", "git", "database", "testing"],
        "nice": ["fastapi", "django", "postgresql", "mongodb", "redis", "docker", "microservices"],
    },
    "fullstack": {
        "titles": ["Full Stack Developer", "Software Engineer", "MERN Stack Developer", "Product Engineer"],
        "required": ["javascript", "typescript", "react", "node.js", "sql", "git", "rest api", "database"],
        "nice": ["next.js", "python", "docker", "aws", "postgresql", "mongodb", "testing"],
    },
    "data": {
        "titles": ["Data Analyst", "Data Engineer", "Data Scientist", "BI Developer"],
        "required": ["python", "sql", "excel", "statistics", "data visualization", "git"],
        "nice": ["pandas", "numpy", "power bi", "tableau", "machine learning", "aws", "spark"],
    },
    "devops": {
        "titles": ["DevOps Engineer", "Cloud Engineer", "Site Reliability Engineer", "Platform Engineer"],
        "required": ["linux", "git", "docker", "ci/cd", "aws", "scripting", "monitoring"],
        "nice": ["kubernetes", "terraform", "azure", "gcp", "jenkins", "security", "networking"],
    },
    "qa": {
        "titles": ["QA Engineer", "Automation Test Engineer", "SDET", "Software Test Engineer"],
        "required": ["testing", "selenium", "api testing", "sql", "git", "javascript", "python"],
        "nice": ["playwright", "cypress", "jest", "pytest", "ci/cd", "performance testing"],
    },
    "mobile": {
        "titles": ["Mobile App Developer", "React Native Developer", "Flutter Developer", "Android Developer"],
        "required": ["javascript", "react native", "flutter", "mobile ui", "api integration", "git"],
        "nice": ["kotlin", "swift", "firebase", "typescript", "testing", "app store deployment"],
    },
    "security": {
        "titles": ["Security Analyst", "Cybersecurity Engineer", "Application Security Engineer", "SOC Analyst"],
        "required": ["cybersecurity", "networking", "linux", "security tools", "incident response", "scripting"],
        "nice": ["penetration testing", "cloud security", "python", "siem", "owasp", "docker"],
    },
    "software": {
        "titles": ["Software Engineer", "Application Developer", "Junior Software Developer", "Associate Engineer"],
        "required": ["programming", "data structures", "git", "sql", "rest api", "testing", "problem solving"],
        "nice": ["python", "javascript", "react", "docker", "aws", "system design"],
    },
}

ROLE_ALIASES = {
    "frontend": ["frontend", "front end", "react", "ui", "web developer", "next"],
    "backend": ["backend", "back end", "api", "python", "django", "fastapi", "node", "java"],
    "fullstack": ["full stack", "fullstack", "mern", "mean"],
    "data": ["data", "analyst", "analytics", "scientist", "machine learning", "ml", "bi"],
    "devops": ["devops", "cloud", "sre", "platform", "infrastructure"],
    "qa": ["qa", "quality", "test", "automation", "sdet"],
    "mobile": ["mobile", "android", "ios", "flutter", "react native"],
    "security": ["security", "cyber", "soc", "penetration"],
}

MIN_EXTRACTED_TEXT_LENGTH = 80
OCR_MAX_PDF_PAGES = 5
OCR_UNAVAILABLE_ERROR = (
    "This looks like a scanned/image resume, but OCR is not available on the server."
)
TESSERACT_PATHS = [
    os.environ.get("TESSERACT_CMD"),
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
]


def configure_tesseract() -> str | None:
    if pytesseract is None:
        return None

    detected_path = shutil.which("tesseract")
    if detected_path:
        pytesseract.pytesseract.tesseract_cmd = detected_path
        return detected_path

    for path in TESSERACT_PATHS:
        if path and os.path.exists(path):
            pytesseract.pytesseract.tesseract_cmd = path
            return path

    return None


def is_ocr_available() -> bool:
    return configure_tesseract() is not None


def preprocess_image_for_ocr(image: Image.Image) -> Image.Image:
    image = ImageOps.exif_transpose(image)
    image = image.convert("L")
    image = ImageOps.autocontrast(image)
    width, height = image.size
    if width < 1600:
        scale = 1600 / width
        image = image.resize((int(width * scale), int(height * scale)))
    image = image.filter(ImageFilter.SHARPEN)
    return image


def extract_image_text(content: bytes) -> str:
    if not is_ocr_available():
        raise RuntimeError(OCR_UNAVAILABLE_ERROR)

    image = Image.open(io.BytesIO(content))
    image = preprocess_image_for_ocr(image)
    return pytesseract.image_to_string(image).strip()


def extract_scanned_pdf_text(content: bytes) -> str:
    if pdfium is None:
        raise RuntimeError("PDF image rendering is not available on the server.")
    if not is_ocr_available():
        raise RuntimeError(OCR_UNAVAILABLE_ERROR)

    text_parts = []
    pdf = pdfium.PdfDocument(content)
    try:
        page_count = min(len(pdf), OCR_MAX_PDF_PAGES)
        for page_index in range(page_count):
            page = pdf[page_index]
            pil_image = page.render(scale=2).to_pil()
            text_parts.append(extract_image_text_from_pil(pil_image))
    finally:
        pdf.close()

    return "\n".join(part for part in text_parts if part).strip()


def extract_image_text_from_pil(image: Image.Image) -> str:
    if not is_ocr_available():
        raise RuntimeError(OCR_UNAVAILABLE_ERROR)

    image = preprocess_image_for_ocr(image)
    return pytesseract.image_to_string(image).strip()

def extract_pdf_text(content: bytes) -> str:
    text = ""
    try:
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            for page in pdf.pages:
                page_text = page.extract_text()
                if page_text:
                    text += page_text + "\n"
        if text.strip():
            return text
    except:
        pass
    
    try:
        reader = PyPDF2.PdfReader(io.BytesIO(content))
        for page in reader.pages:
            text += page.extract_text() or ""
        return text
    except:
        return ""

def extract_docx_text(content: bytes) -> str:
    try:
        return content.decode('utf-8', errors='ignore')
    except:
        return ""

def extract_skills(text: str) -> List[Dict[str, Any]]:
    text_lower = text.lower()
    found_skills = []
    
    for skill in SKILL_KEYWORDS:
        pattern = r'\b' + re.escape(skill.lower()) + r'\b'
        if re.search(pattern, text_lower):
            found_skills.append({
                "name": skill,
                "category": "technical",
                "confidence": 1.0,
                "mentions": len(re.findall(pattern, text_lower))
            })
    
    return found_skills

def extract_experience(text: str) -> List[Dict[str, Any]]:
    matches = re.findall(r'(\d+)\+?\s*years?', text, re.IGNORECASE)
    years = list(set([int(m) for m in matches if m.isdigit()]))[:2]
    return [{"years": y, "title": f"{y} years experience"} for y in years]


def normalize_skill(skill: str) -> str:
    return re.sub(r"\s+", " ", skill.strip().lower())


def infer_role_key(target_job: str = "", skills: List[str] | None = None) -> str:
    haystack = f"{target_job} {' '.join(skills or [])}".lower()
    for role_key, aliases in ROLE_ALIASES.items():
        if any(alias in haystack for alias in aliases):
            return role_key
    return "software"


def skill_matches(user_skills: List[str], required_skill: str) -> bool:
    aliases = {
        "programming": ["python", "javascript", "typescript", "java", "c++", "c#", "go", "rust"],
        "database": ["sql", "postgresql", "mysql", "mongodb", "redis", "firebase", "supabase"],
        "testing": ["testing", "selenium", "playwright", "cypress", "jest", "pytest"],
        "api testing": ["postman", "rest api", "api", "selenium", "playwright"],
        "scripting": ["python", "bash", "powershell", "javascript"],
        "data visualization": ["power bi", "tableau", "excel", "matplotlib", "seaborn"],
        "statistics": ["statistics", "probability", "machine learning", "data science"],
        "mobile ui": ["react native", "flutter", "android", "ios", "swift", "kotlin"],
        "security tools": ["cybersecurity", "siem", "splunk", "wireshark", "nmap"],
        "incident response": ["cybersecurity", "soc", "security"],
        "monitoring": ["prometheus", "grafana", "datadog", "cloudwatch"],
        "problem solving": ["data structures", "algorithms", "leetcode"],
        "system design": ["microservices", "architecture", "distributed systems"],
    }
    candidates = [required_skill, *aliases.get(required_skill, [])]
    return any(
        user_skill == candidate or user_skill in candidate or candidate in user_skill
        for user_skill in user_skills
        for candidate in candidates
    )


def format_skill_name(skill: str) -> str:
    special_cases = {
        "ci/cd": "CI/CD",
        "aws": "AWS",
        "gcp": "GCP",
        "api testing": "API Testing",
        "rest api": "REST API",
        "sql": "SQL",
        "ui": "UI",
        "qa": "QA",
        "sre": "SRE",
        "soc": "SOC",
        "owasp": "OWASP",
    }
    return special_cases.get(skill.lower(), skill.title())


def clean_html(value: str) -> str:
    value = re.sub(r"<[^>]+>", " ", value or "")
    return re.sub(r"\s+", " ", value).strip()


def job_search_url(title: str, location: str, provider: str = "linkedin") -> str:
    query = quote_plus(title)
    place = quote_plus(location or "Remote")
    if provider == "indeed":
        return f"https://www.indeed.com/jobs?q={query}&l={place}"
    return f"https://www.linkedin.com/jobs/search/?keywords={query}&location={place}"


def build_fallback_jobs(
    skills: List[str], target_job: str, location: str, role_key: str, limit: int = 10
) -> List[Dict[str, Any]]:
    profile = ROLE_PROFILES[role_key]
    preferred_skills = skills[:4] or [format_skill_name(s) for s in profile["required"][:4]]
    title_pool = [target_job] if target_job else []
    title_pool += profile["titles"]
    companies = [
        "Live LinkedIn Search",
        "Live Indeed Search",
        "Remote Tech Roles",
        "Startup Engineering Roles",
        "Product Engineering Teams",
        "Cloud & SaaS Companies",
        "Global Remote Teams",
        "Enterprise Technology Teams",
        "Fintech Engineering Roles",
        "Healthcare Technology Roles",
    ]
    locations = [
        location or "Remote",
        "Remote",
        location or "Hybrid",
        "United States",
        "India",
        "Europe Remote",
        "Canada Remote",
        "Bengaluru / Remote",
        "New York / Remote",
        "London / Remote",
    ]

    jobs = []
    for index in range(limit):
        title = title_pool[index % len(title_pool)]
        skill_text = ", ".join(preferred_skills[:3])
        provider = "indeed" if index % 2 else "linkedin"
        jobs.append({
            "id": f"fallback-{role_key}-{index + 1}",
            "title": title,
            "company": companies[index % len(companies)],
            "location": locations[index % len(locations)],
            "type": "Full-time",
            "description": (
                f"Search live {title} openings that commonly ask for {skill_text}. "
                "Open this result to review current postings and apply on the job board."
            ),
            "applyLink": job_search_url(title, locations[index % len(locations)], provider),
            "salary": "Varies by company",
            "remote": "remote" in locations[index % len(locations)].lower(),
        })
    return jobs


def fetch_remoteok_jobs(skills: List[str], target_job: str, location: str, role_key: str) -> List[Dict[str, Any]]:
    keywords = [target_job, *skills[:3], *ROLE_PROFILES[role_key]["titles"][:1]]
    search_terms = [term for term in keywords if term]
    response = requests.get("https://remoteok.com/api", headers={"User-Agent": "CareerGPS/1.0"}, timeout=6)
    response.raise_for_status()
    rows = response.json()
    jobs = []
    seen = set()
    for item in rows[1:] if isinstance(rows, list) else []:
        title = item.get("position") or item.get("title") or ""
        description = clean_html(item.get("description", ""))
        tags = " ".join(item.get("tags") or [])
        haystack = f"{title} {description} {tags}".lower()
        if search_terms and not any(term.lower() in haystack for term in search_terms):
            continue
        job_id = str(item.get("id") or item.get("slug") or title)
        if job_id in seen:
            continue
        seen.add(job_id)
        jobs.append({
            "id": f"remoteok-{job_id}",
            "title": title,
            "company": item.get("company") or "Remote company",
            "location": location or item.get("location") or "Remote",
            "type": "Full-time",
            "description": description[:220] or f"Remote role matching {', '.join(skills[:3])}.",
            "applyLink": item.get("url") or item.get("apply_url") or job_search_url(title, location),
            "salary": item.get("salary") or "Not listed",
            "remote": True,
        })
        if len(jobs) >= 10:
            break
    return jobs


def fetch_arbeitnow_jobs(skills: List[str], target_job: str, location: str, role_key: str) -> List[Dict[str, Any]]:
    search_terms = [target_job, *skills[:3], *ROLE_PROFILES[role_key]["titles"][:2]]
    response = requests.get("https://www.arbeitnow.com/api/job-board-api", timeout=6)
    response.raise_for_status()
    rows = response.json().get("data", [])
    jobs = []
    seen = set()
    for item in rows:
        title = item.get("title") or ""
        description = clean_html(item.get("description", ""))
        haystack = f"{title} {description} {' '.join(item.get('tags') or [])}".lower()
        if search_terms and not any(term.lower() in haystack for term in search_terms if term):
            continue
        job_id = str(item.get("slug") or title)
        if job_id in seen:
            continue
        seen.add(job_id)
        jobs.append({
            "id": f"arbeitnow-{job_id}",
            "title": title,
            "company": item.get("company_name") or "Hiring company",
            "location": location or item.get("location") or "Remote / Europe",
            "type": "Full-time",
            "description": description[:220] or f"Role matching {', '.join(skills[:3])}.",
            "applyLink": item.get("url") or job_search_url(title, location),
            "salary": "Not listed",
            "remote": bool(item.get("remote")),
        })
        if len(jobs) >= 10:
            break
    return jobs

@app.get("/")
def root():
    return {"message": "Career GPS API", "version": "2.0"}

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.post("/parse-resume")
async def parse_resume(file: UploadFile = File(...)):
    try:
        content = await file.read()
        filename = (file.filename or "").lower()
        
        text = ""
        extraction_method = "text"
        ocr_warning = None

        if filename.endswith('.pdf'):
            text = extract_pdf_text(content)
            if len(text.strip()) < MIN_EXTRACTED_TEXT_LENGTH:
                extraction_method = "ocr"
                try:
                    text = extract_scanned_pdf_text(content)
                except RuntimeError as exc:
                    ocr_warning = str(exc)
        elif filename.endswith(('.docx', '.doc')):
            text = extract_docx_text(content)
        elif filename.endswith(('.png', '.jpg', '.jpeg', '.webp', '.bmp', '.tiff', '.tif')):
            extraction_method = "ocr"
            try:
                text = extract_image_text(content)
            except RuntimeError as exc:
                ocr_warning = str(exc)
        else:
            text = content.decode('utf-8', errors='ignore')
        
        if len(text) < 10:
            if ocr_warning:
                return {
                    "success": False,
                    "error": ocr_warning,
                    "suggestion": (
                        "Install Tesseract OCR on Windows, then install the Python pytesseract package. "
                        "After that, restart the backend and try the scanned resume again."
                    )
                }
            return {
                "success": False,
                "error": "Could not extract text",
                "suggestion": "Try a text-based PDF, TXT file, or enable OCR for scanned/photo resumes."
            }
        
        skills = extract_skills(text)
        experience = extract_experience(text)
        
        # Calculate stats
        total_confidence = sum(s["confidence"] for s in skills) / len(skills) if skills else 0
        
        return {
            "success": True,
            "fileName": file.filename,
            "fileType": "pdf" if filename.endswith('.pdf') else "image" if extraction_method == "ocr" else "text",
            "extractionMethod": extraction_method,
            "extractionQuality": "high" if len(text) > 500 else "medium",
            "skills": skills,
            "experience": experience,
            "education": [],
            "stats": {
                "totalSkills": len(skills),
                "technicalSkills": len(skills),
                "softSkills": 0,
                "yearsExperience": experience[0]["years"] if experience else 0,
                "confidenceScore": round(total_confidence * 10, 1)
            },
            "textPreview": text[:300]
        }
    except Exception as e:
        return {"success": False, "error": str(e)}

@app.post("/search-jobs")
async def search_jobs(data: Dict[str, Any]):
    try:
        skills = data.get("skills", [])
        location = data.get("location", "")
        target_job = data.get("targetJob", "")
        
        if not skills:
            return {"success": False, "error": "No skills provided"}
        
        role_key = infer_role_key(target_job, skills)
        query = target_job or " ".join(skills[:3])
        if location:
            query += f" in {location}"
        
        jobs = []
        for fetcher in (fetch_remoteok_jobs, fetch_arbeitnow_jobs):
            try:
                jobs.extend(fetcher(skills, target_job, location, role_key))
            except Exception:
                pass
            if len(jobs) >= 10:
                break

        unique_jobs = []
        seen = set()
        for job in jobs:
            key = (job["title"].lower(), job["company"].lower())
            if key not in seen:
                seen.add(key)
                unique_jobs.append(job)

        if len(unique_jobs) < 7:
            unique_jobs.extend(
                build_fallback_jobs(skills, target_job, location, role_key, limit=10 - len(unique_jobs))
            )
        
        return {
            "success": True,
            "query": query,
            "location": location,
            "source": "public_feeds" if jobs else "live_search_links",
            "jobs": unique_jobs[:10]
        }
    except Exception as e:
        return {"success": False, "error": str(e)}

@app.post("/skill-gap-analysis")
async def skill_gap_analysis(data: Dict[str, Any]):
    try:
        raw_skills = data.get("skills", [])
        user_skills = [normalize_skill(s) for s in raw_skills]
        target_job = data.get("targetJob", "Software Engineer")
        role_key = infer_role_key(target_job, raw_skills)
        profile = ROLE_PROFILES[role_key]
        
        required = profile["required"]
        nice_to_have = profile["nice"]
        
        has_skills = [s for s in required if skill_matches(user_skills, s)]
        missing_required = [s for s in required if s not in has_skills]
        missing_nice = [s for s in nice_to_have if not skill_matches(user_skills, s)]
        missing = (missing_required + missing_nice)[:6]
        
        score = (len(has_skills) / len(required)) * 100 if required else 0
        
        return {
            "success": True,
            "targetJob": target_job,
            "roleFamily": role_key,
            "readinessScore": round(score, 1),
            "hasSkills": [format_skill_name(s) for s in has_skills],
            "missingSkills": [format_skill_name(s) for s in missing],
            "recommendations": [
                f"Build one portfolio project using {format_skill_name(s)}"
                for s in missing[:3]
            ]
        }
    except Exception as e:
        return {"success": False, "error": str(e)}

@app.post("/generate-roadmap")
async def generate_roadmap(data: Dict[str, Any]):
    try:
        missing_skills = data.get("missingSkills", ["Python", "JavaScript", "React"])[:5]
        
        roadmap = []
        for i, skill in enumerate(missing_skills):
            roadmap.append({
                "step": i + 1,
                "skill": skill,
                "priority": "High" if i < 2 else "Medium",
                "estimatedTime": f"{4 + i}-6 weeks",
                "resources": [f"{skill} Fundamentals", f"Advanced {skill}"],
                "project": f"Build a {skill} project",
                "completed": False
            })
        
        return {
            "success": True,
            "experienceLevel": data.get("experienceLevel", "beginner"),
            "roadmap": roadmap,
            "totalEstimatedWeeks": sum([5 for _ in roadmap]),
            "tips": ["Practice daily", "Build projects", "Join communities"]
        }
    except Exception as e:
        return {"success": False, "error": str(e)}

@app.post("/generate-interview-questions")
async def generate_interview_questions(data: Dict[str, Any]):
    try:
        skills = data.get("skills", [])
        job_title = data.get("jobTitle", "Software Engineer")
        
        questions = [
            {"q": "Tell me about yourself", "type": "behavioral"},
            {"q": "Why do you want this role?", "type": "behavioral"},
            {"q": f"Explain your experience with {skills[0] if skills else 'programming'}", "type": "technical"},
            {"q": "Describe a challenging project you worked on", "type": "behavioral"},
            {"q": "How do you handle tight deadlines?", "type": "behavioral"},
            {"q": f"What are the best practices for {skills[0] if skills else 'software development'}?", "type": "technical"}
        ]
        
        return {
            "success": True,
            "jobTitle": job_title,
            "questions": questions,
            "tips": ["Use STAR method", "Practice coding", "Prepare questions"]
        }
    except Exception as e:
        return {"success": False, "error": str(e)}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8001)
