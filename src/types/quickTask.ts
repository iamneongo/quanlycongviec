export interface QuickTask {
  id: string;
  title: string;
  creatorId: string;
  creatorName: string;
  assigneeId: string;
  assigneeName: string;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  convertedBoardId: string | null;
  convertedTaskId: string | null;
}

export interface QuickTaskList {
  tasks: QuickTask[];
  total: number;
  openCount: number;
}
