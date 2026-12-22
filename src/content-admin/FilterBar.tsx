import { KIND_LABEL } from '../examprep/bank';
import type { ItemKind } from '../examprep/types';
import { STATUS_LABEL, useAdmin } from './api';
import { Select, Text } from './controls';
import { NO_FILTERS, type Filters } from './filters';

export function FilterBar({
  value,
  onChange,
  short,
}: {
  value: Filters;
  onChange: (f: Filters) => void;
  short?: boolean;
}) {
  const { start, course } = useAdmin();
  const set = (p: Partial<Filters>) => onChange({ ...value, ...p });
  const units = start.units.filter((u) => u.course === course);
  const specs = start.specs.filter(
    (s) => s.course === course && (!value.unit || s.unit === value.unit),
  );
  const active = JSON.stringify(value) !== JSON.stringify(NO_FILTERS);
  return (
    <div className="ca-filters" role="search">
      <Text
        label="Search"
        placeholder="Words, ID or tag"
        value={value.text}
        onChange={(text) => set({ text })}
      />
      {units.length > 1 && (
        <Select
          label="Paper"
          none="All"
          value={value.unit}
          options={units.map((u) => [u.id, u.code])}
          onChange={(unit) => set({ unit, spec: '' })}
        />
      )}
      <Select
        label="Specification reference"
        none="All"
        value={value.spec}
        options={specs.map((s) => [s.code, `${s.code} ${s.title}`])}
        onChange={(spec) => set({ spec })}
      />
      <Select
        label="Type"
        none="All"
        value={value.kind}
        options={start.types.map((t) => [
          t.kind,
          KIND_LABEL[t.kind as ItemKind] ?? t.label,
        ])}
        onChange={(kind) => set({ kind })}
      />
      <Select
        label="Status"
        none="All"
        value={value.status}
        options={Object.entries(STATUS_LABEL)}
        onChange={(status) => set({ status })}
      />
      {!short && (
        <Select
          label="Show"
          none="Everything"
          value={value.show}
          options={[
            ['unreviewed', 'Not reviewed yet'],
            ['problems', 'Needs finishing'],
            ['quick', 'Quick Marks'],
            ['protected', 'Exam only'],
            ['unused', 'Not in a paper'],
          ]}
          onChange={(show) => set({ show })}
        />
      )}
      {active && (
        <button
          type="button"
          className="ep-btn ghost small"
          onClick={() => onChange(NO_FILTERS)}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}
