import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, ChartNoAxesCombined, Check, CirclePlay, Menu,
  MonitorCheck, RotateCcw, ScanLine, X, Layers, Target, Trophy, Gauge, TrendingUp,
} from 'lucide-react'
import '@fontsource-variable/plus-jakarta-sans'
import { ExamIllustration } from './ExamIllustration'
import './Public.css'
import './Landing.css'

function Brand() {
  return <a className="av-brand" href="#top"><img src="/favicon.svg" width="52" height="36" alt="" />Apni Vidya</a>
}

function Start() {
  return <a className="av-action" href="/signup">Get started <ArrowRight size={18} /></a>
}

function Header() {
  const [open, setOpen] = useState(false)
  const toggle = useRef(null)
  return <header onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      setOpen(false)
      toggle.current.focus()
    }
  }} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <div className="av-wrap av-bar">
      <Brand />
      <button type="button" className="av-menu" ref={toggle} aria-controls="av-links"
        aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>
        {open ? <X /> : <Menu />}
      </button>
      <nav id="av-links" aria-label="Main" data-open={open} onClick={() => setOpen(false)}>
        <a href="#features">Features</a><a href="#workflow">How it works</a>
        <a href="#analytics">Analytics</a><a href="#pricing">Pricing</a>
        <Start />
      </nav>
      <div className="av-access"><a href="/login">Sign in</a><Start /></div>
    </div>
  </header>
}

const features = [
  [MonitorCheck, 'Computer-based tests', 'Run timed CBT exams with automatic marking and answer review.'],
  [ScanLine, 'OMR evaluation', 'Scan printed answer sheets on a phone and check unclear marks.'],
  [ChartNoAxesCombined, 'Student analytics', 'Track scores, compare results and see which topics need work.'],
]

function Hero() {
  return <>
    <section className="av-hero">
      <div className="av-wrap av-lead">
        <div className="av-copy">
          <div className="av-kicker"><Layers size={17} /> Exam platform for institutes</div>
          <h1>Mock Tests.<br/><span>Deeper insights.</span></h1>
          <p>Run online CBT and offline OMR exams in one place. Give every student a clear view of their performance and what to practise next.</p>
          <div className="av-actions"><Start /><a className="av-secondary" href="#workflow"><CirclePlay size={21}/> Try the demo</a></div>
        </div>
        <div className="av-art">
          <div className="av-orbit" />
          <ExamIllustration />
        </div>
      </div>
    </section>
    <section id="features" className="av-wrap av-features" aria-label="Features">
      {features.map(([Icon, title, body]) => <article key={title}>
        <div className="av-symbol"><Icon size={27} /></div>
        <div><h3>{title}</h3><p>{body}</p></div>
      </article>)}
    </section>
  </>
}

const quiz = [
  ['What is 25% of 80?', [10, 20, 30, 40], 1],
  ['Solve 3x + 2 = 14.', [1, 2, 3, 4], 3],
  ['What is the square root of 81?', [9, 18, 27, 36], 0],
  ['What is the mean of 4, 8 and 12?', [4, 6, 8, 10], 2],
  ['What is 7 × 6?', [35, 42, 48, 56], 1],
]
function Workflow() {
  const [online, setOnline] = useState(true)
  const [answers, setAnswers] = useState({})
  const [page, setPage] = useState(0)
  const correct = quiz.filter((q, i) => answers[i] === q[2]).length
  const attempted = Object.values(answers).filter(a => a != null).length
  function options(i) {
    return <div className="av-choices" role="group" aria-label={'Question ' + (i + 1)}>
      {quiz[i][1].map((v,j) => <button key={v} aria-pressed={answers[i] === j}
        onClick={() => setAnswers({ ...answers, [i]: answers[i] === j ? null : j })}>
        {'ABCD'[j]}{online && <span>{v}</span>}
      </button>)}
      <span>{answers[i] != null && (answers[i] === quiz[i][2] ? <Check aria-label="Correct" color="#028360" /> : <X aria-label="Incorrect" color="#d52c49" />)}</span>
    </div>
  }
  return <section id="workflow" className="av-band">
    <div className="av-wrap av-pair" id="demo">
      <div>
        <div className="av-label">How it works</div>
        <h2>One mock test.<br/>Two ways to take it.</h2>
        <div className="av-switch">
          <button aria-pressed={online} onClick={() => setOnline(true)}><MonitorCheck size={19}/> Online CBT</button>
          <button aria-pressed={!online} onClick={() => setOnline(false)}><ScanLine size={19}/> Offline OMR</button>
        </div>
        <p>{online ? 'Set an exam window, duration and marking rules. Students sign in, answer on screen and submit for grading.' :
          'Print paper sets and personalised answer sheets. Scan the sheets with a smartphone, review unclear marks and publish the results.'}</p>
        <p>Try five sample questions. Select an answer again to clear it. Switch formats to see the same answers carry over.</p>
      </div>
      <div className="av-demo">
        <div className="av-row"><h3>{online ? 'CBT' : 'OMR'} demo</h3>
          <button onClick={() => { setAnswers({}); setPage(0) }}><RotateCcw size={15} /> Reset</button>
        </div>
        {online ? <>
          <div className="av-pages">{quiz.map((q,i) => <button key={i} onClick={() => setPage(i)}
            aria-label={'Question ' + (i+1)} aria-current={page===i?'step':undefined} data-done={answers[i]!=null}>{i+1}</button>)}</div>
          <h3>{quiz[page][0]}</h3>{options(page)}
        </> : quiz.map(([q,values],i) => <div key={i} className="av-sheet-row">
          <div><b>{i+1}. {q}</b><small>{values.map((v,j) => 'ABCD'[j]+') '+v).join('　')}</small></div>{options(i)}
        </div>)}
        <div className="av-tally" aria-live="polite" aria-atomic="true">
          <span><strong>{correct}</strong>Correct</span>
          <span><strong>{attempted - correct}</strong>Incorrect</span>
          <span><strong>{5 - attempted}</strong>Blank</span>
          <span><strong>{correct}/5</strong>Score</span>
        </div>
      </div>
    </div>
  </section>
}

function Analytics() {
  return <section className="av-wrap av-pair" id="analytics">
    <div>
      <div className="av-label">Student Analytics</div>
      <h2>What’s behind the score?</h2>
      <p>Students, teachers and linked parents can open a published report to review each answer and plan the next practice session.</p>
      <dl>{[
        [Gauge, 'Accuracy & Speed', 'See how many attempts were correct and the average time per question on timed CBT exams.'],
        [Trophy, 'Rankings & Comparison', 'Check the exam rank and compare scores with other students on the same test.'],
        [TrendingUp, 'Progress & Readiness', 'Follow recent results in the same subject, with more weight on newer scores.'],
        [Target, 'Strengths, Weaknesses & Guidance', 'Find topics to revisit and get specific practice suggestions from missed questions.'],
      ].map(([Icon, label, body]) => <div key={label}><dt><Icon size={20}/>{label}</dt><dd>{body}</dd></div>)}</dl>
    </div>
    <figure className="av-example">
      <div className="av-row"><h3>Performance</h3><small>Sample report</small></div>
      <p>Mathematics · CBT</p>
      <div className="av-row"><strong>43 / 50</strong><b>86% score</b></div>
      <div className="av-bars">{[62,72,68,80,86].map((n,i) => <div key={i}>
        <b>{n}%</b><span style={{height:n+'%'}}/><small>Test {i+1}</small>
      </div>)}</div>
      <h3>Guidance</h3><p>Start with fractions. You missed three of the four questions on this topic. Redo those three before your next test.</p>
    </figure>
  </section>
}

export function Landing() {
  useEffect(() => {
    const anchor = window.location.hash.slice(1)
    if (anchor) document.getElementById(anchor === 'reports' ? 'analytics' : anchor)?.scrollIntoView({ behavior: 'instant' })
  }, [])
  return <div className="av-home" id="top">
    <a href="#content" className="av-skip">Skip to content</a>
    <Header />
    <main id="content">
      <Hero />
      <Workflow />
      <Analytics />
      <section id="solutions" className="av-band">
        <div className="av-wrap av-features" aria-label="Who uses Apni Vidya">
          <article><div><h3>Institute owners</h3><p>Compare participation and results across batches.</p></div></article>
          <article><div><h3>Teachers</h3><p>Review responses and choose topics to revisit in class.</p></div></article>
          <article><div><h3>Students and parents</h3><p>Follow published scores and use the report to plan revision together.</p></div></article>
        </div>
      </section>
      <section id="pricing"><div className="av-wrap av-row">
        <div><h2>Start with a 7-day free trial.</h2><p>Institute pricing starts at ₹80 per student per month after the trial.</p></div>
        <Start />
      </div></section>
    </main>
    <footer><div className="av-wrap av-bar">
      <div>
        <Brand />
        <small>© {new Date().getFullYear()} Apni Vidya · Agartala, Tripura, India</small>
      </div>
      <nav aria-label="Footer">
        <a href="#analytics">Analytics</a><a href="/login">Sign in</a>
        <a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Service</a>
        <a href="mailto:apnividya.in@gmail.com">Contact support</a>
        <a href="https://www.linkedin.com/company/apnividya/">LinkedIn</a>
      </nav>
    </div></footer>
  </div>
}
