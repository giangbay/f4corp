import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { io } from "socket.io-client";
import { fetchApi, useApiResource } from "../../api.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useShiftNotifications } from "../../context/ShiftNotificationContext.jsx";
import StaffPayrollSection from "./StaffPayrollSection.jsx";

const SHIFT_OPTIONS = [
  { name: "Sáng", tone: "morning", startTime: "07:00", endTime: "12:00" },
  { name: "Chiều", tone: "afternoon", startTime: "12:00", endTime: "17:00" },
  { name: "Tối", tone: "evening", startTime: "17:00", endTime: "22:00" },
];

const HISTORY_ACTIONS = {
  registered: "Đăng ký ca",
  cancelled: "Hủy ca",
  approved: "Xác nhận ca",
};

const VIETNAM_OFFSET = "+07:00";

function formatCountdown(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function getApprovalStatus(shift, now) {
  if (!shift.isApproved) return "Chờ duyệt";
  if (shift.checkInAt) return "Đã check-in";

  const startTime = new Date(
    `${shift.shiftDate}T${shift.startTime}:00${VIETNAM_OFFSET}`,
  ).getTime();
  const endTime = new Date(
    `${shift.shiftDate}T${shift.endTime}:00${VIETNAM_OFFSET}`,
  ).getTime();
  const nowTime = now.getTime();

  if (nowTime >= endTime) return "Đã xác nhận · Ca đã kết thúc";
  if (nowTime < startTime) {
    return `Đang chờ · Check-in sau ${formatCountdown(startTime - nowTime)}`;
  }
  return "Đã xác nhận · Sẵn sàng check-in";
}

function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatWeekday(date) {
  return new Intl.DateTimeFormat("vi-VN", { weekday: "long" }).format(date);
}

function formatDayMonth(date) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "numeric",
    month: "numeric",
  }).format(date);
}

function getScheduleDates(today) {
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  monday.setHours(12, 0, 0, 0);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    date.setHours(12, 0, 0, 0);
    return date;
  });
}

export default function StaffSchedulePage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <section className="staff-shifts" id="dang-ky-ca">
        <p className="resource-message">Đang xác minh tài khoản…</p>
      </section>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: "/shifts" }} />;
  }
  if (!["staff", "admin"].includes(user.role)) {
    return <Navigate to="/chat" replace />;
  }

  return <StaffScheduleContent user={user} />;
}

function StaffScheduleContent({ user }) {
  const notify = useShiftNotifications();
  const {
    data: shifts,
    setData: setShifts,
    loading,
    error,
  } = useApiResource("/staff-shifts");
  const [activeRegistrationSlot, setActiveRegistrationSlot] = useState("");
  const [registrationNote, setRegistrationNote] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [realtimeError, setRealtimeError] = useState("");
  const [submittingSlot, setSubmittingSlot] = useState("");
  const [cancellingShiftId, setCancellingShiftId] = useState("");
  const [approvingShiftId, setApprovingShiftId] = useState("");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(user.role === "admin");
  const [historyError, setHistoryError] = useState("");
  const [activeDayIndex, setActiveDayIndex] = useState(0);
  const [liveNow, setLiveNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setLiveNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (user.role !== "admin") return undefined;
    const controller = new AbortController();
    fetchApi("/admin/staff-shift-history", { signal: controller.signal })
      .then(setHistory)
      .catch((requestError) => {
        if (requestError.name !== "AbortError")
          setHistoryError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setHistoryLoading(false);
      });
    return () => controller.abort();
  }, [user.role]);

  useEffect(() => {
    const socket = io();
    socket.on("connect", () => setRealtimeError(""));
    socket.on("connect_error", () => {
      setRealtimeError("Không thể kết nối cập nhật lịch trực tiếp.");
    });
    socket.on("staff-shift:created", (shift) => {
      setShifts((existing) => [
        shift,
        ...existing.filter((item) => item.id !== shift.id),
      ]);
    });
    socket.on("staff-shift:deleted", ({ id }) => {
      setShifts((existing) =>
        existing.filter((shift) => String(shift.id) !== String(id)),
      );
    });
    socket.on("staff-shift:approval-updated", ({ id, isApproved }) => {
      setShifts((existing) =>
        existing.map((shift) =>
          String(shift.id) === String(id) ? { ...shift, isApproved } : shift,
        ),
      );
    });
    socket.on("staff-shift:attendance-updated", (updatedShift) => {
      setShifts((existing) =>
        existing.map((shift) =>
          String(shift.id) === String(updatedShift.id)
            ? { ...shift, ...updatedShift }
            : shift,
        ),
      );
    });
    socket.on("staff-shift:history-updated", () => {
      if (user.role !== "admin") return;
      fetchApi("/admin/staff-shift-history")
        .then(setHistory)
        .catch((requestError) => setHistoryError(requestError.message));
    });
    return () => socket.disconnect();
  }, [setShifts, user.role]);

  async function registerShift(shiftDate, shiftOption, note = "") {
    setSubmitError("");
    const slotKey = `${shiftDate}:${shiftOption.startTime}`;
    setSubmittingSlot(slotKey);

    try {
      const shift = await fetchApi("/staff-shifts", {
        method: "POST",
        body: JSON.stringify({
          shiftDate,
          startTime: shiftOption.startTime,
          endTime: shiftOption.endTime,
          note: note.trim(),
        }),
      });
      setShifts((existing) => [
        shift,
        ...existing.filter((item) => item.id !== shift.id),
      ]);
      setActiveRegistrationSlot("");
      setRegistrationNote("");
      notify(
        `Đã gửi đăng ký ca ${shift.startTime}–${shift.endTime} ngày ${shift.shiftDate}.`,
      );
    } catch (requestError) {
      setSubmitError(requestError.message);
    } finally {
      setSubmittingSlot("");
    }
  }

  async function cancelShift(shift) {
    if (
      !window.confirm(
        `Bạn có chắc muốn hủy ca ${shift.startTime}–${shift.endTime} ngày ${shift.shiftDate}?`,
      )
    ) {
      return;
    }

    setSubmitError("");
    setCancellingShiftId(String(shift.id));
    try {
      await fetchApi(`/staff-shifts/${shift.id}`, { method: "DELETE" });
      setShifts((existing) =>
        existing.filter((item) => String(item.id) !== String(shift.id)),
      );
    } catch (requestError) {
      setSubmitError(requestError.message);
    } finally {
      setCancellingShiftId("");
    }
  }

  async function approveShift(shift) {
    if (shift.checkInAt || shift.checkOutAt) {
      setSubmitError("Không thể xác nhận ca sau khi đã có dữ liệu chấm công.");
      return;
    }

    setSubmitError("");
    setApprovingShiftId(String(shift.id));
    setShifts((existing) =>
      existing.map((item) =>
        String(item.id) === String(shift.id)
          ? { ...item, isApproved: true }
          : item,
      ),
    );
    try {
      const approval = await fetchApi(`/staff-shifts/${shift.id}/approval`, {
        method: "PATCH",
        body: JSON.stringify({ approved: true }),
      });
      setShifts((existing) =>
        existing.map((item) =>
          String(item.id) === String(approval.id)
            ? { ...item, isApproved: approval.isApproved }
            : item,
        ),
      );
      notify(
        `Đã xác nhận ca ${shift.startTime}–${shift.endTime} ngày ${shift.shiftDate} của ${shift.staffName}.`,
      );
    } catch (requestError) {
      setShifts((existing) =>
        existing.map((item) =>
          String(item.id) === String(shift.id)
            ? { ...item, isApproved: false }
            : item,
        ),
      );
      setSubmitError(requestError.message);
    } finally {
      setApprovingShiftId("");
    }
  }

  const visibleShifts = [...shifts].sort(
    (first, second) =>
      first.shiftDate.localeCompare(second.shiftDate) ||
      first.startTime.localeCompare(second.startTime),
  );
  const today = new Date();
  const todayKey = formatDateKey(today);
  const scheduleDates = getScheduleDates(today);
  const registrationStartKey = formatDateKey(scheduleDates[0]);
  const registrationEndKey = formatDateKey(scheduleDates[6]);
  const registrationWindowShifts = visibleShifts.filter(
    (shift) =>
      shift.shiftDate >= registrationStartKey &&
      shift.shiftDate <= registrationEndKey,
  );
  const pendingApprovals = registrationWindowShifts.filter(
    (shift) => !shift.isApproved,
  ).length;
  const todayTime = `${String(today.getHours()).padStart(2, "0")}:${String(
    today.getMinutes(),
  ).padStart(2, "0")}`;

  return (
    <section
      className="staff-shifts"
      id="dang-ky-ca"
      data-section-label={
        user.role === "admin" ? "Quản lý lịch ca" : "Đăng ký ca"
      }
    >
      <div className="shift-container">
        <header className="shift-heading">
          <div className="shift-heading-copy">
            <span className="eyebrow">Lịch làm việc tại Mộc</span>
            <h1>
              {user.role === "admin" ? "Quản lý lịch ca" : "Đăng ký ca làm"}
            </h1>
            <p>
              {user.role === "admin"
                ? "Duyệt đăng ký ca và theo dõi lịch làm việc trong tuần."
                : "Chọn ca trống trong tuần, mỗi ca tối đa 2 nhân viên."}
            </p>
          </div>
          <Link
            className="button button-outline shift-payroll-link"
            to="/shifts#bang-cong"
          >
            {user.role === "admin" ? "Theo dõi bảng công" : "Xem bảng công"}
            <span aria-hidden="true">↗</span>
          </Link>
        </header>

        <section
          className="shift-board"
          id="lich-ca-trong-tuan"
          data-section-label={
            user.role === "admin" ? "Duyệt lịch ca" : "Chọn ca đăng ký"
          }
          aria-labelledby="shift-board-title"
        >
          <div className="shift-board-heading">
            <h2 id="shift-board-title">Lịch trong tuần</h2>
            <span className="shift-week-range">
              {formatDayMonth(scheduleDates[0])} –{" "}
              {formatDayMonth(scheduleDates[6])}
            </span>
          </div>
          <div className="shift-week-summary" aria-label="Tóm tắt lịch tuần">
            <span>
              <strong>7</strong> ngày
            </span>
            <span>Ca làm 07:00–22:00</span>
            <span>
              <strong>{registrationWindowShifts.length}</strong> lượt đăng ký
            </span>
            {user.role === "admin" && pendingApprovals > 0 && (
              <span className="shift-pending-summary">
                <strong>{pendingApprovals}</strong> ca chờ duyệt
              </span>
            )}
          </div>

          {submitError && (
            <p className="form-message form-message-error" role="alert">
              {submitError}
            </p>
          )}
          {loading && <p className="resource-message">Đang tải lịch…</p>}
          {error && (
            <p className="form-message form-message-error" role="alert">
              {error}
            </p>
          )}
          {realtimeError && (
            <p className="form-message form-message-error" role="alert">
              {realtimeError}
            </p>
          )}

          {!error && (
            <div
              className="shift-week-grid"
              role="region"
              aria-label="Lịch làm việc từ thứ Hai đến Chủ nhật, cuộn ngang để xem từng ngày"
              tabIndex={0}
              onScroll={(event) => {
                const grid = event.currentTarget;
                const gridLeft = grid.getBoundingClientRect().left;
                let closestIndex = 0;
                let closestDistance = Infinity;

                Array.from(grid.children).forEach((day, index) => {
                  const distance = Math.abs(
                    day.getBoundingClientRect().left - gridLeft,
                  );
                  if (distance < closestDistance) {
                    closestIndex = index;
                    closestDistance = distance;
                  }
                });
                setActiveDayIndex(closestIndex);
              }}
            >
              {scheduleDates.map((date) => {
                const dateKey = formatDateKey(date);
                const dayShifts = visibleShifts.filter(
                  (shift) => shift.shiftDate === dateKey,
                );
                return (
                  <article
                    className={`shift-week-day${dateKey === todayKey ? " is-today" : ""}${dateKey < todayKey ? " is-past" : ""}`}
                    key={dateKey}
                  >
                    <header className="shift-week-day-heading">
                      <span>
                        {dateKey === todayKey ? "Hôm nay" : formatWeekday(date)}
                      </span>
                      <strong>{formatDayMonth(date)}</strong>
                    </header>
                    <div className="shift-week-day-slots">
                      {SHIFT_OPTIONS.map((shiftOption) => {
                        const slotShifts = dayShifts.filter(
                          (shift) =>
                            shift.startTime === shiftOption.startTime &&
                            shift.endTime === shiftOption.endTime,
                        );
                        const alreadyRegistered = slotShifts.some(
                          (shift) => String(shift.userId) === String(user.id),
                        );
                        const isFull = slotShifts.length >= 2;
                        const isPastShift =
                          dateKey < todayKey ||
                          (dateKey === todayKey &&
                            todayTime >= shiftOption.endTime);
                        const isStartedShift =
                          dateKey < todayKey ||
                          (dateKey === todayKey &&
                            todayTime >= shiftOption.startTime);
                        const slotKey = `${dateKey}:${shiftOption.startTime}`;
                        const noteInputId = `shift-note-${dateKey}-${shiftOption.startTime.replace(":", "")}`;
                        const isRegistering =
                          activeRegistrationSlot === slotKey;

                        return (
                          <article
                            className={`shift-slot shift-slot-${shiftOption.tone}${isFull ? " is-full" : ""}${isRegistering ? " is-registering" : ""}`}
                            key={shiftOption.startTime}
                          >
                            <div className="shift-slot-time">
                              <span>{shiftOption.name}</span>
                              <time
                                dateTime={`${shiftOption.startTime}/${shiftOption.endTime}`}
                              >
                                {shiftOption.startTime}–{shiftOption.endTime}
                              </time>
                            </div>
                            <div className="shift-slot-staff">
                              {slotShifts.map((registeredShift) => {
                                const canCancel =
                                  !registeredShift.isCompleted &&
                                  !registeredShift.checkInAt &&
                                  !registeredShift.checkOutAt &&
                                  (user.role === "admin" ||
                                    (user.role === "staff" &&
                                      !isStartedShift &&
                                      String(registeredShift.userId) ===
                                        String(user.id)));
                                return (
                                  <div
                                    className="shift-slot-person"
                                    key={registeredShift.id}
                                  >
                                    <strong>{registeredShift.staffName}</strong>
                                    <span
                                      className={`shift-approval-badge${registeredShift.isApproved ? " is-approved" : ""}`}
                                    >
                                      {getApprovalStatus(
                                        registeredShift,
                                        liveNow,
                                      )}
                                    </span>
                                    {registeredShift.note && (
                                      <span>{registeredShift.note}</span>
                                    )}
                                    {user.role === "admin" &&
                                      !registeredShift.isApproved &&
                                      !registeredShift.checkInAt &&
                                      !registeredShift.checkOutAt && (
                                        <button
                                          className="shift-approve-button"
                                          type="button"
                                          disabled={
                                            approvingShiftId ===
                                            String(registeredShift.id)
                                          }
                                          aria-label={`Xác nhận ca của ${registeredShift.staffName}`}
                                          onClick={() =>
                                            approveShift(registeredShift)
                                          }
                                        >
                                          {approvingShiftId ===
                                          String(registeredShift.id)
                                            ? "Đang duyệt…"
                                            : "Xác nhận"}
                                        </button>
                                      )}
                                    {canCancel && (
                                      <button
                                        className="shift-cancel-button"
                                        type="button"
                                        disabled={
                                          cancellingShiftId ===
                                          String(registeredShift.id)
                                        }
                                        onClick={() =>
                                          cancelShift(registeredShift)
                                        }
                                      >
                                        {cancellingShiftId ===
                                        String(registeredShift.id)
                                          ? "Đang hủy…"
                                          : "Hủy ca"}
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                            <div className="shift-slot-action">
                              <span>{slotShifts.length}/2 người</span>
                              {!isRegistering && (
                                <button
                                  className="shift-register-button"
                                  type="button"
                                  disabled={
                                    loading ||
                                    isPastShift ||
                                    isFull ||
                                    alreadyRegistered ||
                                    submittingSlot === slotKey
                                  }
                                  onClick={() => {
                                    setSubmitError("");
                                    setRegistrationNote("");
                                    setActiveRegistrationSlot(slotKey);
                                  }}
                                >
                                  {alreadyRegistered
                                    ? "Đã đăng ký"
                                    : isFull
                                      ? "Đã đủ người"
                                      : isPastShift
                                        ? "Đã qua"
                                        : "Đăng ký"}
                                </button>
                              )}
                            </div>
                            {isRegistering && (
                              <div className="shift-register-note">
                                <label htmlFor={noteInputId}>
                                  Ghi chú cho ca này (không bắt buộc)
                                </label>
                                <textarea
                                  id={noteInputId}
                                  value={registrationNote}
                                  onChange={(event) =>
                                    setRegistrationNote(event.target.value)
                                  }
                                  maxLength={300}
                                  rows={2}
                                />
                                <div className="shift-register-note-actions">
                                  <button
                                    className="shift-register-button"
                                    type="button"
                                    disabled={
                                      loading ||
                                      isPastShift ||
                                      isFull ||
                                      alreadyRegistered ||
                                      submittingSlot === slotKey
                                    }
                                    onClick={() =>
                                      registerShift(
                                        dateKey,
                                        shiftOption,
                                        registrationNote,
                                      )
                                    }
                                  >
                                    {submittingSlot === slotKey
                                      ? "Đang lưu…"
                                      : "Xác nhận đăng ký"}
                                  </button>
                                  <button
                                    className="shift-note-dismiss-button"
                                    type="button"
                                    disabled={submittingSlot === slotKey}
                                    onClick={() => {
                                      setActiveRegistrationSlot("");
                                      setRegistrationNote("");
                                    }}
                                  >
                                    Đóng
                                  </button>
                                </div>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {!error && !loading && (
            <div className="shift-swipe-hint">
              <span aria-live="polite" aria-atomic="true">
                Ngày {activeDayIndex + 1}/7 · Vuốt để chuyển từng ngày
              </span>
              <span className="shift-swipe-progress" aria-hidden="true">
                {scheduleDates.map((date, index) => (
                  <span
                    className={index === activeDayIndex ? "is-active" : ""}
                    key={formatDateKey(date)}
                  />
                ))}
              </span>
              <span aria-hidden="true">← · →</span>
            </div>
          )}
        </section>

        {user.role === "admin" && (
          <section
            className="shift-history"
            id="lich-su-dang-ky"
            data-section-label="Lịch sử đăng ký ca"
            aria-labelledby="shift-history-title"
          >
            <header>
              <div>
                <span className="eyebrow">Nhật ký tự động</span>
                <h2 id="shift-history-title">Lịch sử đăng ký ca</h2>
              </div>
              <span>{history.length} hoạt động gần đây</span>
            </header>
            {historyError && (
              <p className="form-message form-message-error" role="alert">
                {historyError}
              </p>
            )}
            {historyLoading && (
              <p className="resource-message">Đang tải lịch sử…</p>
            )}
            {!historyLoading && !historyError && history.length === 0 && (
              <p className="resource-message">Chưa có hoạt động đăng ký ca.</p>
            )}
            {!historyLoading && history.length > 0 && (
              <div className="shift-history-table-wrap">
                <table className="shift-history-table">
                  <thead>
                    <tr>
                      <th>Thời điểm</th>
                      <th>Hoạt động</th>
                      <th>Nhân viên</th>
                      <th>Ca làm</th>
                      <th>Thực hiện bởi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((item) => (
                      <tr key={item.id}>
                        <td>
                          {new Date(item.createdAt).toLocaleString("vi-VN")}
                        </td>
                        <td>{HISTORY_ACTIONS[item.action] ?? item.action}</td>
                        <td>{item.staffName}</td>
                        <td>
                          {item.shiftDate} · {item.startTime}–{item.endTime}
                        </td>
                        <td>{item.actorName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
        <StaffPayrollSection isAdmin={user.role === "admin"} />
      </div>
    </section>
  );
}
