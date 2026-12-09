import { PageHeader } from '@/components/layout/AppShell';
import { StorageRulesBar } from '@/components/config/StorageRulesBar';
import { CategoryGrid } from '@/components/config/CategoryGrid';

export default function Configuration() {
  return (
    <>
      <PageHeader title="System Configuration" />
      <StorageRulesBar />
      <CategoryGrid />
    </>
  );
}
