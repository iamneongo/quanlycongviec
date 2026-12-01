"use client";

import React, { useEffect, useState } from "react";
import { LogIn, ShieldCheck } from "lucide-react";
import { StaffUser } from "@/types/board";

export default function LoginPage() {
  const [employeeCode, setEmployeeCode] = useState("");
  const [password, setPassword] = useState("");
  const [adminName, setAdminName] = useState("");
  const [needsSetup, setNeedsSetup] = useState(false);
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/setup", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { needsSetup: false }))
      .then((data: { needsSetup?: boolean }) => {
        const setup = Boolean(data.needsSetup);
        setNeedsSetup(setup);
        if (setup) {
          setEmployeeCode("NV001");
        }
      })
      .catch(() => {})
      .finally(() => setCheckingSetup(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = needsSetup ? "/api/auth/setup" : "/api/auth/login";
      const payload = needsSetup
        ? { employeeCode, name: adminName, password }
        : { employeeCode, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { user?: StaffUser; error?: string };
      if (!res.ok || !data.user) {
        setError(
          data.error ||
            (needsSetup
              ? "Không thể khởi tạo tài khoản quản trị."
              : "Mã nhân viên hoặc mật khẩu không đúng.")
        );
        return;
      }
      window.location.href = "/";
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--notion-sidebar)] text-[var(--foreground)] overflow-y-auto">
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-[430px] rounded-2xl border border-[var(--notion-border)] bg-[var(--background)] p-8 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#37352f] text-[16px] font-bold text-white">
              Q
            </div>
            <div>
              <h1 className="text-[20px] font-bold text-[var(--foreground)]">
                {needsSetup
                  ? "Khởi tạo tài khoản Quản trị"
                  : "Đăng nhập Quản lý công việc"}
              </h1>
              <p className="text-[13px] text-[var(--notion-muted)]">
                {needsSetup
                  ? "Tạo tài khoản quản trị đầu tiên để bắt đầu sử dụng"
                  : "Đăng nhập bằng mã nhân viên và mật khẩu được cấp"}
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-5 rounded-lg bg-[#fdebec] px-3.5 py-2.5 text-[13px] text-[#b83743]">
              {error}
            </div>
          )}

          {checkingSetup ? (
            <div className="mt-6 py-8 text-center text-[13px] text-[var(--notion-muted)]">
              Đang kiểm tra trạng thái hệ thống...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-[var(--foreground)]">
                  Mã nhân viên
                </label>
                <input
                  autoFocus
                  required
                  type="text"
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value)}
                  placeholder="VD: NV001"
                  className="w-full rounded-lg border border-[var(--notion-border)] bg-transparent px-3.5 py-2.5 text-[13.5px] uppercase placeholder:normal-case outline-none focus:border-[#2383e2]"
                />
              </div>

              {needsSetup && (
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-medium text-[var(--foreground)]">
                    Họ và tên
                  </label>
                  <input
                    required
                    type="text"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="VD: Nguyễn Văn A"
                    className="w-full rounded-lg border border-[var(--notion-border)] bg-transparent px-3.5 py-2.5 text-[13.5px] outline-none focus:border-[#2383e2]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-[var(--foreground)]">
                  Mật khẩu
                </label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu được cấp..."
                  className="w-full rounded-lg border border-[var(--notion-border)] bg-transparent px-3.5 py-2.5 text-[13.5px] outline-none focus:border-[#2383e2]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2383e2] py-2.5 text-[14px] font-semibold text-white hover:bg-[#1b6ec2] disabled:opacity-60"
              >
                {needsSetup ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                {loading
                  ? "Đang xác thực..."
                  : needsSetup
                  ? "Tạo tài khoản & Đăng nhập"
                  : "Đăng nhập"}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
