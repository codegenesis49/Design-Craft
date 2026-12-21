// Maps registered activity ids to the component that renders them, so an
// assignment can embed any lab's activity with the teacher's settings.
import type { ReactNode } from 'react';
import { activity, type ActivityDefinition, type FeedbackPolicy, type MarkResult, type Mode } from '../core/activity';
import { LogicActivity } from '../logic/LogicCraft';
import { SCENARIOS } from '../logic/scenarios';
import { CodeActivity } from '../code/CodeActivity';
import { CODE_ACTIVITIES } from '../code/traffic';
import { ThermostatActivity } from '../embedded/Thermostat';
import { IoTWorkspace } from '../iot/Workspace';
import { GREENHOUSE_SCENARIO, HOME_SCENARIO } from '../iot/scenarios';
import '../embedded/thermostat';
import '../iot/greenhouse';
import { SYSTEMS_RENDERERS } from '../systems/ActivityViews';

export type RenderProps = {
  artefact: any;
  onChange: (a: any) => void;
  mode: Mode;
  feedback: FeedbackPolicy;
  onCheck: (r: MarkResult) => void;
};

const renderers: Record<string, (p: RenderProps) => ReactNode> = {};
for (const s of SCENARIOS) renderers[s.activity.id] = (p) => <LogicActivity scenario={s} {...p} />;
for (const c of CODE_ACTIVITIES) renderers[c.def.id] = (p) => <CodeActivity def={c.def} tests={c.tests} {...p} />;
renderers['embedded.thermostat'] = (p) => <ThermostatActivity {...p} />;
renderers['iot.greenhouse'] = (p) => <IoTWorkspace scenario={GREENHOUSE_SCENARIO} {...p} />;
renderers['iot.smarthome'] = (p) => <IoTWorkspace scenario={HOME_SCENARIO} {...p} />;
for (const [id, view] of Object.entries(SYSTEMS_RENDERERS)) renderers[id] = (p) => view(p);

export const renderActivity = (id: string, p: RenderProps) => renderers[id]?.(p) ?? <p>This activity is not available.</p>;

export const LAB_NAMES: Record<ActivityDefinition['lab'], string> = {
  logiccraft: 'LogicCraft',
  codecraft: 'CodeCraft',
  embedded: 'Embedded Systems Lab',
  iot: 'IoTCraft',
  systemscraft: 'SystemsCraft',
};

export function catalogue() {
  return Object.keys(renderers)
    .map((id) => activity(id)!)
    .filter(Boolean);
}
