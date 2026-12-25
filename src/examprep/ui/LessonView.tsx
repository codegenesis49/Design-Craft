// The reading for one question, inside the help drawer. Kept in its own file
// so the lesson artwork is only downloaded when somebody opens it.
import { useEffect, useState } from 'react';
import { useLearning } from '../../learning/session';
import { TopicSection } from '../../lessons/TopicBody';
import { lessonFor, type Lesson } from '../content/lesson';
import type { Item } from '../types';

export default function LessonView({ item }: { item: Item }) {
  const { client } = useLearning();
  const [lesson, setLesson] = useState<Lesson | null>();
  useEffect(() => {
    let live = true;
    void lessonFor(client, item).then((l) => live && setLesson(l));
    return () => {
      live = false;
    };
  }, [client, item]);
  if (lesson === undefined) return <p role="status">Opening the lesson…</p>;
  if (!lesson)
    return <p>There is no reading for this question yet. Try the flashcards or a simpler example, and tell your teacher which question it was.</p>;
  return (
    <div className="ep-reading">
      <p className="ep-muted">{lesson.spec} {lesson.title}{lesson.notes ? ' · topic notes' : ''}</p>
      {lesson.section && <TopicSection section={lesson.section} />}
      {lesson.others.length > 0 && (
        <details>
          <summary>Read the rest of this topic</summary>
          {lesson.intro && <p>{lesson.intro}</p>}
          {lesson.others.map((s) => <TopicSection key={s.heading} section={s} />)}
        </details>
      )}
    </div>
  );
}
