// AppErrorBoundary — Catches React render crashes, logs them to the
// dev-build-only 3-day logger, and offers instant recovery + log sharing.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppLogger } from '../services/appLogger';

interface State {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const detail = [error?.stack, info?.componentStack].filter(Boolean).join('\n');
    AppLogger.fatal('react-boundary', error?.message || 'Render crash', detail);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <View style={styles.root}>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.body}>{this.state.message}</Text>
        <View style={styles.actions}>
          <Pressable onPress={this.handleReset} style={[styles.btn, styles.primary]}>
            <Text style={styles.primaryText}>Try again</Text>
          </Pressable>
          {AppLogger.enabled ? (
            <Pressable
              onPress={() => { AppLogger.shareLogs().catch(() => {}); }}
              style={[styles.btn, styles.secondary]}
            >
              <Text style={styles.secondaryText}>Share logs</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0E1420',
    paddingHorizontal: 28,
  },
  title: {
    color: '#F3F6FB',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
  },
  body: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  btn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  primary: {
    backgroundColor: '#F7B033',
  },
  primaryText: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '700',
  },
  secondary: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryText: {
    color: '#F3F6FB',
    fontSize: 14,
    fontWeight: '600',
  },
});
