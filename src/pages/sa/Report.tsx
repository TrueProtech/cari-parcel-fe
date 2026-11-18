import { useQuery } from '@tanstack/react-query';
import { api } from '@/api';
import { ReportPage } from '@/pages/admin/DailyReport';

/** Super Admin Daily Report = admin report + Location select (§15.7). */
export default function SaReport() {
  const locations = useQuery({ queryKey: ['sa', 'locations', 'all'], queryFn: () => api.saLocations() });
  return <ReportPage crumb="Super Admin / Daily Report" locations={locations.data ?? []} />;
}
