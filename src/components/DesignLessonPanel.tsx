import type { ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Drawer } from '../examprep/ui/Drawer';
import LessonView from '../examprep/ui/LessonView';
import { QuestionArea } from '../homework/Review';
import { lessonPath, type Where } from '../lessons/pages';

export default function DesignLessonPanel({ at, back, onClose, fallback }: { at: Where; back: string; onClose: () => void; fallback: ReactNode }) {
  return (
    <QuestionArea>
      <Drawer title="Read the lesson" back={back} onClose={onClose}>
        <LessonView at={at} fallback={fallback} />
        <p><a href={'#' + lessonPath(at)} target="_blank" rel="noreferrer">Open the whole lesson in a new tab <ArrowUpRight size={15} aria-hidden="true" /></a></p>
      </Drawer>
    </QuestionArea>
  );
}
