import Chart from 'react-apexcharts';
import type { ApexOptions } from 'apexcharts';
import type { DailyPoint } from '@/api';
import { useTranslation } from 'react-i18next';
import { useDates } from '@/i18n/useDates';
import { useTokens } from '@/theme/useTokens';
import { baseOptions, ts } from './chartBase';

const VIOLET = '#7B74FF';

/** Sales Analytics: smooth violet line, gradient fill, dotted grid, hover guide + RM tooltip. */
export function SalesChart({ days, height = 230 }: { days: DailyPoint[]; height?: number }) {
  const t = useTokens();
  const { t: tr } = useTranslation();
  const { lng } = useDates();
  const base = baseOptions(t, 'sales-analytics', lng);
  const options: ApexOptions = {
    ...base,
    chart: { ...base.chart, id: 'sales', type: 'area' },
    colors: [VIOLET],
    stroke: { curve: 'smooth', width: 2 },
    fill: { type: 'gradient', gradient: { shadeIntensity: 0, opacityFrom: 0.32, opacityTo: 0.03, stops: [0, 100] } },
    markers: { size: 3.5, colors: [VIOLET], strokeColors: t.card, strokeWidth: 1.5, hover: { size: 5 } },
    xaxis: { ...base.xaxis, crosshairs: { show: true, stroke: { color: VIOLET, width: 1, dashArray: 3 } } },
    yaxis: { ...base.yaxis, labels: { style: { fontSize: '11px' }, formatter: (v) => String(Math.round(v)) } },
    legend: { ...base.legend, showForSingleSeries: true },
    tooltip: { ...base.tooltip, y: { formatter: (v) => `RM ${v.toFixed(2)}` } },
  };
  const series = [{ name: tr('chart.sales'), data: days.map((d) => [ts(d.date), Number(d.sales.toFixed(2))]) }];
  return (
    <div className="chart-wrap">
      {/* key: Apex ignores foreColor changes on update, so remount on theme change. */}
      <Chart key={`${t.muted}-${lng}`} type="area" options={options} series={series} height={height} />
    </div>
  );
}
