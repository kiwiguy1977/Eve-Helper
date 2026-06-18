import { format, formatDistanceToNow, isPast } from "date-fns";

export function formatIsk(value: number | undefined | null): string {
  if (value === undefined || value === null) return "0.00 ISK";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value) + " ISK";
}

export function formatTimeRemaining(dateString: string | undefined | null): string {
  if (!dateString) return "Unknown";
  const date = new Date(dateString);
  
  if (isPast(date)) {
    return "Completed " + formatDistanceToNow(date, { addSuffix: true });
  }
  
  // Future date, compute specific format (e.g. 4h 23m)
  const now = new Date();
  const diffMs = date.getTime() - now.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  
  const days = Math.floor(diffMins / 1440);
  const hours = Math.floor((diffMins % 1440) / 60);
  const mins = diffMins % 60;
  
  if (days > 0) {
    return `${days}d ${hours}h ${mins}m`;
  }
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return `${mins}m`;
}

export function formatDateTime(dateString: string | undefined | null): string {
  if (!dateString) return "Unknown";
  return format(new Date(dateString), "yyyy-MM-dd HH:mm");
}

export function getPlanetTypeColor(type: string): string {
  const map: Record<string, string> = {
    "Temperate": "bg-green-500",
    "Barren": "bg-orange-500",
    "Ice": "bg-blue-300",
    "Gas": "bg-purple-500",
    "Lava": "bg-red-500",
    "Ocean": "bg-teal-500",
    "Plasma": "bg-yellow-500",
    "Storm": "bg-blue-800"
  };
  return map[type] || "bg-gray-500";
}

export function getActivityName(activityId: number): string {
  const map: Record<number, string> = {
    1: "Manufacturing",
    3: "TE Research",
    4: "ME Research",
    5: "Copying",
    7: "Reverse Engineering",
    8: "Invention",
    11: "Reactions"
  };
  return map[activityId] || "Unknown Activity";
}
