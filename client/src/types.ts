export type Priority = 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
export type TicketStatus =
  | 'OPEN'
  | 'TRIAGED'
  | 'FIX_READY'
  | 'TESTS_FAILED'
  | 'DEPLOYED'
  | 'REJECTED';

export interface PipelineRun {
  id: number;
  ticketId: number;
  provider: string;
  targetFile: string;
  summary: string;
  diffText: string;
  patchedCode: string;
  testCode: string;
  testsPassed: boolean;
  testOutput: string;
  durationMs: number;
  createdAt: string;
}

export interface DeploymentLog {
  id: number;
  ticketId: number;
  approvedBy: string;
  notes: string | null;
  deployedAt: string;
}

export interface Ticket {
  id: number;
  title: string;
  description: string;
  targetModule: string;
  priority: Priority;
  status: TicketStatus;
  triageReason: string;
  createdAt: string;
  updatedAt: string;
  runs: PipelineRun[];
  deployments: DeploymentLog[];
}

