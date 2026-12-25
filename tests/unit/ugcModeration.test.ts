import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MODERATION_SLA_HOURS,
  moderateFields,
  moderateUserText,
  UGC_REPORT_REASONS,
} from '../../src/lib/contentModeration.ts';

test('UGC moderation blocks harassment, threats, sexual solicitation & scams', () => {
  const clean = moderateUserText('Rooftop dinner night in Koregaon Park, splitting the bill equally!');
  assert.equal(clean.allowed, true);
  assert.equal(clean.severity, 'ok');

  const scam = moderateUserText('Please send advance deposit to my UPI before joining');
  assert.equal(scam.allowed, false);
  assert.equal(scam.severity, 'block');

  const otp = moderateUserText('Share your OTP to confirm your spot');
  assert.equal(otp.allowed, false);

  const sexual = moderateUserText('Looking for escort service tonight');
  assert.equal(sexual.allowed, false);

  const abusive = moderateUserText('You are a stupid bitch');
  assert.equal(abusive.allowed, false);

  const shortLink = moderateFields(['House party', 'RSVP at https://bit.ly/abc'], 'plan_public');
  assert.equal(shortLink.allowed, false);
});

test('UGC moderation warns on public phone numbers / emails without blocking normal plans', () => {
  const withPhone = moderateUserText('Call me at +91 9876543210 for entry', 'plan_public');
  assert.equal(withPhone.allowed, true);
  assert.equal(withPhone.severity, 'warn');

  const withEmail = moderateUserText('Email testuser@gmail.com to RSVP', 'date_public');
  assert.equal(withEmail.allowed, true);
  assert.equal(withEmail.severity, 'warn');

  assert.equal(MODERATION_SLA_HOURS, 24);
  assert.ok(UGC_REPORT_REASONS.some((r) => r.key === 'underage'));
  assert.ok(UGC_REPORT_REASONS.some((r) => r.key === 'harassment'));
});

test('Legal screens exist and testing shortcuts are gated behind ALLOW_TESTING_SHORTCUTS', () => {
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'app/legal/privacy.tsx')));
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'app/legal/terms.tsx')));

  for (const rel of ['app/(auth)/login.tsx', 'app/(auth)/welcome.tsx', 'app/plus/manage.tsx']) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.match(src, /ALLOW_TESTING_SHORTCUTS/, `${rel} must gate testing shortcuts`);
  }

  const demoStore = fs.readFileSync(path.resolve(process.cwd(), 'src/store/demoStore.ts'), 'utf8');
  assert.match(demoStore, /enabled:\s*!isSupabaseConfigured/);

  for (const rel of ['app/(tabs)/create.tsx', 'app/date/create.tsx']) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.match(src, /moderateFields/, `${rel} must run UGC moderation before publishing`);
  }
});
