import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { home, useLearning } from '../learning/session';
import { Library } from '../learning/Library';
import { LabLink, SectionHeader, tools } from './Catalog';
import { ContactSection } from './Contact';
import smartHome from './assets/iotcraft-smart-home.webp';
import './start.css';

function HeroActions() {
  const { user, visitor } = useLearning();
  if (user || visitor)
    return (
      <Link className="action primary" to={home(user, visitor)}>
        Open your dashboard
      </Link>
    );
  return (
    <>
      <Link className="action primary" to="/register">
        Create an account
      </Link>
      <Link className="action outline" to="/guest/dashboard">
        Continue as guest
      </Link>
    </>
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
            <div className="start-actions">
              <HeroActions />
            </div>
            <p className="start-courses">
              Practice for GCSE Computer Science (J277) and Cambridge National
              in IT (J836).
            </p>
          </div>
          <figure>
            <Link to="/emerging/iot">
              <img
                src={smartHome}
                width={942}
                height={520}
                alt="A 3D smart home in IoTCraft, with sensors in each room linked to a hub"
              />
            </Link>
            <figcaption>
              A smart home built in IoTCraft, with live sensor readings.
            </figcaption>
          </figure>
        </div>
      </div>

      <div className="site-width start-body">
        <section>
          <h2>Explore our tools</h2>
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
