import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import {
  addMonths, endOfMonth, endOfWeek, format, isAfter, isBefore, isSameDay, isSameMonth,
  isToday, startOfMonth, startOfWeek, eachDayOfInterval, setMonth,
} from 'date-fns';
import { Icon } from '@/components/Icon';

export interface DateRange {
  start: Date;
  end: Date;
}

/** Display format used across the design: "Sep 28, 2026". */
export const fmtDate = (d: Date) => format(d, 'MMM d, yyyy');
/** Format sent to the API as startDate / endDate / date (unchanged from live). */
export const toApiDate = (d: Date) => format(d, 'yyyy-MM-dd');

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type Props =
  | { mode: 'range'; value: DateRange; onChange: (v: DateRange) => void; 'aria-label'?: string }
  | { mode: 'single'; value: Date; onChange: (v: Date) => void; 'aria-label'?: string };

/** One field with a calendar icon that opens the calendar popover (§5 Date field). */
export function DateField(props: Props) {
  const [open, setOpen] = useState(false);
  const label = props['aria-label'] ?? (props.mode === 'range' ? 'Date range' : 'Date');

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="drange num" aria-label={`${label}: ${describe(props)}`}>
        <Icon name="calendar" size={15} strokeWidth={1.8} />
        {props.mode === 'range' ? (
          <>
            <span>{fmtDate(props.value.start)}</span>
            <span className="sep">-</span>
            <span>{fmtDate(props.value.end)}</span>
          </>
        ) : (
          <span>{fmtDate(props.value)}</span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="pop" style={{ padding: 0 }} sideOffset={6} align="start" collisionPadding={8}>
          {open && <Calendar {...props} onClose={() => setOpen(false)} />}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function describe(p: Props) {
  return p.mode === 'range' ? `${fmtDate(p.value.start)} to ${fmtDate(p.value.end)}` : fmtDate(p.value);
}

function Calendar(props: Props & { onClose: () => void }) {
  const initial = props.mode === 'range' ? props.value.start : props.value;
  const [view, setView] = useState(startOfMonth(initial));
  const [monthGrid, setMonthGrid] = useState(false);
  // Draft selection; committed on OK.
  const [start, setStart] = useState<Date | null>(initial);
  const [end, setEnd] = useState<Date | null>(props.mode === 'range' ? props.value.end : null);

  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(view)), end: endOfWeek(endOfMonth(view)) });

  const pick = (d: Date) => {
    if (props.mode === 'single') return setStart(d);
    if (!start || end) {
      setStart(d);
      setEnd(null);
    } else if (isBefore(d, start)) {
      setEnd(start);
      setStart(d);
    } else {
      setEnd(d);
    }
  };

  const complete = props.mode === 'single' ? !!start : !!start && !!end;
  const summary =
    props.mode === 'single'
      ? start ? fmtDate(start) : ''
      : start ? `${fmtDate(start)} – ${end ? fmtDate(end) : '…'}` : '';

  const ok = () => {
    if (!complete || !start) return;
    if (props.mode === 'range') props.onChange({ start, end: end! });
    else props.onChange(start);
    props.onClose();
  };

  return (
    <div className="cal">
      <div className="cal-h">
        <button type="button" className="cal-my" aria-expanded={monthGrid} onClick={() => setMonthGrid((m) => !m)}>
          {format(view, 'MMMM yyyy')}
          <Icon name="chevRight" size={16} strokeWidth={2.2} />
        </button>
        <div className="cal-navs">
          <button type="button" className="cal-nav" aria-label={monthGrid ? 'Previous year' : 'Previous month'} onClick={() => setView((v) => addMonths(v, monthGrid ? -12 : -1))}>
            <Icon name="chevLeft" size={18} strokeWidth={2} />
          </button>
          <button type="button" className="cal-nav" aria-label={monthGrid ? 'Next year' : 'Next month'} onClick={() => setView((v) => addMonths(v, monthGrid ? 12 : 1))}>
            <Icon name="chevRight" size={18} strokeWidth={2} />
          </button>
        </div>
      </div>

      {monthGrid ? (
        <div className="cal-mgrid">
          {MONTHS.map((m, i) => (
            <button
              key={m}
              type="button"
              className={`cal-m${view.getMonth() === i ? ' cur' : ''}`}
              onClick={() => {
                setView(setMonth(view, i));
                setMonthGrid(false);
              }}
            >
              {m}
            </button>
          ))}
        </div>
      ) : (
        <div className="cal-grid" role="grid" aria-label={format(view, 'MMMM yyyy')}>
          {WEEKDAYS.map((w) => (
            <span key={w} className="cal-wd">{w}</span>
          ))}
          {days.map((d) => {
            if (!isSameMonth(d, view)) return <span key={d.toISOString()} />;
            const isS = props.mode === 'range' && start && isSameDay(d, start);
            const isE = props.mode === 'range' && end && isSameDay(d, end);
            const one = props.mode === 'single' && start && isSameDay(d, start);
            const inRange = props.mode === 'range' && start && end && isAfter(d, start) && isBefore(d, end);
            // Range with only a start: show it as single filled circle.
            const sOnly = isS && !end;
            const cls = ['cal-d', isToday(d) && 'today', inRange && 'in', isS && !sOnly && 's', isE && 'e', (one || sOnly) && 'one']
              .filter(Boolean).join(' ');
            return (
              <button key={d.toISOString()} type="button" className={cls} onClick={() => pick(d)} aria-pressed={!!(isS || isE || one)} aria-label={fmtDate(d)}>
                <span>{d.getDate()}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="cal-ft">
        <small className="num">{summary}</small>
        <div>
          <button type="button" className="cal-tb" onClick={props.onClose}>Cancel</button>
          <button type="button" className="cal-tb" onClick={ok} disabled={!complete}>OK</button>
        </div>
      </div>
    </div>
  );
}

/** Month or year picker in the same field + popover style (Daily Report "Period" for Monthly / Yearly). */
export function PeriodField({ mode, value, onChange, 'aria-label': ariaLabel = 'Period' }: {
  mode: 'month' | 'year';
  value: Date;
  onChange: (d: Date) => void;
  'aria-label'?: string;
}) {
  const [open, setOpen] = useState(false);
  const shown = mode === 'month' ? format(value, 'MMM yyyy') : format(value, 'yyyy');
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="drange num" aria-label={`${ariaLabel}: ${shown}`}>
        <Icon name="calendar" size={15} strokeWidth={1.8} />
        <span>{shown}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="pop" style={{ padding: 0 }} sideOffset={6} align="start" collisionPadding={8}>
          {open && <PeriodGrid mode={mode} value={value} onChange={onChange} onClose={() => setOpen(false)} />}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function PeriodGrid({ mode, value, onChange, onClose }: { mode: 'month' | 'year'; value: Date; onChange: (d: Date) => void; onClose: () => void }) {
  const [sel, setSel] = useState(value);
  // Month mode pages by year; year mode pages by 12-year blocks.
  const [viewYear, setViewYear] = useState(mode === 'month' ? value.getFullYear() : value.getFullYear() - (value.getFullYear() % 12));
  const step = mode === 'month' ? 1 : 12;
  const heading = mode === 'month' ? String(viewYear) : `${viewYear} – ${viewYear + 11}`;
  const cells =
    mode === 'month'
      ? MONTHS.map((m, i) => ({ label: m, date: new Date(viewYear, i, 1), cur: sel.getFullYear() === viewYear && sel.getMonth() === i }))
      : Array.from({ length: 12 }, (_, i) => ({ label: String(viewYear + i), date: new Date(viewYear + i, 0, 1), cur: sel.getFullYear() === viewYear + i }));
  return (
    <div className="cal">
      <div className="cal-h">
        <span className="cal-my" style={{ cursor: 'default' }}>{heading}</span>
        <div className="cal-navs">
          <button type="button" className="cal-nav" aria-label="Previous" onClick={() => setViewYear((y) => y - step)}>
            <Icon name="chevLeft" size={18} strokeWidth={2} />
          </button>
          <button type="button" className="cal-nav" aria-label="Next" onClick={() => setViewYear((y) => y + step)}>
            <Icon name="chevRight" size={18} strokeWidth={2} />
          </button>
        </div>
      </div>
      <div className="cal-mgrid">
        {cells.map((c) => (
          <button key={c.label} type="button" className={`cal-m${c.cur ? ' cur' : ''}`} aria-pressed={c.cur} onClick={() => setSel(c.date)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="cal-ft">
        <small className="num">{mode === 'month' ? format(sel, 'MMMM yyyy') : format(sel, 'yyyy')}</small>
        <div>
          <button type="button" className="cal-tb" onClick={onClose}>Cancel</button>
          <button type="button" className="cal-tb" onClick={() => { onChange(sel); onClose(); }}>OK</button>
        </div>
      </div>
    </div>
  );
}
