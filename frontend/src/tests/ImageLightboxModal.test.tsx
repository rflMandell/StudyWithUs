import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ImageLightboxModal } from '../components/ImageLightboxModal';

describe('ImageLightboxModal', () => {
  it('renders nothing when isOpen is false or imageUrl is missing', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <ImageLightboxModal
        isOpen={false}
        imageUrl="https://example.com/photo.webp"
        alt="Foto ampliada"
        onClose={onClose}
      />
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(
      <ImageLightboxModal
        isOpen={true}
        imageUrl={null}
        alt="Foto ampliada"
        onClose={onClose}
      />
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders the image inside an accessible dialog when open', () => {
    const onClose = vi.fn();
    render(
      <ImageLightboxModal
        isOpen={true}
        imageUrl="https://example.com/photo.webp"
        alt="Foto da comunidade"
        onClose={onClose}
      />
    );

    const dialog = screen.getByRole('dialog', { name: 'Foto da comunidade' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    const img = screen.getByAltText('Foto da comunidade') as HTMLImageElement;
    expect(img).toHaveAttribute('src', 'https://example.com/photo.webp');
  });

  it('closes when clicking outside the image or clicking the close button, but not when clicking the image', () => {
    const onClose = vi.fn();
    render(
      <ImageLightboxModal
        isOpen={true}
        imageUrl="https://example.com/photo.webp"
        alt="Foto da comunidade"
        onClose={onClose}
      />
    );

    fireEvent.click(screen.getByAltText('Foto da comunidade'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('dialog', { name: 'Foto da comunidade' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Fechar visualização' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('closes when pressing the Escape key', () => {
    const onClose = vi.fn();
    render(
      <ImageLightboxModal
        isOpen={true}
        imageUrl="https://example.com/photo.webp"
        alt="Foto da comunidade"
        onClose={onClose}
      />
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
