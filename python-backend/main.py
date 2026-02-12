from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import PyPDF2
import pdfplumber
import io
import os
import re
import requests
import json
import random
from dotenv import load_dotenv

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
    'React', 'Angular', 'Vue', 'Next.js', 'Node.js', 'Django', 'Flask',
    'SQL', 'PostgreSQL', 'MongoDB', 'Redis', 'AWS', 'Docker', 'Kubernetes',
    'Git', 'Linux', 'Machine Learning', 'AI', 'Data Science'
]

# ============ HELPER FUNCTIONS ============

def extract_pdf_text(content: bytes) -> str:
    """Extract text from PDF"""
    text = ""
    try:
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            for page in pdf.pages:
                page_text = page.extract_text()
                if page_text:
                    text += page_text + "\n"
    except Exception as e:
        print(f"pdfplumber failed: {e}, trying PyPDF2")
        try:
            reader = PyPDF2.PdfReader(io.BytesIO(content))
            for page in reader.pages:
                text += page.extract_text() or ""
        except Exception as e2:
            print(f"PyPDF2 also failed: {e2}")
            raise HTTPException(status_code=400, detail="Could not read PDF file")
    return text

def extract_docx_text(content: bytes) -> str:
    """Extract text from DOCX"""
    try:
        return content.decode('utf-8', errors='ignore')
    except:
        return ""

def extract_skills(text: str) -> list:
    """Extract skills from text"""
    text_lower = text.lower()
    found_skills = []
    
    for skill in SKILL_KEYWORDS:
        pattern = r'\b' + re.escape(skill.lower()) + r'\b'
        if re.search(pattern, text_lower):
            normalized = skill
            if skill.lower() == 'javascript':
                normalized = 'JavaScript'
            elif skill.lower() == 'react':
                normalized = 'React'
            elif skill.lower() == 'node.js':
                normalized = 'Node.js'
            
            if not any(s['name'] == normalized for s in found_skills):
                found_skills.append({
                    "name": normalized,
                    "level": "intermediate",
                    "category": "technical"
                })
    
    return found_skills

def extract_experience(text: str) -> list:
    """Extract years of experience"""
    patterns = [
        r'(\d+)\+?\s*(?:-\s*\d+)?\s*years?',
        r'(\d+)\+?\s*yrs?'
    ]
    
    matches = []
    for pattern in patterns:
        found = re.findall(pattern, text, re.IGNORECASE)
        matches.extend(found)
    
    years = list(set([int(m) for m in matches if m.isdigit()]))
    
    return [{"years": y, "title": f"Position with {y} years"} for y in years[:3]]

# ============ ENDPOINTS ============

@app.get("/")
def root():
    return {"message": "Career GPS API is running", "docs": "/docs"}

@app.get("/health")
def health_check():
    return {"status": "ok", "message": "Python backend is running!"}

@app.post("/parse-resume")
async def parse_resume(file: UploadFile = File(...)):
    """Extract skills and experience from resume"""
    try:
        print(f"Received file: {file.filename}, type: {file.content_type}")
        
        content = await file.read()
        print(f"File size: {len(content)} bytes")
        
        filename = file.filename.lower()
        is_pdf = filename.endswith('.pdf') or content[:4] == b'%PDF'
        
        text = ""
        if is_pdf:
            print("Processing as PDF...")
            text = extract_pdf_text(content)
        elif filename.endswith(('.docx', '.doc')):
            print("Processing as DOCX...")
            text = extract_docx_text(content)
        else:
            print("Processing as text...")
            text = content.decode('utf-8', errors='ignore')
        
        print(f"Extracted {len(text)} characters")
        
        if len(text) < 10:
            raise HTTPException(status_code=400, detail="Could not extract text from file")
        
        skills = extract_skills(text)
        experience = extract_experience(text)
        
        print(f"Found {len(skills)} skills: {[s['name'] for s in skills]}")
        
        return {
            "success": True,
            "fileName": file.filename,
            "skills": skills,
            "experience": experience,
            "textPreview": text[:500]
        }
        
    except Exception as e:
        print(f"Error: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/search-jobs")
async def search_jobs(data: dict):
    """Search jobs using JSearch API"""
    try:
        skills = data.get('skills', [])
        location = data.get('location', '')
        
        if not skills:
            raise HTTPException(status_code=400, detail="No skills provided")
        
        query = ' '.join(skills[:3])
        if location:
            query += f" in {location}"
        
        url = "https://jsearch.p.rapidapi.com/search"
        headers = {
            "X-RapidAPI-Key": os.getenv("RAPIDAPI_KEY"),
            "X-RapidAPI-Host": "jsearch.p.rapidapi.com"
        }
        params = {
            "query": query,
            "page": "1",
            "num_pages": "1"
        }
        
        response = requests.get(url, headers=headers, params=params, timeout=10)
        response.raise_for_status()
        
        api_data = response.json()
        
        jobs = []
        for job in api_data.get('data', []):
            jobs.append({
                "id": job.get('job_id'),
                "title": job.get('job_title'),
                "company": job.get('employer_name'),
                "location": f"{job.get('job_city', '')}, {job.get('job_country', '')}".strip(', ') or 'Remote',
                "type": job.get('job_employment_type', 'Full-time'),
                "description": (job.get('job_description', '') or '')[:300] + '...',
                "applyLink": job.get('job_apply_link'),
                "salary": f"${job.get('job_min_salary')}-{job.get('job_max_salary')}" if job.get('job_min_salary') else 'Not specified',
                "remote": job.get('job_is_remote', False)
            })
        
        return {
            "success": True,
            "query": query,
            "location": location,
            "jobs": jobs
        }
        
    except Exception as e:
        print(f"Error searching jobs: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/skill-gap-analysis")
async def skill_gap_analysis(data: dict):
    """Compare user skills to job requirements"""
    try:
        user_skills = data.get('skills', [])
        target_job = data.get('targetJob', 'Software Engineer')
        
        url = "https://jsearch.p.rapidapi.com/search"
        headers = {
            "X-RapidAPI-Key": os.getenv("RAPIDAPI_KEY"),
            "X-RapidAPI-Host": "jsearch.p.rapidapi.com"
        }
        params = {
            "query": target_job,
            "page": "1",
            "num_pages": "1"
        }
        
        response = requests.get(url, headers=headers, params=params)
        api_data = response.json()
        
        all_descriptions = " ".join([job.get('job_description', '') for job in api_data.get('data', [])])
        
        required_skills = [
            'Python', 'JavaScript', 'React', 'Node.js', 'SQL', 'AWS', 
            'Docker', 'Kubernetes', 'Git', 'CI/CD', 'Agile', 'TypeScript'
        ]
        
        has_skills = []
        missing_skills = []
        
        for skill in required_skills:
            if any(user_skill.lower() in skill.lower() or skill.lower() in user_skill.lower() 
                   for user_skill in user_skills):
                has_skills.append(skill)
            elif skill.lower() in all_descriptions.lower():
                missing_skills.append(skill)
        
        total = len(has_skills) + len(missing_skills)
        score = (len(has_skills) / total * 100) if total > 0 else 0
        
        return {
            "success": True,
            "targetJob": target_job,
            "readinessScore": round(score, 1),
            "hasSkills": has_skills,
            "missingSkills": missing_skills[:5],
            "recommendations": [f"Learn {skill}" for skill in missing_skills[:3]]
        }
        
    except Exception as e:
        print(f"Skill gap error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/generate-roadmap")
async def generate_roadmap(data: dict):
    """Generate personalized learning roadmap"""
    try:
        missing_skills = data.get('missingSkills', [])
        experience_level = data.get('experienceLevel', 'beginner')
        
        resources = {
            'Python': {
                'courses': ['Python for Everybody (Coursera)', 'Automate the Boring Stuff'],
                'projects': ['Build a web scraper', 'Create a data analysis tool'],
                'time': '4-6 weeks'
            },
            'JavaScript': {
                'courses': ['JavaScript: The Good Parts', 'freeCodeCamp'],
                'projects': ['Build a todo app', 'Create a weather dashboard'],
                'time': '3-4 weeks'
            },
            'React': {
                'courses': ['React - The Complete Guide (Udemy)', 'Official React Docs'],
                'projects': ['Build a portfolio site', 'Create a movie search app'],
                'time': '4-6 weeks'
            },
            'AWS': {
                'courses': ['AWS Cloud Practitioner', 'A Cloud Guru'],
                'projects': ['Deploy a website', 'Set up a database'],
                'time': '6-8 weeks'
            },
            'Docker': {
                'courses': ['Docker Mastery', 'Docker for Beginners'],
                'projects': ['Containerize an app', 'Set up CI/CD pipeline'],
                'time': '2-3 weeks'
            }
        }
        
        roadmap = []
        for i, skill in enumerate(missing_skills[:5]):
            skill_data = resources.get(skill, {
                'courses': [f'Learn {skill} - Best online course'],
                'projects': [f'Build a project using {skill}'],
                'time': '4-6 weeks'
            })
            
            roadmap.append({
                "step": i + 1,
                "skill": skill,
                "priority": "High" if i < 2 else "Medium",
                "estimatedTime": skill_data['time'],
                "resources": skill_data['courses'],
                "project": skill_data['projects'][0],
                "completed": False
            })
        
        total_weeks = sum([int(r['estimatedTime'].split('-')[0].split()[0]) for r in roadmap])
        
        return {
            "success": True,
            "experienceLevel": experience_level,
            "roadmap": roadmap,
            "totalEstimatedWeeks": total_weeks,
            "tips": [
                "Spend 1-2 hours daily on learning",
                "Build projects while learning",
                "Join online communities for support"
            ]
        }
        
    except Exception as e:
        print(f"Roadmap error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/generate-interview-questions")
async def generate_interview_questions(data: dict):
    """Generate interview questions based on skills"""
    try:
        skills = data.get('skills', [])
        job_title = data.get('jobTitle', 'Software Engineer')
        
        questions_db = {
            'Python': [
                {"q": "What is the difference between list and tuple?", "type": "technical"},
                {"q": "Explain Python decorators with an example", "type": "technical"},
                {"q": "How does Python's garbage collection work?", "type": "technical"}
            ],
            'JavaScript': [
                {"q": "Explain closures in JavaScript", "type": "technical"},
                {"q": "What is the event loop?", "type": "technical"},
                {"q": "Difference between == and ===?", "type": "technical"}
            ],
            'React': [
                {"q": "What are React hooks and why were they introduced?", "type": "technical"},
                {"q": "Explain useEffect and its dependencies", "type": "technical"},
                {"q": "What is the virtual DOM?", "type": "technical"}
            ],
            'general': [
                {"q": "Tell me about yourself", "type": "behavioral"},
                {"q": "Why do you want to work here?", "type": "behavioral"},
                {"q": "Describe a challenging project you worked on", "type": "behavioral"},
                {"q": "Where do you see yourself in 5 years?", "type": "behavioral"}
            ]
        }
        
        questions = []
        
        for skill in skills:
            skill_name = skill['name'] if isinstance(skill, dict) else skill
            if skill_name in questions_db:
                questions.extend(questions_db[skill_name][:2])
        
        questions.extend(questions_db['general'])
        
        random.shuffle(questions)
        questions = questions[:8]
        
        return {
            "success": True,
            "jobTitle": job_title,
            "questions": questions,
            "tips": [
                "Use STAR method for behavioral questions",
                "Practice coding on whiteboard/paper",
                "Prepare questions to ask interviewer"
            ]
        }
        
    except Exception as e:
        print(f"Interview questions error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8001)