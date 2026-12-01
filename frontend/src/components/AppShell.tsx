import React, { useState } from 'react';
import { Navbar } from './Navbar';
import { CreatePostModal } from './CreatePostModal';
import { useAuth } from '../hooks/useAuth';

interface AppShellProps {
  children: React.ReactNode;
  rightSidebar?: React.ReactNode;
  onOpenCreatePost?: () => void;
  onPostCreated?: () => Promise<void> | void;
  feedMode?: boolean;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  rightSidebar,
  onOpenCreatePost,
  onPostCreated,
  feedMode = false,
}) => {
  const { refreshUser } = useAuth();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleOpenCreatePost = () => {
    if (onOpenCreatePost) {
      onOpenCreatePost();
    } else {
      setIsModalOpen(true);
    }
  };

  const handleCreated = async () => {
    setIsModalOpen(false);
    if (onPostCreated) {
      await onPostCreated();
    }
    await refreshUser?.();
  };

  const hasRightSidebar = Boolean(rightSidebar);

  return (
    <div className={`app-shell ${hasRightSidebar ? 'app-shell--with-widgets' : 'app-shell--two-col'}`}>
      <Navbar onOpenCreatePost={handleOpenCreatePost} />

      <main className={`app-main ${feedMode ? 'app-main--feed' : ''}`}>
        {children}
      </main>

      {hasRightSidebar && (
        <aside className="app-widgets" aria-label="Widgets e ferramentas">
          <div className="app-widgets-sticky">{rightSidebar}</div>
        </aside>
      )}

      {!onOpenCreatePost && (
        <CreatePostModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
};
