import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import LeaveConfirmDialog from './LeaveConfirmDialog';

const handlers = () => ({ onSaveAndLeave: jest.fn(), onLeave: jest.fn(), onStay: jest.fn() });

describe('LeaveConfirmDialog (#182)', () => {
  test('hidden when closed', () => {
    render(<LeaveConfirmDialog open={false} {...handlers()} />);
    expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument();
  });

  test('offers save, leave and stay', () => {
    const h = handlers();
    render(<LeaveConfirmDialog open {...h} />);
    fireEvent.click(screen.getByText('Save draft and leave'));
    fireEvent.click(screen.getByText('Leave without saving'));
    fireEvent.click(screen.getByText('Stay'));
    expect(h.onSaveAndLeave).toHaveBeenCalledTimes(1);
    expect(h.onLeave).toHaveBeenCalledTimes(1);
    expect(h.onStay).toHaveBeenCalled();
  });

  test('save button shows progress and cannot be pressed twice', () => {
    render(<LeaveConfirmDialog open saving {...handlers()} />);
    expect(screen.getByText('Saving...').closest('button')).toBeDisabled();
  });

  test('Escape means stay', () => {
    const h = handlers();
    render(<LeaveConfirmDialog open {...h} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(h.onStay).toHaveBeenCalled();
    expect(h.onLeave).not.toHaveBeenCalled();
  });
});
