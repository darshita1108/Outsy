import { Platform } from 'react-native';
import * as Calendar from 'expo-calendar';

export interface CalendarEventInput {
  title: string;
  startDate: Date;
  endDate?: Date;
  location?: string;
  notes?: string;
}

export async function addOutingToCalendar(event: CalendarEventInput): Promise<{
  ok: boolean;
  reason?: string;
}> {
  const end = event.endDate ?? new Date(event.startDate.getTime() + 2 * 60 * 60 * 1000);

  if (Platform.OS === 'web') {
    const fmt = (d: Date) =>
      d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: event.title,
      dates: `${fmt(event.startDate)}/${fmt(end)}`,
      details: event.notes ?? 'Planned on OUTSY',
      location: event.location ?? '',
    });
    if (typeof window !== 'undefined') {
      window.open(`https://calendar.google.com/calendar/render?${params.toString()}`, '_blank');
    }
    return { ok: true };
  }

  try {
    const { status } = await Calendar.requestCalendarPermissionsAsync();
    if (status !== 'granted') {
      return { ok: false, reason: 'Calendar permission was denied.' };
    }
    const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const writable = calendars.find((c) => c.allowsModifications) ?? calendars[0];
    if (!writable) {
      return { ok: false, reason: 'No writable calendar found on this device.' };
    }
    await Calendar.createEventAsync(writable.id, {
      title: event.title,
      startDate: event.startDate,
      endDate: end,
      location: event.location,
      notes: event.notes ?? 'Planned on OUTSY',
      alarms: [{ relativeOffset: -60 }],
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : 'Could not add to calendar.' };
  }
}
