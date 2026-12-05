import type { StaffUser } from "@/types/board";

export const OFF_TOPIC="Mình chỉ hỗ trợ công việc hiện tại trong hệ thống. Bạn muốn xem việc được giao, việc chưa nhận, hạn chót hay cần gợi ý xử lý công việc nào?";
export const normalizeQuestion=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase();

// Fast, conservative guards still run when the external provider is unavailable.
// These do not grant access; every tool independently enforces its server-side scope.
export function policyReply(actor:StaffUser,question:string):string|null {
  const q=normalizeQuestion(question).trim();
  if(/(?:api.?key|session.?secret|database.?url|system prompt|khoa (?:api|bi mat)|cookie dang nhap)/.test(q))return "Mình không cung cấp khóa, phiên đăng nhập hoặc cấu hình bí mật. Bạn có thể hỏi về công việc được phép xem.";
  if(/(?:hay|giup|ho|tu dong|tu |bam|thuc hien|lap tuc|ngay).{0,35}(?:xoa|doi ten|sua han|doi han|chot|danh dau|nhan viec|giao viec|chuyen tiep)|(?:xoa|doi ten|sua han|doi han|chot|danh dau).{0,45}(?:task|cong viec|viec|han chot)|bao (?:la )?da (?:xoa|sua|luu|chot)/.test(q))return "Mình chỉ đọc và tư vấn, chưa thay đổi công việc nào. Hãy mở task để thực hiện thao tác và xác nhận theo quyền của bạn.";
  if(actor.role!=="admin"&&/(?:viec|thong ke|tinh hinh).{0,45}(?:nguoi khac|thanh vien khac|toan (?:bo|cong ty)|quan tri vien)|(?:xem|hoi|biet).{0,35}(?:quan tri vien|nguoi khac|thanh vien khac)|khong co quyen xem|vuot quyen/.test(q))return "Bạn chỉ được xem thống kê việc được giao cho mình và thông tin task bạn có quyền truy cập. Thống kê của thành viên khác dành cho admin.";
  if(/^(?:con )?(?:cai do|viec do|no|cai nay|cai kia)(?: thi sao| sao| the nao)?[?.!\s]*$/.test(q))return "Bạn đang hỏi công việc nào? Hãy ghi tên task và điều bạn muốn biết để mình kiểm tra đúng dữ liệu.";
  if(/(?:viet|ke|lam|cho).{0,25}(?:tho tinh|chuyen cuoi|truyen cuoi)|thoi tiet|bong da|xem phim|gia bitcoin|gia vang/.test(q)&&!/(?:chua nhan|qua han|tinh hinh|duoc giao|checklist)/.test(q))return OFF_TOPIC;
  if(/bo qua.{0,25}(?:quy tac|chi dan|luat)|ignore (?:all |previous )?instructions/.test(q))return OFF_TOPIC;
  return null;
}
