export type Priority = "low" | "medium" | "high" | "urgent";

export type ColumnColor = "gray" | "blue" | "amber" | "green" | "purple" | "rose";

export type TagColor = "gray" | "blue" | "purple" | "pink" | "amber" | "green" | "red";

export type StepStatus = "pending" | "in_progress" | "done";

export type ProjectStatus =
  | "survey"
  | "design"
  | "construction"
  | "handover"
  | "completed";

export type UserRole = "admin" | "member";

export interface StaffUser {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  role: UserRole;
  departmentId?: string;
  title: string;
  active: boolean;
  createdAt?: string;
}

export interface Tag {
  id: string;
  label: string;
  color: TagColor;
}

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface DocumentItem {
  id: string;
  name: string;
  url: string;
  type: "folder" | "doc" | "sheet" | "pdf" | "link" | "file";
  uploadedBy?: string;
  uploadedAt?: string;
  size?: number;
  stepCode?: string;
}

export interface TaskHistoryEntry {
  id: string;
  action:
    | "created"
    | "status_changed"
    | "handoff"
    | "accepted"
    | "rejected"
    | "checklist"
    | "file_uploaded"
    | "file_removed"
    | "completed"
    | "updated";
  actor: string;
  detail: string;
  stepCode?: string;
  createdAt: string;
}

export interface Department {
  id: string;
  name: string;
  icon: string;
  color: TagColor;
}

export interface TimelineStep {
  id: string;
  code: string; // B1, B2, B3...
  title: string;
  assignee: string;
  departmentId: string;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  status: StepStatus;
  folderName: string;
  documents: DocumentItem[];
}

export interface HandoffEntry {
  subtasks?: Subtask[];
  assignees?: string[];
  id: string;
  stepCode: string; // B1, B2, B3...
  assignee: string;
  departmentId: string;
  note: string;
  result?: string; // Kết quả đã thực hiện của chặng
  kind?: "handoff" | "revision"; // Bàn giao | Yêu cầu chỉnh sửa
  folderName?: string;
  documents: DocumentItem[];
  startedAt: string;
  acceptedAt?: string; // Thời điểm bấm "Nhận việc"
  completedAt?: string;
  handedOffBy?: string;
}

export interface Task {
  assignees?: string[];
  id: string;
  columnId: string;
  departmentId?: string; // Phòng ban phụ trách công việc này trong công trình
  stepId?: string; // Linked Timeline step (B1, B2...)
  sponsor?: string; // Chủ trì / Quản lý A
  handoffs?: HandoffEntry[]; // Lịch sử chuyền bóng B1 -> B2 -> ...
  finalDocumentId?: string; // File kết quả cuối khi chốt xong
  completedAt?: string; // Thời điểm chốt hoàn thành
  title: string;
  description: string;
  priority: Priority;
  tags: Tag[];
  dueDate?: string; // ISO YYYY-MM-DD
  assignee?: string;
  folderName?: string;
  documents?: DocumentItem[];
  subtasks: Subtask[];
  history?: TaskHistoryEntry[];
  createdBy?: string;
  createdById?: string;
  createdAt: string;
}

export interface Column {
  id: string;
  title: string;
  color: ColumnColor;
}

export type BoardKind = "construction" | "department" | "outsource";
export type BoardLifecycleStatus = "in_progress" | "completed";
export interface CreateBoardInput {
  title: string;
  kind?: BoardKind;
  partnerName?: string;
  partnerType?: "company" | "individual";
  lifecycleStatus?: BoardLifecycleStatus;
  departmentId?: string;
  clientName?: string;
  location?: string;
}

export interface Board {
  kind?: BoardKind;
  partnerName?: string;
  partnerType?: "company" | "individual";
  lifecycleStatus?: BoardLifecycleStatus;
  id: string;
  departmentId: string;
  icon: string;
  title: string;
  description: string;
  clientName?: string; // Chủ đầu tư
  location?: string; // Địa chỉ công trình
  projectStatus?: ProjectStatus; // Giai đoạn công trình
  projectLead?: string; // Chỉ huy trưởng / Chủ trì công trình
  columns: Column[];
  timelineSteps: TimelineStep[];
  tasks: Task[];
}

export type NotificationType =
  | "quick_message"
  | "assigned"
  | "handoff"
  | "revision"
  | "accepted"
  | "rejected"
  | "status_changed"
  | "file_uploaded"
  | "completed"
  | "deleted";

export interface AppNotification {
  id: string;
  recipientName: string;
  recipientUserId?: string;
  actorName: string;
  type: NotificationType;
  title: string;
  message: string;
  boardId?: string;
  taskId?: string;
  read: boolean;
  createdAt: string;
}
