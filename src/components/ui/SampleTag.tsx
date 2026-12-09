import { Pill } from './Pill';

/** Marks a form field the backend does not save yet. */
export function SampleTag() {
  return (
    <span title="Not saved by the backend yet">
      <Pill tone="accent" round>
        Not saved
      </Pill>
    </span>
  );
}
