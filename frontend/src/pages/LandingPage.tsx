import { useEffect } from 'react';
import { Link } from 'react-router-dom';

const CURSIVES = ['Dancing Script', 'Pacifico', 'Satisfy', 'Courgette', 'Kaushan Script'];

function Heading({ shine = false }: { shine?: boolean }) {
  return (
    <div className="landing-heading">
      <div className="landing-titlewrap">
        <h1 className="landing-title">
          Audisys <span>Talent</span>
        </h1>
        {shine ? (
          <p className="landing-title landing-shine">
            Audisys <span>Talent</span>
          </p>
        ) : null}
      </div>
      <p className="landing-subtitle">Audition and Talent Management System</p>
    </div>
  );
}

export function LandingPage() {
  useEffect(() => {
    for (const family of CURSIVES) void document.fonts.load(`1em '${family}'`, 'TALENT');
  }, []);

  return (
    <main className="landing">
      <div className="landing-halo" aria-hidden="true" />
      <div className="landing-floor" aria-hidden="true">
        <div className="landing-pool" />
      </div>
      <div className="landing-stage landing-dim">
        <div className="landing-content">
          <Heading />
          <Link to="/dashboard" className="btn landing-cta">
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
                <Heading shine />
                <span className="btn landing-cta">Get Started</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="landing-dust" aria-hidden="true" />
      <div className="landing-footlights" aria-hidden="true" />
      <div className="landing-curtain landing-curtain-left" aria-hidden="true" />
      <div className="landing-curtain landing-curtain-right" aria-hidden="true" />
      <div className="landing-valance" aria-hidden="true" />
    </main>
  );
}
