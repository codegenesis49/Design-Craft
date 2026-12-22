// Unit > specification reference > sub-topic, always kept consistent.
import { useAdmin } from './api';
import { Select } from './controls';

export type Placed = {
  unit?: string;
  topic: string;
  subtopic: string;
  spec?: string;
};
export function PlaceFields({
  value,
  onChange,
}: {
  value: Placed;
  onChange: (v: Required<Placed>) => void;
}) {
  const { start, course } = useAdmin();
  const units = start.units.filter((u) => u.course === course);
  const unit = value.unit ?? units[0]?.id ?? '';
  const specs = start.specs.filter((s) => s.unit === unit);
  const topic = start.topics.find((t) => t.id === value.topic);
  const at = (unit: string, code?: string) => {
    const list = start.specs.filter((s) => s.unit === unit);
    const spec = list.find((s) => s.code === code) ?? list[0];
    const next = start.topics.find((t) => t.id === spec?.topic);
    onChange({
      unit,
      spec: spec?.code ?? '',
      topic: next?.id ?? '',
      subtopic:
        next?.id === value.topic
          ? value.subtopic
          : (next?.subtopics[0]?.id ?? ''),
    });
  };
  return (
    <>
      {units.length > 1 && (
        <Select
          label="Unit or paper"
          value={unit}
          options={units.map((u) => [u.id, `${u.code} ${u.title}`])}
          onChange={(u) => at(u)}
        />
      )}
      <Select
        label="Specification reference"
        value={value.spec}
        options={specs.map((s) => [s.code, `${s.code} ${s.title}`])}
        onChange={(s) => at(unit, s)}
      />
      <Select
        label="Sub-topic"
        value={value.subtopic}
        options={(topic?.subtopics ?? []).map((s) => [
          s.id,
          s.code ? `${s.code} ${s.title}` : s.title,
        ])}
        onChange={(s) =>
          onChange({
            unit,
            spec: value.spec ?? '',
            topic: value.topic,
            subtopic: s,
          })
        }
      />
    </>
  );
}
export function firstPlace(
  start: ReturnType<typeof useAdmin>['start'],
  course: string,
  spec?: string,
  unit?: string,
) {
  const s =
    start.specs.find(
      (x) =>
        x.course === course &&
        (!spec || x.code === spec) &&
        (!unit || x.unit === unit),
    ) ?? start.specs.find((x) => x.course === course);
  const t = start.topics.find((x) => x.id === s?.topic);
  return {
    unit: s?.unit ?? '',
    topic: t?.id ?? '',
    subtopic: t?.subtopics[0]?.id ?? '',
    spec: s?.code ?? '',
  };
}
