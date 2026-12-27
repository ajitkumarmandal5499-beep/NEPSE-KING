import React, { useEffect, useRef, useState } from 'react';
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
  type IChartApi,
  type Time,
} from 'lightweight-charts';
import type { OhlcBar } from '../types/market';
import {
  computeBollingerBands,
  computeEMA,
  computeMACD,
  computeRSI,
  computeSMA,
  computeStochastic,
} from '../utils/indicators';
import { Minus, Trash2, TrendingUp } from 'lucide-react';

interface AreaChartMiniProps {
  data: { time: string; value: number }[];
  height?: number;
  positive?: boolean;
}

export const AreaChartMini: React.FC<AreaChartMiniProps> = ({
  data,
  height = 240,
  positive = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || data.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#94A3B8',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#1A2742' },
        horzLines: { color: '#1A2742' },
      },
      rightPriceScale: {
        borderColor: '#1E2D47',
      },
      timeScale: {
        borderColor: '#1E2D47',
        timeVisible: false,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
      },
    });

    const stroke = positive ? '#10B981' : '#EF4444';
    const topFill = positive ? 'rgba(16, 185, 129, 0.24)' : 'rgba(239, 68, 68, 0.22)';
    const botFill = positive ? 'rgba(16, 185, 129, 0.01)' : 'rgba(239, 68, 68, 0.01)';

    const series = chart.addSeries(AreaSeries, {
      lineColor: stroke,
      topColor: topFill,
      bottomColor: botFill,
      lineWidth: 2,
    });

    series.setData(data.map((d) => ({ time: d.time as Time, value: d.value })));
    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [data, height, positive]);

  return <div ref={containerRef} className="w-full" style={{ height }} />;
};

export interface IndicatorToggles {
  sma20: boolean;
  ema20: boolean;
  ema50: boolean;
  bb: boolean;
  volume: boolean;
  oscillator: 'none' | 'rsi' | 'macd' | 'stoch';
}

interface TradingChartProps {
  bars: OhlcBar[];
  chartType: 'candlestick' | 'line';
  indicators: IndicatorToggles;
  height?: number;
}

type DrawingMode = 'none' | 'hline' | 'trendline';

interface DrawingLine {
  id: string;
  type: 'hline' | 'trendline';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const TradingChart: React.FC<TradingChartProps> = ({
  bars,
  chartType,
  indicators,
  height = 420,
}) => {
  const mainRef = useRef<HTMLDivElement | null>(null);
  const subRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const [drawMode, setDrawMode] = useState<DrawingMode>('none');
  const [drawings, setDrawings] = useState<DrawingLine[]>([]);
  const [pendingStart, setPendingStart] = useState<{ x: number; y: number } | null>(null);
  const [hoveredBar, setHoveredBar] = useState<OhlcBar | null>(bars[bars.length - 1] ?? null);

  useEffect(() => {
    setHoveredBar(bars[bars.length - 1] ?? null);
  }, [bars]);

  useEffect(() => {
    const el = mainRef.current;
    if (!el || bars.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#0E1628' },
        textColor: '#94A3B8',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#18243D' },
        horzLines: { color: '#18243D' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#38BDF8', width: 1, style: 2, labelBackgroundColor: '#1E2D47' },
        horzLine: { color: '#38BDF8', width: 1, style: 2, labelBackgroundColor: '#1E2D47' },
      },
      rightPriceScale: {
        borderColor: '#1E2D47',
      },
      timeScale: {
        borderColor: '#1E2D47',
        timeVisible: false,
      },
    });
    chartRef.current = chart;

    const priceSeries =
      chartType === 'candlestick'
        ? chart.addSeries(CandlestickSeries, {
            upColor: '#10B981',
            downColor: '#EF4444',
            borderVisible: false,
            wickUpColor: '#10B981',
            wickDownColor: '#EF4444',
          })
        : chart.addSeries(LineSeries, {
            color: '#38BDF8',
            lineWidth: 2,
          });

    if (chartType === 'candlestick') {
      priceSeries.setData(
        bars.map((b) => ({
          time: b.time as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        })),
      );
    } else {
      priceSeries.setData(bars.map((b) => ({ time: b.time as Time, value: b.close })));
    }

    if (indicators.volume) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: 'vol',
      });
      chart.priceScale('vol').applyOptions({
        scaleMargins: { top: 0.8, bottom: 0 },
      });
      volSeries.setData(
        bars.map((b) => ({
          time: b.time as Time,
          value: b.volume,
          color: b.close >= b.open ? 'rgba(16, 185, 129, 0.32)' : 'rgba(239, 68, 68, 0.32)',
        })),
      );
    }

    if (indicators.sma20) {
      const s = chart.addSeries(LineSeries, {
        color: '#F59E0B',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(computeSMA(bars, 20).map((p) => ({ time: p.time as Time, value: p.value })));
    }

    if (indicators.ema20) {
      const s = chart.addSeries(LineSeries, {
        color: '#38BDF8',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(computeEMA(bars, 20).map((p) => ({ time: p.time as Time, value: p.value })));
    }

    if (indicators.ema50) {
      const s = chart.addSeries(LineSeries, {
        color: '#A78BFA',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(computeEMA(bars, 50).map((p) => ({ time: p.time as Time, value: p.value })));
    }

    if (indicators.bb) {
      const bb = computeBollingerBands(bars, 20, 2);
      const upper = chart.addSeries(LineSeries, {
        color: 'rgba(148, 163, 184, 0.55)',
        lineWidth: 1,
        lineStyle: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      const lower = chart.addSeries(LineSeries, {
        color: 'rgba(148, 163, 184, 0.55)',
        lineWidth: 1,
        lineStyle: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      upper.setData(bb.upper.map((p) => ({ time: p.time as Time, value: p.value })));
      lower.setData(bb.lower.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    const barMap = new Map(bars.map((b) => [b.time, b]));
    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoveredBar(bars[bars.length - 1] ?? null);
        return;
      }
      const match = barMap.get(String(param.time));
      if (match) setHoveredBar(match);
    });

    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (mainRef.current) {
        chart.applyOptions({ width: mainRef.current.clientWidth });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [bars, chartType, indicators.sma20, indicators.ema20, indicators.ema50, indicators.bb, indicators.volume, height]);

  // Oscillator sub-pane
  useEffect(() => {
    const el = subRef.current;
    if (!el || indicators.oscillator === 'none' || bars.length === 0) return;

    const sub = createChart(el, {
      width: el.clientWidth,
      height: 150,
      layout: {
        background: { type: ColorType.Solid, color: '#0E1628' },
        textColor: '#94A3B8',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: '#18243D' },
        horzLines: { color: '#18243D' },
      },
      rightPriceScale: { borderColor: '#1E2D47' },
      timeScale: { borderColor: '#1E2D47', timeVisible: false },
    });

    if (indicators.oscillator === 'rsi') {
      const rsi = computeRSI(bars, 14);
      const s = sub.addSeries(LineSeries, { color: '#38BDF8', lineWidth: 2 });
      s.setData(rsi.map((p) => ({ time: p.time as Time, value: p.value })));
      s.createPriceLine({ price: 70, color: 'rgba(239,68,68,0.5)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: 'OB' });
      s.createPriceLine({ price: 30, color: 'rgba(16,185,129,0.5)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: 'OS' });
    } else if (indicators.oscillator === 'macd') {
      const m = computeMACD(bars);
      const hist = sub.addSeries(HistogramSeries, { priceLineVisible: false });
      hist.setData(
        m.histogram.map((p) => ({
          time: p.time as Time,
          value: p.value,
          color: p.value >= 0 ? 'rgba(16,185,129,0.55)' : 'rgba(239,68,68,0.55)',
        })),
      );
      const macdLine = sub.addSeries(LineSeries, { color: '#38BDF8', lineWidth: 1 });
      macdLine.setData(m.macd.map((p) => ({ time: p.time as Time, value: p.value })));
      const sigLine = sub.addSeries(LineSeries, { color: '#F59E0B', lineWidth: 1 });
      sigLine.setData(m.signal.map((p) => ({ time: p.time as Time, value: p.value })));
    } else if (indicators.oscillator === 'stoch') {
      const st = computeStochastic(bars);
      const k = sub.addSeries(LineSeries, { color: '#38BDF8', lineWidth: 1 });
      const d = sub.addSeries(LineSeries, { color: '#F59E0B', lineWidth: 1 });
      k.setData(st.k.map((p) => ({ time: p.time as Time, value: p.value })));
      d.setData(st.d.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    sub.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (subRef.current) {
        sub.applyOptions({ width: subRef.current.clientWidth });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      sub.remove();
    };
  }, [bars, indicators.oscillator]);

  const handleOverlayClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (drawMode === 'none') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (drawMode === 'hline') {
      setDrawings((prev) => [
        ...prev,
        { id: `d-${Date.now()}`, type: 'hline', x1: 0, y1: y, x2: rect.width, y2: y },
      ]);
      setDrawMode('none');
      return;
    }

    if (drawMode === 'trendline') {
      if (!pendingStart) {
        setPendingStart({ x, y });
      } else {
        setDrawings((prev) => [
          ...prev,
          { id: `d-${Date.now()}`, type: 'trendline', x1: pendingStart.x, y1: pendingStart.y, x2: x, y2: y },
        ]);
        setPendingStart(null);
        setDrawMode('none');
      }
    }
  };

  return (
    <div className="space-y-2">
      {/* OHLC legend + drawing tools */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-[#94A3B8]">
          {hoveredBar && (
            <>
              <span className="text-[#CBD5E1]">{hoveredBar.time}</span>
              <span>
                O <strong className="text-[#E6EDF7] font-medium">{hoveredBar.open.toFixed(2)}</strong>
              </span>
              <span>
                H <strong className="text-[#22C55E] font-medium">{hoveredBar.high.toFixed(2)}</strong>
              </span>
              <span>
                L <strong className="text-[#F87171] font-medium">{hoveredBar.low.toFixed(2)}</strong>
              </span>
              <span>
                C <strong className="text-[#E6EDF7] font-medium">{hoveredBar.close.toFixed(2)}</strong>
              </span>
              <span>
                V <strong className="text-[#CBD5E1] font-medium">{hoveredBar.volume.toLocaleString()}</strong>
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPendingStart(null);
              setDrawMode((m) => (m === 'trendline' ? 'none' : 'trendline'));
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs whitespace-nowrap transition-colors ${
              drawMode === 'trendline'
                ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#38BDF8]'
                : 'bg-[#152036] border-[#243554] text-[#CBD5E1] hover:border-[#38BDF8]/50'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{drawMode === 'trendline' ? (pendingStart ? 'Click end' : 'Click start') : 'Trendline'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPendingStart(null);
              setDrawMode((m) => (m === 'hline' ? 'none' : 'hline'));
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs whitespace-nowrap transition-colors ${
              drawMode === 'hline'
                ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#38BDF8]'
                : 'bg-[#152036] border-[#243554] text-[#CBD5E1] hover:border-[#38BDF8]/50'
            }`}
          >
            <Minus className="w-3.5 h-3.5" />
            <span>{drawMode === 'hline' ? 'Click level' : 'S/R Line'}</span>
          </button>
          {drawings.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDrawings([]);
                setPendingStart(null);
                setDrawMode('none');
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#243554] bg-[#152036] text-[#94A3B8] hover:text-[#F87171] transition-colors"
              title="Clear drawings"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Chart Container */}
      <div className="relative rounded-lg overflow-hidden border border-[#1E2D47] bg-[#0E1628]">
        <div ref={mainRef} className="w-full" style={{ height }} />
        <svg
          onClick={handleOverlayClick}
          className={`absolute inset-0 w-full h-full ${
            drawMode !== 'none' ? 'cursor-crosshair pointer-events-auto' : 'pointer-events-none'
          }`}
          aria-hidden="true"
        >
          {drawings.map((d) => (
            <line
              key={d.id}
              x1={d.x1}
              y1={d.y1}
              x2={d.x2}
              y2={d.y2}
              stroke={d.type === 'hline' ? '#F59E0B' : '#38BDF8'}
              strokeWidth="1.75"
              strokeDasharray={d.type === 'hline' ? '5 4' : undefined}
            />
          ))}
          {pendingStart && (
            <circle cx={pendingStart.x} cy={pendingStart.y} r="4" fill="#38BDF8" />
          )}
        </svg>
      </div>

      {/* Oscillator Sub-Pane */}
      {indicators.oscillator !== 'none' && (
        <div className="rounded-lg overflow-hidden border border-[#1E2D47] bg-[#0E1628]">
          <div className="px-3 py-1.5 border-b border-[#1E2D47] text-[11px] font-medium text-[#94A3B8]">
            {indicators.oscillator === 'rsi'
              ? 'RSI (14)'
              : indicators.oscillator === 'macd'
                ? 'MACD (12, 26, 9)'
                : 'Stochastic (14, 3)'}
          </div>
          <div ref={subRef} className="w-full" style={{ height: 150 }} />
        </div>
      )}
    </div>
  );
};
