import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  School,
  CheckCircle2,
  History,
  ArrowUpRight,
  ArrowDownLeft,
  Clock,
  Crown,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { AppShell } from '../components/AppShell';
import { ActivityFeed } from '../components/ActivityFeed';
import { CreatePostModal } from '../components/CreatePostModal';
import { UserSearchBar } from '../components/UserSearchBar';
import { PointTransaction, UserPointsSummary } from '../types/points';
import { pointsService } from '../services/pointsService';

export const DashboardPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [pointsSummary, setPointsSummary] = useState<UserPointsSummary | null>(null);
  const [transactions, setTransactions] = useState<PointTransaction[]>([]);
  const [isLoadingPoints, setIsLoadingPoints] = useState(true);
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [feedRefreshKey, setFeedRefreshKey] = useState(0);

  const fetchPoints = useCallback(async () => {
    try {
      const [summary, history] = await Promise.all([
        pointsService.getPointsSummary(),
        pointsService.getPointsHistory(0, 10),
      ]);
      setPointsSummary(summary);
      setTransactions(history.content);
    } catch (err) {
      console.error('Erro ao carregar dados de pontos:', err);
    } finally {
      setIsLoadingPoints(false);
    }
  }, []);

  useEffect(() => {
    fetchPoints();
  }, [fetchPoints]);

  const handlePostCreated = async () => {
    setIsCreatePostOpen(false);
    setFeedRefreshKey((prev) => prev + 1);
    await Promise.all([fetchPoints(), refreshUser?.()]);
  };

  if (!user) return null;

  const currentPointsValue = pointsSummary?.currentPoints ?? user.lifetimePoints;
  const lifetimePointsValue = pointsSummary?.lifetimePoints ?? user.lifetimePoints;
  const milestoneProgress = isLoadingPoints
    ? 0
    : currentPointsValue <= 0
    ? 0
    : currentPointsValue % 100 === 0
    ? 100
    : currentPointsValue % 100;

  const rightWidgets = (
    <div className="widget-stack">
      <UserSearchBar />

      <div className="widget-premium">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.45rem',
          }}
        >
          <Crown size={18} />
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>
            Seja Premium
          </h3>
        </div>
        <p
          style={{
            fontSize: '0.84rem',
            lineHeight: 1.45,
            color: 'rgba(255, 255, 255, 0.9)',
            marginBottom: '0.85rem',
          }}
        >
          Desbloqueie análises avançadas, selos exclusivos e metas ilimitadas.
        </p>
        <Link to="/settings" className="widget-premium-cta">
          <span>Conhecer planos</span>
          <ArrowUpRight size={14} />
        </Link>
      </div>

      <div className="widget-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.6rem',
          }}
        >
          <Award size={19} color="var(--primary)" />
          <h3 style={{ fontSize: '0.98rem', fontWeight: 700, margin: 0 }}>Pontuação Atual</h3>
        </div>

        <p
          className="tabular-nums font-display"
          style={{
            fontSize: '1.85rem',
            fontWeight: 800,
            color: 'var(--primary)',
            lineHeight: 1.1,
            letterSpacing: '-0.025em',
          }}
        >
          {isLoadingPoints ? '...' : currentPointsValue}{' '}
          <span
            style={{
              fontSize: '0.9rem',
              fontWeight: 500,
              color: 'var(--text-muted)',
              letterSpacing: 0,
            }}
          >
            pontos
          </span>
        </p>

        <p
          className="tabular-nums"
          style={{
            fontSize: '0.82rem',
            color: 'var(--text-muted)',
            marginTop: '0.4rem',
          }}
        >
          Total vitalício acumulado: {isLoadingPoints ? '...' : lifetimePointsValue} pts
        </p>

        <div
          aria-hidden="true"
          style={{
            marginTop: '0.75rem',
            height: '7px',
            width: '100%',
            borderRadius: 'var(--radius-pill)',
            background: 'var(--lavender-soft)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${milestoneProgress}%`,
              borderRadius: 'var(--radius-pill)',
              background: 'var(--gradient-brand)',
              transition: 'width 240ms var(--ease-out)',
            }}
          />
        </div>
      </div>

      <div className="widget-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.6rem',
          }}
        >
          <School size={19} color="var(--lilac)" />
          <h3 style={{ fontSize: '0.98rem', fontWeight: 700, margin: 0 }}>Dados Acadêmicos</h3>
        </div>

        <p style={{ fontWeight: 600, fontSize: '0.925rem', color: 'var(--text-main)' }}>
          {user.institution || 'Instituição não informada'}
        </p>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.15rem' }}>
          {user.course || 'Curso não informado'}
        </p>

        <div
          style={{
            marginTop: '0.75rem',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.28rem 0.65rem',
            borderRadius: 'var(--radius-pill)',
            backgroundColor: 'var(--success-light)',
            color: 'var(--success)',
            fontSize: '0.78rem',
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={15} />
          <span>Conta Verificada e Ativa</span>
        </div>
      </div>

      <div className="widget-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.85rem',
          }}
        >
          <History size={18} color="var(--primary)" />
          <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>Extrato de Pontos</h2>
        </div>

        {isLoadingPoints ? (
          <p
            style={{
              color: 'var(--text-muted)',
              fontSize: '0.85rem',
              textAlign: 'center',
              padding: '1rem 0',
            }}
          >
            Carregando histórico de transações...
          </p>
        ) : transactions.length === 0 ? (
          <p
            style={{
              color: 'var(--text-muted)',
              fontSize: '0.85rem',
              textAlign: 'center',
              padding: '1rem 0',
            }}
          >
            Nenhuma transação de pontos registrada ainda. Faça um check-in em uma comunidade para pontuar!
          </p>
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
              maxHeight: '280px',
              overflowY: 'auto',
              paddingRight: '0.15rem',
            }}
          >
            {transactions.map((tx) => {
              const isPositive = tx.amount > 0;

              return (
                <div
                  key={tx.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.65rem',
                    padding: '0.6rem 0.75rem',
                    backgroundColor: 'var(--bg-secondary)',
                    borderRadius: 'var(--radius)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                    <div
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '50%',
                        backgroundColor: isPositive ? 'var(--success-light)' : 'var(--danger-light)',
                        color: isPositive ? 'var(--success)' : 'var(--danger)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {isPositive ? <ArrowUpRight size={15} /> : <ArrowDownLeft size={15} />}
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontWeight: 600,
                            fontSize: '0.83rem',
                            color: 'var(--text-main)',
                          }}
                        >
                          {tx.type === 'CHECKIN'
                            ? 'Check-in Realizado'
                            : tx.type === 'REVERSAL'
                            ? 'Estorno de Check-in'
                            : tx.type}
                        </span>
                        {tx.reversedAt && (
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              color: 'var(--warning-text)',
                              backgroundColor: 'var(--warning-light)',
                              padding: '0.1rem 0.35rem',
                              borderRadius: 'var(--radius-sm)',
                            }}
                          >
                            Estornado
                          </span>
                        )}
                      </div>
                      <p
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                          marginTop: '0.1rem',
                        }}
                      >
                        <Clock size={11} />
                        {new Date(tx.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span
                      className="tabular-nums"
                      style={{
                        fontWeight: 700,
                        fontSize: '0.85rem',
                        color: isPositive ? 'var(--success)' : 'var(--danger)',
                      }}
                    >
                      {isPositive ? `+${tx.amount}` : tx.amount} pts
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <AppShell
        feedMode
        onOpenCreatePost={() => setIsCreatePostOpen(true)}
        rightSidebar={rightWidgets}
      >
        <div
          style={{
            padding: '1.1rem 0 0.9rem',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <h1 style={{ fontSize: '1.45rem', fontWeight: 800 }}>Olá, {user.name}! 👋</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.2rem' }}>
            Sua consistência acadêmica começa aqui.
          </p>
        </div>

        <ActivityFeed
          refreshKey={feedRefreshKey}
          onPostCreated={async () => {
            await Promise.all([fetchPoints(), refreshUser?.()]);
          }}
        />
      </AppShell>

      <CreatePostModal
        isOpen={isCreatePostOpen}
        onClose={() => setIsCreatePostOpen(false)}
        onCreated={handlePostCreated}
      />
    </>
  );
};
