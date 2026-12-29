// DiagnosticLogsModal — Dev-build-only viewer for the 3-day rolling log buffer.

import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, BorderRadius, Spacing, Typography } from '../theme';
import { AppLogger, LogEntry, LogSummary, summarizeLogs } from '../services/appLogger';
import { Badge, Button } from './ui';
import { RefreshCcw, X } from './icons';

interface DiagnosticLogsModalProps {
  visible: boolean;
  onClose: () => void;
  onChanged?: (summary: LogSummary) => void;
}

type FilterMode = 'all' | 'issues';

function formatTime(ms: number): string {
  const d = new Date(ms);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}:${ss}`;
}

export function DiagnosticLogsModal({ visible, onClose, onChanged }: DiagnosticLogsModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await AppLogger.getLogs();
      // Show newest first for quick review.
      const reversed = [...list].reverse();
      setEntries(reversed);
      onChanged?.(summarizeLogs(list));
    } finally {
      setLoading(false);
    }
  }, [onChanged]);

  useEffect(() => {
    if (visible) load();
  }, [visible, load]);

  const filtered =
    filter === 'issues'
      ? entries.filter((e) => e.l === 'error' || e.l === 'fatal' || e.l === 'warn' || e.tag === 'sudden-exit')
      : entries;

  const summary = summarizeLogs(entries);

  const handleShare = () => {
    AppLogger.shareLogs().catch(() => {
      Alert.alert('Share failed', 'Could not open the share sheet for logs.');
    });
  };

  const handleClear = () => {
    Alert.alert('Clear 3-day logs?', 'This permanently removes stored dev diagnostic entries.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          await AppLogger.clearLogs();
          setEntries([]);
          onChanged?.(summarizeLogs([]));
        },
      },
    ]);
  };

  const levelColor = (level: LogEntry['l']) => {
    switch (level) {
      case 'fatal':
      case 'error':
        return colors.dangerText;
      case 'warn':
        return colors.warningText;
      case 'event':
        return colors.brand;
      default:
        return colors.textSecondary;
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View
        style={[
          styles.root,
          {
            backgroundColor: colors.background,
            paddingTop: Math.max(insets.top, 12) + 8,
            paddingBottom: Math.max(insets.bottom, 12) + 8,
            paddingLeft: Math.max(insets.left, Spacing.base),
            paddingRight: Math.max(insets.right, Spacing.base),
          },
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>Diagnostic logs</Text>
              <Badge label="Dev · 3d" tone="warning" />
            </View>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {summary.count} entries · {summary.errorCount} errors · {summary.suddenExits} sudden exits
            </Text>
          </View>
          <Pressable
            onPress={load}
            accessibilityLabel="Refresh logs"
            style={[styles.iconBtn, { backgroundColor: colors.surface1, borderColor: colors.border }]}
          >
            <RefreshCcw size={17} color={colors.textPrimary} strokeWidth={1.9} />
          </Pressable>
          <Pressable
            onPress={onClose}
            accessibilityLabel="Close logs"
            style={[styles.iconBtn, { backgroundColor: colors.surface1, borderColor: colors.border }]}
          >
            <X size={17} color={colors.textPrimary} strokeWidth={2} />
          </Pressable>
        </View>

        {/* Filter pills */}
        <View style={styles.filters}>
          {(
            [
              ['all', `All (${summary.count})`],
              ['issues', `Warnings & errors (${entries.filter((e) => e.l !== 'info' && e.l !== 'event').length})`],
            ] as [FilterMode, string][]
          ).map(([id, label]) => {
            const active = filter === id;
            return (
              <Pressable
                key={id}
                onPress={() => setFilter(id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandFill : colors.surface1,
                    borderColor: active ? colors.brandBorder : colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? colors.brand : colors.textSecondary }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Log entries */}
        <FlatList
          data={filtered}
          keyExtractor={(item, idx) => `${item.t}-${item.tag}-${idx}`}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                {loading ? 'Loading logs…' : 'No matching entries in the last 3 days.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.row, { backgroundColor: colors.surface1, borderColor: colors.border }]}>
              <View style={styles.rowTop}>
                <Text style={[styles.level, { color: levelColor(item.l) }]}>
                  {item.l.toUpperCase()}
                </Text>
                <Text style={[styles.tag, { color: colors.textSecondary }]}>{item.tag}</Text>
                <Text style={[styles.time, { color: colors.textDisabled }]}>{formatTime(item.t)}</Text>
              </View>
              <Text style={[styles.msg, { color: colors.textPrimary }]} selectable>
                {item.m}
              </Text>
              {item.s ? (
                <Text style={[styles.stack, { color: colors.textSecondary }]} selectable numberOfLines={8}>
                  {item.s}
                </Text>
              ) : null}
            </View>
          )}
        />

        {/* Actions */}
        <View style={styles.footer}>
          <Button label="Share logs" onPress={handleShare} style={{ flex: 1 }} />
          <Button label="Clear" variant="secondary" onPress={handleClear} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  title: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.xl,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    marginTop: 2,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filters: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  chipText: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.xs,
  },
  list: {
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  empty: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
  },
  row: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm + 2,
    gap: 4,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  level: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: 10.5,
  },
  tag: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: 11,
  },
  time: {
    marginLeft: 'auto',
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  msg: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.xs + 0.5,
    lineHeight: 18,
  },
  stack: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: 10.5,
    lineHeight: 15,
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
  },
});
