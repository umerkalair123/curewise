import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Tag,
  Truck,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import {
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
} from "@/shared/services/notificationService.js";

function timeAgo(ts) {
  if (!ts) return "";
  const date = ts?.toDate ? ts.toDate() : new Date(ts);
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return date.toLocaleDateString("en-PK", { day: "numeric", month: "short" });
}

function getTypeStyle(type) {
  switch (type) {
    case "pharmacy_request_posted":
      return {
        icon: Truck,
        badge: "bg-sky-100 text-sky-800",
        label: "New Request",
      };
    case "distributor_offer_received":
      return {
        icon: Tag,
        badge: "bg-brand-100 text-brand-800",
        label: "New Offer",
      };
    case "offer_accepted":
      return {
        icon: CheckCircle2,
        badge: "bg-emerald-100 text-emerald-800",
        label: "Accepted",
      };
    case "offer_declined":
      return {
        icon: XCircle,
        badge: "bg-rose-100 text-rose-800",
        label: "Declined",
      };
    default:
      return {
        icon: Bell,
        badge: "bg-slate-100 text-slate-700",
        label: "Update",
      };
  }
}

export default function Notifications() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUser?.uid) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return subscribeNotifications(
      currentUser.uid,
      (data) => {
        setItems(data);
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [currentUser?.uid]);

  const unreadCount = items.filter((n) => !n.read).length;

  const handleOpen = async (item) => {
    if (!item.read) {
      await markNotificationRead(item.id).catch(() => {});
    }
    if (item.navigationPath) {
      navigate(item.navigationPath);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        description="Real-time alerts for new pharmacy requests, distributor offers, and accepted deals."
        icon={Bell}
        title="Notifications"
        actions={
          unreadCount > 0 ? (
            <Button
              icon={CheckCheck}
              onClick={() => markAllNotificationsRead(items)}
              variant="secondary"
            >
              Mark all read ({unreadCount})
            </Button>
          ) : null
        }
      />

      {loading ? (
        <LoadingSkeleton count={3} />
      ) : items.length === 0 ? (
        <EmptyState
          description="Alerts for posted requests, incoming formula offers, and accepted offers will appear here automatically."
          icon={Bell}
          title="No notifications yet."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const style = getTypeStyle(item.type);
            const Icon = style.icon;
            return (
              <div
                key={item.id}
                onClick={() => handleOpen(item)}
                className={`app-card cursor-pointer p-5 transition hover:border-brand-400 ${
                  !item.read ? "border-l-4 border-l-brand-600" : "opacity-85"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-700">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${style.badge}`}
                        >
                          {style.label}
                        </span>
                        {!item.read && (
                          <span className="h-2 w-2 rounded-full bg-brand-600" />
                        )}
                        <span className="text-xs text-muted">
                          {timeAgo(item.createdAt)}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-base font-extrabold text-ink">
                        {item.title}
                      </h2>
                      <p className="mt-1 text-sm text-muted">{item.message}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-700">
                    Open
                    <ExternalLink className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
