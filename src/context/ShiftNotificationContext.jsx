import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

const ShiftNotificationContext = createContext(null);

export function ShiftNotificationProvider({ user, children }) {
  const [notifications, setNotifications] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => {
    setNotifications((current) => current.filter((notification) => notification.id !== id));
  }, []);

  const notify = useCallback((message) => {
    const id = ++nextId.current;
    setNotifications((current) => [...current.slice(-2), { id, message }]);
  }, []);

  useEffect(() => {
    if (!["staff", "admin"].includes(user?.role)) return undefined;

    const socket = io();
    socket.on("staff-shift:notification", ({ actorId, message }) => {
      if (String(actorId) !== String(user.id)) notify(message);
    });
    return () => socket.disconnect();
  }, [notify, user?.id, user?.role]);

  return (
    <ShiftNotificationContext.Provider value={notify}>
      {children}
      <div className="shift-notifications" aria-live="polite" aria-atomic="false">
        {notifications.map((notification) => (
          <ShiftNotification
            key={notification.id}
            notification={notification}
            onDismiss={dismiss}
          />
        ))}
      </div>
    </ShiftNotificationContext.Provider>
  );
}

function ShiftNotification({ notification, onDismiss }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(notification.id), 7000);
    return () => window.clearTimeout(timer);
  }, [notification.id, onDismiss]);

  return (
    <div className="shift-notification" role="status">
      <span>{notification.message}</span>
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={() => onDismiss(notification.id)}
      >
        ×
      </button>
    </div>
  );
}

export function useShiftNotifications() {
  const context = useContext(ShiftNotificationContext);
  if (!context) {
    throw new Error("useShiftNotifications must be used within ShiftNotificationProvider.");
  }
  return context;
}
