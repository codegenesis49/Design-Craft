// Optional mission pathways. A mission is a sequence of registered
// activities; XP is awarded for passing them and is shown separately from
// curriculum mastery, which comes from marks against objectives.
import { Link } from 'react-router-dom';
import { Building2, Cone, Lightbulb, Lock, Shield, Sprout, Thermometer, Trophy, type LucideIcon } from 'lucide-react';
import { LabShell } from './shell';
import { activity } from './core/activity';
import { useProgress } from './core/store';
import './logic/scenarios';
import './code/traffic';
import './embedded/thermostat';
import './iot/greenhouse';

type Mission = { title: string; text: string; icon: LucideIcon; activities: string[]; external?: string };

export const SMART_CITY: Mission[] = [
  { title: 'Light up the street', text: 'Construct the correct logic circuit.', icon: Lightbulb, activities: ['logic.streetlight'] },
  { title: 'Control the traffic', text: 'Program a traffic light sequence.', icon: Cone, activities: ['code.traffic-sequence'] },
  { title: 'Keep homes cosy', text: 'Configure an embedded thermostat.', icon: Thermometer, activities: ['embedded.thermostat'] },
  { title: 'Automate the city farm', text: 'Connect sensors and smart devices.', icon: Sprout, activities: ['iot.greenhouse'] },
  { title: 'Secure the network', text: 'Configure a firewall in CyberCraft (practice, not tracked yet).', icon: Shield, activities: [], external: './cybercraft/firewall.html' },
  { title: 'City engineer challenge', text: 'Independent: a sensor junction and a home alarm.', icon: Building2, activities: ['code.traffic-sensor', 'logic.alarm'] },
];

export default function Missions() {
  const { progress } = useProgress();
  const passed = (id: string) => !!progress[id]?.passed;
  const done = SMART_CITY.map((m) => m.activities.length > 0 && m.activities.every(passed));
  const current = done.findIndex((d, i) => !d && !SMART_CITY[i].external);
  const xp = Object.entries(progress).reduce((s, [, p]) => s + (p.passed ? p.max * 10 : 0), 0);
  const count = done.filter(Boolean).length;
  const tracked = SMART_CITY.filter((m) => !m.external).length;
  return (
    <LabShell title="Missions" subtitle="Optional challenge pathways" accent="#f59e0b">
      <div className="lx-hub">
        <section className="ms-path" aria-label="Smart City Engineer pathway">
          <header>
            <Trophy size={26} className="ms-trophy" />
            <div>
              <h1>Smart City Engineer</h1>
              <p>Integrated challenge pathway</p>
            </div>
            <span className="ms-xp">{xp} XP</span>
          </header>
          <ol>
            {SMART_CITY.map((m, i) => {
              const Icon = m.icon;
              const locked = !m.external && current >= 0 && i > current;
              const state = m.external ? 'Practice' : done[i] ? 'Completed' : i === current ? 'Current mission' : 'Locked';
              const first = m.activities[0] ? activity(m.activities[0]) : undefined;
              const body = (
                <>
                  <span className="ms-icon">{locked ? <Lock size={18} /> : <Icon size={18} />}</span>
                  <span className="ms-text">
                    <strong>{m.title}</strong>
                    <small>{m.text}</small>
                  </span>
                  <span className={`ms-state ${state.split(' ')[0].toLowerCase()}`}>{state}</span>
                </>
              );
              return (
                <li key={m.title} className={locked ? 'locked' : ''}>
                  {locked ? (
                    <div className="ms-row">{body}</div>
                  ) : m.external ? (
                    <a className="ms-row" href={m.external}>{body}</a>
                  ) : (
                    <Link className="ms-row" to={(done[i] ? null : m.activities.map((a) => activity(a)!).find((a) => !passed(a.id))?.route) ?? first!.route}>
                      {body}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
          <footer>
            <span>Mission progress</span>
            <strong>
              {count} / {tracked}
            </strong>
            <div className="ms-bar">
              <div style={{ width: `${(100 * count) / tracked}%` }} />
            </div>
            <p>
              Missions unlock in order when every requirement of the previous mission is met. XP is a reward for working systems; your teacher
              measures progress against the learning objectives, not XP. Missions are optional and never timed.
            </p>
          </footer>
        </section>
      </div>
    </LabShell>
  );
}
