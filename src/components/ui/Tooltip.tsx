import type { ReactNode } from 'react';
import * as T from '@radix-ui/react-tooltip';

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
