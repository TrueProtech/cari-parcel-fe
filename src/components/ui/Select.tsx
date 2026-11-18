import * as RS from '@radix-ui/react-select';
import { Icon } from '@/components/Icon';

export interface Option {
  value: string;
  label: string;
}

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  'aria-label'?: string;
  id?: string;
  size?: 'sm' | 'md';
  invalid?: boolean;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
}

/** Styled select menu (card, 8px-radius items, selected item tinted with a tick) — §5. */
export function Select({ value, onChange, options, size = 'md', invalid, placeholder, className = '', style, ...rest }: SelectProps) {
  // Radix disallows "" as an item value; map it to a sentinel.
  const EMPTY = '__all__';
  const toR = (v: string) => (v === '' ? EMPTY : v);
  const fromR = (v: string) => (v === EMPTY ? '' : v);
  return (
    <RS.Root value={toR(value)} onValueChange={(v) => onChange(fromR(v))}>
      <RS.Trigger
        id={rest.id}
        aria-label={rest['aria-label']}
        aria-invalid={invalid || undefined}
        className={`select-trigger${size === 'sm' ? ' sm' : ''}${invalid ? ' is-invalid' : ''} ${className}`}
        style={style}
      >
        <RS.Value placeholder={placeholder} />
        <RS.Icon>
          <Icon name="chevDown" size={12} strokeWidth={2.4} />
        </RS.Icon>
      </RS.Trigger>
      <RS.Portal>
        <RS.Content className="pop" position="popper" sideOffset={6} align="start">
          <RS.Viewport>
            {options.map((o) => (
              <RS.Item key={o.value} value={toR(o.value)} className="opt">
                <RS.ItemText>{o.label}</RS.ItemText>
                <RS.ItemIndicator>
                  <Icon name="check" size={14} strokeWidth={2.2} />
                </RS.ItemIndicator>
              </RS.Item>
            ))}
          </RS.Viewport>
        </RS.Content>
      </RS.Portal>
    </RS.Root>
  );
}
