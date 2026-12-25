import { themedStyles } from '../src/theme/themedStyles';
import React, { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Alert } from '../src/lib/alert';
import * as ImagePicker from 'expo-image-picker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, Input, Screen, VerificationBadges } from '../src/components/ui';
import {
  addTrustedContact,
  deleteTrustedContact,
  fetchTrustedContacts,
  submitIdentityVerification,
} from '../src/services/socialSafetyService';
import { normalizeError } from '../src/lib/supabase';
import { trustedContactSchema } from '../src/lib/validation';
import { useAuthStore } from '../src/store/authStore';
import { colors, spacing, typography } from '../src/theme/tokens';

export default function SafetyCentreScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, profile } = useAuthStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [rel, setRel] = useState('');
  const [uploading, setUploading] = useState(false);

  const contactsQuery = useQuery({
    queryKey: ['trusted-contacts', user?.id],
    queryFn: () => fetchTrustedContacts(user!.id),
    enabled: Boolean(user),
  });

  const handleAddContact = async () => {
    if (!user) return;
    const parsed = trustedContactSchema.safeParse({ name, phone_number: phone, relationship: rel });
    if (!parsed.success) {
      Alert.alert('Check contact', parsed.error.issues[0].message);
      return;
    }
    try {
      await addTrustedContact(user.id, parsed.data.name, parsed.data.phone_number, parsed.data.relationship);
      setName('');
      setPhone('');
      setRel('');
      queryClient.invalidateQueries({ queryKey: ['trusted-contacts', user.id] });
    } catch (e) {
      Alert.alert('Error', normalizeError(e));
    }
  };

  const handleSelfieVerify = async () => {
    if (!user) return;
    const res = await ImagePicker.launchCameraAsync({ quality: 0.75 });
    if (res.canceled || !res.assets[0]) return;
    setUploading(true);
    try {
      await submitIdentityVerification(user.id, res.assets[0].uri, res.assets[0].mimeType ?? 'image/jpeg');
      Alert.alert(
        'Submitted for review',
        'Your verification selfie was uploaded privately. An identity badge is only shown after moderator verification.'
      );
    } catch (e) {
      Alert.alert('Upload failed', normalizeError(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Verification status</Text>
        <VerificationBadges
          phoneVerified={profile?.phone_verified}
          identityVerified={profile?.identity_verified}
        />
        {!profile?.phone_verified && !profile?.identity_verified ? (
          <Badge label="Not yet verified" tone="neutral" />
        ) : null}
        <Text style={styles.caption}>
          Phone verification and identity verification are tracked separately. OUTSY never shows a badge without a real verification record.
        </Text>
        {!profile?.identity_verified && user ? (
          <Button
            title="Submit selfie for ID review"
            variant="secondary"
            icon="camera-outline"
            loading={uploading}
            onPress={handleSelfieVerify}
          />
        ) : null}
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Trusted contacts</Text>
        <Text style={styles.caption}>
          Keep emergency contacts handy (stored privately — visible only to you).
        </Text>
        {(contactsQuery.data ?? []).map((c) => (
          <View key={c.id} style={styles.contactRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{c.name}</Text>
              <Text style={styles.caption}>
                {c.phone_number}
                {c.relationship ? ` · ${c.relationship}` : ''}
              </Text>
            </View>
            <Button title="Call" size="sm" variant="secondary" onPress={() => Linking.openURL(`tel:${c.phone_number}`)} />
            <Button
              title="Remove"
              size="sm"
              variant="ghost"
              onPress={async () => {
                await deleteTrustedContact(c.id);
                queryClient.invalidateQueries({ queryKey: ['trusted-contacts', user!.id] });
              }}
            />
          </View>
        ))}
        {user ? (
          <View style={{ gap: 8, marginTop: 6 }}>
            <Input label="Contact name" value={name} onChangeText={setName} placeholder="Mom / Roommate" />
            <Input label="Phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+919876543210" />
            <Input label="Relationship (optional)" value={rel} onChangeText={setRel} placeholder="Sister / Friend" />
            <Button title="Add trusted contact" onPress={handleAddContact} />
          </View>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.xs }}>
        <Text style={styles.sectionTitle}>Safe outing checklist</Text>
        <Text style={styles.caption}>• Meet in well-lit public places for first-time group outings.</Text>
        <Text style={styles.caption}>• Share outing details and venue with a trusted contact before heading out.</Text>
        <Text style={styles.caption}>• Arrange your own transportation to and from the venue.</Text>
        <Text style={styles.caption}>• Use in-app reporting or blocking if anything feels uncomfortable.</Text>
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Emergency assistance</Text>
        <Text style={styles.caption}>If you are in immediate danger, contact local emergency services right away.</Text>
        <Button title="Call Emergency (112)" variant="danger" icon="call" onPress={() => Linking.openURL('tel:112')} />
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Policies &amp; UGC moderation</Text>
        <Text style={styles.caption}>
          OUTSY enforces a zero-tolerance policy for harassment, scams, and objectionable content. Reports are reviewed within 24 hours.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button title="Privacy Policy" variant="outline" size="sm" onPress={() => router.push('/legal/privacy' as never)} />
          <Button title="Terms & Guidelines" variant="outline" size="sm" onPress={() => router.push('/legal/terms' as never)} />
        </View>
      </Card>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.lg },
  sectionTitle: { ...typography.h3, color: colors.text },
  caption: { ...typography.caption, color: colors.textSecondary },
  name: { ...typography.bodyStrong, color: colors.text },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
}));
