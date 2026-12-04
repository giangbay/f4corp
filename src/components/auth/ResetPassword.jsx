import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (newPassword.length < 10) {
      setError("Mật khẩu mới cần có ít nhất 10 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Không thể đặt lại mật khẩu.");
        return;
      }
      setMessage(data.message);
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-page" id="dat-lai-mat-khau" data-section-label="Đặt lại mật khẩu">
      <div className="auth-card">
        <span className="eyebrow">Mộc Nhiên chào bạn</span>
        <h1>Đặt lại mật khẩu</h1>

        {!token ? (
          <>
            <p className="form-message form-message-error" role="alert">
              Thiếu mã đặt lại mật khẩu hợp lệ.
            </p>
            <Link className="text-link auth-back-link" to="/login">
              ← Quay lại trang đăng nhập
            </Link>
          </>
        ) : (
          <>
            <form className="auth-form" onSubmit={handleSubmit}>
              <label htmlFor="new-password">Mật khẩu mới</label>
              <input
                id="new-password"
                name="newPassword"
                className="form-control"
                type="password"
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
                required
                disabled={Boolean(message)}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
              <span className="field-hint">Tối thiểu 10 ký tự.</span>

              <label htmlFor="confirm-password">Nhập lại mật khẩu mới</label>
              <input
                id="confirm-password"
                name="confirmPassword"
                className="form-control"
                type="password"
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
                required
                disabled={Boolean(message)}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />

              {error && (
                <p className="form-message form-message-error" role="alert">
                  {error}
                </p>
              )}
              {message && (
                <div>
                  <p className="form-message" role="status">
                    {message}
                  </p>
                  <button
                    type="button"
                    className="button"
                    onClick={() => navigate("/login", { replace: true })}
                  >
                    Đi tới trang đăng nhập
                  </button>
                </div>
              )}

              <button
                className="button"
                type="submit"
                disabled={submitting || Boolean(message)}
              >
                {submitting
                  ? "Đang cập nhật…"
                  : message
                    ? "Đã đổi mật khẩu"
                    : "Lưu mật khẩu mới"}
              </button>
            </form>
            <Link className="text-link auth-back-link" to="/login">
              ← Quay lại trang đăng nhập
            </Link>
          </>
        )}
      </div>
    </section>
  );
}