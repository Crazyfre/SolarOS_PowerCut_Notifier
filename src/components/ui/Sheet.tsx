// Sheet — elevated bottom sheet for station picker and settings pickers.
// Preserves Modal + View + FlatList structure verified by UI navigation tests.

import React from 'react';
import { Modal, View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, Typography, Spacing, BorderRadius } from '../../theme';
import { Button } from './Button';

export interface SheetRowProps {
  id?: string;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  selected?: boolean;
  onPress: () => void;
}

function SheetRow({ title, subtitle, icon, selected, onPress }: SheetRowProps) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityLabel={`Select ${title}`}
      accessibilityRole="button"
      style={[
        styles.row,
        {
          backgroundColor: selected ? colors.brandFill : colors.surface2,
          borderColor: selected ? colors.brandBorder : colors.border,
        },
      ]}
    >
      {icon ? <View style={[styles.iconBadge, { backgroundColor: colors.surface1 }]}>{icon}</View> : null}
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        ) : null}
      </View>
      {selected ? <View style={[styles.checkDot, { backgroundColor: colors.brand }]} /> : null}
    </TouchableOpacity>
  );
}

interface SheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children?: React.ReactNode;
  rows?: SheetRowProps[];
}

export function Sheet({ visible, title, subtitle, onClose, children, rows }: SheetProps) {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="slide"
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View
          style={[
            styles.sheet,
            { paddingBottom: Spacing['2xl'] + insets.bottom },
            { backgroundColor: colors.surface3, borderColor: colors.border },
            shadows.sheet as object,
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
          ) : null}
          {rows ? (
            <FlatList
              data={rows}
              keyExtractor={(r, index) => r.id ?? `${r.title}:${index}`}
              renderItem={({ item }) => <SheetRow {...item} />}
              ItemSeparatorComponent={() => <View style={{ height: Spacing.sm }} />}
              style={styles.list}
            />
          ) : (
            children
          )}
          <Button label="Cancel" onPress={onClose} variant="secondary" full style={{ marginTop: Spacing.lg }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: BorderRadius.stage,
    borderTopRightRadius: BorderRadius.stage,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: Spacing.xl,
    paddingBottom: Spacing['2xl'],
    maxHeight: '75%',
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    marginBottom: Spacing.lg,
  },
  title: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.xl,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  list: {
    flexGrow: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    minHeight: 58,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.base,
  },
  rowSubtitle: {
    fontFamily: Typography.fontFamily.mono,
    fontSize: Typography.fontSize.xs,
    marginTop: 2,
  },
  checkDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});
