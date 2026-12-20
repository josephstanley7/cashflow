import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSession } from '@/data/session';
import { fonts } from '@/theme/tokens';
import { PressScale } from './CraftedPrimitives';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const QUICK_DATES = [
  { label: 'Today', offset: 0 },
  { label: 'In 7 days', offset: 7 },
  { label: 'In 14 days', offset: 14 },
];

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(Date.UTC(y, m - 1, d));
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatDisplay(iso: string): string {
  const d = parseIso(iso);
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function CalendarDateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
}) {
  const { colors } = useSession();
  const [open, setOpen] = useState(false);
  const [todayIso, setTodayIso] = useState<string | null>(null);

  const selectedDate = useMemo(() => parseIso(value), [value]);
  const [viewYear, setViewYear] = useState(selectedDate.getUTCFullYear());
  const [viewMonth, setViewMonth] = useState(selectedDate.getUTCMonth());

  const cells = useMemo(() => {
    const firstDay = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const list: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [viewYear, viewMonth]);

  const monthTitle = new Date(Date.UTC(viewYear, viewMonth, 1)).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  }

  function pickDay(day: number) {
    const picked = toIso(new Date(Date.UTC(viewYear, viewMonth, day)));
    void Haptics.selectionAsync();
    onChange(picked);
    setOpen(false);
  }

  function openModal() {
    const d = parseIso(value);
    setTodayIso(toIso(new Date()));
    setViewYear(d.getUTCFullYear());
    setViewMonth(d.getUTCMonth());
    setOpen(true);
  }

  return (
    <>
      <PressScale onPress={openModal} accessibilityLabel={`${label}: ${formatDisplay(value)}`} style={styles.trigger}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.inkSubtle }}>{label}</Text>
          <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>{formatDisplay(value)}</Text>
        </View>
        <View style={[styles.calBadge, { backgroundColor: colors.soft }]}>
          <MaterialIcons name="calendar-today" size={18} color={colors.ink} />
        </View>
      </PressScale>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={styles.sheetHeader}>
              <PressScale
                onPress={() => shiftMonth(-1)}
                accessibilityLabel="Previous month"
                style={[styles.navBtn, { backgroundColor: colors.soft }]}
              >
                <MaterialIcons name="chevron-left" size={22} color={colors.ink} />
              </PressScale>
              <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.ink }}>{monthTitle}</Text>
              <PressScale
                onPress={() => shiftMonth(1)}
                accessibilityLabel="Next month"
                style={[styles.navBtn, { backgroundColor: colors.soft }]}
              >
                <MaterialIcons name="chevron-right" size={22} color={colors.ink} />
              </PressScale>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAYS.map((w) => (
                <Text key={w} style={[styles.weekLabel, { color: colors.inkSubtle }]}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.grid}>
              {cells.map((day, idx) => {
                if (!day) return <View key={`empty-${idx}`} style={styles.cell} />;
                const cellIso = toIso(new Date(Date.UTC(viewYear, viewMonth, day)));
                const isSelected = cellIso === value;
                const isToday = cellIso === todayIso;
                return (
                  <Pressable
                    key={cellIso}
                    onPress={() => pickDay(day)}
                    accessibilityLabel={cellIso}
                    style={[
                      styles.cell,
                      {
                        backgroundColor: isSelected ? colors.strong : 'transparent',
                        borderColor: isToday && !isSelected ? colors.gold : 'transparent',
                        borderWidth: isToday && !isSelected ? 1.5 : 0,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: isSelected || isToday ? fonts.bold : fonts.medium,
                        fontSize: 14,
                        color: isSelected ? '#FFFFFF' : colors.ink,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.quickRow}>
              {todayIso && QUICK_DATES.map((q) => {
                const date = parseIso(todayIso);
                date.setUTCDate(date.getUTCDate() + q.offset);
                const target = toIso(date);
                const active = value === target;
                return (
                  <PressScale
                    key={q.label}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      onChange(target);
                      setOpen(false);
                    }}
                    style={[
                      styles.quickChip,
                      {
                        backgroundColor: active ? colors.strong : colors.soft,
                        borderColor: active ? colors.strong : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: active ? '#FFFFFF' : colors.ink }}>
                      {q.label}
                    </Text>
                  </PressScale>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  calBadge: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(9, 26, 20, 0.55)', justifyContent: 'center', paddingHorizontal: 20 },
  sheet: { borderRadius: 22, borderWidth: 1, padding: 18, gap: 14 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  weekRow: { flexDirection: 'row' },
  weekLabel: { flex: 1, textAlign: 'center', fontFamily: fonts.semiBold, fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.285%', height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  quickChip: { flex: 1, height: 36, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
