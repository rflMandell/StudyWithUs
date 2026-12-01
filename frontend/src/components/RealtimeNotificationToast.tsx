import React, { useEffect, useState } from 'react';
import { Bell, Flame, Trophy, CheckCircle, X, Sparkles, Heart, MessageSquare } from 'lucide-react';
import { realtimeService } from '../services/realtimeService';
import { RealtimeNotification } from '../types/realtime';

export const RealtimeNotificationToast: React.FC = () => {
  const [notifications, setNotifications] = useState<RealtimeNotification[]>([]);

  useEffect(() => {
    const timeouts = new Set<ReturnType<typeof setTimeout>>();

    const unsubscribe = realtimeService.subscribe((notification) => {
      setNotifications((prev) => [notification, ...prev.slice(0, 4)]);

      // Auto-dismiss after 6 seconds
      const timeoutId = setTimeout(() => {
        timeouts.delete(timeoutId);
        setNotifications((current) => current.filter((n) => n.id !== notification.id));
      }, 6000);
      timeouts.add(timeoutId);
    });

    return () => {
      unsubscribe();
      timeouts.forEach((id) => clearTimeout(id));
      timeouts.clear();
    };
  }, []);

  const dismiss = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  if (notifications.length === 0) return null;

  const getIcon = (type: string) => {
    switch (type) {
      case 'NEW_CHECKIN':
        return <Sparkles size={18} color="var(--primary)" />;
      case 'RANKING_UPDATED':
        return <Trophy size={18} color="var(--warning-text)" />;
      case 'STREAK_UPDATED':
        return <Flame size={18} color="var(--lilac)" />;
      case 'POINTS_AWARDED':
        return <CheckCircle size={18} color="var(--success)" />;
      case 'CHECKIN_LIKED':
      case 'COMMENT_LIKED':
        return <Heart size={18} color="var(--danger)" />;
      case 'NEW_COMMENT':
      case 'COMMENT_REPLY':
        return <MessageSquare size={18} color="var(--primary)" />;
      default:
        return <Bell size={18} color="var(--primary)" />;
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: '1.25rem',
        right: '1.25rem',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        maxWidth: '380px',
        width: 'calc(100vw - 2.5rem)',
        pointerEvents: 'none',
      }}
    >
      {notifications.map((notification) => (
        <div
          key={notification.id}
          className="card"
          style={{
            margin: 0,
            padding: '0.875rem 1rem',
            boxShadow: 'var(--shadow-md)',
            border: '1px solid var(--border-strong)',
            borderLeft: '4px solid var(--primary)',
            backgroundColor: 'var(--bg-card)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.75rem',
            pointerEvents: 'auto',
            animation: 'fadeUpIn 240ms var(--ease-out) forwards',
          }}
        >
          <div
            style={{
              marginTop: '0.1rem',
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              backgroundColor: 'var(--primary-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {getIcon(notification.type)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-main)' }}>
                {notification.title}
              </h4>
              <button
                type="button"
                onClick={() => dismiss(notification.id)}
                aria-label="Fechar notificação"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '0.15rem',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  alignItems: 'center',
                  transition: 'color 150ms ease, background-color 150ms ease',
                }}
              >
                <X size={14} />
              </button>
            </div>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {notification.message}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
};
