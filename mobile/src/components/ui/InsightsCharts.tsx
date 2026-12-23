import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { useSession } from '@/data/session';
import { fonts, formatGHS } from '@/theme/tokens';

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const clampedEnd = Math.min(endAngle, startAngle + 359.9);
  const start = polarToCartesian(cx, cy, r, clampedEnd);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = clampedEnd - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

function describeSemiArc(cx: number, cy: number, r: number, ratio: number): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  if (clamped <= 0) return '';
  const startAngle = -90;
  const endAngle = -90 + clamped * 180;
  return describeArc(cx, cy, r, startAngle, endAngle);
}

/* -------------------------------------------------------------------------- */
/*                               1. PaceArcChart                              */
/* -------------------------------------------------------------------------- */

export type PaceArcChartProps = {
  spentPesewas: number;
  planPesewas: number;
  incomePesewas: number;
  dayOfMonth: number;
  daysInMonth: number;
};

export function PaceArcChart({
  spentPesewas,
  planPesewas,
  incomePesewas,
  dayOfMonth,
  daysInMonth,
}: PaceArcChartProps) {
  const { colors } = useSession();

  const hasPlan = planPesewas > 0;
  const targetPesewas = hasPlan ? planPesewas : incomePesewas;
  const safeDays = Math.max(1, daysInMonth);
  const clampedDay = Math.max(1, Math.min(safeDays, dayOfMonth));
  const timeRatio = clampedDay / safeDays;

  const spendRatio = targetPesewas > 0 ? spentPesewas / targetPesewas : 0;
  const clampedSpendRatio = Math.max(0, Math.min(1, spendRatio));
  const remainingPesewas = Math.max(0, targetPesewas - spentPesewas);
  const expectedSpendPesewas = Math.round(targetPesewas * timeRatio);
  const paceDiffPesewas = expectedSpendPesewas - spentPesewas;

  const isOver = targetPesewas > 0 && spentPesewas > targetPesewas;
  const arcColor = isOver
    ? colors.expense
    : spendRatio > timeRatio + 0.08
      ? colors.gold
      : colors.income;

  let statusText = 'No plan or income yet';
  let statusColor: string = colors.inkMuted;
  if (targetPesewas > 0) {
    if (isOver) {
      statusText = `Over by ${formatGHS(spentPesewas - targetPesewas)}`;
      statusColor = colors.expense;
    } else if (Math.abs(paceDiffPesewas) <= Math.max(500, Math.round(targetPesewas * 0.03))) {
      statusText = 'On track';
      statusColor = colors.income;
    } else if (paceDiffPesewas > 0) {
      statusText = `${formatGHS(paceDiffPesewas)} ahead of pace`;
      statusColor = colors.income;
    } else {
      statusText = `${formatGHS(Math.abs(paceDiffPesewas))} above pace`;
      statusColor = colors.goldText;
    }
  }

  const width = 260;
  const height = 152;
  const cx = width / 2;
  const cy = 128;
  const r = 98;
  const strokeWidth = 14;

  const todayAngle = -90 + timeRatio * 180;
  const tickInner = polarToCartesian(cx, cy, r - 12, todayAngle);
  const tickOuter = polarToCartesian(cx, cy, r + 12, todayAngle);
  const tickLabel = polarToCartesian(cx, cy, r + 24, todayAngle);

  return (
    <View style={styles.centerBlock} accessibilityRole="summary" accessibilityLabel={`${hasPlan ? 'Left in plan' : 'Remaining'} ${formatGHS(remainingPesewas)}. ${statusText}.`}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Background track */}
        <Path
          d={describeSemiArc(cx, cy, r, 1)}
          stroke={colors.border}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          opacity={0.45}
        />
        {/* Active spend arc */}
        {clampedSpendRatio > 0 ? (
          <Path
            d={describeSemiArc(cx, cy, r, clampedSpendRatio)}
            stroke={arcColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
          />
        ) : null}
        {/* Today marker tick */}
        <Line
          x1={tickInner.x}
          y1={tickInner.y}
          x2={tickOuter.x}
          y2={tickOuter.y}
          stroke={colors.ink}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <SvgText
          x={tickLabel.x}
          y={tickLabel.y}
          fontSize={10}
          fontFamily={fonts.semiBold}
          fill={colors.inkMuted}
          textAnchor="middle"
          alignmentBaseline="middle"
        >
          Today
        </SvgText>
      </Svg>

      <View style={styles.paceOverlay}>
        <Text style={[styles.centerLabel, { color: colors.inkMuted }]}>
          {hasPlan ? 'Left in plan' : 'Remaining'}
        </Text>
        <Text style={[styles.paceAmount, { color: colors.ink }]}>
          {formatGHS(remainingPesewas)}
        </Text>
        <Text style={[styles.paceStatus, { color: statusColor }]}>{statusText}</Text>
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*                              2. MonthClockChart                            */
/* -------------------------------------------------------------------------- */

export type MonthClockChartProps = {
  dailyTotalsPesewas: number[];
  dayOfMonth: number;
  daysInMonth: number;
  totalSpentPesewas: number;
};

export function MonthClockChart({
  dailyTotalsPesewas,
  dayOfMonth,
  daysInMonth,
  totalSpentPesewas,
}: MonthClockChartProps) {
  const { colors } = useSession();

  const size = 232;
  const cx = size / 2;
  const cy = size / 2;
  const innerR = 64;
  const maxSpike = 38;
  const safeDays = Math.max(1, daysInMonth);
  const clampedToday = Math.max(0, Math.min(safeDays, dayOfMonth));

  const maxDaySpend = dailyTotalsPesewas.reduce((max, v) => (v > max ? v : max), 0);

  return (
    <View style={styles.centerBlock} accessibilityRole="summary" accessibilityLabel={`Spent ${formatGHS(totalSpentPesewas)}, day ${clampedToday} of ${safeDays}`}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {/* Subtle inner dial ring */}
          <Circle
            cx={cx}
            cy={cy}
            r={innerR - 4}
            stroke={colors.border}
            strokeWidth={1}
            fill="none"
            opacity={0.7}
          />
          {Array.from({ length: safeDays }, (_, i) => {
            const day = i + 1;
            const angle = (i / safeDays) * 360;
            const spent = dailyTotalsPesewas[i] ?? 0;
            const isFuture = day > clampedToday;

            if (isFuture) {
              const pt = polarToCartesian(cx, cy, innerR + 4, angle);
              return (
                <Circle
                  key={day}
                  cx={pt.x}
                  cy={pt.y}
                  r={1.75}
                  fill={colors.inkSubtle}
                  opacity={0.35}
                />
              );
            }

            if (spent <= 0) {
              const p1 = polarToCartesian(cx, cy, innerR, angle);
              const p2 = polarToCartesian(cx, cy, innerR + 8, angle);
              return (
                <Line
                  key={day}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={colors.gold}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              );
            }

            const ratio = maxDaySpend > 0 ? spent / maxDaySpend : 0;
            const spikeLen = Math.max(8, Math.round(ratio * maxSpike));
            const isHeavy = ratio > 0.7;
            const strokeColor = isHeavy ? colors.expense : colors.income;
            const p1 = polarToCartesian(cx, cy, innerR, angle);
            const p2 = polarToCartesian(cx, cy, innerR + spikeLen, angle);
            return (
              <Line
                key={day}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={strokeColor}
                strokeWidth={day === clampedToday ? 4.5 : 3.2}
                strokeLinecap="round"
              />
            );
          })}
        </Svg>
        <View style={styles.clockCenter}>
          <Text style={[styles.clockTotal, { color: colors.ink }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatGHS(totalSpentPesewas)}
          </Text>
          <Text style={[styles.centerLabel, { color: colors.inkMuted }]}>
            day {clampedToday} of {safeDays}
          </Text>
        </View>
      </View>

      {/* Compact legend */}
      <View style={styles.legendRow}>
        <LegendDot color={colors.income} label="Normal" textColor={colors.inkMuted} />
        <LegendDot color={colors.expense} label="Heavy" textColor={colors.inkMuted} />
        <LegendDot color={colors.gold} label="No spend" textColor={colors.inkMuted} />
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*                              3. OrbitRingsChart                            */
/* -------------------------------------------------------------------------- */

export type OrbitRingItem = {
  name: string;
  spentPesewas: number;
  limitPesewas: number;
  color: string;
};

export type OrbitRingsChartProps = {
  items: OrbitRingItem[];
};

export function OrbitRingsChart({ items }: OrbitRingsChartProps) {
  const { colors } = useSession();
  const visible = items.slice(0, 5);

  const totalSpent = visible.reduce((sum, item) => sum + item.spentPesewas, 0);
  const totalLimit = visible.reduce((sum, item) => sum + item.limitPesewas, 0);
  const overallPct = totalLimit > 0 ? Math.round((totalSpent / totalLimit) * 100) : 0;

  const size = 204;
  const cx = size / 2;
  const cy = size / 2;
  const strokeWidth = 10;
  const gap = 4;
  const outerR = size / 2 - strokeWidth / 2 - 4;

  return (
    <View style={styles.orbitWrap}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {visible.map((item, idx) => {
            const r = outerR - idx * (strokeWidth + gap);
            const ratio = item.limitPesewas > 0 ? item.spentPesewas / item.limitPesewas : 0;
            const isOver = ratio > 1;
            const clamped = Math.max(0, Math.min(1, ratio));
            const activeColor = isOver ? colors.expense : item.color;
            return (
              <React.Fragment key={item.name}>
                {/* Track */}
                <Circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  stroke={item.color}
                  strokeWidth={strokeWidth}
                  strokeOpacity={0.16}
                  fill="none"
                />
                {/* Progress arc clockwise from 12 o'clock */}
                {clamped > 0 ? (
                  <Path
                    d={describeArc(cx, cy, r, 0, clamped * 360)}
                    stroke={activeColor}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    fill="none"
                  />
                ) : null}
                {/* Over-budget accent ring */}
                {isOver ? (
                  <Circle
                    cx={cx}
                    cy={cy}
                    r={r + strokeWidth * 0.48}
                    stroke={colors.expense}
                    strokeWidth={1.5}
                    strokeDasharray="3 3"
                    fill="none"
                    opacity={0.75}
                  />
                ) : null}
              </React.Fragment>
            );
          })}
        </Svg>
        <View style={styles.orbitCenter}>
          <Text style={[styles.orbitPct, { color: overallPct > 100 ? colors.expense : colors.ink }]}>
            {overallPct}%
          </Text>
          <Text style={[styles.centerLabel, { color: colors.inkMuted }]}>of plan used</Text>
        </View>
      </View>

      <View style={styles.orbitLegend}>
        {visible.map((item) => {
          const isOver = item.limitPesewas > 0 && item.spentPesewas > item.limitPesewas;
          return (
            <View key={item.name} style={styles.orbitLegendRow}>
              <View style={[styles.dot, { backgroundColor: isOver ? colors.expense : item.color }]} />
              <Text style={[styles.orbitLegendName, { color: colors.ink }]} numberOfLines={1}>
                {item.name}
              </Text>
              <Text
                style={[
                  styles.orbitLegendVal,
                  { color: isOver ? colors.expense : colors.inkMuted },
                ]}
              >
                {formatGHS(item.spentPesewas)} / {formatGHS(item.limitPesewas)}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*                              4. GoalProgressRing                           */
/* -------------------------------------------------------------------------- */

export type GoalProgressRingProps = {
  savedPesewas: number;
  targetPesewas: number;
  size?: number;
};

export function GoalProgressRing({ savedPesewas, targetPesewas, size = 56 }: GoalProgressRingProps) {
  const { colors } = useSession();
  const strokeWidth = 5.5;
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const ratio = targetPesewas > 0 ? Math.max(0, Math.min(1, savedPesewas / targetPesewas)) : 0;
  const pct = targetPesewas > 0 ? Math.round((savedPesewas / targetPesewas) * 100) : 0;

  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessibilityLabel={`${pct}% saved`}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle
          cx={cx}
          cy={cy}
          r={r}
          stroke={colors.income}
          strokeWidth={strokeWidth}
          strokeOpacity={0.18}
          fill="none"
        />
        {ratio > 0 ? (
          <Path
            d={describeArc(cx, cy, r, 0, ratio * 360)}
            stroke={colors.income}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
          />
        ) : null}
      </Svg>
      <Text style={[styles.goalPct, { color: colors.ink }]}>{Math.min(999, pct)}%</Text>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*                              5. BalanceSplitRing                           */
/* -------------------------------------------------------------------------- */

export type BalanceSplitAccount = {
  kind: string;
  balancePesewas: number;
};

export type BalanceSplitRingProps = {
  accounts: BalanceSplitAccount[];
  size?: number;
};

export function BalanceSplitRing({ accounts, size = 156 }: BalanceSplitRingProps) {
  const { colors } = useSession();

  const buckets: { key: string; label: string; color: string; total: number }[] = [
    { key: 'momo', label: 'MoMo', color: colors.income, total: 0 },
    { key: 'bank', label: 'Bank', color: colors.info, total: 0 },
    { key: 'cash', label: 'Cash', color: colors.gold, total: 0 },
    { key: 'susu', label: 'Susu', color: colors.debt, total: 0 },
    { key: 'other', label: 'Other', color: colors.inkSubtle, total: 0 },
  ];

  for (const acc of accounts) {
    if (acc.balancePesewas <= 0) continue;
    const normalized = acc.kind.toLowerCase();
    const bucket = buckets.find((b) => b.key === normalized) ?? buckets[4];
    bucket.total += acc.balancePesewas;
  }

  const activeBuckets = buckets.filter((b) => b.total > 0);
  const grandTotal = activeBuckets.reduce((sum, b) => sum + b.total, 0);

  if (grandTotal <= 0) return null;

  const strokeWidth = 18;
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;

  let currentAngle = 0;

  return (
    <View style={styles.splitWrap}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Circle
            cx={cx}
            cy={cy}
            r={r}
            stroke={colors.border}
            strokeWidth={strokeWidth}
            strokeOpacity={0.3}
            fill="none"
          />
          {activeBuckets.map((bucket) => {
            const sweep = (bucket.total / grandTotal) * 360;
            const start = currentAngle;
            const end = currentAngle + sweep;
            currentAngle = end;
            return (
              <Path
                key={bucket.key}
                d={describeArc(cx, cy, r, start, end)}
                stroke={bucket.color}
                strokeWidth={strokeWidth}
                fill="none"
              />
            );
          })}
        </Svg>
        <View style={styles.splitCenter}>
          <Text style={[styles.centerLabel, { color: colors.inkMuted }]}>Total</Text>
          <Text
            style={[styles.splitTotal, { color: colors.ink }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatGHS(grandTotal)}
          </Text>
        </View>
      </View>

      <View style={styles.splitLegend}>
        {activeBuckets.map((bucket) => (
          <View key={bucket.key} style={styles.splitLegendRow}>
            <View style={[styles.dot, { backgroundColor: bucket.color }]} />
            <Text style={[styles.splitLegendLabel, { color: colors.ink }]}>{bucket.label}</Text>
            <Text style={[styles.splitLegendVal, { color: colors.inkMuted }]}>
              {formatGHS(bucket.total)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Helpers                                  */
/* -------------------------------------------------------------------------- */

function LegendDot({ color, label, textColor }: { color: string; label: string; textColor: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.legendText, { color: textColor }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centerBlock: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  paceOverlay: {
    position: 'absolute',
    bottom: 18,
    alignItems: 'center',
    gap: 2,
  },
  centerLabel: {
    fontFamily: fonts.medium,
    fontSize: 11,
  },
  paceAmount: {
    fontFamily: fonts.bold,
    fontSize: 22,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  paceStatus: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
  },
  clockCenter: {
    position: 'absolute',
    width: 110,
    alignItems: 'center',
    gap: 2,
  },
  clockTotal: {
    fontFamily: fonts.bold,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    marginTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontFamily: fonts.medium,
    fontSize: 11,
  },
  orbitWrap: {
    gap: 16,
  },
  orbitCenter: {
    position: 'absolute',
    alignItems: 'center',
    gap: 1,
  },
  orbitPct: {
    fontFamily: fonts.bold,
    fontSize: 24,
    fontVariant: ['tabular-nums'],
  },
  orbitLegend: {
    gap: 8,
  },
  orbitLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orbitLegendName: {
    flex: 1,
    fontFamily: fonts.semiBold,
    fontSize: 13,
  },
  orbitLegendVal: {
    fontFamily: fonts.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  goalPct: {
    position: 'absolute',
    fontFamily: fonts.bold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  splitWrap: {
    gap: 14,
  },
  splitCenter: {
    position: 'absolute',
    width: 96,
    alignItems: 'center',
    gap: 1,
  },
  splitTotal: {
    fontFamily: fonts.bold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  splitLegend: {
    gap: 6,
  },
  splitLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  splitLegendLabel: {
    flex: 1,
    fontFamily: fonts.semiBold,
    fontSize: 13,
  },
  splitLegendVal: {
    fontFamily: fonts.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
