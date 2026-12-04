import { useState } from "react";

export function ForgotPasswordForm({ onBackToLogin }) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Không thể gửi yêu cầu lúc này.");
        return;
      }
      setMessage(data.message);
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-forgot-box">
      <h2>Quên mật khẩu</h2>
      <p className="auth-description">
        Nhập email tài khoản để nhận liên kết đặt lại mật khẩu.
      </p>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label htmlFor="reset-email">Email</label>
        <input
          id="reset-email"
          name="email"
          className="form-control"
          type="email"
          maxLength={254}
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@example.com"
        />
        {error && (
          <p className="form-message form-message-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="form-message" role="status">
            {message}
          </p>
        )}
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? "Đang gửi…" : "Gửi yêu cầu đặt lại"}
        </button>
      </form>
      {onBackToLogin && (
        <button
          type="button"
          className="text-link auth-back-link"
          onClick={onBackToLogin}
        >
          ← Quay lại đăng nhập
        </button>
      )}
    </div>
  );
}