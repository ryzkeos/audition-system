import { Link } from 'react-router-dom';

function Heading() {
  return (
    <div className="landing-heading">
      <h1 className="landing-title">
        Audisys <span>Talent</span>
      </h1>
      <p className="landing-subtitle">Audition and Talent Management System</p>
    </div>
  );
}

export function LandingPage() {
  return (
    <main className="landing">
      <div className="landing-halo" aria-hidden="true" />
      <div className="landing-stage landing-dim">
        <div className="landing-content">
          <Heading />
          <Link to="/login" className="btn landing-cta">
            Get Started
          </Link>
        </div>
      </div>
      <div className="lamp" aria-hidden="true">
        <div className="lamp-box">
          <div className="wall-mask">
            <div className="wall" />
          </div>
          <div className="beam" />
          <div className="lit-mask">
            <div className="lit">
              <div className="landing-content">
                <Heading />
                <span className="btn landing-cta">Get Started</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
