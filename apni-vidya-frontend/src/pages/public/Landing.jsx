import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, ScanLine, ChartNoAxesCombined, MonitorCheck } from 'lucide-react';
import './Landing.css';

const steps = [
  [
    MonitorCheck,
    'Build an assessment',
    'Choose a batch and subject. Import questions, check the answers and set the marking rules for the test.',
  ],
  [
    ScanLine,
    'Run it online or on paper',
    'Schedule a timed test or print multiple paper sets. Scan OMR sheets with a phone and review unclear marks.',
  ],
  [
    ChartNoAxesCombined,
    'Share the results',
    'Publish scores, compare batches and see which topics need another lesson. Students and linked parents can open individual reports.',
  ],
];
export function Landing() {
  return (
    <main className="av-intro">
      <header>
        <strong>
          <GraduationCap size={26} /> Apni Vidya
        </strong>
        <nav>
          <Link to="/login">Sign in</Link>
          <Link to="/signup" className="start">
            Register institute
          </Link>
        </nav>
      </header>
      <section className="av-hero">
        <div>
          <small>ONLINE EXAMS &nbsp; / &nbsp; PAPER EXAMS</small>
          <h1>
            Two ways to test.
            <br />
            <em>One view of progress.</em>
          </h1>
          <p>
            An integrated examination and academic intelligence platform for institutes, combining online
            assessments, smartphone-based OMR evaluation and advanced performance analytics.
          </p>
          <nav>
            <Link to="/signup" className="start">
              Set up your institute →
            </Link>
            <a href="#workflow">How it works</a>
          </nav>
        </div>
        <aside aria-label="Illustration of a paper exam">
          <small>MATHEMATICS &nbsp; · &nbsp; SET B</small>
          <h2>Answer sheet</h2>
          {[2, 1, 3, 0, 1].map((n, i) => (
            <div key={i}>
              <strong>0{i + 1}</strong>
              {['A', 'B', 'C', 'D'].map((l, j) => (
                <span key={j} className={j === n ? 'ink' : ''}>
                  {l}
                </span>
              ))}
            </div>
          ))}
          <footer>Illustrative OMR response pattern</footer>
        </aside>
      </section>
      <section id="workflow">
        {steps.map(([Icon, title, body]) => (
          <article key={title}>
            <Icon color="#2458db" size={28} />
            <h2>{title}</h2>
            <p>{body}</p>
          </article>
        ))}
      </section>
      <footer>
        Apni Vidya &nbsp; · &nbsp; Examination and academic analytics{' '}
        <Link to="/login-admin">Platform administration</Link>
      </footer>
    </main>
  );
}
