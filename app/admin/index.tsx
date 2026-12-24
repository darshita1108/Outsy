import { themedStyles } from '../../src/theme/themedStyles';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, Chip, EmptyState, Input, Screen } from '../../src/components/ui';
import {
  adminCreateCategory,
  adminCreateCity,
  adminListDisputes,
  adminListPlans,
  adminListReports,
  adminListUsers,
  adminListVerifications,
  adminModerateUser,
  adminResolveDispute,
  adminResolveReport,
  adminReviewVerification,
  adminToggleCategory,
  adminToggleCity,
  fetchAdminAnalytics,
} from '../../src/services/adminService';
import { fetchActivityCategories, fetchSupportedCities } from '../../src/services/profileService';
import { adminCreateEvent, adminUpdateEventStatus, fetchDbEvents } from '../../src/services/savedService';
import { cancelPlan } from '../../src/services/planService';
import { normalizeError } from '../../src/lib/supabase';
import { useAuthStore } from '../../src/store/authStore';
import { colors, spacing, typography } from '../../src/theme/tokens';

type AdminTab = 'overview' | 'users' | 'plans' | 'events' | 'reports' | 'disputes' | 'verifications' | 'catalog';

export default function AdminConsoleScreen() {
  const queryClient = useQueryClient();
  const { adminRole } = useAuthStore();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [userSearch, setUserSearch] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCityName, setNewCityName] = useState('');
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventCity, setNewEventCity] = useState('Hyderabad');
  const [newEventVenue, setNewEventVenue] = useState('');
  const [newEventDate, setNewEventDate] = useState('');
  const [newEventBooking, setNewEventBooking] = useState('');

  const analyticsQuery = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: fetchAdminAnalytics,
    enabled: Boolean(adminRole),
  });
  const usersQuery = useQuery({
    queryKey: ['admin-users', userSearch],
    queryFn: () => adminListUsers(userSearch),
    enabled: Boolean(adminRole) && tab === 'users',
  });
  const plansQuery = useQuery({
    queryKey: ['admin-plans'],
    queryFn: adminListPlans,
    enabled: Boolean(adminRole) && tab === 'plans',
  });
  const reportsQuery = useQuery({
    queryKey: ['admin-reports'],
    queryFn: adminListReports,
    enabled: Boolean(adminRole) && tab === 'reports',
  });
  const disputesQuery = useQuery({
    queryKey: ['admin-disputes'],
    queryFn: adminListDisputes,
    enabled: Boolean(adminRole) && tab === 'disputes',
  });
  const verifQuery = useQuery({
    queryKey: ['admin-verifications'],
    queryFn: adminListVerifications,
    enabled: Boolean(adminRole) && tab === 'verifications',
  });
  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: fetchActivityCategories,
    enabled: Boolean(adminRole) && tab === 'catalog',
  });
  const citiesQuery = useQuery({
    queryKey: ['cities'],
    queryFn: fetchSupportedCities,
    enabled: Boolean(adminRole) && tab === 'catalog',
  });
  const eventsQuery = useQuery({
    queryKey: ['admin-events'],
    queryFn: () => fetchDbEvents(null),
    enabled: Boolean(adminRole) && tab === 'events',
  });

  if (!adminRole) {
    return (
      <Screen>
        <EmptyState
          icon="lock-closed-outline"
          title="Admin access required"
          message="This console is restricted to authorized administrators enforced by backend RBAC and PostgreSQL RLS."
        />
      </Screen>
    );
  }

  const a = analyticsQuery.data;

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={styles.heading}>Admin Console</Text>
        <Badge label={adminRole} tone="primary" />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(['overview', 'users', 'plans', 'events', 'reports', 'disputes', 'verifications', 'catalog'] as const).map((t) => (
          <Chip key={t} label={t.charAt(0).toUpperCase() + t.slice(1)} selected={tab === t} onPress={() => setTab(t)} />
        ))}
      </ScrollView>

      {tab === 'overview' && a ? (
        <View style={styles.grid}>
          <StatCard label="Users" value={a.total_users} />
          <StatCard label="Active" value={a.active_users} />
          <StatCard label="Suspended/Banned" value={a.suspended_users} />
          <StatCard label="Total Plans" value={a.total_plans} />
          <StatCard label="Open Plans" value={a.open_plans} />
          <StatCard label="Completed" value={a.completed_plans} />
          <StatCard label="Messages" value={a.total_messages} />
          <StatCard label="Expenses" value={a.total_expenses} />
          <StatCard label="Open Reports" value={a.open_reports} />
          <StatCard label="Open Disputes" value={a.open_disputes} />
          <StatCard label="Pending IDs" value={a.pending_verifications} />
          <StatCard label="Social Users" value={a.social_mode_users ?? 0} />
          <StatCard label="Date Users" value={a.date_mode_users ?? 0} />
          <StatCard label="Active Matches" value={a.active_matches ?? 0} />
          <StatCard label="Live Events" value={a.total_events ?? 0} />
        </View>
      ) : null}

      {tab === 'events' ? (
        <View style={{ gap: spacing.md }}>
          <Card style={{ gap: spacing.sm }}>
            <Text style={styles.title}>Add curated city event</Text>
            <Input placeholder="Event title (e.g. Indie Music Night)" value={newEventTitle} onChangeText={setNewEventTitle} />
            <Input placeholder="City (Hyderabad / Pune)" value={newEventCity} onChangeText={setNewEventCity} />
            <Input placeholder="Venue name" value={newEventVenue} onChangeText={setNewEventVenue} />
            <Input placeholder="Date (YYYY-MM-DD)" value={newEventDate} onChangeText={setNewEventDate} />
            <Input placeholder="Booking URL (https://... optional)" value={newEventBooking} onChangeText={setNewEventBooking} />
            <Button
              title="Publish event"
              onPress={async () => {
                if (!newEventTitle.trim() || !newEventVenue.trim() || !newEventDate.trim()) return;
                try {
                  await adminCreateEvent({
                    title: newEventTitle.trim(),
                    city: newEventCity.trim() || 'Hyderabad',
                    venue_name: newEventVenue.trim(),
                    starts_at: new Date(`${newEventDate.trim()}T19:00:00`).toISOString(),
                    booking_url: newEventBooking.trim() || undefined,
                  });
                  setNewEventTitle('');
                  setNewEventVenue('');
                  setNewEventDate('');
                  setNewEventBooking('');
                  queryClient.invalidateQueries({ queryKey: ['admin-events'] });
                  queryClient.invalidateQueries({ queryKey: ['db-events'] });
                } catch (e) {
                  Alert.alert('Error', normalizeError(e));
                }
              }}
            />
          </Card>
          {(eventsQuery.data ?? []).map((ev) => (
            <Card key={ev.id} style={{ gap: 6 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.title, { flex: 1 }]}>{ev.title}</Text>
                <Badge label={ev.status} tone={ev.status === 'upcoming' ? 'success' : 'error'} />
              </View>
              <Text style={styles.meta}>{ev.venue_name}, {ev.city}</Text>
              <Button
                title="Cancel event"
                size="sm"
                variant="danger"
                onPress={async () => {
                  await adminUpdateEventStatus(ev.id, 'cancelled');
                  queryClient.invalidateQueries({ queryKey: ['admin-events'] });
                }}
              />
            </Card>
          ))}
        </View>
      ) : null}

      {tab === 'users' ? (
        <View style={{ gap: spacing.sm }}>
          <Input placeholder="Search users by name or city..." value={userSearch} onChangeText={setUserSearch} />
          {(usersQuery.data ?? []).map((u: any) => (
            <Card key={u.id} style={{ gap: 6 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.title}>{u.full_name || 'Unnamed'}</Text>
                <Badge
                  label={u.account_status}
                  tone={u.account_status === 'active' ? 'success' : 'error'}
                />
              </View>
              <Text style={styles.meta}>{u.city || 'No city'}</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {u.account_status === 'active' ? (
                  <Button
                    title="Suspend"
                    size="sm"
                    variant="outline"
                    onPress={async () => {
                      try {
                        await adminModerateUser(u.id, 'suspended', 'Suspended via admin console');
                        queryClient.invalidateQueries({ queryKey: ['admin-users'] });
                      } catch (e) {
                        Alert.alert('Error', normalizeError(e));
                      }
                    }}
                  />
                ) : (
                  <Button
                    title="Restore"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      await adminModerateUser(u.id, 'active', 'Restored');
                      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
                    }}
                  />
                )}
                <Button
                  title="Ban"
                  size="sm"
                  variant="danger"
                  onPress={async () => {
                    try {
                      await adminModerateUser(u.id, 'banned', 'Banned via admin console');
                      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
                    } catch (e) {
                      Alert.alert('Error', normalizeError(e));
                    }
                  }}
                />
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      {tab === 'plans' ? (
        <View style={{ gap: spacing.sm }}>
          {(plansQuery.data ?? []).map((p: any) => (
            <Card key={p.id} style={{ gap: 6 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.title, { flex: 1 }]}>{p.title}</Text>
                <Badge label={p.status} tone={p.status === 'cancelled' ? 'error' : 'info'} />
              </View>
              <Text style={styles.meta}>
                Host: {p.host?.full_name} · {p.category?.name} · {p.current_participants}/{p.max_participants}
              </Text>
              {p.status !== 'cancelled' ? (
                <Button
                  title="Remove / cancel plan"
                  size="sm"
                  variant="danger"
                  onPress={async () => {
                    await cancelPlan(p.id, 'Removed by moderator');
                    queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
                  }}
                />
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}

      {tab === 'reports' ? (
        <View style={{ gap: spacing.sm }}>
          {(reportsQuery.data ?? []).map((r: any) => (
            <Card key={r.id} style={{ gap: 6 }}>
              <View style={styles.rowBetween}>
                <Badge label={r.target_type} tone="warning" />
                <Badge label={r.status} tone="neutral" />
              </View>
              <Text style={styles.title}>{r.reason}</Text>
              <Text style={styles.meta}>By {r.reporter?.full_name} {r.details ? `— ${r.details}` : ''}</Text>
              {r.status === 'open' || r.status === 'under_review' ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button
                    title="Resolve"
                    size="sm"
                    onPress={async () => {
                      await adminResolveReport(r.id, 'resolved', 'Reviewed by admin');
                      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
                    }}
                  />
                  <Button
                    title="Dismiss"
                    size="sm"
                    variant="outline"
                    onPress={async () => {
                      await adminResolveReport(r.id, 'dismissed', 'No violation found');
                      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
                    }}
                  />
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}

      {tab === 'disputes' ? (
        <View style={{ gap: spacing.sm }}>
          {(disputesQuery.data ?? []).map((d: any) => (
            <Card key={d.id} style={{ gap: 6 }}>
              <Badge label={`${d.target_type} · ${d.status}`} tone="warning" />
              <Text style={styles.meta}>{d.user?.full_name}: {d.reason}</Text>
              {d.status === 'open' ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button
                    title="Uphold"
                    size="sm"
                    onPress={async () => {
                      await adminResolveDispute(d.id, 'upheld', 'Upheld by admin');
                      queryClient.invalidateQueries({ queryKey: ['admin-disputes'] });
                    }}
                  />
                  <Button
                    title="Reject"
                    size="sm"
                    variant="outline"
                    onPress={async () => {
                      await adminResolveDispute(d.id, 'rejected', 'Rejected after review');
                      queryClient.invalidateQueries({ queryKey: ['admin-disputes'] });
                    }}
                  />
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}

      {tab === 'verifications' ? (
        <View style={{ gap: spacing.sm }}>
          {(verifQuery.data ?? []).map((v: any) => (
            <Card key={v.id} style={{ gap: 6 }}>
              <Badge label={`${v.verification_type} · ${v.status}`} tone="info" />
              <Text style={styles.title}>{v.user?.full_name}</Text>
              {v.status === 'pending' ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button
                    title="Verify"
                    size="sm"
                    onPress={async () => {
                      await adminReviewVerification(v.id, 'verified');
                      queryClient.invalidateQueries({ queryKey: ['admin-verifications'] });
                    }}
                  />
                  <Button
                    title="Reject"
                    size="sm"
                    variant="outline"
                    onPress={async () => {
                      await adminReviewVerification(v.id, 'rejected', 'Clearer selfie required');
                      queryClient.invalidateQueries({ queryKey: ['admin-verifications'] });
                    }}
                  />
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}

      {tab === 'catalog' ? (
        <View style={{ gap: spacing.md }}>
          <Card style={{ gap: spacing.sm }}>
            <Text style={styles.title}>Activity categories</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Input placeholder="New category name" value={newCatName} onChangeText={setNewCatName} />
              </View>
              <Button
                title="Add"
                onPress={async () => {
                  if (!newCatName.trim()) return;
                  await adminCreateCategory({
                    name: newCatName.trim(),
                    slug: newCatName.trim().toLowerCase().replace(/\s+/g, '-'),
                    icon: 'compass',
                    color: colors.primary,
                  });
                  setNewCatName('');
                  queryClient.invalidateQueries({ queryKey: ['categories'] });
                }}
              />
            </View>
            {(categoriesQuery.data ?? []).map((c) => (
              <View key={c.id} style={styles.rowBetween}>
                <Text style={styles.meta}>{c.name}</Text>
                <Button
                  title={c.is_active ? 'Disable' : 'Enable'}
                  size="sm"
                  variant="ghost"
                  onPress={async () => {
                    await adminToggleCategory(c.id, !c.is_active);
                    queryClient.invalidateQueries({ queryKey: ['categories'] });
                  }}
                />
              </View>
            ))}
          </Card>

          <Card style={{ gap: spacing.sm }}>
            <Text style={styles.title}>Supported cities</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Input placeholder="New city name" value={newCityName} onChangeText={setNewCityName} />
              </View>
              <Button
                title="Add"
                onPress={async () => {
                  if (!newCityName.trim()) return;
                  await adminCreateCity({ name: newCityName.trim(), country: 'India', currency: 'INR' });
                  setNewCityName('');
                  queryClient.invalidateQueries({ queryKey: ['cities'] });
                }}
              />
            </View>
            {(citiesQuery.data ?? []).map((c) => (
              <View key={c.id} style={styles.rowBetween}>
                <Text style={styles.meta}>{c.name} ({c.currency})</Text>
                <Button
                  title={c.is_active ? 'Disable' : 'Enable'}
                  size="sm"
                  variant="ghost"
                  onPress={async () => {
                    await adminToggleCity(c.id, !c.is_active);
                    queryClient.invalidateQueries({ queryKey: ['cities'] });
                  }}
                />
              </View>
            ))}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <Card style={{ width: '48%', gap: 2 }}>
      <Text style={styles.meta}>{label}</Text>
      <Text style={{ ...typography.h1, color: colors.primary }}>{value}</Text>
    </Card>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.lg },
  heading: { ...typography.hero, color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textSecondary },
}));
