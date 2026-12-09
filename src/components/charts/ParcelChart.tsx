import Chart from 'react-apexcharts';
import type { ApexOptions } from 'apexcharts';
import type { DailyPoint } from '@/api';
import { useTranslation } from 'react-i18next';
import { useDates } from '@/i18n/useDates';
import { useTokens } from '@/theme/useTokens';
import { baseOptions, ts } from './chartBase';

/** Parcel Analysis: grouped rounded bars, solid at top fading lower; Collection amber / Completed accent. */
export function ParcelChart({ days, height = 290 }: { days: DailyPoint[]; height?: number }) {
  const t = useTokens();
  const { t: tr } = useTranslation();
  const { lng } = useDates();
  const base = baseOptions(t, 'parcel-analysis', lng);
  const options: ApexOptions = {
    ...base,
    chart: { ...base.chart, id: 'parcels', type: 'bar' },
    colors: [t['line-2'], t.accent],
    plotOptions: { bar: { columnWidth: '85%', borderRadius: 4, borderRadiusApplication: 'around' } },
    stroke: { show: true, width: 1.5, colors: ['transparent'] },
    fill: { type: 'gradient', gradient: { type: 'vertical', shadeIntensity: 0, opacityFrom: 1, opacityTo: 0.45, stops: [0, 100] } },
    states: { hover: { filter: { type: 'none' } } },
    yaxis: { ...base.yaxis, labels: { style: { fontSize: '11px' }, formatter: (v) => String(Math.round(v)) } },
    legend: { ...base.legend, markers: { size: 4, shape: 'square', offsetX: -2 } },
    tooltip: { ...base.tooltip, shared: true, intersect: false, y: { formatter: (v) => String(v ?? 0) } },
  };
  const series: ApexAxisChartSeries = [
    // null instead of 0 so zero days draw nothing (§6); tooltip shows 0 via formatter.
    { name: tr('chart.collection'), data: days.map((d) => ({ x: ts(d.date), y: d.collection || null })) },
    { name: tr('chart.completed'), data: days.map((d) => ({ x: ts(d.date), y: d.completed || null })) },
  ];
  return (
    <div className="chart-wrap">
      <Chart key={`${t.muted}-${lng}`} type="bar" options={options} series={series} height={height} />
    </div>
  );
}
