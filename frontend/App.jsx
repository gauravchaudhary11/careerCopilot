import React, { lazy, Suspense, useEffect, useState } from 'react';
import { request } from './api/client.js';
import Brand from './components/Brand.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import useInterviewAudio from './hooks/useInterviewAudio.js';

const LandingPage = lazy(() => import('./pages/LandingPage.jsx'));
const AuthPage = lazy(() => import('./pages/AuthPage.jsx'));
const OverviewPage = lazy(() => import('./pages/OverviewPage.jsx'));
const ResumeReviewPage = lazy(() => import('./pages/ResumeReviewPage.jsx'));
const JobMatchPage = lazy(() => import('./pages/JobMatchPage.jsx'));
const SkillRoadmapPage = lazy(() => import('./pages/SkillRoadmapPage.jsx'));
const MockInterviewPage = lazy(() => import('./pages/MockInterviewPage.jsx'));
const CareerAssistantPage = lazy(() => import('./pages/CareerAssistantPage.jsx'));

const NAV = [['▦', 'Overview'], ['▤', 'Resume review'], ['⌕', 'Job match'], ['⌁', 'Skill roadmap'], ['◉', 'Mock interview'], ['✳', 'Career assistant']];
const greetingNow = () => { const hour = new Date().getHours(); return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'; };
const intro = {
  'Resume review': 'Get practical feedback on your resume.',
  'Job match': 'See how your experience lines up with the role you want.',
  'Skill roadmap': 'Turn your career goals into manageable learning steps.',
  'Mock interview': 'Practice answering questions in a supportive space.',
  'Career assistant': 'Ask a career question and get a helpful place to start.',
};

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('careerToken') || '');
  const [user, setUser] = useState(null);
  const [publicView, setPublicView] = useState('landing');
  const [theme, setTheme] = useState(() => localStorage.getItem('careerTheme') || 'light');
  const [authMode, setAuthMode] = useState('login');
  const [auth, setAuth] = useState({ name: '', email: '', password: '' });
  const [verificationPending, setVerificationPending] = useState(false);
  const [otp, setOtp] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [active, setActive] = useState('Overview');
  const [file, setFile] = useState(null);
  const [jobFile, setJobFile] = useState(null);
  const [resumeText, setResumeText] = useState('');
  const [jd, setJd] = useState('');
  const [targetRole, setTargetRole] = useState('Frontend Developer');
  const [result, setResult] = useState('');
  const [chat, setChat] = useState('');
  const [messages, setMessages] = useState([]);
  const [answer, setAnswer] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [interviewStarted, setInterviewStarted] = useState(false);
  const [interviewQuestion, setInterviewQuestion] = useState('');
  const [interviewHistory, setInterviewHistory] = useState([]);
  const [interviewFinal, setInterviewFinal] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const [interviewLanguage, setInterviewLanguage] = useState('en-IN');
  const [roadmapData, setRoadmapData] = useState(null);
  const [roadmapLoading, setRoadmapLoading] = useState(false);
  const [greeting, setGreeting] = useState(greetingNow);
  const { listening, toggleRecording, discard } = useInterviewAudio(interviewLanguage);

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('careerTheme', theme); }, [theme]);
  useEffect(() => {
    const refresh = () => setGreeting(greetingNow());
    const timer = window.setInterval(refresh, 60000); window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  useEffect(() => {
    if (!token) { setUser(null); return; }
    request('/me').then(data => setUser(data.user)).catch(() => { localStorage.removeItem('careerToken'); setToken(''); setUser(null); });
  }, [token]);
  useEffect(() => { if (token && active === 'Overview') request('/dashboard').then(setDashboard).catch(e => setError(e.message)); }, [token, active]);
  useEffect(() => {
    if (!token || active !== 'Skill roadmap') return;
    let current = true;
    setRoadmapLoading(true); setError('');
    request('/roadmap').then(async data => {
      if (data.roadmap) return data.roadmap;
      const generated = await request('/roadmap/generate', { method: 'POST', body: JSON.stringify({ targetRole: data.latestMatch?.targetRole || targetRole }) });
      return generated.roadmap;
    }).then(roadmap => { if (current) { setRoadmapData(roadmap); setTargetRole(roadmap.targetRole || targetRole); } })
      .catch(e => { if (current) setError(e.message); }).finally(() => { if (current) setRoadmapLoading(false); });
    return () => { current = false; };
  }, [token, active]);
  useEffect(() => { if (active !== 'Mock interview') { discard(); window.speechSynthesis?.cancel(); setSpeaking(false); } }, [active, discard]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const themeToggle = <ThemeToggle theme={theme} onToggle={() => setTheme(theme === 'light' ? 'dark' : 'light')} />;
  const openAuth = mode => { setAuthMode(mode); setAuth({ name: '', email: '', password: '' }); setVerificationPending(false); setOtp(''); setAuthNotice(''); setError(''); setPublicView('auth'); };
  const signIn = async event => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const data = await request(authMode === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', body: JSON.stringify(auth) });
      if (data.verificationRequired) {
        setVerificationPending(true); setOtp(''); setAuthNotice(data.message || 'A verification code was sent to your email.');
        setAuth(current => ({ ...current, password: '' }));
      } else { localStorage.setItem('careerToken', data.token); setToken(data.token); setUser(data.user); }
    } catch (e) {
      if (e.verificationRequired) setVerificationPending(true);
      setError(e.message);
    } finally { setBusy(false); }
  };
  const verifyEmail = async event => {
    event.preventDefault(); setBusy(true); setError(''); setAuthNotice('');
    try {
      const data = await request('/auth/verify-email', { method: 'POST', body: JSON.stringify({ email: auth.email, code: otp }) });
      if (!data.token) throw new Error(data.message || 'Your email is already verified. Please sign in.');
      localStorage.setItem('careerToken', data.token); setToken(data.token); setUser(data.user); setVerificationPending(false); setOtp('');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const resendVerification = async () => {
    setBusy(true); setError(''); setAuthNotice('');
    try {
      const data = await request('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email: auth.email }) });
      setAuthNotice(data.message || 'If the account needs verification, a new code was sent.'); setOtp('');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const signOut = () => {
    if (!window.confirm('Are you sure you want to log out?')) return;
    localStorage.removeItem('careerToken'); setToken(''); setUser(null); setDashboard(null); setPublicView('landing'); setActive('Overview');
  };
  const navigate = page => { setActive(page); setResult(''); setError(''); };
  const analyzeResume = async (path, body) => {
    setBusy(true); setError(''); setResult('');
    try {
      const data = await request(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body) });
      const analysis = data.analysis;
      setResult(path.includes('job-match')
        ? `Match score: ${analysis.score}%. Matched skills: ${data.matchedSkills.join(', ') || 'none detected'}. Skills to build: ${data.missingSkills.join(', ') || 'no gaps detected'}.`
        : `Resume score: ${analysis.score}/100. Strengths: ${analysis.strengths.join(', ') || 'add more role-specific skills'}. Suggestions: ${analysis.suggestions.join('; ')}.`);
      setDashboard(null);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const submitResume = (resume, role) => { const form = new FormData(); form.append('resume', resume); form.append('targetRole', role); analyzeResume('/analysis/resume-upload', form); };
  const submitJobMatch = data => {
    if (data.file) { const form = new FormData(); form.append('resume', data.file); form.append('jobDescription', data.jd); form.append('targetRole', data.targetRole); analyzeResume('/analysis/job-match-upload', form); }
    else analyzeResume('/analysis/job-match', { resumeText: data.resumeText, jobDescription: data.jd, targetRole: data.targetRole });
  };
  const regenerateRoadmap = async () => {
    setRoadmapLoading(true); setError('');
    try { const data = await request('/roadmap/generate', { method: 'POST', body: JSON.stringify({ targetRole }) }); setRoadmapData(data.roadmap); setDashboard(null); }
    catch (e) { setError(e.message); } finally { setRoadmapLoading(false); }
  };
  const updateRoadmapStatus = async (item, status) => {
    setError('');
    try { const data = await request(`/roadmap/items/${item._id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); setRoadmapData(data.roadmap); setDashboard(null); }
    catch (e) { setError(e.message); }
  };
  const sendMessage = async () => {
    if (!chat.trim()) return;
    const question = chat.trim(); setChat(''); setBusy(true); setError('');
    try { const data = await request('/chat', { method: 'POST', body: JSON.stringify({ message: question }) }); setMessages(items => [...items, { q: question, a: data.reply }]); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const speakQuestion = text => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(text); utterance.lang = interviewLanguage;
    utterance.onstart = () => setSpeaking(true); utterance.onend = () => setSpeaking(false); utterance.onerror = () => setSpeaking(false); window.speechSynthesis.speak(utterance);
  };
  const startInterview = async () => {
    setBusy(true); setError(''); setInterviewHistory([]); setInterviewFinal(null); setAnswer('');
    try { const data = await request('/interview/start', { method: 'POST', body: JSON.stringify({ targetRole, language: interviewLanguage }) }); setInterviewQuestion(data.question); setInterviewStarted(true); speakQuestion(data.question); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const submitInterviewAnswer = async () => {
    if (!answer.trim()) return;
    setBusy(true); setError('');
    try {
      const data = await request('/interview/turn', { method: 'POST', body: JSON.stringify({ targetRole, language: interviewLanguage, question: interviewQuestion, answer, history: interviewHistory }) });
      const turn = { question: interviewQuestion, answer: answer.trim(), feedback: data.feedback, score: data.score };
      setInterviewHistory(history => [...history, turn]); setAnswer('');
      if (data.completed) { setInterviewFinal({ feedback: data.feedback, score: data.score }); setInterviewStarted(false); setInterviewQuestion(''); window.speechSynthesis?.cancel(); }
      else { setInterviewQuestion(data.nextQuestion); speakQuestion(data.nextQuestion); }
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const endInterview = () => { discard(); window.speechSynthesis?.cancel(); setInterviewStarted(false); setInterviewQuestion(''); };
  const recordAnswer = () => toggleRecording({ onTranscript: transcript => setAnswer(value => `${value}${value.trim() ? ' ' : ''}${transcript}`), onBusy: setBusy, onError: setError });

  if (!token && publicView === 'landing') return <Suspense fallback={<div className="auth-page" />}><LandingPage themeToggle={themeToggle} onSignIn={() => openAuth('login')} onRegister={() => openAuth('register')} /></Suspense>;
  if (!token) return <Suspense fallback={<div className="auth-page" />}><AuthPage themeToggle={themeToggle} mode={authMode} auth={auth} setAuth={setAuth} busy={busy} error={error} notice={authNotice} verificationPending={verificationPending} otp={otp} setOtp={setOtp} onSubmit={signIn} onVerify={verifyEmail} onResend={resendVerification} onHome={() => setPublicView('landing')} onSwitch={() => openAuth(authMode === 'login' ? 'register' : 'login')} /></Suspense>;
  if (!user) return <div className="auth-page"><div className="auth-card">Loading your workspace…</div></div>;
  const name = user.name?.split(' ')[0] || 'there';
  const currentNav = NAV.find(item => item[1] === active);
  let page;
  if (active === 'Overview') page = <OverviewPage dashboard={dashboard} setActive={navigate} />;
  if (active === 'Resume review') page = <ResumeReviewPage file={file} setFile={setFile} targetRole={targetRole} setTargetRole={setTargetRole} busy={busy} onAnalyze={submitResume} />;
  if (active === 'Job match') page = <JobMatchPage file={jobFile} setFile={setJobFile} resumeText={resumeText} setResumeText={setResumeText} jd={jd} setJd={setJd} targetRole={targetRole} setTargetRole={setTargetRole} busy={busy} onAnalyze={submitJobMatch} />;
  if (active === 'Skill roadmap') page = <SkillRoadmapPage role={targetRole} setRole={setTargetRole} roadmap={roadmapData} loading={roadmapLoading} onGenerate={regenerateRoadmap} onStatus={updateRoadmapStatus} />;
  if (active === 'Mock interview') page = <MockInterviewPage started={interviewStarted} question={interviewQuestion} history={interviewHistory} final={interviewFinal} answer={answer} setAnswer={setAnswer} listening={listening} speaking={speaking} busy={busy} language={interviewLanguage} setLanguage={setInterviewLanguage} role={targetRole} onStart={startInterview} onSpeak={speakQuestion} onRecord={recordAnswer} onSubmit={submitInterviewAnswer} onEnd={endInterview} onNew={() => { setInterviewFinal(null); setInterviewHistory([]); setAnswer(''); }} />;
  if (active === 'Career assistant') page = <CareerAssistantPage messages={messages} chat={chat} setChat={setChat} busy={busy} onSend={sendMessage} />;
  return <div className="app"><aside className="sidebar"><Brand /><div className="workspace-label">WORKSPACE</div><nav>{NAV.map(([icon, label]) => <button key={label} className={active === label ? 'nav active' : 'nav'} onClick={() => navigate(label)}><span className="nav-icon">{icon}</span>{label}{label === 'Career assistant' && <span className="new">NEW</span>}</button>)}</nav><div className="sidebar-bottom"><div className="help-card"><div className="help-icon">✦</div><strong>Your next role starts here</strong><p>Small steps make a big difference. Keep your profile up to date.</p><button onClick={() => navigate('Resume review')}>Review my resume <span>→</span></button></div><div className="user"><div className="avatar">{name.slice(0, 1).toUpperCase()}</div><div><strong>{user.name}</strong><small>{user.email}</small></div><button className="signout" onClick={signOut}>Log out</button></div></div></aside>
    <main className="main"><header className="topbar"><div className="crumb">Workspace <span>/</span> <b>{active}</b></div><div className="top-actions"><span className="date">Career workspace</span>{themeToggle}<div className="avatar mini">{name.slice(0, 1).toUpperCase()}</div></div></header><div className="content"><div className="welcome-row"><div><div className="eyebrow">YOUR CAREER, IN FOCUS</div><h1>{active === 'Overview' ? `${greeting}, ${name}` : active}</h1><p className="subhead">A clear plan today can bring your next opportunity closer.</p></div><button className="primary" onClick={() => navigate('Resume review')}>＋ <span>New analysis</span></button></div>
      {error && <div className="inline-error page-error">{error}</div>}
      {active === 'Overview' ? <Suspense fallback={<div className="panel">Loading overview…</div>}>{page}</Suspense> : <section className="panel tool-panel"><div className="tool-intro"><span className="tool-badge">{currentNav?.[0]}</span><div><h2>{active}</h2><p>{intro[active]}</p></div></div><Suspense fallback={<div className="panel">Loading {active.toLowerCase()}…</div>}>{page}</Suspense>{result && <div className="result"><b>✦ &nbsp;Your personalized feedback</b><p>{result}</p><button onClick={() => setResult('')}>Dismiss</button></div>}</section>}
    </div></main></div>;
}
