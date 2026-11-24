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
        <h1 className="landing-title">AudiSys</h1>
        <Link to="/login" className="btn landing-cta">
          Log In / Register
        </Link>
      </div>
    </main>
  );
}
