export type AttendanceStatus = "ACTIVE" | "COMPLETED";

export interface LocalDateParts {
  year: number;
  month: number;
  day: number;
}

export interface LocalTimeBounds {
  startUtc: Date;
  endUtc: Date;
}

export class AttendanceTimeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttendanceTimeError";
  }
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

const getFormatter = (timeZone: string): Intl.DateTimeFormat => {
  const cached = formatterCache.get(timeZone);
  if (cached !== undefined) {
    return cached;
  }

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
};

export const getLocalDateParts = (
  date: Date,
  timeZone: string,
): LocalDateParts => {
  if (Number.isNaN(date.getTime())) {
    throw new AttendanceTimeError("The supplied date is invalid.");
  }

  const values: Partial<Record<string, number>> = {};
  for (const part of getFormatter(timeZone).formatToParts(date)) {
    if (part.type === "year" || part.type === "month" || part.type === "day") {
      values[part.type] = Number(part.value);
    }
  }
  if (
    values.year === undefined ||
    values.month === undefined ||
    values.day === undefined
  ) {
    throw new AttendanceTimeError("Could not derive the local date.");
  }

  return {
    year: values.year,
    month: values.month,
    day: values.day,
  };
};

const getUtcForLocalMidnight = (
  year: number,
  month: number,
  day: number,
  timeZone: string,
): Date => {
  const wallUtc = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  let candidate = wallUtc;

  // Recalculate around DST gaps/overlaps until the local representation converges.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const candidateDate = new Date(candidate);
    const localParts: Record<string, number> = {};
    for (const part of getFormatter(timeZone).formatToParts(candidateDate)) {
      if (
        part.type === "year" ||
        part.type === "month" ||
        part.type === "day" ||
        part.type === "hour" ||
        part.type === "minute" ||
        part.type === "second"
      ) {
        localParts[part.type] = Number(part.value);
      }
    }
    const represented = Date.UTC(
      localParts.year,
      localParts.month - 1,
      localParts.day,
      localParts.hour,
      localParts.minute,
      localParts.second,
      candidateDate.getUTCMilliseconds(),
    );
    const offset = represented - candidate;
    const adjusted = wallUtc - offset;
    if (adjusted === candidate) {
      return new Date(adjusted);
    }
    candidate = adjusted;
  }

  return new Date(candidate);
};

export const getLocalDayBounds = (
  date: Date,
  timeZone: string,
): LocalTimeBounds => {
  const parts = getLocalDateParts(date, timeZone);
  const next = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
  const nextParts = {
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
  };

  return {
    startUtc: getUtcForLocalMidnight(
      parts.year,
      parts.month,
      parts.day,
      timeZone,
    ),
    endUtc: getUtcForLocalMidnight(
      nextParts.year,
      nextParts.month,
      nextParts.day,
      timeZone,
    ),
  };
};

export const getLocalMonthBounds = (
  date: Date,
  timeZone: string,
): LocalTimeBounds => {
  const parts = getLocalDateParts(date, timeZone);
  return getLocalMonthBoundsForMonth(parts.year, parts.month, timeZone);
};

export const getLocalMonthBoundsForMonth = (
  year: number,
  month: number,
  timeZone: string,
): LocalTimeBounds => {
  if (
    !Number.isInteger(year) ||
    year < 1 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw new AttendanceTimeError("The supplied month is invalid.");
  }

  const next = new Date(Date.UTC(year, month, 1));
  return {
    startUtc: getUtcForLocalMidnight(year, month, 1, timeZone),
    endUtc: getUtcForLocalMidnight(
      next.getUTCFullYear(),
      next.getUTCMonth() + 1,
      1,
      timeZone,
    ),
  };
};

export const getAttendanceStatus = (session: {
  checkOutAt?: Date;
}): AttendanceStatus =>
  session.checkOutAt instanceof Date ? "COMPLETED" : "ACTIVE";

export const calculateCompletedDurationMs = (
  checkInAt: Date,
  checkOutAt?: Date,
): number => {
  if (checkOutAt === undefined) {
    return 0;
  }
  if (Number.isNaN(checkInAt.getTime()) || Number.isNaN(checkOutAt.getTime())) {
    throw new AttendanceTimeError("Session timestamps are invalid.");
  }

  const duration = checkOutAt.getTime() - checkInAt.getTime();
  if (duration < 0) {
    throw new AttendanceTimeError(
      "Session checkout cannot be earlier than check-in.",
    );
  }
  return duration;
};
