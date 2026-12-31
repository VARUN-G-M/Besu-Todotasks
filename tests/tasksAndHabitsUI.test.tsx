import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../src/App';

describe('Besu Panel & Icon integration UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders FloatingIcon with tooltip', async () => {
    window.history.pushState({}, '', '/?window=icon');
    render(<App />);
    const btn = await screen.findByRole('button', { name: 'Besu — Tasks' });
    expect(btn).toHaveAttribute('title', 'Besu — Tasks');
  });

  it('adds future-dated task with detected chips into Upcoming/All, supports delete & 5s undo', async () => {
    window.history.pushState({}, '', '/?window=panel');
    render(<App />);

    const input = await screen.findByPlaceholderText('What needs to be done?');
    await waitFor(() => expect(screen.getByText('0 pending')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Collapse panel' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quit Besu' })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'Call plumber Friday 3pm !high' } });

    expect(screen.getByLabelText('Remove detected date')).toBeInTheDocument();
    expect(screen.getByText('High priority')).toBeInTheDocument();

    fireEvent.submit(input.closest('form')!);
    expect(screen.getByText('1 pending')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Upcoming' }));
    expect(screen.getByText('Call plumber')).toBeInTheDocument();
    expect(screen.getByText('High')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.submit(input.closest('form')!);
    expect(screen.getByText('1 pending')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Delete "Call plumber"'));
    expect(screen.queryByText('Call plumber')).not.toBeInTheDocument();
    expect(screen.getByText('0 pending')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /undo/i }));
    expect(screen.getByText('Call plumber')).toBeInTheDocument();
    expect(screen.getByText('1 pending')).toBeInTheDocument();
  });

  it('allows dismissing detected date chip before saving without stripping phrase', async () => {
    window.history.pushState({}, '', '/?window=panel');
    render(<App />);

    const input = await screen.findByPlaceholderText('What needs to be done?');
    await waitFor(() => expect(screen.getByText('0 pending')).toBeInTheDocument());

    fireEvent.change(input, { target: { value: 'Read book tomorrow' } });
    fireEvent.click(screen.getByLabelText('Remove detected date'));
    fireEvent.submit(input.closest('form')!);

    expect(screen.getByText('Read book tomorrow')).toBeInTheDocument();
  });

  it('supports double-click inline edit, completing, and Clear Completed with Undo', async () => {
    window.history.pushState({}, '', '/?window=panel');
    render(<App />);

    const input = await screen.findByPlaceholderText('What needs to be done?');
    await waitFor(() => expect(screen.getByText('0 pending')).toBeInTheDocument());

    fireEvent.change(input, { target: { value: 'Draft memo' } });
    fireEvent.submit(input.closest('form')!);

    fireEvent.doubleClick(screen.getByText('Draft memo'));
    const editBox = screen.getByLabelText('Edit task title');
    fireEvent.change(editBox, { target: { value: 'Changed' } });
    fireEvent.keyDown(editBox, { key: 'Escape' });
    expect(screen.getByText('Draft memo')).toBeInTheDocument();

    fireEvent.doubleClick(screen.getByText('Draft memo'));
    const editBox2 = screen.getByLabelText('Edit task title');
    fireEvent.change(editBox2, { target: { value: 'Draft final memo' } });
    fireEvent.keyDown(editBox2, { key: 'Enter' });
    expect(screen.getByText('Draft final memo')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Mark "Draft final memo" complete'));
    expect(screen.getByText('Completed (1)')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Completed (1)'));
    expect(screen.getByText('Draft final memo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear Completed' }));
    expect(screen.queryByText('Completed (1)')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /undo/i }));
    expect(screen.getByText('Completed (1)')).toBeInTheDocument();
  });

  it('creates habits, checks off today, and displays streak', async () => {
    window.history.pushState({}, '', '/?window=panel');
    render(<App />);

    await waitFor(() => expect(screen.getByText('0 pending')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('tab', { name: 'Habits' }));
    const habitInput = screen.getByLabelText('New habit name');
    fireEvent.change(habitInput, { target: { value: 'Drink water' } });
    fireEvent.submit(habitInput.closest('form')!);

    expect(screen.getByText('Drink water')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Check off Drink water for today' }),
    );
    expect(screen.getByLabelText('1 day streak')).toBeInTheDocument();
  });

  it('shows timed today tasks on Plan timeline and unschedules without deleting', async () => {
    window.history.pushState({}, '', '/?window=panel');
    render(<App />);

    const input = await screen.findByPlaceholderText('What needs to be done?');
    await waitFor(() => expect(screen.getByText('0 pending')).toBeInTheDocument());

    fireEvent.change(input, { target: { value: 'Standup today 9am' } });
    fireEvent.submit(input.closest('form')!);

    fireEvent.click(screen.getByRole('tab', { name: 'Plan' }));
    expect(screen.getByText('Standup')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Unschedule Standup'));
    fireEvent.click(screen.getByRole('tab', { name: 'Tasks' }));
    expect(screen.getByText('Standup')).toBeInTheDocument();
  });
});
