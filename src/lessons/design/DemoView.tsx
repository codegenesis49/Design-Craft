import { DesignPicture } from './DesignPicture';
import type { Demo } from './doc';
import { ScenarioText } from './Scenario';

/** What the class sees: the scenario beside the diagram, as a picture. */
export function DemoView({ demo, big = false }: { demo: Demo; big?: boolean }) {
  return (
    <section className={'ds-demo' + (big ? ' large' : '')} aria-label="Your teacher’s diagram">
      {demo.scenario && <ScenarioText scenario={demo.scenario} marked={demo.marks ?? []} />}
      <figure><DesignPicture art={demo.art} type={demo.map_type} labels={demo.labels} frame={demo.frame} />{demo.caption && <figcaption aria-live="polite">{demo.caption}</figcaption>}</figure>
    </section>
  );
}
