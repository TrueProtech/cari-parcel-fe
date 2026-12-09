import { Pill } from './Pill';

/** Marks a section the backend does not serve yet; its data is sample (mock) data. */
export function SampleTag() {
  return (
    <span title="Sample data: the backend does not serve this yet">
      <Pill tone="accent" round>
        Sample
      </Pill>
    </span>
  );
}
