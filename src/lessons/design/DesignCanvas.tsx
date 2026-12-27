// DesignCraft's own editors, for use inside a lesson. The editor owns the
// drawing once it is open: `value` is read when it opens, and again only when
// `version` changes.
import { Suspense, useCallback, useMemo, useRef } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { lazyPart } from '../../shared/updates';
import { SaveWarningContext } from '../../components/builderShared';
import { newRecord, type ArtifactData, type MindMapType, type SavedRecord } from '../../types';
import { EMPTY, tidy, type DesignTool } from './doc';
import './design.css';

const MindMap = lazyPart(() => import('../../components/MindMapBuilder'));
const Flowchart = lazyPart(() => import('../../components/FlowchartBuilder'));
const Layout = lazyPart(() => import('../../components/LayoutBuilder'));
const none = () => {};

export function DesignCanvas({ tool, mapType, brief, value, onChange, version = 0, className = '' }: {
  tool: DesignTool; mapType?: MindMapType | null; brief?: string; value?: ArtifactData | null; onChange?: (a: ArtifactData) => void; version?: number | string; className?: string;
}) {
  const record = useMemo<SavedRecord>(
    () => ({ ...newRecord(tool), supportLevel: 'independent', selectedMindMapType: tool === 'mindmap' ? mapType ?? 'library' : null, artifactData: value ?? EMPTY, customBrief: brief || 'Follow your teacher’s instructions.' }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tool, version, mapType, brief],
  );
  const last = useRef('');
  const opened = useRef<unknown>();
  if (opened.current !== record) { opened.current = record; last.current = JSON.stringify(tidy(record.artifactData ?? EMPTY)); }
  const update = useCallback((patch: Partial<SavedRecord>) => {
    if (!patch.artifactData || !onChange) return;
    const plain = tidy(patch.artifactData);
    const text = JSON.stringify(plain);
    if (text === last.current) return;
    last.current = text;
    onChange(plain);
  }, [onChange]);
  const props = { record, update, onStatus: none };
  return (
    <div className={`ls-design own-scale ds-${tool} ${className}`} {...(onChange ? {} : { inert: '' })}>
      <Suspense fallback={<p role="status">Opening the canvas…</p>}>
        <SaveWarningContext.Provider value="">
          <ReactFlowProvider key={String(version)}>
            {tool === 'mindmap' ? <MindMap key={String(version)} {...props} /> : tool === 'flowchart' ? <Flowchart key={String(version)} {...props} /> : <Layout key={String(version)} moduleId="wireframe" {...props} />}
          </ReactFlowProvider>
        </SaveWarningContext.Provider>
      </Suspense>
    </div>
  );
}
