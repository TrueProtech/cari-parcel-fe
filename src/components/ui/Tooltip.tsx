import { useState, type ReactNode } from 'react';
import * as T from '@radix-ui/react-tooltip';
import { Icon } from '@/components/Icon';

export const TooltipProvider = ({ children }: { children: ReactNode }) => (
  <T.Provider delayDuration={200}>{children}</T.Provider>
);

export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content className="tip" sideOffset={6} collisionPadding={8}>
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}

/** Small (i) after a card label; hover, focus or tap shows what the card counts. */
export function Hint({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <T.Root open={open} onOpenChange={setOpen}>
      <T.Trigger asChild>
        <button
          type="button"
          className="hint-i"
          aria-label={text}
          onClick={(e) => {
            // Touch has no hover: a tap toggles it (preventDefault stops Radix closing it again).
            e.preventDefault();
            setOpen((o) => !o);
          }}
        >
          <Icon name="info" size={13} strokeWidth={2} />
        </button>
      </T.Trigger>
      <T.Portal>
        <T.Content className="tip" sideOffset={6} collisionPadding={8}>
          {text}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
