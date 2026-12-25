import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { home, useLearning } from '../learning/session';
import { Library } from '../learning/Library';
import { LabLink, SectionHeader, tools } from './Catalog';
import { ContactSection } from './Contact';
import smartHome from './assets/iotcraft-smart-home.webp';
import './start.css';

// Signing in, creating an account and the signed-in dashboard are always in
// the header, so the hero offers only what the header does not.
function HeroActions() {
  const { user, visitor } = useLearning();
  if (user) return null;
  return (
    <div className="start-actions">
      <Link
        className="action primary"
        to={visitor ? home(null, visitor) : '/guest/dashboard'}
      >
        {visitor ? 'Open your dashboard' : 'Start as a guest'}
      </Link>
    </div>
  );
}

export function LandingPage() {
  return (
    <>
      <div className="start-hero">
        <div className="site-width">
          <div className="start-intro">
            <h1>Learn computing by building.</h1>
            <p>
              Write code, query databases, wire up circuits and run networks in
              your browser. Then use those skills together in guided projects
              built around a client brief.
            </p>
            <HeroActions />
            <p className="start-courses">
              Practice for GCSE Computer Science (J277) and Cambridge National
              in IT (J836).
            </p>
          </div>
          <figure>
            <img
              src={smartHome}
              width={942}
              height={520}
              alt="A 3D smart home in IoTCraft, with sensors in each room linked to a hub"
            />
            <figcaption>
              A smart home built in IoTCraft, with live sensor readings.
            </figcaption>
          </figure>
        </div>
      </div>

      <div className="site-width start-body">
        <section>
          <SectionHeader title="Explore our tools" />
          <div className="tool-grid">
            {tools.map(({ name, icon: Icon, accent, description, url }) => (
              <LabLink
                key={name}
                className="panel tool-card"
                style={{ '--accent': accent } as CSSProperties}
                url={url ?? '/labs'}
              >
                <span className="lab-icon">
                  <Icon size={22} aria-hidden />
                </span>
                <span>
                  <h3>{name}</h3>
                  <p>{description}</p>
                </span>
                <ArrowRight className="tool-arrow" size={18} aria-hidden />
              </LabLink>
            ))}
          </div>
        </section>

        <section>
          <SectionHeader title="Featured projects">
            <Link to="/projects">View all projects</Link>
          </SectionHeader>
          <Library />
        </section>

        <ContactSection />
      </div>
    </>
  );
}
