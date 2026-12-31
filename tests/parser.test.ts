import { describe, expect, it } from 'vitest';
import { parseTaskInput } from '../src/utils/parser';

describe('chrono-node task parser', () => {
  const ref = new Date(2026, 11, 31, 9, 40, 0);

  it('parses "Call plumber Friday 3pm !high"', () => {
    const res = parseTaskInput('Call plumber Friday 3pm !high', {
      referenceDate: ref,
    });
    expect(res.cleanTitle).toBe('Call plumber');
    expect(res.dueDate).toBe('2027-01-01');
    expect(res.dueTime).toBe('15:00');
    expect(res.priority).toBe('high');
    expect(res.detectedDateText).toBe('Friday 3pm');
  });

  it('omits dueTime when only a date is mentioned', () => {
    const res = parseTaskInput('Pay rent tomorrow', { referenceDate: ref });
    expect(res.cleanTitle).toBe('Pay rent');
    expect(res.dueDate).toBe('2027-01-01');
    expect(res.dueTime).toBeNull();
    expect(res.priority).toBe('normal');
  });

  it('supports dismissing the detected date chip without stripping text', () => {
    const res = parseTaskInput('Call plumber Friday 3pm !high', {
      referenceDate: ref,
      dismissDate: true,
    });
    expect(res.cleanTitle).toBe('Call plumber Friday 3pm');
    expect(res.dueDate).toBeNull();
    expect(res.dueTime).toBeNull();
    expect(res.priority).toBe('high');
  });

  it('leaves undated plain text untouched', () => {
    const res = parseTaskInput('Buy oat milk', { referenceDate: ref });
    expect(res.cleanTitle).toBe('Buy oat milk');
    expect(res.dueDate).toBeNull();
    expect(res.dueTime).toBeNull();
    expect(res.detectedDateText).toBeNull();
  });
});
