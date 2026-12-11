// SPDX-License-Identifier: AGPL-3.0-only
import { FloatingColorPicker } from './FloatingColorPicker.js';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { axe } from '../../../test-utils';

describe('FloatingColorPicker', () => {
  it('is a plain trigger that opens the panel', async () => {
    const onOpen = vi.fn();
    const { container } = render(
      <FloatingColorPicker currentColor="#008939" onOpen={onOpen} variant="font" />
    );
    const button = screen.getByRole('button', { name: 'Textfarbe ändern' });
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button).not.toHaveAttribute('aria-expanded');
    await userEvent.click(button);
    expect(onOpen).toHaveBeenCalledOnce();
    expect(await axe(container)).toHaveNoViolations();
  });
});
