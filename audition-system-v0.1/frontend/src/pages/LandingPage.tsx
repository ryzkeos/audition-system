import { Link } from 'react-router-dom';

const RINGS = [0, 1, 2, 3, 4];

export function LandingPage() {
  return (
    <main className="landing">
      <div className="landing-bg" aria-hidden="true">
        <span className="landing-spot" />
        <div className="landing-rings">
          {RINGS.map((i) => (
            <span key={i} className="ring" style={{ animationDelay: `${i * -9}s` }} />
          ))}
        </div>
      </div>
      <div className="landing-content">
        <div className="landing-heading">
          <h1 className="landing-title">
            Audisys <span>Talent</span>
          </h1>
          <p className="landing-subtitle">Audition and Talent Management System</p>
        </div>
        <Link to="/login" className="btn landing-cta">
          Get Started
        </Link>
      </div>
    </main>
  );
}
