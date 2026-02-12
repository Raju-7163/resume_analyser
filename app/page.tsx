'use client';

import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { 
  Upload, Loader2, Code, MapPin, DollarSign, ExternalLink, 
  Briefcase, CheckCircle, AlertCircle, BookOpen, Target, 
  Lightbulb, HelpCircle, ChevronDown, ChevronUp, Award,
  TrendingUp, Clock, Star, Zap
} from 'lucide-react';

interface Skill {
  name: string;
  level: string;
}

interface Experience {
  years: number;
  title: string;
}

interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  type: string;
  description: string;
  applyLink: string;
  salary: string;
  remote: boolean;
}

interface SkillGap {
  targetJob: string;
  readinessScore: number;
  hasSkills: string[];
  missingSkills: string[];
  recommendations: string[];
}

interface RoadmapItem {
  step: number;
  skill: string;
  priority: string;
  estimatedTime: string;
  resources: string[];
  project: string;
  completed: boolean;
}

interface InterviewQuestion {
  q: string;
  type: string;
}

const API_URL = 'http://127.0.0.1:8001';

export default function Home() {
  const [uploading, setUploading] = useState(false);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [loadingGap, setLoadingGap] = useState(false);
  const [loadingRoadmap, setLoadingRoadmap] = useState(false);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  
  const [skills, setSkills] = useState<Skill[]>([]);
  const [experience, setExperience] = useState<Experience[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [skillGap, setSkillGap] = useState<SkillGap | null>(null);
  const [roadmap, setRoadmap] = useState<RoadmapItem[]>([]);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  
  const [location, setLocation] = useState('');
  const [targetJob, setTargetJob] = useState('Software Engineer');
  const [experienceLevel, setExperienceLevel] = useState('beginner');
  const [activeTab, setActiveTab] = useState<'jobs' | 'gap' | 'roadmap' | 'interview'>('jobs');
  const [expandedJob, setExpandedJob] = useState<string | null>(null);

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setUploading(true);
    setLoadingJobs(true);
    
    // Reset all states
    setJobs([]);
    setSkillGap(null);
    setRoadmap([]);
    setQuestions([]);
    
    try {
      // Parse resume
      const parseFormData = new FormData();
      parseFormData.append('file', file);

      const parseResponse = await fetch(`${API_URL}/parse-resume`, {
        method: 'POST',
        body: parseFormData,
      });

      const parseData = await parseResponse.json();
      
      if (!parseData.success) {
        alert('Failed to parse resume');
        return;
      }

      setSkills(parseData.skills || []);
      setExperience(parseData.experience || []);

      // Search jobs
      if (parseData.skills && parseData.skills.length > 0) {
        const skillNames = parseData.skills.map((s: Skill) => s.name);
        
        const [jobRes, gapRes, roadmapRes, questionsRes] = await Promise.all([
          // Jobs
          fetch(`${API_URL}/search-jobs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ skills: skillNames, location }),
          }),
          // Skill Gap
          fetch(`${API_URL}/skill-gap-analysis`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ skills: skillNames, targetJob }),
          }),
          // Roadmap
          fetch(`${API_URL}/generate-roadmap`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              missingSkills: skillNames.slice(0, 3), 
              experienceLevel 
            }),
          }),
          // Interview Questions
          fetch(`${API_URL}/generate-interview-questions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ skills: skillNames, jobTitle: targetJob }),
          })
        ]);

        const [jobData, gapData, roadmapData, questionsData] = await Promise.all([
          jobRes.json(),
          gapRes.json(),
          roadmapRes.json(),
          questionsRes.json()
        ]);

        if (jobData.success) setJobs(jobData.jobs);
        if (gapData.success) setSkillGap(gapData);
        if (roadmapData.success) setRoadmap(roadmapData.roadmap);
        if (questionsData.success) setQuestions(questionsData.questions);
      }
    } catch (err) {
      console.error('Error:', err);
      alert('Failed to connect to backend. Make sure Python server is running on port 8001');
    } finally {
      setUploading(false);
      setLoadingJobs(false);
    }
  }, [location, targetJob, experienceLevel]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
  onDrop,
  accept: {
    'text/plain': ['.txt', '.text'],
    'application/pdf': ['.pdf'],
    'application/octet-stream': ['.pdf'],
  },
  maxFiles: 1,
  disabled: uploading,
  onDropRejected: (fileRejections) => {
    console.log('Rejected files:', fileRejections);
    alert('Please upload a PDF, TXT, or DOCX file');
  }
});

  const getScoreColor = (score: number) => {
    if (score >= 70) return 'text-green-500';
    if (score >= 40) return 'text-yellow-500';
    return 'text-red-500';
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                Career GPS
              </h1>
              <p className="text-gray-600 mt-1">AI-Powered Career Development Platform</p>
            </div>
            <div className="flex items-center gap-2 text-sm text-green-600 bg-green-50 px-3 py-1 rounded-full">
              <Zap size={16} />
              Python Backend Connected
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Input Section */}
        <div className="grid md:grid-cols-3 gap-4 mb-8">
          <div className="bg-white rounded-xl shadow-md p-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <MapPin size={16} className="inline mr-1" />
              Location
            </label>
            <input
              type="text"
              placeholder="e.g., New York, Remote"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          
          <div className="bg-white rounded-xl shadow-md p-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Target size={16} className="inline mr-1" />
              Target Job
            </label>
            <input
              type="text"
              placeholder="e.g., Software Engineer"
              value={targetJob}
              onChange={(e) => setTargetJob(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          
          <div className="bg-white rounded-xl shadow-md p-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <TrendingUp size={16} className="inline mr-1" />
              Experience Level
            </label>
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
        </div>

        {/* Upload Section */}
        <div className="bg-white rounded-2xl shadow-lg p-8 mb-8">
          <div
            {...getRootProps()}
            className={`border-3 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all ${
              isDragActive 
                ? 'border-blue-500 bg-blue-50 scale-105' 
                : 'border-gray-300 hover:border-gray-400'
            } ${uploading ? 'opacity-50' : ''}`}
          >
            <input {...getInputProps()} />
            
            {uploading ? (
              <div className="flex flex-col items-center">
                <Loader2 className="w-16 h-16 text-blue-500 animate-spin mb-4" />
                <p className="text-xl font-medium text-gray-800">AI is analyzing your resume...</p>
                <p className="text-gray-500 mt-2">This may take a few seconds</p>
              </div>
            ) : (
              <>
                <div className="w-20 h-20 bg-gradient-to-br from-blue-100 to-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Upload className="w-10 h-10 text-blue-600" />
                </div>
                <p className="text-2xl font-semibold text-gray-800 mb-2">
                  {isDragActive ? 'Drop your resume here' : 'Upload your resume'}
                </p>
                <p className="text-gray-500 mb-4">
                  Drag & drop PDF, TXT, or DOCX file
                </p>
                <div className="flex justify-center gap-2">
                  <span className="px-3 py-1 bg-gray-100 rounded-full text-sm text-gray-600">PDF</span>
                  <span className="px-3 py-1 bg-gray-100 rounded-full text-sm text-gray-600">TXT</span>
                  <span className="px-3 py-1 bg-gray-100 rounded-full text-sm text-gray-600">DOCX</span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Skills Overview */}
        {skills.length > 0 && (
          <div className="bg-white rounded-xl shadow-lg p-6 mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <Code className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-800">Extracted Skills</h2>
                  <p className="text-gray-500 text-sm">{skills.length} skills found</p>
                </div>
              </div>
              {experience.length > 0 && (
                <div className="text-right">
                  <p className="text-sm text-gray-500">Experience</p>
                  <p className="text-lg font-semibold text-gray-800">
                    {Math.max(...experience.map(e => e.years))} years
                  </p>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {skills.map((skill, idx) => (
                <span 
                  key={idx} 
                  className="bg-gradient-to-r from-blue-500 to-purple-500 text-white px-4 py-2 rounded-full text-sm font-medium shadow-md"
                >
                  {skill.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        {(jobs.length > 0 || skillGap || roadmap.length > 0 || questions.length > 0) && (
          <div className="flex flex-wrap gap-2 mb-6">
            {['jobs', 'gap', 'roadmap', 'interview'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab as any)}
                className={`px-6 py-3 rounded-xl font-medium transition-all ${
                  activeTab === tab
                    ? 'bg-blue-600 text-white shadow-lg'
                    : 'bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                {tab === 'jobs' && <><Briefcase size={18} className="inline mr-2"/> Job Matches ({jobs.length})</>}
                {tab === 'gap' && <><AlertCircle size={18} className="inline mr-2"/> Skill Gap</>}
                {tab === 'roadmap' && <><Target size={18} className="inline mr-2"/> Learning Roadmap</>}
                {tab === 'interview' && <><HelpCircle size={18} className="inline mr-2"/> Interview Prep</>}
              </button>
            ))}
          </div>
        )}

        {/* Job Listings */}
        {activeTab === 'jobs' && jobs.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">Matching Job Opportunities</h2>
            {jobs.map((job) => (
              <div key={job.id} className="bg-white rounded-xl shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
                <div className="p-6">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="text-xl font-bold text-gray-800">{job.title}</h3>
                      <p className="text-lg text-gray-600">{job.company}</p>
                    </div>
                    <div className="flex gap-2">
                      {job.remote && (
                        <span className="bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-medium">
                          Remote
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-sm text-gray-500 mb-3">
                    <span className="flex items-center gap-1">
                      <MapPin size={16} />
                      {job.location}
                    </span>
                    <span className="flex items-center gap-1">
                      <DollarSign size={16} />
                      {job.salary}
                    </span>
                    <span className="flex items-center gap-1">
                      <Briefcase size={16} />
                      {job.type}
                    </span>
                  </div>

                  <p className="text-gray-600 mb-4">{job.description}</p>

                  <div className="flex gap-3">
                    <a
                      href={job.applyLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors font-medium"
                    >
                      Apply Now
                      <ExternalLink size={18} />
                    </a>
                    <button
                      onClick={() => setExpandedJob(expandedJob === job.id ? null : job.id)}
                      className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                      {expandedJob === job.id ? 'Less Details' : 'More Details'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Skill Gap Analysis */}
        {activeTab === 'gap' && skillGap && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-lg p-8">
              <div className="text-center mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Skill Gap Analysis</h2>
                <p className="text-gray-600">Target: {skillGap.targetJob}</p>
                
                <div className="mt-6 inline-flex items-center justify-center w-32 h-32 rounded-full border-8 border-gray-100">
                  <div className={`text-4xl font-bold ${getScoreColor(skillGap.readinessScore)}`}>
                    {skillGap.readinessScore}%
                  </div>
                </div>
                <p className="text-gray-500 mt-2">Job Readiness Score</p>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-green-50 rounded-xl p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <CheckCircle className="text-green-600" />
                    <h3 className="text-lg font-bold text-gray-800">Skills You Have</h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {skillGap.hasSkills.map((skill, idx) => (
                      <span key={idx} className="bg-green-200 text-green-800 px-3 py-1 rounded-full text-sm">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="bg-red-50 rounded-xl p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <AlertCircle className="text-red-600" />
                    <h3 className="text-lg font-bold text-gray-800">Skills to Learn</h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {skillGap.missingSkills.map((skill, idx) => (
                      <span key={idx} className="bg-red-200 text-red-800 px-3 py-1 rounded-full text-sm">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 bg-blue-50 rounded-xl p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-3 flex items-center gap-2">
                  <Lightbulb className="text-blue-600" />
                  Recommendations
                </h3>
                <ul className="space-y-2">
                  {skillGap.recommendations.map((rec, idx) => (
                    <li key={idx} className="flex items-center gap-2 text-gray-700">
                      <span className="w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-sm">
                        {idx + 1}
                      </span>
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Learning Roadmap */}
        {activeTab === 'roadmap' && roadmap.length > 0 && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-gray-800">Your Learning Roadmap</h2>
                  <p className="text-gray-600">Personalized study plan based on your gaps</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-500">Total Duration</p>
                  <p className="text-2xl font-bold text-blue-600">
                    {roadmap.reduce((acc, item) => acc + parseInt(item.estimatedTime.split('-')[0]), 0)}+ weeks
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {roadmap.map((item, idx) => (
                  <div key={idx} className="border-l-4 border-blue-500 pl-6 py-4 bg-gray-50 rounded-r-xl">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold">
                          {item.step}
                        </span>
                        <h3 className="text-lg font-bold text-gray-800">{item.skill}</h3>
                        <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                          item.priority === 'High' 
                            ? 'bg-red-100 text-red-800' 
                            : 'bg-yellow-100 text-yellow-800'
                        }`}>
                          {item.priority} Priority
                        </span>
                      </div>
                      <span className="flex items-center gap-1 text-gray-500">
                        <Clock size={16} />
                        {item.estimatedTime}
                      </span>
                    </div>

                    <div className="ml-11 space-y-3">
                      <div>
                        <p className="text-sm text-gray-500 mb-1">Recommended Courses:</p>
                        <div className="flex flex-wrap gap-2">
                          {item.resources.map((resource, ridx) => (
                            <span key={ridx} className="bg-white px-3 py-1 rounded-lg text-sm text-gray-700 border">
                              {resource}
                            </span>
                          ))}
                        </div>
                      </div>
                      
                      <div className="bg-white p-3 rounded-lg border border-blue-200">
                        <p className="text-sm text-gray-500 mb-1">Practice Project:</p>
                        <p className="text-gray-800 font-medium">{item.project}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 bg-gradient-to-r from-blue-50 to-purple-50 rounded-xl p-6">
                <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                  <Star className="text-yellow-500" />
                  Study Tips
                </h3>
                <ul className="space-y-2 text-gray-700">
                  <li>• Spend 1-2 hours daily on learning</li>
                  <li>• Build projects while learning</li>
                  <li>• Join online communities for support</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Interview Questions */}
        {activeTab === 'interview' && questions.length > 0 && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-gray-800">Interview Preparation</h2>
                  <p className="text-gray-600">Practice questions for {targetJob}</p>
                </div>
                <div className="bg-purple-100 text-purple-800 px-4 py-2 rounded-full font-medium">
                  {questions.length} Questions
                </div>
              </div>

              <div className="space-y-4">
                {questions.map((q, idx) => (
                  <div key={idx} className="border border-gray-200 rounded-xl p-6 hover:shadow-md transition-shadow">
                    <div className="flex items-start gap-4">
                      <span className="w-10 h-10 bg-gradient-to-br from-purple-500 to-blue-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                        {idx + 1}
                      </span>
                      <div className="flex-1">
                        <p className="text-lg text-gray-800 font-medium mb-2">{q.q}</p>
                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${
                          q.type === 'technical' 
                            ? 'bg-blue-100 text-blue-800' 
                            : 'bg-green-100 text-green-800'
                        }`}>
                          {q.type === 'technical' ? 'Technical' : 'Behavioral'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 bg-amber-50 border border-amber-200 rounded-xl p-6">
                <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                  <Award className="text-amber-600" />
                  Interview Tips
                </h3>
                <ul className="space-y-2 text-gray-700">
                  <li>• Use STAR method for behavioral questions (Situation, Task, Action, Result)</li>
                  <li>• Practice coding on whiteboard or paper</li>
                  <li>• Prepare 3-5 questions to ask the interviewer</li>
                  <li>• Research the company before the interview</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {(loadingJobs || loadingGap || loadingRoadmap || loadingQuestions) && (
          <div className="text-center py-12">
            <Loader2 className="w-12 h-12 text-blue-500 animate-spin mx-auto mb-4" />
            <p className="text-xl text-gray-600">AI is analyzing your profile...</p>
            <p className="text-gray-500 mt-2">This may take a few moments</p>
          </div>
        )}
      </div>
    </main>
  );
}