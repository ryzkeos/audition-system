import { Link } from 'react-router-dom';

export function LandingPage() {
  return (
    <main className="landing">
      <div className="landing-bg" aria-hidden="true">
        <span className="orb orb-a" />
        <span className="orb orb-b" />
        <span className="orb orb-c" />
        <span className="landing-sweep" />
      </div>
      <div className="landing-content">
        <div className="landing-heading">
          <h1 className="landing-title">Audisys Talent</h1>
          <p className="landing-subtitle">Audition and Talent Management System</p>
        </div>
        <Link to="/login" className="btn landing-cta">
          Get Started
        </Link>
      </div>
    </main>
  );
}
