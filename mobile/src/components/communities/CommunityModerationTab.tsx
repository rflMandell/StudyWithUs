import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AlertTriangle, CheckCircle2, History, ShieldAlert, XCircle } from 'lucide-react-native';
import type {
  AuditLog,
  ModerationAction,
  Report,
  ReportStatus,
} from '@studywithus/shared/types';
import { formatRelativeTime } from '@studywithus/shared/utils';

import { Badge, Button, Card, Input, Text, type BadgeVariant } from '@/components/ui';
import { extractApiError } from '@/services/authService';
import {
  dismissReport,
  listAuditLogs,
  listReports,
  resolveReport,
} from '@/services/communityService';
import { useTheme } from '@/theme';

type ModerationSubTab = 'reports' | 'audit';

const STATUS_FILTERS: ReadonlyArray<{ value: ReportStatus; label: string }> = [
  { value: 'PENDING', label: 'Pendentes' },
  { value: 'RESOLVED', label: 'Resolvidas' },
  { value: 'DISMISSED', label: 'Dispensadas' },
];

const STATUS_BADGE: Record<ReportStatus, { label: string; variant: BadgeVariant }> = {
  PENDING: { label: 'Pendente', variant: 'warning' },
  RESOLVED: { label: 'Resolvida', variant: 'success' },
  DISMISSED: { label: 'Dispensada', variant: 'neutral' },
};

const TARGET_LABELS: Record<string, string> = {
  CHECKIN: 'Publicação',
  COMMENT: 'Comentário',
  COMMUNITY: 'Comunidade',
  USER: 'Usuário',
  MEDIA: 'Mídia',
};

export interface CommunityModerationTabProps {
  communityId: string;
}

export function CommunityModerationTab({ communityId }: CommunityModerationTabProps) {
  const { colors, radii, spacing } = useTheme();

  const [subTab, setSubTab] = useState<ModerationSubTab>('reports');
  const [statusFilter, setStatusFilter] = useState<ReportStatus>('PENDING');

  const [reports, setReports] = useState<Report[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState<string | null>(null);
  const [notesByReport, setNotesByReport] = useState<Record<string, string>>({});
  const [actingReportId, setActingReportId] = useState<string | null>(null);

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    setReportsError(null);
    try {
      const response = await listReports({
        communityId,
        status: statusFilter,
        page: 0,
        size: 20,
      });
      setReports(response.content);
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível carregar as denúncias.',
      );
      setReportsError(extracted.message);
    } finally {
      setReportsLoading(false);
    }
  }, [communityId, statusFilter]);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const response = await listAuditLogs({
        communityId,
        page: 0,
        size: 30,
      });
      setAuditLogs(response.content);
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível carregar os registros de auditoria.',
      );
      setAuditError(extracted.message);
    } finally {
      setAuditLoading(false);
    }
  }, [communityId]);

  useEffect(() => {
    if (subTab === 'reports') {
      void loadReports();
    } else {
      void loadAudit();
    }
  }, [subTab, loadReports, loadAudit]);

  const handleResolve = async (reportId: string, action: ModerationAction) => {
    if (actingReportId) {
      return;
    }
    setActingReportId(reportId);
    setReportsError(null);
    const notes = notesByReport[reportId]?.trim() || undefined;

    try {
      await resolveReport(reportId, { action, notes });
      await loadReports();
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível processar a denúncia.',
      );
      setReportsError(extracted.message);
    } finally {
      setActingReportId(null);
    }
  };

  const handleDismiss = async (reportId: string) => {
    if (actingReportId) {
      return;
    }
    setActingReportId(reportId);
    setReportsError(null);
    const notes = notesByReport[reportId]?.trim() || undefined;

    try {
      await dismissReport(reportId, notes ? { notes } : undefined);
      await loadReports();
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível dispensar a denúncia.',
      );
      setReportsError(extracted.message);
    } finally {
      setActingReportId(null);
    }
  };

  return (
    <View style={{ gap: spacing.md }} testID="community-moderation-tab">
      <View
        style={[
          styles.subTabBar,
          {
            backgroundColor: colors.bgSecondary,
            borderRadius: radii.md,
            padding: 4,
            gap: 4,
          },
        ]}
      >
        <Pressable
          testID="moderation-subtab-reports"
          accessibilityRole="tab"
          accessibilityState={{ selected: subTab === 'reports' }}
          onPress={() => setSubTab('reports')}
          style={[
            styles.subTabButton,
            {
              backgroundColor:
                subTab === 'reports' ? colors.bgCard : 'transparent',
              borderRadius: radii.sm,
              gap: spacing.xs,
            },
          ]}
        >
          <ShieldAlert
            size={15}
            color={subTab === 'reports' ? colors.primary : colors.textMuted}
          />
          <Text
            variant="label"
            color={subTab === 'reports' ? colors.primary : colors.textMuted}
          >
            Denúncias
          </Text>
        </Pressable>

        <Pressable
          testID="moderation-subtab-audit"
          accessibilityRole="tab"
          accessibilityState={{ selected: subTab === 'audit' }}
          onPress={() => setSubTab('audit')}
          style={[
            styles.subTabButton,
            {
              backgroundColor:
                subTab === 'audit' ? colors.bgCard : 'transparent',
              borderRadius: radii.sm,
              gap: spacing.xs,
            },
          ]}
        >
          <History
            size={15}
            color={subTab === 'audit' ? colors.primary : colors.textMuted}
          />
          <Text
            variant="label"
            color={subTab === 'audit' ? colors.primary : colors.textMuted}
          >
            Auditoria
          </Text>
        </Pressable>
      </View>

      {subTab === 'reports' ? (
        <View style={{ gap: spacing.md }}>
          <View style={[styles.filterRow, { gap: spacing.xs }]}>
            {STATUS_FILTERS.map((filter) => {
              const selected = statusFilter === filter.value;
              return (
                <Pressable
                  key={filter.value}
                  testID={`reports-filter-${filter.value}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setStatusFilter(filter.value)}
                  style={[
                    styles.filterChip,
                    {
                      borderRadius: radii.pill,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected
                        ? colors.primaryLight
                        : colors.bgSecondary,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs + 2,
                    },
                  ]}
                >
                  <Text
                    variant="caption"
                    color={selected ? colors.primary : colors.textMuted}
                  >
                    {filter.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {reportsError ? (
            <View
              accessibilityRole="alert"
              style={[
                styles.errorBox,
                {
                  backgroundColor: colors.dangerLight,
                  borderColor: colors.dangerBorder,
                  borderRadius: radii.md,
                  padding: spacing.md,
                },
              ]}
            >
              <Text variant="caption" color={colors.dangerText}>
                {reportsError}
              </Text>
            </View>
          ) : null}

          {reportsLoading ? (
            <View style={[styles.centered, { paddingVertical: spacing.xl, gap: spacing.sm }]}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text variant="bodyMuted">Carregando denúncias...</Text>
            </View>
          ) : reports.length === 0 ? (
            <Card variant="secondary" style={[styles.centered, { gap: spacing.xs }]}>
              <CheckCircle2 size={24} color={colors.success} />
              <Text variant="label">Nenhuma denúncia nesta categoria</Text>
            </Card>
          ) : (
            <View style={{ gap: spacing.md }}>
              {reports.map((report) => {
                const badge = STATUS_BADGE[report.status] ?? STATUS_BADGE.PENDING;
                const isPending = report.status === 'PENDING';
                const busy = actingReportId === report.id;

                return (
                  <Card
                    key={report.id}
                    testID={`report-card-${report.id}`}
                    variant="elevated"
                    style={{ gap: spacing.sm }}
                  >
                    <View style={styles.reportHeader}>
                      <View style={[styles.badgeGroup, { gap: spacing.xs }]}>
                        <Badge
                          label={TARGET_LABELS[report.targetType] ?? report.targetType}
                          variant="neutral"
                        />
                        <Badge label={badge.label} variant={badge.variant} />
                      </View>
                      <Text variant="caption">
                        {formatRelativeTime(report.createdAt)}
                      </Text>
                    </View>

                    <Text variant="label">Motivo: {report.reason}</Text>
                    {report.description ? (
                      <Text variant="bodyMuted">{report.description}</Text>
                    ) : null}

                    {isPending ? (
                      <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
                        <Input
                          testID={`report-notes-${report.id}`}
                          placeholder="Notas da moderação (opcional)"
                          value={notesByReport[report.id] ?? ''}
                          onChangeText={(text) =>
                            setNotesByReport((prev) => ({
                              ...prev,
                              [report.id]: text,
                            }))
                          }
                        />
                        <View style={[styles.actionsWrap, { gap: spacing.xs }]}>
                          <Button
                            testID={`report-remove-${report.id}`}
                            title="Remover conteúdo"
                            variant="danger"
                            size="sm"
                            loading={busy}
                            onPress={() => {
                              void handleResolve(report.id, 'REMOVE_CONTENT');
                            }}
                          />
                          <Button
                            testID={`report-warn-${report.id}`}
                            title="Advertir usuário"
                            variant="secondary"
                            size="sm"
                            leftIcon={<AlertTriangle size={14} color={colors.warningText} />}
                            disabled={busy}
                            onPress={() => {
                              void handleResolve(report.id, 'WARN_USER');
                            }}
                          />
                          <Button
                            testID={`report-dismiss-${report.id}`}
                            title="Dispensar"
                            variant="ghost"
                            size="sm"
                            leftIcon={<XCircle size={14} color={colors.primary} />}
                            disabled={busy}
                            onPress={() => {
                              void handleDismiss(report.id);
                            }}
                          />
                        </View>
                      </View>
                    ) : null}
                  </Card>
                );
              })}
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {auditError ? (
            <View
              accessibilityRole="alert"
              style={[
                styles.errorBox,
                {
                  backgroundColor: colors.dangerLight,
                  borderColor: colors.dangerBorder,
                  borderRadius: radii.md,
                  padding: spacing.md,
                },
              ]}
            >
              <Text variant="caption" color={colors.dangerText}>
                {auditError}
              </Text>
            </View>
          ) : null}

          {auditLoading ? (
            <View style={[styles.centered, { paddingVertical: spacing.xl, gap: spacing.sm }]}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text variant="bodyMuted">Carregando auditoria...</Text>
            </View>
          ) : auditLogs.length === 0 ? (
            <Card variant="secondary" style={[styles.centered, { gap: spacing.xs }]}>
              <History size={24} color={colors.textMuted} />
              <Text variant="label">Nenhum registro de auditoria</Text>
            </Card>
          ) : (
            auditLogs.map((log) => (
              <Card
                key={log.id}
                testID={`audit-log-${log.id}`}
                style={{ padding: spacing.md, gap: spacing.xs }}
              >
                <View style={styles.reportHeader}>
                  <Badge label={log.action} variant="primary" />
                  <Text variant="caption">{formatRelativeTime(log.createdAt)}</Text>
                </View>
                <Text variant="caption">
                  Alvo: {TARGET_LABELS[log.targetType] ?? log.targetType} ({log.targetId})
                </Text>
                {log.metadata ? (
                  <Text variant="caption" color={colors.textMuted} numberOfLines={2}>
                    {log.metadata}
                  </Text>
                ) : null}
              </Card>
            ))
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  subTabBar: {
    flexDirection: 'row',
  },
  subTabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  filterChip: {
    borderWidth: 1,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    borderWidth: 1,
  },
  reportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
});
