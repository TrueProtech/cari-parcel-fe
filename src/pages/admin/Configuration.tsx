import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/layout/AppShell';
import { StorageRulesBar } from '@/components/config/StorageRulesBar';
import { CategoryGrid } from '@/components/config/CategoryGrid';

export default function Configuration() {
  const { t } = useTranslation('config');
  return (
    <>
      <PageHeader title={t('title')} />
      <StorageRulesBar />
      <CategoryGrid />
    </>
  );
}
