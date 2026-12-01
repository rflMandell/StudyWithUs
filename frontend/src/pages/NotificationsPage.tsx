import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  CheckCheck,
  ChevronRight,
  Flame,
  Heart,
  MessageCircle,
  Settings,
  Trophy,
  Users,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { UserSearchBar } from '../components/UserSearchBar';
import { AlertError } from '../components/AlertError';
import { useNotifications } from '../context/NotificationContext';
import { InAppNotification, notificationService } from '../services/notificationService';

const POST_NOTIFICATION_TYPES = new Set([
  'NEW_COMMENT',
  'COMMENT_REPLY',
  'CHECKIN_LIKED',
  'COMMENT_LIKED',
]);

const PAGE_SIZE = 20;

const getNotificationTarget = (
  notification: InAppNotification
): { path: string; label: string } | null => {
  if (POST_NOTIFICATION_TYPES.has(notification.type)) {
    const targetPostId =
      notification.checkinId ||
      (notification.referenceType === 'CHECKIN' ? notification.referenceId : null);
    if (targetPostId) {
      return { path: `/posts/${targetPostId}`, label: 'Ver post' };
    }
  }

  if (notification.referenceType === 'COMMUNITY' && notification.referenceId) {
    return { path: `/communities/${notification.referenceId}`, label: 'Ver comunidade' };
  }

  return null;
};

const getNotificationVisual = (
  type: string
): { icon: React.ReactNode; color: string; bgColor: string } => {
  switch (type) {
    case 'CHECKIN_LIKED':
    case 'COMMENT_LIKED':
      return {
        icon: <Heart size={18} />,
        color: 'var(--danger)',
        bgColor: 'var(--danger-light)',
      };
    case 'NEW_COMMENT':
    case 'COMMENT_REPLY':
      return {
        icon: <MessageCircle size={18} />,
        color: 'var(--primary)',
        bgColor: 'var(--primary-light)',
      };
    case 'RANKING_UPDATED':
      return {
        icon: <Trophy size={18} />,
        color: 'var(--warning-text)',
        bgColor: 'var(--warning-light)',
      };
    case 'STREAK_UPDATED':
      return {
        icon: <Flame size={18} />,
        color: 'var(--warning-text)',
        bgColor: 'var(--warning-light)',
      };
    case 'POINTS_AWARDED':
      return {
        icon: <Award size={18} />,
        color: 'var(--success)',
        bgColor: 'var(--success-light)',
      };
    case 'MEMBER_JOINED':
    case 'JOIN_REQUEST_APPROVED':
    case 'COMMUNITY_INVITE':
      return {
        icon: <Users size={18} />,
        color: 'var(--primary)',
        bgColor: 'var(--primary-light)',
      };
    default:
      return {
        icon: <Bell size={18} />,
        color: 'var(--primary)',
        bgColor: 'var(--primary-light)',
      };
  }
};

const formatNotificationDate = (isoDate: string): string => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);

  if (diffMinutes < 1) return 'Agora mesmo';
  if (diffMinutes < 60) return `Há ${diffMinutes} min`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Há ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `Há ${diffDays} d`;

  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { unreadCount, decrementUnreadCount, clearUnreadCount } = useNotifications();

  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [initiallyUnreadIds, setInitiallyUnreadIds] = useState<Set<string>>(new Set());
  const [page, setPage] = useState<number>(0);
  const [hasNext, setHasNext] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [markingAll, setMarkingAll] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const unreadCountRef = useRef(unreadCount);
  unreadCountRef.current = unreadCount;

  const hasAutoMarkedRef = useRef(false);

  const loadNotifications = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const data = await notificationService.listNotifications(targetPage, PAGE_SIZE, false);
        const items = data.content || [];

        setNotifications((prev) => (append ? [...prev, ...items] : items));
        setPage(data.page);
        setHasNext(Boolean(data.hasNext));

        if (!append && !hasAutoMarkedRef.current) {
          const unreadIds = items.filter((item) => item.readAt === null).map((item) => item.id);
          if (unreadIds.length > 0 || unreadCountRef.current > 0) {
            hasAutoMarkedRef.current = true;
            setInitiallyUnreadIds(new Set(unreadIds));
            try {
              await notificationService.markAllAsRead();
              const readTimestamp = new Date().toISOString();
              setNotifications((prev) =>
                prev.map((item) => (item.readAt ? item : { ...item, readAt: readTimestamp }))
              );
              clearUnreadCount();
            } catch {
              // Leave notifications unread locally so the user can retry manually
            }
          }
        }
      } catch (err: any) {
        const message =
          err?.response?.data?.message ||
          err?.message ||
          'Não foi possível carregar suas notificações.';
        setError(message);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [clearUnreadCount]
  );

  useEffect(() => {
    void loadNotifications(0, false);
  }, [loadNotifications]);

  const hasUnreadItems = unreadCount > 0 || notifications.some((n) => n.readAt === null);

  const handleMarkAllAsRead = async () => {
    setMarkingAll(true);
    setError(null);
    try {
      await notificationService.markAllAsRead();
      const readTimestamp = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((item) => (item.readAt ? item : { ...item, readAt: readTimestamp }))
      );
      setInitiallyUnreadIds(new Set());
      clearUnreadCount();
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        'Não foi possível marcar as notificações como lidas.';
      setError(message);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleNotificationClick = async (notification: InAppNotification) => {
    if (notification.readAt === null) {
      try {
        const updated = await notificationService.markAsRead(notification.id);
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === notification.id
              ? { ...item, readAt: updated.readAt || new Date().toISOString() }
              : item
          )
        );
        decrementUnreadCount();
      } catch {
        // Proceed with navigation even if marking read fails
      }
    }

    const target = getNotificationTarget(notification);
    if (target) {
      navigate(target.path);
    }
  };

  const handleLoadMore = () => {
    if (!hasNext || loadingMore) return;
    void loadNotifications(page + 1, true);
  };

  return (
    <AppShell rightSidebar={<div className="widget-stack"><UserSearchBar /></div>}>
      <div className="container" style={{ maxWidth: '760px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
            marginBottom: '1.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Bell size={28} color="var(--primary)" />
            <div>
              <h1 style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.025em' }}>
                Notificações
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.925rem' }}>
                Acompanhe comentários, curtidas e atualizações das suas comunidades.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            {hasUnreadItems && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: 'auto', gap: '0.4rem', padding: '0.55rem 0.9rem', fontSize: '0.875rem' }}
                onClick={handleMarkAllAsRead}
                disabled={markingAll}
              >
                <CheckCheck size={16} />
                <span>{markingAll ? 'Marcando...' : 'Marcar todas como lidas'}</span>
              </button>
            )}
            <Link
              to="/settings"
              className="btn btn-secondary"
              style={{
                width: 'auto',
                gap: '0.4rem',
                padding: '0.55rem 0.9rem',
                fontSize: '0.875rem',
                textDecoration: 'none',
              }}
            >
              <Settings size={16} />
              <span>Configurações</span>
            </Link>
          </div>
        </div>

        <AlertError message={error} />

        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.5rem' }}>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>
              Carregando notificações...
            </p>
          </div>
        ) : notifications.length === 0 ? (
          <div
            className="card"
            style={{
              textAlign: 'center',
              padding: '3rem 1.5rem',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '0.75rem',
            }}
          >
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '9999px',
                backgroundColor: 'var(--bg-secondary)',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Bell size={22} />
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>
              Você ainda não possui notificações.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {notifications.map((notification) => {
              const target = getNotificationTarget(notification);
              const isInteractive = Boolean(target) || notification.readAt === null;
              const isHighlighted =
                notification.readAt === null || initiallyUnreadIds.has(notification.id);
              const visual = getNotificationVisual(notification.type);

              return (
                <div
                  key={notification.id}
                  className={isInteractive ? 'card card-clickable' : 'card'}
                  role={isInteractive ? 'button' : undefined}
                  tabIndex={isInteractive ? 0 : undefined}
                  onClick={isInteractive ? () => void handleNotificationClick(notification) : undefined}
                  onKeyDown={
                    isInteractive
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            void handleNotificationClick(notification);
                          }
                        }
                      : undefined
                  }
                  style={{
                    padding: '1rem 1.25rem',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.9rem',
                    borderColor: isHighlighted ? 'var(--primary)' : 'var(--border)',
                    backgroundColor: isHighlighted ? 'var(--primary-light)' : 'var(--bg-card)',
                  }}
                >
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '9999px',
                      backgroundColor: visual.bgColor,
                      color: visual.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: '0.1rem',
                    }}
                  >
                    {visual.icon}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                        marginBottom: '0.2rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontWeight: 600,
                            fontSize: '0.95rem',
                            color: 'var(--text-main)',
                          }}
                        >
                          {notification.title}
                        </span>
                        {isHighlighted && (
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              padding: '0.1rem 0.45rem',
                              borderRadius: '9999px',
                              backgroundColor: 'var(--primary)',
                              color: '#ffffff',
                            }}
                          >
                            Nova
                          </span>
                        )}
                      </div>

                      <span
                        style={{
                          fontSize: '0.8rem',
                          color: 'var(--text-muted)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatNotificationDate(notification.createdAt)}
                      </span>
                    </div>

                    <p
                      style={{
                        color: 'var(--text-muted)',
                        fontSize: '0.9rem',
                        marginBottom: target ? '0.5rem' : 0,
                        wordBreak: 'break-word',
                      }}
                    >
                      {notification.body}
                    </p>

                    {target && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem',
                          fontSize: '0.825rem',
                          fontWeight: 600,
                          color: 'var(--primary)',
                        }}
                      >
                        <span>{target.label}</span>
                        <ChevronRight size={14} />
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {hasNext && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.75rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ width: 'auto', minWidth: '180px' }}
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? 'Carregando...' : 'Carregar mais'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
};
