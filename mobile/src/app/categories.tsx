import { MaterialIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModalHeader, PressScale, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { getCategories, saveCategories, type CategoryItem } from '@/data/cache';
import { useSession } from '@/data/session';
import { fonts } from '@/theme/tokens';

export default function ManageCategoriesScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useSession();

  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [items, setItems] = useState<CategoryItem[]>([]);
  const [newName, setNewName] = useState('');

  useEffect(() => {
    void getCategories(kind).then(setItems);
  }, [kind]);

  async function persist(next: CategoryItem[]) {
    setItems(next);
    await saveCategories(kind, next);
  }

  async function handleAdd() {
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (items.some((i) => i.name.toLowerCase() === trimmed.toLowerCase())) {
      setNewName('');
      return;
    }
    await persist([...items, { name: trimmed, archived: false, isDefault: false }]);
    setNewName('');
  }

  async function toggleArchive(name: string) {
    await persist(items.map((i) => (i.name === name ? { ...i, archived: !i.archived } : i)));
  }

  async function handleDelete(name: string) {
    await persist(items.filter((i) => i.name !== name));
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.canvas }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}
    >
      <ModalHeader title="Categories" subtitle="Add, archive, or delete" />

      <View style={[styles.segWrap, { backgroundColor: colors.soft }]}>
        {(['expense', 'income'] as const).map((k) => {
          const active = kind === k;
          return (
            <PressScale
              key={k}
              onPress={() => setKind(k)}
              style={[styles.segBtn, active && { backgroundColor: colors.surface }]}
            >
              <Text style={{ fontFamily: active ? fonts.bold : fonts.medium, fontSize: 13, color: active ? colors.ink : colors.inkMuted }}>
                {k === 'expense' ? 'Expenses' : 'Income'}
              </Text>
            </PressScale>
          );
        })}
      </View>

      <SurfaceCard style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <TextInput
          value={newName}
          onChangeText={setNewName}
          placeholder={kind === 'expense' ? 'New expense category...' : 'New income category...'}
          placeholderTextColor={colors.inkSubtle}
          style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.ink }}
        />
        <PressScale onPress={() => void handleAdd()} style={[styles.addBtn, { backgroundColor: colors.strong }]}>
          <MaterialIcons name="add" size={18} color="#FFFFFF" />
          <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: '#FFFFFF' }}>Add</Text>
        </PressScale>
      </SurfaceCard>

      <SurfaceCard>
        {items.map((item, idx) => (
          <View key={item.name}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: fonts.semiBold,
                    fontSize: 15,
                    color: item.archived ? colors.inkSubtle : colors.ink,
                    textDecorationLine: item.archived ? 'line-through' : 'none',
                  }}
                >
                  {item.name}
                </Text>
                <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                  {item.archived ? 'Archived · Hidden in picker' : item.isDefault ? 'Default' : 'Custom'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <PressScale
                  onPress={() => void toggleArchive(item.name)}
                  accessibilityLabel={item.archived ? `Restore ${item.name}` : `Archive ${item.name}`}
                  style={[styles.iconBtn, { backgroundColor: colors.soft }]}
                >
                  <MaterialIcons name={item.archived ? 'unarchive' : 'archive'} size={18} color={colors.ink} />
                </PressScale>
                {!item.isDefault ? (
                  <PressScale
                    onPress={() => void handleDelete(item.name)}
                    accessibilityLabel={`Delete ${item.name}`}
                    style={[styles.iconBtn, { backgroundColor: colors.expenseSoft }]}
                  >
                    <MaterialIcons name="delete-outline" size={18} color={colors.expense} />
                  </PressScale>
                ) : null}
              </View>
            </View>
            {idx < items.length - 1 ? <View style={{ height: 1, backgroundColor: colors.divider }} /> : null}
          </View>
        ))}
      </SurfaceCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, gap: 16 },
  segWrap: { flexDirection: 'row', height: 44, padding: 4, borderRadius: 12, gap: 4 },
  segBtn: { flex: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 38, paddingHorizontal: 14, borderRadius: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 13, gap: 12 },
  iconBtn: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
