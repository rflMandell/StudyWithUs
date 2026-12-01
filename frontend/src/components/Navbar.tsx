import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BookOpen,
  Home,
  Compass,
  Bell,
  Users,
  User as UserIcon,
  Settings,
  ShieldCheck,
  PenSquare,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../context/NotificationContext';
import { isAdminRole } from '../services/adminService';
import { CreatePostModal } from './CreatePostModal';

interface NavbarProps {
  onOpenCreatePost?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenCreatePost }) => {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const location = useLocation();
  const [internalModalOpen, setInternalModalOpen] = useState(false);

  const handleOpenPost = () => {
    if (onOpenCreatePost) {
      onOpenCreatePost();
    } else {
      setInternalModalOpen(true);
    }
  };

  const navItems = [
    {
      to: '/',
      label: 'Home',
      icon: Home,
      isActive: location.pathname === '/',
      hideOnCompactMobile: false,
    },
    {
      to: '/explore',
      label: 'Explorar',
      icon: Compass,
      isActive: location.pathname.startsWith('/explore'),
      hideOnCompactMobile: false,
    },
    {
      to: '/notifications',
      label: 'Notificações',
      icon: Bell,
      isActive: location.pathname === '/notifications',
      badgeCount: unreadCount,
      hideOnCompactMobile: false,
    },
    {
      to: '/communities',
      label: 'Comunidades',
      icon: Users,
      isActive: location.pathname.startsWith('/communities'),
      hideOnCompactMobile: false,
    },
    {
      to: '/profile',
      label: 'Perfil',
      icon: UserIcon,
      isActive: location.pathname.startsWith('/profile'),
      hideOnCompactMobile: false,
    },
    {
      to: '/settings',
      label: 'Configurações',
      icon: Settings,
      isActive: location.pathname.startsWith('/settings'),
      hideOnCompactMobile: true,
    },
  ];

  return (
    <>
      <aside className="app-sidebar" aria-label="Navegação principal">
        <div className="sidebar-top">
          <Link to="/" className="sidebar-brand" aria-label="StudyWithUs Home">
            <span className="sidebar-brand-icon">
              <BookOpen size={20} strokeWidth={2.2} />
            </span>
            <span className="sidebar-brand-text">StudyWithUs</span>
          </Link>

          {user && (
            <nav className="sidebar-nav">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-label={item.label}
                    aria-current={item.isActive ? 'page' : undefined}
                    className={`sidebar-link ${item.isActive ? 'sidebar-link--active' : ''} ${
                      item.hideOnCompactMobile ? 'sidebar-link--secondary-mobile' : ''
                    }`}
                  >
                    <Icon size={20} strokeWidth={item.isActive ? 2.4 : 1.9} />
                    <span className="sidebar-link-label">{item.label}</span>
                    {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                      <span
                        data-testid="unread-notifications-badge"
                        className="sidebar-badge"
                        aria-label={`${item.badgeCount} ${
                          item.badgeCount === 1 ? 'notificação não lida' : 'notificações não lidas'
                        }`}
                      >
                        {item.badgeCount > 99 ? '99+' : item.badgeCount}
                      </span>
                    )}
                  </Link>
                );
              })}

              {isAdminRole(user.globalRole) && (
                <Link
                  to="/admin"
                  aria-label="Admin"
                  aria-current={location.pathname.startsWith('/admin') ? 'page' : undefined}
                  className={`sidebar-link sidebar-link--secondary-mobile ${
                    location.pathname.startsWith('/admin') ? 'sidebar-link--active' : ''
                  }`}
                >
                  <ShieldCheck size={20} strokeWidth={location.pathname.startsWith('/admin') ? 2.4 : 1.9} />
                  <span className="sidebar-link-label">Admin</span>
                </Link>
              )}

              <button
                type="button"
                onClick={handleOpenPost}
                className="sidebar-cta"
                aria-label="Novo Post"
              >
                <PenSquare size={18} strokeWidth={2.2} />
                <span className="sidebar-cta-label">Novo Post</span>
              </button>
            </nav>
          )}
        </div>

        {user && (
          <Link to="/profile" className="sidebar-profile" aria-label={`Perfil de ${user.name}`}>
            <div className="sidebar-avatar">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                (user.name || user.username || 'U').charAt(0).toUpperCase()
              )}
            </div>
            <div className="sidebar-profile-meta">
              <span className="sidebar-profile-name">{user.name}</span>
              <span className="sidebar-profile-handle">@{user.username}</span>
            </div>
            <span className="user-badge sidebar-profile-pts">{user.lifetimePoints} pts</span>
          </Link>
        )}
      </aside>

      {!onOpenCreatePost && internalModalOpen && (
        <CreatePostModal
          isOpen={internalModalOpen}
          onClose={() => setInternalModalOpen(false)}
          onCreated={() => {
            setInternalModalOpen(false);
          }}
        />
      )}
    </>
  );
};
