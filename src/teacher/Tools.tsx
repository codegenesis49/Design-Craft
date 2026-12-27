// Every lab, project and resource a teacher can open or show, in one place.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, FolderKanban, GraduationCap, Layers, Library, Trophy } from 'lucide-react';
import { classroomEnabled } from '../learning/session';
import { LabGrid } from '../platform/Catalog';
import { CSTopics, useCourse } from '../overview/Course';
import { Revision } from '../overview/Revision';
import { MyActivities } from './MyActivities';
import '../homework/homework.css';
import '../lessons/workspace.css';

export default function Tools() {
  const { cs, selector } = useCourse();
  const [checks, setChecks] = useState(false);
  useEffect(() => { document.title = 'Tools · ITCraft Lab'; }, []);
  const links = [
    [FolderKanban, 'Projects', 'Guided client projects', '/teacher/projects'], [Trophy, 'Challenges', 'SQLCraft and FormCraft challenges', '/teacher/challenges'],
    [GraduationCap, 'ExamPrep', 'Practice, flashcards and exam papers', '/examprep'], [Library, 'Resources', 'Design examples by course', '/teacher/resources'],
    ...(classroomEnabled ? [[Activity, 'Live monitor', 'Class code sessions in progress', '/teacher/live'] as const] : []),
  ] as const;
  return (
    <div className="tw">
      <h1>Tools</h1>
      <MyActivities />
      <section aria-label="Labs"><h2>Craft labs</h2><p>Open a lab to demonstrate it. To set one as work, add it to an assessment or lesson.</p><LabGrid compact /></section>
      <section aria-label="More tools"><h2>Projects and practice</h2><ul className="tw-tools">{links.map(([Icon, name, note, to]) => <li key={name}><Link to={to}><Icon size={24} aria-hidden="true" /><span><b>{name}</b><small>{note}</small></span></Link></li>)}</ul></section>
      <section className="hub" aria-label="Quick questions"><p><button type="button" className="hw-btn" aria-expanded={checks} onClick={() => setChecks(!checks)}><Layers size={16} /> Quick questions by topic</button></p>
        {checks && <>{selector}{cs ? <CSTopics teacher history={{}} /> : <Revision teacher />}</>}</section>
    </div>
  );
}
