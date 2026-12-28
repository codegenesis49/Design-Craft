import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../celebrate/motion';
import { PlayerName } from './Character';
import type { GiftKind } from './gifts';
import { AVATARS, avatarOf, isAvatar, type Look } from './look';

const load = () => import('./gifts3d');
/** Fetches the 3D part and its star early, so a celebration starts on time. */
export const preloadGifts = (look?: Look) =>
  void load()
    .then(async (): Promise<unknown> => {
      if (!look || !isAvatar(look)) return;
      const { fetchModel, isModelled } = await import('./models/rig');
      if (isModelled(look)) return fetchModel(look, false);
      const { fetchAvatar } = await import('./puppets');
      return fetchAvatar(AVATARS[avatarOf(look)].id);
    })
    .catch(() => undefined);

/**
 * A full-screen 3D celebration that plays once over the page. It never takes
 * taps, so the quiz carries on underneath, and it stays away entirely when
 * the device asks for less motion. The same news is always on the page too.
 */
export default function Gift({
  kind,
  look,
  name,
  title,
  delay = 0,
  onStart,
}: {
  kind: GiftKind;
  look: Look;
  name: string;
  title: string;
  delay?: number;
  onStart?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<'waiting' | 'playing' | 'over'>('waiting');
  const started = useRef(onStart);
  started.current = onStart;
  // The celebration belongs to the look it began with.
  const star = useRef(look);
  useEffect(() => {
    if (reduced) return;
    let stop: (() => void) | undefined;
    let gone = false;
    const timer = window.setTimeout(() => {
      load()
        .then(({ playGift }) => {
          if (gone || !box.current) return;
          stop = playGift(box.current, kind, star.current, () => setPhase('over'), () => {
            setPhase('playing');
            started.current?.();
          });
        })
        // No 3D on this computer: the message on the page is enough.
        .catch(() => !gone && setPhase('over'));
    }, delay);
    return () => {
      gone = true;
      window.clearTimeout(timer);
      stop?.();
    };
  }, [kind, delay, reduced]);
  if (reduced || phase === 'over') return null;
  // Outside the page's own boxes, so nothing trims it; inside the stage when
  // that fills the screen, because nothing else is visible then.
  return createPortal(
    <div className="gift" data-kind={kind} data-playing={phase === 'playing' || undefined} aria-hidden="true">
      <div className="gift-stage" ref={box} />
      {phase === 'playing' && (
        <p className="gift-label">
          <strong>
            <PlayerName look={look}>{name}</PlayerName>
          </strong>
          <span>{title}</span>
        </p>
      )}
    </div>,
    document.fullscreenElement ?? document.body,
  );
}
