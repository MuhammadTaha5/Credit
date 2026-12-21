import { useEffect, useRef, useState } from "react";
import {
  type DashboardTrendPoint,
} from "../../api/dashboard";
import { formatRs } from "../../utils/amountInWords";
import "./DashboardTrendChart.css";

function formatAmount(value: string): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? formatRs(amount) : "—";
}

function formatCompactAmount(value: number): string {
  if (value >= 1_000_000) {
    return `Rs ${(value / 1_000_000).toFixed(value < 10_000_000 ? 1 : 0)}M`;
  }
  if (value >= 1_000) {
    return `Rs ${Math.round(value / 1_000)}K`;
  }
  return `Rs ${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

function formatDateLabel(value: string, grouping: "daily" | "monthly"): string {
  const dateValue = grouping === "monthly" ? `${value}-01` : value;
  const date = new Date(`${dateValue}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: grouping === "daily" ? "numeric" : undefined,
    year: grouping === "monthly" ? "2-digit" : undefined,
    timeZone: "UTC",
  }).format(date);
}

function formatTooltipDate(value: string, grouping: "daily" | "monthly"): string {
  const dateValue = grouping === "monthly" ? `${value}-01` : value;
  const date = new Date(`${dateValue}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en", {
    day: grouping === "daily" ? "numeric" : undefined,
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function DashboardTrendChart({
  points,
  grouping,
}: {
  points: DashboardTrendPoint[];
  grouping: "daily" | "monthly";
}) {
  const [showCredits, setShowCredits] = useState(true);
  const [showPayments, setShowPayments] = useState(true);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const isDaily = grouping === "daily";
  const categoryWidth = isDaily
    ? points.length > 7 ? 38 : 86
    : 76;
  const width = availableWidth || Math.max(820, 104 + points.length * categoryWidth);
  const height = 360;
  const left = width < 420 ? 68 : 92;
  const right = width < 420 ? 12 : 22;
  const top = 22;
  const bottom = 48;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const baseline = top + plotHeight;
  const slotWidth = points.length > 0 ? plotWidth / points.length : 0;
  const getX = (index: number) => left + slotWidth * (index + 0.5);
  const getAmountAt = (value: string) => {
    const amount = Number(value);
    return Number.isFinite(amount) && amount > 0 ? amount : 0;
  };
  const visibleValues = points.flatMap((point) => [
    ...(showCredits ? [getAmountAt(point.credits)] : []),
    ...(showPayments ? [getAmountAt(point.payments)] : []),
  ]);
  const maxValue = Math.max(1, ...visibleValues);
  const getY = (value: string) =>
    baseline - (getAmountAt(value) / maxValue) * plotHeight;
  const getLinePoints = (key: "credits" | "payments") =>
    points.map((point, index) => `${getX(index)},${getY(point[key])}`).join(" ");
  const getAreaPath = (key: "credits" | "payments") => {
    if (points.length === 0) return "";
    const line = points
      .map((point, index) => `${getX(index)},${getY(point[key])}`)
      .join(" L ");
    return `M ${getX(0)},${baseline} L ${line} L ${getX(points.length - 1)},${baseline} Z`;
  };
  const labelStep = Math.max(1, Math.ceil(points.length / 6));
  const labelIndexes = points
    .map((_, index) => index)
    .filter((index) =>
      !isDaily ||
      points.length <= 7 ||
      index === 0 ||
      index === points.length - 1 ||
      index % labelStep === 0
    );
  const creditTotal = points.reduce((total, point) => total + getAmountAt(point.credits), 0);
  const paymentTotal = points.reduce((total, point) => total + getAmountAt(point.payments), 0);
  const activePoint = activeIndex === null ? null : points[activeIndex] ?? null;
  const activeX = activeIndex === null ? 0 : getX(activeIndex);
  const activeY = activePoint
    ? Math.min(getY(activePoint.credits), getY(activePoint.payments))
    : top;
  const tooltipX = Math.min(width - 135, Math.max(135, activeX));
  const tooltipY = Math.min(height - 24, Math.max(96, activeY - 8));

  const pointAccessibleLabel = (point: DashboardTrendPoint) =>
    `${formatTooltipDate(point.date, grouping)}. Credit given ${formatAmount(point.credits)}. Payments received ${formatAmount(point.payments)}.`;

  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      setAvailableWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const renderChart = () => {
    if (points.length === 0) {
      return <p className="dashboard-empty-message">No trend data is available for this period.</p>;
    }
    if (!showCredits && !showPayments) {
      return <p className="dashboard-empty-message">Select a series in the legend to display the chart.</p>;
    }

    return (
      <div className="dashboard-trend-chart-viewport">
        <div className="dashboard-trend-chart-canvas">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="group"
            aria-label={`${isDaily ? "Daily grouped bars" : "Monthly line chart"} comparing credit given and payments received`}
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="dashboard-credit-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" className="dashboard-chart-area-stop--credit" />
                <stop offset="100%" className="dashboard-chart-area-stop--transparent" />
              </linearGradient>
              <linearGradient id="dashboard-payment-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" className="dashboard-chart-area-stop--payment" />
                <stop offset="100%" className="dashboard-chart-area-stop--transparent" />
              </linearGradient>
            </defs>
            {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
              const y = baseline - fraction * plotHeight;
              return (
                <g key={fraction}>
                  <line
                    x1={left}
                    x2={width - right}
                    y1={y}
                    y2={y}
                    className="dashboard-chart-gridline"
                  />
                  <text
                    x={left - 12}
                    y={y + 4}
                    textAnchor="end"
                    className="dashboard-chart-axis-label"
                  >
                    {formatCompactAmount(maxValue * fraction)}
                  </text>
                </g>
              );
            })}

            {!isDaily && showCredits && (
              <path d={getAreaPath("credits")} className="dashboard-chart-area dashboard-chart-area--credit" />
            )}
            {!isDaily && showPayments && (
              <path d={getAreaPath("payments")} className="dashboard-chart-area dashboard-chart-area--payment" />
            )}
            {!isDaily && showCredits && (
              <>
                <polyline points={getLinePoints("credits")} className="dashboard-chart-line dashboard-chart-line--credit" />
                {points.map((point, index) => (
                  <circle
                    key={`credit-${point.date}`}
                    cx={getX(index)}
                    cy={getY(point.credits)}
                    r="3.5"
                    className="dashboard-chart-point dashboard-chart-point--credit"
                  />
                ))}
              </>
            )}
            {!isDaily && showPayments && (
              <>
                <polyline points={getLinePoints("payments")} className="dashboard-chart-line dashboard-chart-line--payment" />
                {points.map((point, index) => (
                  <circle
                    key={`payment-${point.date}`}
                    cx={getX(index)}
                    cy={getY(point.payments)}
                    r="3.5"
                    className="dashboard-chart-point dashboard-chart-point--payment"
                  />
                ))}
              </>
            )}

            {isDaily && points.map((point, index) => {
              const center = getX(index);
              const barWidth = Math.min(20, slotWidth * 0.29);
              const creditY = getY(point.credits);
              const paymentY = getY(point.payments);
              return (
                <g
                  key={point.date}
                  className="dashboard-chart-day"
                  tabIndex={0}
                  role="button"
                  aria-label={pointAccessibleLabel(point)}
                  onPointerEnter={() => setActiveIndex(index)}
                  onPointerLeave={() => setActiveIndex(null)}
                  onFocus={() => setActiveIndex(index)}
                  onBlur={() => setActiveIndex(null)}
                >
                  <rect
                    x={left + slotWidth * index}
                    y={top}
                    width={slotWidth}
                    height={plotHeight}
                    className="dashboard-chart-hit-area"
                  />
                  {showCredits && (
                    <rect
                      x={center - barWidth - 1}
                      y={creditY}
                      width={barWidth}
                      height={Math.max(0, baseline - creditY)}
                      rx="3"
                      className="dashboard-chart-bar dashboard-chart-bar--credit"
                    />
                  )}
                  {showPayments && (
                    <rect
                      x={center + 1}
                      y={paymentY}
                      width={barWidth}
                      height={Math.max(0, baseline - paymentY)}
                      rx="3"
                      className="dashboard-chart-bar dashboard-chart-bar--payment"
                    />
                  )}
                </g>
              );
            })}

            {!isDaily && points.map((point, index) => (
              <rect
                key={`hit-${point.date}`}
                x={left + slotWidth * index}
                y={top}
                width={slotWidth}
                height={plotHeight}
                className="dashboard-chart-hit-area"
                tabIndex={0}
                role="button"
                aria-label={pointAccessibleLabel(point)}
                onPointerEnter={() => setActiveIndex(index)}
                onPointerLeave={() => setActiveIndex(null)}
                onFocus={() => setActiveIndex(index)}
                onBlur={() => setActiveIndex(null)}
              />
            ))}

            {labelIndexes.map((index) => (
              <text
                key={points[index].date}
                x={getX(index)}
                y={height - 13}
                textAnchor="middle"
                className="dashboard-chart-axis-label"
              >
                {formatDateLabel(points[index].date, grouping)}
              </text>
            ))}
          </svg>
          {activePoint && (
            <div
              className="dashboard-chart-tooltip"
              role="tooltip"
              style={{
                left: `${(tooltipX / width) * 100}%`,
                top: `${tooltipY}px`,
              }}
            >
              <strong>{formatTooltipDate(activePoint.date, grouping)}</strong>
              <span>
                <i className="dashboard-chart-legend-swatch dashboard-chart-legend-swatch--credit" />
                Credit given <b>{formatAmount(activePoint.credits)}</b>
              </span>
              <span>
                <i className="dashboard-chart-legend-swatch dashboard-chart-legend-swatch--payment" />
                Payments received <b>{formatAmount(activePoint.payments)}</b>
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="dashboard-trend-chart" ref={chartContainerRef}>
      <div className="dashboard-trend-totals" aria-label="Selected period totals">
        <div className={showCredits ? "" : "is-hidden"}>
          <span>Credit given</span>
          <strong>{formatAmount(String(creditTotal))}</strong>
        </div>
        <div className={showPayments ? "" : "is-hidden"}>
          <span>Payments received</span>
          <strong>{formatAmount(String(paymentTotal))}</strong>
        </div>
      </div>
      <div className="dashboard-chart-controls">
        <span className="dashboard-chart-type">{isDaily ? "Grouped daily totals" : "Monthly trend"}</span>
        <div className="dashboard-chart-legend" role="group" aria-label="Toggle chart series">
          <button
            type="button"
            className={showCredits ? "" : "is-hidden"}
            aria-pressed={showCredits}
            onClick={() => setShowCredits((visible) => !visible)}
          >
            <i className="dashboard-chart-legend-swatch dashboard-chart-legend-swatch--credit" />
            Credit given
          </button>
          <button
            type="button"
            className={showPayments ? "" : "is-hidden"}
            aria-pressed={showPayments}
            onClick={() => setShowPayments((visible) => !visible)}
          >
            <i className="dashboard-chart-legend-swatch dashboard-chart-legend-swatch--payment" />
            Payments received
          </button>
        </div>
      </div>
      {renderChart()}
    </div>
  );
}
