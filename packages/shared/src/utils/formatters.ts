function formatIntegerWithDots(value: number): string {
  const safe = Number.isFinite(value) ? Math.trunc(value) : 0;
  const sign = safe < 0 ? '-' : '';
  const digits = Math.abs(safe).toString();
  const formatted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${formatted}`;
}

export function formatStreak(days: number): string {
  const safeDays = Number.isFinite(days) && days > 0 ? Math.trunc(days) : 0;
  return safeDays === 1 ? '1 dia' : `${safeDays} dias`;
}

export function formatPoints(points: number): string {
  return `${formatIntegerWithDots(points)} pts`;
}

export function formatXp(xp: number): string {
  return `${formatIntegerWithDots(xp)} XP`;
}

export function calculateLevelProgress(currentLevelXp: number, nextLevelXp: number): number {
  if (
    !Number.isFinite(currentLevelXp) ||
    !Number.isFinite(nextLevelXp) ||
    nextLevelXp <= 0 ||
    currentLevelXp <= 0
  ) {
    return 0;
  }
  const percent = Math.round((currentLevelXp / nextLevelXp) * 100);
  if (percent < 0) {
    return 0;
  }
  if (percent > 100) {
    return 100;
  }
  return percent;
}

export function formatStudyDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return '0 min';
  }
  const totalMinutes = Math.round(minutes);
  const hours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;

  if (hours === 0) {
    return `${remainingMinutes} min`;
  }
  if (remainingMinutes === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${remainingMinutes}min`;
}

export function formatRelativeTime(isoDate: string | Date, now: Date = new Date()): string {
  const date = isoDate instanceof Date ? isoDate : new Date(isoDate);
  if (Number.isNaN(date.getTime()) || Number.isNaN(now.getTime())) {
    return '';
  }

  const diffMs = now.getTime() - date.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);

  if (diffSeconds < 60) {
    return 'agora';
  }

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes} min`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} h`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return `${diffDays} d`;
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}
