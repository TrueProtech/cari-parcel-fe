import { PageHeader } from '@/components/layout/AppShell';
import { StorageRulesBar } from '@/components/config/StorageRulesBar';
import { CategoryGrid } from '@/components/config/CategoryGrid';

export default function Configuration() {
  return (
    <>
      <PageHeader crumb="Admin / Configuration" title="System Configuration" />
      <StorageRulesBar />
      <CategoryGrid />
    </>
  );
}
