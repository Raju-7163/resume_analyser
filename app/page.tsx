'use client';

import { useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { 
  Upload, Loader2, Code, MapPin, ExternalLink, 
  Briefcase, AlertCircle, Target, 
  HelpCircle, Award, Clock, Star, 
  Zap, Rocket, Download, Check
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import toast, { Toaster } from 'react-hot-toast';

const API_URL = 'http://127.0.0.1:8001';

interface Skill {
  name: string;
  category: string;
  confidence: number;
  mentions: number;
}

interface Experience {
  years: number;
  title: string;
}

interface Stats {
  totalSkills: number;
  technicalSkills: number;
  softSkills: number;
  yearsExperience: number;
  confidenceScore: number;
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
  roleFamily?: string;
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

type TabId = 'overview' | 'jobs' | 'gap' | 'roadmap' | 'interview';

interface SkillCategoryDatum {
  name: string;
  value: number;
}

interface ParseResult {
  success: boolean;
  fileName: string;
  fileType: string;
  extractionMethod?: string;
  extractionQuality: string;
  skills: Skill[];
  experience: Experience[];
  stats: Stats;
  textPreview: string;
  error?: string;
  suggestion?: string;
}

export default function CareerGPS() {
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<ParseResult | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [skillGap, setSkillGap] = useState<SkillGap | null>(null);
  const [roadmap, setRoadmap] = useState<RoadmapItem[]>([]);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [location, setLocation] = useState('');
  const [targetJob, setTargetJob] = useState('Software Engineer');
  const [experienceLevel, setExperienceLevel] = useState('intermediate');
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [darkMode, setDarkMode] = useState(false);

  const onDrop = async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setUploading(true);
    
    toast.promise(
      analyzeResume(file),
      {
        loading: 'Analyzing your resume...',
        success: 'Analysis complete!',
        error: (err) => err instanceof Error ? err.message : 'Failed to analyze'
      }
    );
  };

  const analyzeResume = async (file: File) => {
    try {
      const formData = new FormData();
      formData.append('file', file);

      const parseResponse = await fetch(`${API_URL}/parse-resume`, {
        method: 'POST',
        body: formData,
      });

      const parseData: ParseResult = await parseResponse.json();
      
      if (!parseResponse.ok || !parseData.success) {
        throw new Error(parseData.suggestion || parseData.error || 'Failed to parse');
      }

      setResult(parseData);

      if (parseData.skills && parseData.skills.length > 0) {
        const skillNames = parseData.skills.map((s: Skill) => s.name);
        
        const [jobRes, gapRes, questionsRes] = await Promise.all([
          fetch(`${API_URL}/search-jobs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ skills: skillNames, location, targetJob }),
          }),
          fetch(`${API_URL}/skill-gap-analysis`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ skills: skillNames, targetJob }),
          }),
          fetch(`${API_URL}/generate-interview-questions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ skills: skillNames, jobTitle: targetJob }),
          })
        ]);

        const [jobData, gapData, questionsData] = await Promise.all([
          jobRes.json(),
          gapRes.json(),
          questionsRes.json()
        ]);

        if (jobData.success) setJobs(jobData.jobs);
        if (gapData.success) setSkillGap(gapData);
        if (questionsData.success) setQuestions(questionsData.questions);

        const roadmapSkills = gapData.success && gapData.missingSkills?.length
          ? gapData.missingSkills
          : skillNames.slice(0, 5);

        const updatedRoadmapRes = await fetch(`${API_URL}/generate-roadmap`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ missingSkills: roadmapSkills, experienceLevel }),
        });
        const updatedRoadmapData = await updatedRoadmapRes.json();
        if (updatedRoadmapData.success) setRoadmap(updatedRoadmapData.roadmap);
      }

      setUploading(false);
    } catch (err) {
      console.error('Error:', err);
      setUploading(false);
      throw err;
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/plain': ['.txt'],
      'application/pdf': ['.pdf'],
      'image/png': ['.png'],
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/webp': ['.webp'],
    },
    maxFiles: 1,
    disabled: uploading
  });

  const getScoreColor = (score: number) => {
    if (score >= 70) return '#10b981';
    if (score >= 40) return '#f59e0b';
    return '#ef4444';
  };

  const getCategoryColor = (category: string) => {
    const colors: {[key: string]: string} = {
      technical: '#3b82f6',
      programming: '#8b5cf6',
      frontend: '#10b981',
      backend: '#f59e0b',
      database: '#06b6d4',
      cloud: '#ec4899',
    };
    return colors[category] || '#6b7280';
  };

  const exportData = () => {
    if (!result) return;
    const data = { resume: result, jobs, skillGap, roadmap, generatedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `career-analysis-${Date.now()}.json`;
    a.click();
    toast.success('Exported successfully!');
  };

  const toggleRoadmapItem = (step: number) => {
    setRoadmap(prev => prev.map(item => 
      item.step === step ? { ...item, completed: !item.completed } : item
    ));
  };

  const completedCount = roadmap.filter(r => r.completed).length;
  const roadmapProgress = roadmap.length > 0 ? (completedCount / roadmap.length) * 100 : 0;
  const topSkills = result?.skills.slice(0, 8) ?? [];
  const categoryData = result?.skills.reduce<SkillCategoryDatum[]>((acc, skill) => {
    const existing = acc.find(a => a.name === skill.category);
    if (existing) existing.value += 1;
    else acc.push({ name: skill.category, value: 1 });
    return acc;
  }, []) ?? [];

  return (
    <div className={`min-h-screen transition-colors duration-300 ${darkMode ? 'bg-gray-900 text-white' : 'bg-gray-50'}`}>
      <Toaster />
      
      {/* Header */}
      <header className={`sticky top-0 z-50 border-b ${darkMode ? 'bg-gray-900 border-gray-800' : 'bg-white border-gray-200'}`}>
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
                <Rocket className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-blue-600">Career GPS</h1>
                <p className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>AI-Powered Career Platform</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <button onClick={() => setDarkMode(!darkMode)} className={`p-2 rounded-lg ${darkMode ? 'bg-gray-800' : 'bg-gray-100'}`}>
                <Zap className="w-5 h-5" />
              </button>
              {result && (
                <button onClick={exportData} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg">
                  <Download className="w-4 h-4" />
                  Export
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Inputs */}
        <div className="grid md:grid-cols-3 gap-4 mb-8">
          <div className={`rounded-xl p-4 ${darkMode ? 'bg-gray-800' : 'bg-white shadow'}`}>
            <label className="block text-sm font-medium mb-2">Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., New York"
              className={`w-full px-3 py-2 rounded-lg border ${darkMode ? 'bg-gray-700 border-gray-600' : 'bg-gray-50 border-gray-200'}`}
            />
          </div>
          <div className={`rounded-xl p-4 ${darkMode ? 'bg-gray-800' : 'bg-white shadow'}`}>
            <label className="block text-sm font-medium mb-2">Target Job</label>
            <input
              type="text"
              value={targetJob}
              onChange={(e) => setTargetJob(e.target.value)}
              placeholder="e.g., Software Engineer"
              className={`w-full px-3 py-2 rounded-lg border ${darkMode ? 'bg-gray-700 border-gray-600' : 'bg-gray-50 border-gray-200'}`}
            />
          </div>
          <div className={`rounded-xl p-4 ${darkMode ? 'bg-gray-800' : 'bg-white shadow'}`}>
            <label className="block text-sm font-medium mb-2">Experience</label>
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
              className={`w-full px-3 py-2 rounded-lg border ${darkMode ? 'bg-gray-700 border-gray-600' : 'bg-gray-50 border-gray-200'}`}
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
        </div>

        {/* Upload */}
        {!result && (
          <div className={`rounded-2xl p-8 mb-8 ${darkMode ? 'bg-gray-800' : 'bg-white shadow-lg'}`}>
            <div
              {...getRootProps()}
              className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all ${
                isDragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300'
              } ${uploading ? 'opacity-50' : ''}`}
            >
              <input {...getInputProps()} />
              {uploading ? (
                <div className="flex flex-col items-center">
                  <Loader2 className="w-16 h-16 text-blue-500 animate-spin mb-4" />
                  <p className="text-xl font-medium">Analyzing...</p>
                </div>
              ) : (
                <>
                  <Upload className="w-16 h-16 text-blue-500 mx-auto mb-4" />
                  <p className="text-xl font-bold mb-2">Upload your resume</p>
                  <p className="text-gray-500">PDF, image, or TXT files</p>
                </>
              )}
            </div>
          </div>
        )}

        {/* Results */}
        {result && (
          <div className="space-y-6">
            {/* Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { icon: Code, label: 'Skills', value: result.stats.totalSkills },
                { icon: Clock, label: 'Experience', value: `${result.stats.yearsExperience}y` },
                { icon: Award, label: 'Confidence', value: `${result.stats.confidenceScore}%` },
                { icon: Star, label: 'Quality', value: result.extractionQuality }
              ].map((stat, idx) => (
                <div key={idx} className={`rounded-xl p-6 ${darkMode ? 'bg-gray-800' : 'bg-white shadow'}`}>
                  <stat.icon className="w-8 h-8 text-blue-500 mb-2" />
                  <p className="text-2xl font-bold">{stat.value}</p>
                  <p className="text-sm text-gray-500">{stat.label}</p>
                </div>
              ))}
            </div>

            {/* Tabs */}
            <div className={`flex flex-wrap gap-2 p-2 rounded-xl ${darkMode ? 'bg-gray-800' : 'bg-white shadow'}`}>
              {[
                { id: 'overview', icon: Target, label: 'Overview' },
                { id: 'jobs', icon: Briefcase, label: `Jobs (${jobs.length})` },
                { id: 'gap', icon: AlertCircle, label: 'Skill Gap' },
                { id: 'roadmap', icon: MapPin, label: 'Roadmap' },
                { id: 'interview', icon: HelpCircle, label: 'Interview' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as TabId)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium ${
                    activeTab === tab.id
                      ? 'bg-blue-600 text-white'
                      : darkMode ? 'text-gray-400 hover:bg-gray-700' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            {activeTab === 'overview' && (
              <div className="grid lg:grid-cols-5 gap-6">
                <div className={`lg:col-span-3 rounded-xl p-6 ${darkMode ? 'bg-gray-800' : 'bg-white shadow'}`}>
                  <div className="flex items-start justify-between gap-4 mb-6">
                    <div>
                      <h2 className="text-2xl font-bold">Career Fit Overview</h2>
                      <p className={`mt-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                        Targeting {skillGap?.targetJob || targetJob}
                      </p>
                    </div>
                    {skillGap && (
                      <div className="text-right">
                        <p className="text-sm text-gray-500">Readiness</p>
                        <p className="text-3xl font-bold" style={{ color: getScoreColor(skillGap.readinessScore) }}>
                          {skillGap.readinessScore}%
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3 mb-6">
                    <div className={`p-4 rounded-lg ${darkMode ? 'bg-gray-700' : 'bg-blue-50'}`}>
                      <p className="text-sm text-gray-500">Role Family</p>
                      <p className="font-bold capitalize">{skillGap?.roleFamily || 'Tech'}</p>
                    </div>
                    <div className={`p-4 rounded-lg ${darkMode ? 'bg-gray-700' : 'bg-emerald-50'}`}>
                      <p className="text-sm text-gray-500">Matched Skills</p>
                      <p className="font-bold">{skillGap?.hasSkills.length || result.skills.length}</p>
                    </div>
                    <div className={`p-4 rounded-lg ${darkMode ? 'bg-gray-700' : 'bg-amber-50'}`}>
                      <p className="text-sm text-gray-500">Openings Found</p>
                      <p className="font-bold">{jobs.length}</p>
                    </div>
                  </div>

                  <div className="mb-6">
                    <h3 className="font-bold mb-3">Strongest Skills</h3>
                    <div className="flex flex-wrap gap-2">
                      {topSkills.map((skill, idx) => (
                        <span key={idx} className={`px-3 py-2 rounded-lg text-sm font-medium ${darkMode ? 'bg-gray-700' : 'bg-gray-100'}`}>
                          {skill.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  {skillGap?.recommendations?.length ? (
                    <div>
                      <h3 className="font-bold mb-3">Next Best Moves</h3>
                      <div className="space-y-2">
                        {skillGap.recommendations.map((item, idx) => (
                          <div key={idx} className={`flex items-center gap-3 p-3 rounded-lg ${darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
                            <Target className="w-4 h-4 text-blue-500" />
                            <span className="text-sm">{item}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className={`lg:col-span-2 rounded-xl p-6 ${darkMode ? 'bg-gray-800' : 'bg-white shadow'}`}>
                  <h3 className="text-xl font-bold mb-4">Skills Mix</h3>
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie
                        data={categoryData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={78}
                        dataKey="value"
                      >
                        {categoryData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={getCategoryColor(entry.name)} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="mt-4 space-y-2">
                    {categoryData.map((item) => (
                      <div key={item.name} className="flex items-center justify-between text-sm">
                        <span className="capitalize">{item.name}</span>
                        <span className="font-semibold">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'jobs' && (
              <div className="space-y-4">
                {jobs.map((job) => (
                  <div key={job.id} className={`rounded-xl p-6 ${darkMode ? 'bg-gray-800' : 'bg-white shadow'}`}>
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h3 className="text-xl font-bold">{job.title}</h3>
                        <p className="text-gray-500">{job.company}</p>
                      </div>
                      {job.remote && <span className="bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm">Remote</span>}
                    </div>
                    <div className="flex flex-wrap gap-3 text-sm text-gray-500 mb-4">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-4 h-4" />
                        {job.location}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="w-4 h-4" />
                        {job.type}
                      </span>
                      <span>{job.salary}</span>
                    </div>
                    <p className={`${darkMode ? 'text-gray-300' : 'text-gray-600'} mb-4`}>{job.description}</p>
                    <a href={job.applyLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg">
                      View Opening <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'gap' && skillGap && (
              <div className={`rounded-xl p-8 ${darkMode ? 'bg-gray-800' : 'bg-white shadow'}`}>
                <div className="text-center mb-8">
                  <h2 className="text-2xl font-bold mb-2">Skill Gap Analysis</h2>
                  <div className="text-4xl font-bold" style={{ color: getScoreColor(skillGap.readinessScore) }}>
                    {skillGap.readinessScore}%
                  </div>
                  <p className="text-gray-500">Job Readiness</p>
                </div>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="bg-green-50 rounded-xl p-4">
                    <h3 className="font-bold text-green-800 mb-2">Has Skills</h3>
                    <div className="flex flex-wrap gap-2">
                      {skillGap.hasSkills.map((s, i) => (
                        <span key={i} className="bg-green-200 text-green-800 px-3 py-1 rounded-full text-sm">{s}</span>
                      ))}
                    </div>
                  </div>
                  <div className="bg-red-50 rounded-xl p-4">
                    <h3 className="font-bold text-red-800 mb-2">Missing Skills</h3>
                    <div className="flex flex-wrap gap-2">
                      {skillGap.missingSkills.map((s, i) => (
                        <span key={i} className="bg-red-200 text-red-800 px-3 py-1 rounded-full text-sm">{s}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'roadmap' && roadmap.length > 0 && (
              <div className={`rounded-xl p-6 ${darkMode ? 'bg-gray-800' : 'bg-white shadow'}`}>
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-2xl font-bold">Learning Roadmap</h2>
                  <span className="text-2xl font-bold text-blue-600">{roadmapProgress.toFixed(0)}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3 mb-6">
                  <div className="bg-blue-600 h-3 rounded-full transition-all" style={{ width: `${roadmapProgress}%` }} />
                </div>
                <div className="space-y-4">
                  {roadmap.map((item) => (
                    <div key={item.step} className={`flex items-center gap-4 p-4 rounded-xl ${item.completed ? 'bg-green-50' : darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
                      <button
                        onClick={() => toggleRoadmapItem(item.step)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center ${item.completed ? 'bg-green-500 text-white' : 'bg-blue-100 text-blue-600'}`}
                      >
                        {item.completed ? <Check className="w-5 h-5" /> : item.step}
                      </button>
                      <div className="flex-1">
                        <h3 className="font-bold">{item.skill}</h3>
                        <p className="text-sm text-gray-500">{item.estimatedTime} - {item.project}</p>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-xs ${item.priority === 'High' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'}`}>
                        {item.priority}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'interview' && questions.length > 0 && (
              <div className={`rounded-xl p-6 ${darkMode ? 'bg-gray-800' : 'bg-white shadow'}`}>
                <h2 className="text-2xl font-bold mb-4">Interview Questions</h2>
                <div className="space-y-4">
                  {questions.map((q, idx) => (
                    <div key={idx} className={`p-4 rounded-xl border ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
                      <div className="flex items-start gap-3">
                        <span className="w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold">{idx + 1}</span>
                        <div>
                          <p className="font-medium mb-2">{q.q}</p>
                          <span className={`px-3 py-1 rounded-full text-xs ${q.type === 'technical' ? 'bg-blue-100 text-blue-800' : 'bg-green-100 text-green-800'}`}>
                            {q.type}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
