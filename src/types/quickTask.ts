export interface QuickTask {
  assignees?: { id: string; name: string }[];
  messageCount?: number;
  unreadCount?: number;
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

export interface QuickAttachment {
  name: string;
  url: string;
  size: number;
  type: "pdf" | "doc" | "sheet" | "file";
}

export interface QuickMessage {
  id: string;
  seq: string;
  taskId: string;
  senderId: string;
  senderName: string;
  body: string;
  attachments: QuickAttachment[];
  createdAt: string;
}

export interface QuickConversation {
  task: QuickTask;
  messages: QuickMessage[];
  hasMore: boolean;
}

export interface QuickTaskList {
  tasks: QuickTask[];
  total: number;
  openCount: number;
}
