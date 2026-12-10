import * as Popover from '@radix-ui/react-popover';
import { Icon } from '@/components/Icon';
import { useTranslation } from 'react-i18next';

interface Props {
  onCopy?: () => void;
  onExcel?: () => void;
  onPdf?: () => void;
  onPrint?: () => void;
  disabled?: boolean;
}

const excelIcon = (
  <span style={{ color: '#138A4E', display: 'inline-flex' }}>
    <Icon name="excel" size={14} strokeWidth={1.8} />
  </span>
);
const pdfIcon = <Icon name="pdf" size={14} strokeWidth={1.8} />;

/** Table toolbar exports: labelled buttons on desktop, icon-only on phones (Excel + PDF share a Download menu). */
export function ExportActions({ onCopy, onExcel, onPdf, onPrint, disabled }: Props) {
  const { t } = useTranslation();
  const both = onExcel && onPdf;
  const iconBtn = (label: string, icon: React.ReactNode, onClick: () => void) => (
    <button type="button" className="btn btn-sm btn-phone-sq" aria-label={label} onClick={onClick} disabled={disabled}>
      {icon}
      <span className="on-desk">{label}</span>
    </button>
  );
  const deskBtn = (label: string, icon: React.ReactNode, onClick: () => void) => (
    <button type="button" className="btn btn-sm on-desk" onClick={onClick} disabled={disabled}>
      {icon}
      {label}
    </button>
  );

  return (
    <>
      {onCopy && iconBtn(t('actions.copy'), <Icon name="copy" size={14} strokeWidth={1.8} />, onCopy)}
      {both ? (
        <>
          {deskBtn('Excel', excelIcon, onExcel)}
          {deskBtn('PDF', pdfIcon, onPdf)}
          <Popover.Root>
            <Popover.Trigger className="btn btn-sm btn-sq on-phone" aria-label={t('actions.download')} disabled={disabled}>
              <Icon name="download" size={16} strokeWidth={1.8} />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content className="pop" sideOffset={6} align="end" collisionPadding={8}>
                <Popover.Close className="opt" onClick={onExcel}><span className="opt-l">{excelIcon}Excel</span></Popover.Close>
                <Popover.Close className="opt" onClick={onPdf}><span className="opt-l">{pdfIcon}PDF</span></Popover.Close>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </>
      ) : (
        <>
          {onExcel && iconBtn('Excel', excelIcon, onExcel)}
          {onPdf && iconBtn('PDF', pdfIcon, onPdf)}
        </>
      )}
      {onPrint && iconBtn(t('actions.print'), <Icon name="print" size={14} strokeWidth={1.8} />, onPrint)}
    </>
  );
}
