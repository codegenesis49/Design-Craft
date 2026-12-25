// The reading for one question or one place in the curriculum, inside a
// drawer. Kept in its own file so the lesson artwork is only downloaded when
// somebody opens it.
import { useEffect, useState, type ReactNode } from 'react';
import { useLearning } from '../../learning/session';
import { keyOf, LessonTerms, TopicSection, TopicSections } from '../../lessons/TopicBody';
import type { Where } from '../../lessons/pages';
import '../../lessons/read.css';
import { lessonAt, lessonFor, type Lesson } from '../content/lesson';
import type { Item } from '../types';

export default function LessonView({ item, at, fallback }: { item?: Item; at?: Where; fallback?: ReactNode }) {
  const { client } = useLearning();
  const [lesson, setLesson] = useState<Lesson | null>();
  const place = at && [at.unit, at.spec, at.section, at.group, at.about].join('|');
  useEffect(() => {
    let live = true;
    void (item ? lessonFor(client, item) : at ? lessonAt(client, at) : Promise.resolve(null)).then((l) => live && setLesson(l));
    return () => {
      live = false;
    };
    // `place` stands for `at`, which is a new object each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, item, place]);
  if (lesson === undefined) return <p role="status">Opening the lesson…</p>;
  if (!lesson)
    return <>{fallback ?? <p>There is no reading for this question yet. Try the flashcards or a simpler example, and tell your teacher which question it was.</p>}</>;
  const { section, others } = lesson;
  return (
    <LessonTerms.Provider value={lesson.terms}>
      <div className="ep-reading">
        <p className="ep-muted">{lesson.spec} {section?.group ?? others[0]?.group ?? lesson.title}{lesson.notes ? ' · topic notes' : ''}</p>
        {section ? <TopicSection section={section} /> : <TopicSections sections={others} />}
        {section && others.length > 0 && (
          <details>
            <summary>Read the rest of this {section.group ? 'lesson' : 'topic'}</summary>
            {lesson.intro && !section.group && <p>{lesson.intro}</p>}
            {others.map((s) => <TopicSection key={keyOf(s)} section={s} />)}
          </details>
        )}
      </div>
    </LessonTerms.Provider>
  );
}
