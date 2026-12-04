import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import { fetchApi, useApiResource } from "../../services/api.js";

const VIETNAM_OFFSET = "+07:00";
const STANDARD_SHIFT_MINUTES = 5 * 60;

function getVietnamDateTime(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
    .format(date)
    .replace(" ", "T");
}

function getVietnamDate(date = new Date()) {
  return getVietnamDateTime(date).slice(0, 10);
}

function formatCurrency(value) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatShiftDate(date) {
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(`${date}T12:00:00${VIETNAM_OFFSET}`));
}

function getShiftMinutes(shift) {
  return Number.isFinite(Number(shift.workedMinutes))
    ? Number(shift.workedMinutes)
    : 0;
}

function getShiftPay(minutes) {
  const standardMinutes = Math.min(minutes, STANDARD_SHIFT_MINUTES);
  const overtimeMinutes = Math.max(0, minutes - STANDARD_SHIFT_MINUTES);
  return Math.round(
    (standardMinutes / 60) * 20000 + (overtimeMinutes / 60) * 30000,
  );
}

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `${hours} giờ ${remainder} phút`;
}

function formatAttendanceCountdown(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function getShiftState(shift, now) {
  const today = getVietnamDate(now);
  const todayTimestamp = now.getTime();
  const startTimestamp = new Date(
    `${shift.shiftDate}T${shift.startTime}:00${VIETNAM_OFFSET}`,
  ).getTime();
  const endTimestamp = new Date(
    `${shift.shiftDate}T${shift.endTime}:00${VIETNAM_OFFSET}`,
  ).getTime();
  const isToday = shift.shiftDate === today;

  if (!shift.isApproved) {
    return { label: "Chờ xác nhận lịch" };
  }
  if (shift.isCompleted) {
    return { label: "Đã xác nhận ngày làm" };
  }
  if (shift.checkOutAt) {
    return { label: "Chờ xác nhận ngày công" };
  }
  if (shift.checkInAt) {
    if (isToday) {
      return { label: "Đang làm", canCheckOut: true };
    }
    return { label: "Đã check-in" };
  }
  if (shift.shiftDate < today) {
    return { label: "Ca đã qua" };
  }
  if (!isToday || todayTimestamp < startTimestamp) {
    if (!isToday) return { label: "Đang chờ · Check-in sau" };
    return {
      label: `Đang chờ · Check-in sau ${formatAttendanceCountdown(startTimestamp - todayTimestamp)}`,
    };
  }
  if (todayTimestamp >= endTimestamp) {
    return { label: "Ca đã kết thúc" };
  }
  return { label: "Đến giờ check-in", canCheckIn: true };
}

function AttendanceCard({
  shift,
  isAdmin,
  now,
  saving,
  onAttendance,
  onApprove,
}) {
  const state = getShiftState(shift, now);
  const canShowCheckIn =
    !isAdmin &&
    !shift.checkInAt &&
    !shift.checkOutAt &&
    shift.shiftDate >= getVietnamDate(now) &&
    shift.isApproved &&
    state.label !== "Ca đã kết thúc";
  const needsApproval = isAdmin && shift.checkOutAt && !shift.isCompleted;
  const canCheckOut = !isAdmin && state.canCheckOut;

  return (
    <article className="attendance-card">
      <div className="attendance-card-when">
        <span className="attendance-card-date">
          {formatShiftDate(shift.shiftDate)}
        </span>
        <strong className="attendance-card-shift-time">
          {shift.startTime}–{shift.endTime}
        </strong>
      </div>
      <strong className="attendance-card-staff">{shift.staffName}</strong>
      <span
        className={`attendance-status${shift.isCompleted ? " is-complete" : ""}`}
      >
        {state.label}
      </span>
      {(needsApproval || canShowCheckIn || canCheckOut) && (
        <footer className="attendance-card-actions">
          {needsApproval && (
            <button
              className="button"
              type="button"
              disabled={saving}
              onClick={() => onApprove(shift)}
            >
              {saving ? "Đang lưu…" : "Xác nhận"}
            </button>
          )}
          {canShowCheckIn && (
            <button
              className="button"
              type="button"
              disabled={!state.canCheckIn || saving}
              onClick={() => onAttendance(shift, "check-in")}
            >
              Check-in
            </button>
          )}
          {canCheckOut && (
            <button
              className="button"
              type="button"
              disabled={saving}
              onClick={() => onAttendance(shift, "check-out")}
            >
              Check-out
            </button>
          )}
        </footer>
      )}
    </article>
  );
}

export default function StaffPayrollSection({ isAdmin = false }) {
  const [month, setMonth] = useState(getVietnamDate().slice(0, 7));
  const [now, setNow] = useState(() => new Date());
  const [savingShiftId, setSavingShiftId] = useState("");
  const [actionError, setActionError] = useState("");
  const {
    data: shifts,
    setData: setShifts,
    loading: shiftsLoading,
    error: shiftsError,
  } = useApiResource(`/staff-shifts?month=${month}`);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    const socket = io();
    socket.on("staff-shift:attendance-updated", (updatedShift) => {
      setShifts((existing) =>
        existing.map((shift) =>
          String(shift.id) === String(updatedShift.id)
            ? { ...shift, ...updatedShift }
            : shift,
        ),
      );
    });
    socket.on("staff-shift:approval-updated", ({ id, isApproved }) => {
      setShifts((existing) =>
        existing.map((shift) =>
          String(shift.id) === String(id) ? { ...shift, isApproved } : shift,
        ),
      );
    });
    return () => {
      window.clearInterval(timer);
      socket.disconnect();
    };
  }, [setShifts]);

  const todayKey = getVietnamDate(now);
  const visibleDateKeys = new Set(
    Array.from({ length: 3 }, (_, index) => {
      const date = new Date(`${todayKey}T12:00:00${VIETNAM_OFFSET}`);
      date.setDate(date.getDate() + index);
      return getVietnamDate(date);
    }),
  );
  const visibleShifts = [...shifts]
    .filter((shift) => visibleDateKeys.has(shift.shiftDate))
    .sort(
      (first, second) =>
        first.shiftDate.localeCompare(second.shiftDate) ||
        first.startTime.localeCompare(second.startTime),
    );
  const payrollSummary = useMemo(() => {
    if (!isAdmin) return [];
    const byStaff = new Map();
    shifts.forEach((shift) => {
      const current = byStaff.get(shift.userId) || {
        id: shift.userId,
        name: shift.staffName,
        completedShifts: 0,
        totalMinutes: 0,
        totalPay: 0,
      };
      if (shift.isCompleted) {
        const minutes = getShiftMinutes(shift);
        current.completedShifts += 1;
        current.totalMinutes += minutes;
        current.totalPay += getShiftPay(minutes);
      }
      byStaff.set(shift.userId, current);
    });
    return [...byStaff.values()].sort((first, second) =>
      first.name.localeCompare(second.name, "vi"),
    );
  }, [isAdmin, shifts]);

  const completedShifts = shifts.filter((shift) => shift.isCompleted);
  const totalMinutes = completedShifts.reduce(
    (total, shift) => total + getShiftMinutes(shift),
    0,
  );
  const totalPay = completedShifts.reduce(
    (total, shift) => total + getShiftPay(getShiftMinutes(shift)),
    0,
  );

  async function handleAttendance(shift, action) {
    setActionError("");
    setSavingShiftId(String(shift.id));
    try {
      const updatedShift = await fetchApi(
        `/staff-shifts/${shift.id}/${action}`,
        {
          method: "POST",
        },
      );
      setShifts((existing) =>
        existing.map((item) =>
          String(item.id) === String(updatedShift.id)
            ? { ...item, ...updatedShift }
            : item,
        ),
      );
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setSavingShiftId("");
    }
  }

  async function handleApproval(shift) {
    setActionError("");
    setSavingShiftId(String(shift.id));
    try {
      const updatedShift = await fetchApi(
        `/staff-shifts/${shift.id}/completion`,
        { method: "PATCH", body: JSON.stringify({ completed: true }) },
      );
      setShifts((existing) =>
        existing.map((item) =>
          String(item.id) === String(updatedShift.id)
            ? { ...item, ...updatedShift }
            : item,
        ),
      );
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setSavingShiftId("");
    }
  }

  return (
    <section
      className="staff-payroll-page"
      id="bang-cong"
      data-section-label={isAdmin ? "Bảng công & lương" : "Chấm công của tôi"}
      aria-labelledby="staff-payroll-title"
    >
      <header className="staff-payroll-heading">
        <div>
          <p className="eyebrow">
            {isAdmin ? "QUẢN LÝ NHÂN SỰ" : "CA LÀM CỦA TÔI"}
          </p>
          <h2 id="staff-payroll-title">
            {isAdmin ? "Bảng công & lương" : "Chấm công theo ca"}
          </h2>
          <p>
            {isAdmin
              ? "Xác nhận ngày công sau khi nhân viên checkout."
              : "Theo dõi ca đã được xác nhận và chấm công đúng giờ."}
          </p>
        </div>
      </header>

      <div className="staff-payroll-toolbar">
        <label>
          Tháng
          <input
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
          />
        </label>
      </div>

      {isAdmin && (
        <div className="payroll-summary-grid">
          <article>
            <span>Ngày công đã xác nhận</span>
            <strong>{completedShifts.length}</strong>
          </article>
          <article>
            <span>Tổng thời gian đã xác nhận</span>
            <strong>{formatDuration(totalMinutes)}</strong>
          </article>
          <article>
            <span>Tổng lương đã xác nhận</span>
            <strong>{formatCurrency(totalPay)}</strong>
          </article>
        </div>
      )}

      {isAdmin && payrollSummary.length > 0 && (
        <section className="payroll-staff-summary">
          <h2>Tổng hợp theo nhân viên</h2>
          <div className="payroll-staff-grid">
            {payrollSummary.map((staff) => (
              <article key={staff.id}>
                <strong>{staff.name}</strong>
                <span>{staff.completedShifts} ngày công</span>
                <span>{formatDuration(staff.totalMinutes)}</span>
                <b>{formatCurrency(staff.totalPay)}</b>
              </article>
            ))}
          </div>
        </section>
      )}

      {(shiftsError || actionError) && (
        <div className="form-message form-message-error" role="alert">
          {actionError || shiftsError}
        </div>
      )}

      <section
        className="attendance-list"
        id="danh-sach-ca-lam"
        data-section-label={isAdmin ? "Duyệt ngày công" : "Ca làm của tôi"}
      >
        <div className="attendance-list-heading">
          <div>
            <h2>{isAdmin ? "Các ca đã đăng ký" : "Ca làm của tôi"}</h2>
            {!isAdmin && (
              <p>Nút check-in chỉ mở đúng ngày và sau giờ bắt đầu ca.</p>
            )}
          </div>
        </div>
        {shiftsLoading && (
          <p className="page-loading">Đang tải dữ liệu chấm công…</p>
        )}
        {!shiftsLoading && visibleShifts.length === 0 && (
          <p className="empty-state">Không có ca làm trong tháng này.</p>
        )}
        <div className="attendance-card-list">
          {visibleShifts.map((shift) => (
            <AttendanceCard
              key={shift.id}
              shift={shift}
              isAdmin={isAdmin}
              now={now}
              saving={savingShiftId === String(shift.id)}
              onAttendance={handleAttendance}
              onApprove={handleApproval}
            />
          ))}
        </div>
      </section>
    </section>
  );
}
