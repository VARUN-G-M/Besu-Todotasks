import * as chrono from 'chrono-node';
import type { TaskPriority } from '../types/besu';
import { formatHHMM, getLocalDateKey } from './dates';

export interface ParsedTaskInput {
  rawText: string;
  cleanTitle: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
  detectedDateText: string | null;
  detectedPriorityToken: string | null;
}

export interface ParseTaskOptions {
  referenceDate?: Date;
  dismissDate?: boolean;
  dismissPriority?: boolean;
}

const PRIORITY_TOKEN_RE = /(?:^|\s)(!(?:high|normal))(?=\s|$)/gi;

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function stripSpan(text: string, start: number, end: number): string {
  return collapseWhitespace(`${text.slice(0, start)} ${text.slice(end)}`);
}

export function parseTaskInput(
  rawText: string,
  options: ParseTaskOptions = {},
): ParsedTaskInput {
  const referenceDate = options.referenceDate ?? new Date();
  let priority: TaskPriority = 'normal';
  let detectedPriorityToken: string | null = null;

  let workingText = rawText;
  const matches = [...rawText.matchAll(PRIORITY_TOKEN_RE)];
  if (matches.length > 0) {
    const lastToken = matches[matches.length - 1][1];
    detectedPriorityToken = lastToken;
    if (!options.dismissPriority) {
      priority = lastToken.toLowerCase() === '!high' ? 'high' : 'normal';
      workingText = collapseWhitespace(rawText.replace(PRIORITY_TOKEN_RE, ' '));
    }
  }

  const chronoInput = workingText;
  const results = chrono.en.parse(chronoInput, referenceDate, {
    forwardDate: true,
  });

  if (results.length === 0) {
    return {
      rawText,
      cleanTitle: collapseWhitespace(workingText),
      dueDate: null,
      dueTime: null,
      priority,
      detectedDateText: null,
      detectedPriorityToken,
    };
  }

  const best = results[0];
  const detectedDateText = best.text;

  if (options.dismissDate) {
    return {
      rawText,
      cleanTitle: collapseWhitespace(workingText),
      dueDate: null,
      dueTime: null,
      priority,
      detectedDateText,
      detectedPriorityToken,
    };
  }

  const parsedDate = best.start.date();
  const dueDate = getLocalDateKey(parsedDate);
  const hasExplicitTime = best.start.isCertain('hour');
  const dueTime = hasExplicitTime
    ? formatHHMM(parsedDate.getHours(), parsedDate.getMinutes())
    : null;

  const strippedTitle = stripSpan(
    chronoInput,
    best.index,
    best.index + best.text.length,
  );

  const cleanTitle = strippedTitle || collapseWhitespace(workingText);

  return {
    rawText,
    cleanTitle,
    dueDate,
    dueTime,
    priority,
    detectedDateText,
    detectedPriorityToken,
  };
}
