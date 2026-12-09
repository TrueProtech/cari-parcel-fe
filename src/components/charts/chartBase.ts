import type { ApexOptions } from 'apexcharts';
import { format } from 'date-fns';
import i18n from '@/i18n';
import { DATE_LOCALES } from '@/i18n/dates';
import type { Lang } from '@/i18n/lang';
import './charts.css';

const svg = (d: string) =>
  `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

/** Toolbar icons from the design (zoom in/out, selection zoom, pan, reset, download). */
export const TOOL_ICONS = {
  zoomin: svg('<circle cx="11" cy="11" r="7"/><path d="M11 8v6M8 11h6M20 20l-3.5-3.5"/>'),
  zoomout: svg('<circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-3.5-3.5"/>'),
  zoom: svg('<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/><circle cx="11.5" cy="11.5" r="3"/><path d="M14 14l2.5 2.5"/>'),
  pan: svg('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11.5v-7a1.5 1.5 0 0 1 3 0V12M14 6.5a1.5 1.5 0 0 1 3 0V13M17 8.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.6-2.2L4.6 15.6a1.6 1.6 0 0 1 2.4-2L8 15"/>'),
  reset: svg('<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/>'),
  download: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
};

interface Tokens {
  muted: string;
  grid: string;
  text: string;
  accent: string;
  card: string;
}

/** Shared ApexCharts options: built-in toolbar with custom icons, dotted grid, ~4 x labels. */
export function baseOptions(t: Tokens, filename: string, lng: Lang = 'en'): ApexOptions {
  const loc = chartLocale(lng);
  return {
    chart: {
      locales: [loc],
      defaultLocale: loc.name,
      fontFamily: 'Manrope, system-ui, sans-serif',
      foreColor: t.muted,
      background: 'transparent',
      parentHeightOffset: 0,
      animations: { enabled: true, speed: 350 },
      zoom: { enabled: true, type: 'x', autoScaleYaxis: true },
      selection: { fill: { color: t.accent, opacity: 0.12 }, stroke: { color: t.accent, width: 1, opacity: 0.4 } },
      toolbar: {
        show: true,
        offsetY: -40,
        autoSelected: 'zoom', // selection zoom is the default tool (HANDOVER §6)
        tools: {
          download: TOOL_ICONS.download,
          selection: false,
          zoom: TOOL_ICONS.zoom,
          zoomin: TOOL_ICONS.zoomin,
          zoomout: TOOL_ICONS.zoomout,
          pan: TOOL_ICONS.pan,
          reset: TOOL_ICONS.reset,
        },
        export: { csv: { filename, headerCategory: i18n.getFixedT(lng)('chart.date') }, svg: { filename }, png: { filename } },
      },
    },
    theme: { mode: 'light' }, // colours come from tokens, not Apex themes
    grid: {
      borderColor: t.grid,
      strokeDashArray: 3,
      xaxis: { lines: { show: false } },
      padding: { left: 6, right: 10, top: 0, bottom: 0 },
    },
    dataLabels: { enabled: false },
    xaxis: {
      type: 'datetime',
      tickAmount: 4,
      labels: { datetimeUTC: false, format: 'd MMM', style: { fontSize: '11px' }, hideOverlappingLabels: true, rotate: 0 },
      axisBorder: { show: true, color: t.grid },
      axisTicks: { show: false },
      tooltip: { enabled: false },
    },
    yaxis: { labels: { style: { fontSize: '11px' }, formatter: (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1)) }, forceNiceScale: true, min: 0 },
    legend: {
      show: true,
      position: 'top',
      horizontalAlign: 'right',
      fontSize: '12px',
      fontWeight: 500,
      labels: { colors: t.muted },
      markers: { size: 4, offsetX: -2 },
      itemMargin: { horizontal: 8, vertical: 0 },
    },
    tooltip: { theme: 'light', x: { format: 'd MMM yyyy' } },
  };
}

/** Apex month/day names and toolbar titles in the given language. */
export function chartLocale(lng: Lang) {
  const t = i18n.getFixedT(lng);
  const f = (d: Date, p: string) => format(d, p, { locale: DATE_LOCALES[lng] });
  const months = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1));
  const days = Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 4 + i)); // Jan 4 2026 is a Sunday
  return {
    name: lng,
    options: {
      months: months.map((d) => f(d, 'MMMM')),
      shortMonths: months.map((d) => f(d, 'MMM')),
      days: days.map((d) => f(d, 'EEEE')),
      shortDays: days.map((d) => f(d, 'EEE')),
      toolbar: {
        exportToSVG: t('chart.toolbar.svg'),
        exportToPNG: t('chart.toolbar.png'),
        exportToCSV: t('chart.toolbar.csv'),
        menu: t('chart.toolbar.menu'),
        selection: t('chart.toolbar.selection'),
        selectionZoom: t('chart.toolbar.selectionZoom'),
        zoomIn: t('chart.toolbar.zoomIn'),
        zoomOut: t('chart.toolbar.zoomOut'),
        pan: t('chart.toolbar.pan'),
        reset: t('chart.toolbar.reset'),
      },
    },
  };
}

/** Local-midnight timestamp for a yyyy-MM-dd string (Apex datetime x values). */
export const ts = (date: string) => new Date(`${date}T00:00:00`).getTime();
