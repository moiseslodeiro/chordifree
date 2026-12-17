import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { KeyboardShortcutsDialog } from '../src/components/KeyboardShortcutsDialog';

describe('KeyboardShortcutsDialog', () => {
  it('lists the playback and practice shortcuts', () => {
    render(<KeyboardShortcutsDialog onClose={() => undefined} />);

    expect(screen.getByRole('dialog', { name: 'Atajos de teclado' })).toBeInTheDocument();
    expect(screen.getByText('Reproducir o pausar')).toBeInTheDocument();
    expect(screen.getByText('Compás anterior o siguiente')).toBeInTheDocument();
    expect(screen.getByText('Activar o desactivar el bucle A–B')).toBeInTheDocument();
    expect(screen.getByText('Repetir el compás actual')).toBeInTheDocument();
    expect(screen.getByText('Activar o desactivar el metrónomo')).toBeInTheDocument();
  });

  it('closes with Escape, the close button and the backdrop', () => {
    const onClose = vi.fn();
    const { rerender } = render(<KeyboardShortcutsDialog onClose={onClose} />);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledTimes(2);

    rerender(<KeyboardShortcutsDialog onClose={onClose} />);
    const dialog = screen.getByRole('dialog');
    fireEvent.click(dialog.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(3);

    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
