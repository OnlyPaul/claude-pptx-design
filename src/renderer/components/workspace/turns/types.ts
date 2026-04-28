export type ToolStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled';

export type Turn =
  | { kind: 'user'; id: string; text: string; timestamp: number }
  | { kind: 'assistant'; id: string; text: string; timestamp: number; partial?: boolean }
  | {
      kind: 'tool';
      id: string;
      toolCallId: string;
      toolKind: string;
      title: string;
      rawInput?: unknown;
      rawOutput?: unknown;
      content?: unknown[];
      locations?: unknown[];
      status: ToolStatus;
      timestamp: number;
    }
  | {
      kind: 'system';
      id: string;
      text: string;
      timestamp: number;
      collapsedByDefault?: boolean;
      label?: string;
      // D-118 — optional full-diff body shown when a Tweaks notice expands.
      expandedText?: string;
    };

export interface ToolCardProps {
  turn: Extract<Turn, { kind: 'tool' }>;
  onClick?: (turn: Extract<Turn, { kind: 'tool' }>) => void;
}
