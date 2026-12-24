import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Alert } from '../../../src/lib/alert';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, EmptyState, Input, NumberStepper, Screen, SkeletonCard } from '../../../src/components/ui';
import { DatePicker, TimePicker } from '../../../src/components/DateTimeField';
import { CityPicker, LocationPicker, type VenueValue } from '../../../src/components/LocationPicker';
import { fetchPlanDetail, updatePlan } from '../../../src/services/planService';
import { parseAmountToMinor } from '../../../src/lib/expenseEngine';
import {
  MAX_PLAN_LEAD_DAYS,
  addDays,
  combineLocalDateTime,
  makeEditPlanSchema,
  resolvePlanEnd,
  startOfToday,
  toLocalDateString,
  toLocalTimeString,
} from '../../../src/lib/validation';
import { normalizeError } from '../../../src/lib/supabase';
import { useAuthStore } from '../../../src/store/authStore';
import { useTheme } from '../../../src/store/themeStore';
import { radius, spacing, typography } from '../../../src/theme/tokens';

type Errors = Record<string, string>;

export default function EditPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const detailQuery = useQuery({
    queryKey: ['plan-detail', id, user?.id],
    queryFn: () => fetchPlanDetail(id!, user?.id),
    enabled: Boolean(id),
  });
  const plan = detailQuery.data?.plan;

  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [city, setCity] = useState('');
  const [venue, setVenue] = useState<VenueValue>({ venueName: '', address: '', city: '', area: '', latitude: null, longitude: null });
  const [meetingPoint, setMeetingPoint] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [timeStr, setTimeStr] = useState('');
  const [endTimeStr, setEndTimeStr] = useState('');
  const [flexibleTime, setFlexibleTime] = useState(false);
  const [budget, setBudget] = useState('');
  const [maxParticipants, setMaxParticipants] = useState(4);
  const [minParticipants, setMinParticipants] = useState(2);
  const [joiningRules, setJoiningRules] = useState('');
  const [original, setOriginal] = useState<{ date: string; time: string } | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!plan || loaded) return;
    const start = new Date(plan.starts_at);
    setTitle(plan.title);
    setDescription(plan.description ?? '');
    setCity(plan.city);
    setVenue({
      venueName: plan.venue_name,
      address: plan.address ?? '',
      city: plan.city,
      area: plan.area ?? '',
      latitude: plan.latitude,
      longitude: plan.longitude,
    });
    setMeetingPoint(plan.meeting_point ?? '');
    setDateStr(toLocalDateString(start));
    setTimeStr(toLocalTimeString(start));
    setEndTimeStr(plan.ends_at ? toLocalTimeString(new Date(plan.ends_at)) : '');
    setFlexibleTime(Boolean(plan.flexible_time));
    setBudget(plan.estimated_budget_minor ? String(plan.estimated_budget_minor / 100) : '0');
    setMaxParticipants(plan.max_participants);
    setMinParticipants(Math.min(plan.min_participants ?? 2, plan.max_participants));
    setJoiningRules(plan.joining_rules ?? '');
    setOriginal({ date: toLocalDateString(start), time: toLocalTimeString(start) });
    setLoaded(true);
  }, [plan, loaded]);

  const today = useMemo(() => startOfToday(), []);
  const maxDate = useMemo(() => addDays(today, MAX_PLAN_LEAD_DAYS), [today]);

  if (detailQuery.isLoading) {
    return (
      <Screen scroll>
        <SkeletonCard />
      </Screen>
    );
  }
  if (detailQuery.isError || !plan) {
    return (
      <Screen scroll>
        <EmptyState
          icon="alert-circle-outline"
          title="Couldn’t load this plan"
          message={detailQuery.isError ? normalizeError(detailQuery.error) : 'It may have been removed.'}
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }
  if (plan.host_id !== user?.id) {
    return (
      <Screen scroll>
        <EmptyState icon="lock-closed-outline" title="Only the host can edit this plan" message="Ask the host if something needs to change." actionLabel="Go back" onAction={() => router.back()} />
      </Screen>
    );
  }
  if (plan.status === 'cancelled' || plan.status === 'completed') {
    return (
      <Screen scroll>
        <EmptyState icon="calendar-outline" title={`This plan is ${plan.status}`} message="Finished or cancelled plans can’t be edited." actionLabel="Go back" onAction={() => router.back()} />
      </Screen>
    );
  }

  const handleSave = async () => {
    const next: Errors = {};
    if (!dateStr) next.date = 'Pick a date.';
    if (!timeStr) next.time = 'Pick a start time.';
    const start = dateStr && timeStr ? combineLocalDateTime(dateStr, timeStr) : null;
    if (dateStr && timeStr && !start) next.time = 'Pick a valid date and time.';
    const end = start ? resolvePlanEnd(start, endTimeStr) : { end: null, error: null };
    if (end.error) next.ends_at = end.error;
    let budgetMinor = 0;
    if (budget.trim()) {
      try {
        budgetMinor = parseAmountToMinor(budget);
      } catch {
        next.estimated_budget_minor = 'Enter a valid amount, e.g. 750.';
      }
    }
    if (venue.latitude == null || venue.longitude == null) next.venue_name = 'Search and select the venue.';

    const startChanged = !original || original.date !== dateStr || original.time !== timeStr;
    const schema = makeEditPlanSchema({ startChanged, currentParticipants: plan.current_participants });
    const parsed = schema.safeParse({
      title,
      description,
      starts_at: start ? start.toISOString() : '',
      ends_at: end.end ? end.end.toISOString() : null,
      venue_name: venue.venueName,
      address: venue.address || null,
      meeting_point: meetingPoint.trim() || null,
      city,
      latitude: venue.latitude,
      longitude: venue.longitude,
      area: venue.area.trim() || null,
      estimated_budget_minor: budgetMinor,
      max_participants: maxParticipants,
      min_participants: minParticipants,
      joining_rules: joiningRules.trim() || null,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] === 'starts_at' ? 'time' : issue.path[0] === 'latitude' ? 'venue_name' : String(issue.path[0] ?? 'form');
        if (!next[key]) next[key] = issue.message;
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0 || !parsed.success) return;

    setSaving(true);
    try {
      const { starts_at, ...rest } = parsed.data;
      await updatePlan(id!, { ...rest, ...(startChanged ? { starts_at } : {}), flexible_time: flexibleTime });
      queryClient.invalidateQueries({ queryKey: ['plan-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['explore-plans'] });
      queryClient.invalidateQueries({ queryKey: ['my-plans'] });
      router.back();
    } catch (e) {
      Alert.alert('Couldn’t save changes', normalizeError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll maxWidth={640} contentContainerStyle={styles.container}>
      <Text style={[typography.h1, { color: theme.text }]}>Edit plan</Text>
      <Input label="Title" value={title} onChangeText={setTitle} error={errors.title} maxLength={120} />
      <Input label="Description" value={description} onChangeText={setDescription} multiline error={errors.description} maxLength={2000} />

      <Text style={[typography.h3, { color: theme.text }]}>When</Text>
      <DatePicker label="Date" value={dateStr} onChange={setDateStr} minimumDate={today} maximumDate={maxDate} error={errors.date} />
      <View style={styles.row2}>
        <View style={{ flex: 1 }}>
          <TimePicker label="Start time" value={timeStr} onChange={setTimeStr} error={errors.time} minuteInterval={5} />
        </View>
        <View style={{ flex: 1 }}>
          <TimePicker label="End time (optional)" value={endTimeStr} onChange={setEndTimeStr} error={errors.ends_at} minuteInterval={5} />
        </View>
      </View>
      {endTimeStr ? <Button title="Clear end time" variant="ghost" size="sm" onPress={() => setEndTimeStr('')} /> : null}
      <View style={[styles.switchRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[typography.body, { color: theme.text, flex: 1 }]}>Timing is flexible</Text>
        <Switch value={flexibleTime} onValueChange={setFlexibleTime} accessibilityLabel="Timing is flexible" />
      </View>

      <Text style={[typography.h3, { color: theme.text }]}>Where</Text>
      <CityPicker
        value={city}
        onChange={(c) => {
          if (c !== city) setVenue({ venueName: '', address: '', city: c, area: '', latitude: null, longitude: null });
          setCity(c);
        }}
        error={errors.city}
      />
      <LocationPicker
        value={venue}
        city={city}
        onChange={(v) => {
          setVenue(v);
          if (v.city && v.city !== city) setCity(v.city);
        }}
        error={errors.venue_name}
      />
      <Input label="Meeting point (optional)" value={meetingPoint} onChangeText={setMeetingPoint} error={errors.meeting_point} maxLength={200} />

      <Text style={[typography.h3, { color: theme.text }]}>{'Group & budget'}</Text>
      <Card style={{ gap: spacing.md }}>
        <NumberStepper
          label="Maximum group size"
          hint={`${plan.current_participants} joined so far`}
          value={maxParticipants}
          min={Math.max(2, plan.current_participants)}
          max={100}
          onChange={(v) => {
            const n = v ?? 2;
            setMaxParticipants(n);
            if (minParticipants > n) setMinParticipants(n);
          }}
          error={errors.max_participants}
        />
        <NumberStepper
          label="People needed for it to happen"
          value={minParticipants}
          min={2}
          max={maxParticipants}
          onChange={(v) => setMinParticipants(v ?? 2)}
          error={errors.min_participants}
        />
      </Card>
      <Input
        label="Est. budget per person (₹)"
        keyboardType="decimal-pad"
        value={budget}
        onChangeText={(v) => setBudget(v.replace(/[^0-9.]/g, ''))}
        error={errors.estimated_budget_minor}
        hint="0 for free plans"
      />
      <Input label="Notes for people joining" value={joiningRules} onChangeText={setJoiningRules} multiline error={errors.joining_rules} maxLength={600} />
      {errors.form ? <Text style={[typography.caption, { color: theme.error }]}>{errors.form}</Text> : null}
      <Button title="Save changes" onPress={handleSave} loading={saving} disabled={!loaded} size="lg" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  row2: { flexDirection: 'row', gap: 10 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
});
