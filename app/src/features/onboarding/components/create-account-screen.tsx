import { Feather } from '@/components/atoms/app-icon';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { AppButton, AppCheckbox, AppText } from '@/components/atoms';
import { Callout, FieldAction, FormField, StatusMessage, TextAction } from '@/components/molecules';
import { Screen, type ScreenScrollHandle } from '@/components/templates';
import { useAppTheme } from '@/hooks/use-app-theme';
import { interpolate, useTranslation } from '@/services/i18n';

import {
  EMPTY_CREATE_ACCOUNT_FORM,
  isSubmittable,
  missingForSubmit,
  type CreateAccountForm,
} from '../domain/create-account-form';
import { EXAMPLE_EMAIL, EXAMPLE_NAME } from '../domain/example-values';

export type OnboardingCreateAccountScreenProps = {
  onBack?: () => void;
  onSignIn?: () => void;
  onReadTerms?: () => void;
  /**
   * Creates the account and acquires the session it is signed in with. Resolves `true` when the
   * credential was accepted and the route has moved on, and `false` when it was refused — which
   * is what the screen reports in its failure line.
   *
   * The screen does not ask the session seam itself: whether a credential may become an account
   * is the account service's question, and the answer comes from behind its port
   * (`src/services/session/`). The route above wires this to that port.
   *
   * It answers `true` for an account created, or why not: `refused` (the service said no, most
   * often to an address that already has an account), `unavailable` (the service could not be
   * asked: no connection, or a build with no API address), or `false` when there is no reason to
   * give. Each gets its own failure line, so the picker is told what to do next.
   */
  onSubmit?: (values: CreateAccountForm) => Promise<CreateAccountOutcome>;
};

export type CreateAccountOutcome = boolean | 'refused' | 'unavailable';

type Failure = 'generic' | 'refused' | 'unavailable';

const MISSING_KEY = {
  name: 'onboarding.createAccount.missing.name',
  email: 'onboarding.createAccount.missing.email',
  password: 'onboarding.createAccount.missing.password',
  consent: 'onboarding.createAccount.missing.consent',
} as const;

const FAILURE_KEY = {
  generic: 'onboarding.createAccount.failed',
  refused: 'onboarding.createAccount.refused',
  unavailable: 'onboarding.createAccount.unavailable',
} as const;

/**
 * Screen 03 · Onboarding · Create account (Figma node 5:22788).
 *
 * Composition, copy and metrics come from that frame: the back control and screen title, the
 * heading, three labelled fields, the password rule, the consent row with its terms link, the
 * 54 px action, the sign-in action and the privacy note. Every block in the frame's content
 * column sits 18 px apart.
 *
 * **The frame's email/phone chips are not drawn since 2026-10-24.** The account's credential is
 * email + password and phone sign-in is deferred (ADR-054 §5), so the form collects an address
 * and nothing else — the frame's own email state, without a choice that would lead to a flow the
 * app does not have (ADR-059 records the departure). The password field is the frame's own; what
 * used to follow it, screen 04's code, is retired: this press creates the account and signs in.
 *
 * **The frame has no error state.** The action is drawn disabled while the form is incomplete or
 * the submission is in flight, and a credential the service refused (or a session the app could
 * not keep) leaves a failure line under it rather than a silent press (AGENTS.md §2.3). Which
 * error treatment the design owner wants is still open (PROJECT.md open question 11).
 *
 * The action acts in every build: the team API's account service answers it (ADR-065), and an
 * unusable configuration answers `unavailable` through the port rather than through this screen.
 *
 * Two other deliberate departures from the frame, both recorded in PROJECT.md: the consent
 * control starts unchecked because a pre-ticked box is not a valid affirmative action, and the
 * frame's example values are rendered as placeholders rather than as a filled form, because
 * pre-filling an account form with someone else's details is wrong.
 *
 * The frame also draws an OS status bar and a home indicator; those belong to the device, so they
 * are deliberately not part of the screen.
 */
export function OnboardingCreateAccountScreen({
  onBack,
  onSignIn,
  onReadTerms,
  onSubmit,
}: OnboardingCreateAccountScreenProps) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const [form, setForm] = useState<CreateAccountForm>(EMPTY_CREATE_ACCOUNT_FORM);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submissionFailed, setSubmissionFailed] = useState<Failure | null>(null);
  const scrollRef = useRef<ScreenScrollHandle>(null);

  // The failure line sits below the action, which on a small phone is below the fold: without
  // this a refused press looks like a dead button (AI tester run, 2026-12-01). The scroll waits a
  // moment for the line to lay out.
  useEffect(() => {
    if (submissionFailed === null) return undefined;

    const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);

    return () => clearTimeout(timer);
  }, [submissionFailed]);

  const consent = t('onboarding.createAccount.consent');
  const canCreate = onSubmit !== undefined;

  const submit = async () => {
    if (!canCreate || submitting) {
      return;
    }

    setSubmitting(true);
    setSubmissionFailed(null);

    try {
      const outcome = await onSubmit(form);
      setSubmissionFailed(outcome === true ? null : outcome === false ? 'generic' : outcome);
    } catch {
      // The seam rejects only when the session could not be kept, and that is never a success:
      // the screen says the account was not created rather than moving on without a session.
      setSubmissionFailed('generic');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen
      eyebrow={t('onboarding.createAccount.eyebrow')}
      onBack={onBack}
      scrollRef={scrollRef}
      title={t('onboarding.createAccount.title')}
    >
      <View className="w-full gap-section">
        <AppText variant="title">{t('onboarding.createAccount.heading')}</AppText>

        <AppText tone="muted" variant="bodySmall">
          {t('onboarding.createAccount.supporting')}
        </AppText>

        <FormField
          autoCapitalize="words"
          label={t('onboarding.createAccount.field.name')}
          onChangeText={(name) => setForm((current) => ({ ...current, name }))}
          placeholder={EXAMPLE_NAME}
          testID="field-name"
          value={form.name}
        />

        <FormField
          accessory={<Feather color={colors.textMuted} name="mail" size={20} />}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          label={t('onboarding.createAccount.field.email')}
          onChangeText={(email) => setForm((current) => ({ ...current, email }))}
          placeholder={EXAMPLE_EMAIL}
          testID="field-email"
          value={form.email}
        />

        {/* The password rule sits 18 px under its field, outside the field's own 7 px
            label gap — the frame sets both blocks on the content column's rhythm. */}
        <View className="w-full gap-section">
          <FormField
            accessory={
              <FieldAction
                accessibilityLabel={t(
                  passwordVisible ? 'common.hidePassword' : 'common.showPassword',
                )}
                onPress={() => setPasswordVisible((visible) => !visible)}
              >
                <Feather
                  color={colors.textMuted}
                  name={passwordVisible ? 'eye' : 'eye-off'}
                  size={20}
                />
              </FieldAction>
            }
            label={t('onboarding.createAccount.field.password')}
            onChangeText={(password) => setForm((current) => ({ ...current, password }))}
            secureTextEntry={!passwordVisible}
            testID="field-password"
            value={form.password}
          />
          <AppText tone="muted" variant="metadata">
            {t('onboarding.createAccount.passwordHint')}
          </AppText>
        </View>

        <AppCheckbox
          accessibilityLabel={consent}
          checked={form.consent}
          label={consent}
          onChange={(agreed) => setForm((current) => ({ ...current, consent: agreed }))}
        >
          <TextAction
            label={t('onboarding.createAccount.readTerms')}
            onPress={onReadTerms}
            variant="caption"
          />
        </AppCheckbox>

        <AppButton
          busy={submitting}
          disabled={!isSubmittable(form) || !canCreate}
          label={t('onboarding.createAccount.action')}
          onPress={() => void submit()}
          testID="create-account-action"
        />

        {canCreate && !submitting && missingForSubmit(form).length > 0 ? (
          <AppText testID="create-account-missing" tone="muted" variant="metadata">
            {interpolate(t('onboarding.createAccount.missing'), {
              items: missingForSubmit(form)
                .map((field) => t(MISSING_KEY[field]))
                .join(', '),
            })}
          </AppText>
        ) : null}

        {submissionFailed ? (
          <StatusMessage testID="create-account-failed" tone="danger" variant="bodySmall">
            {t(FAILURE_KEY[submissionFailed])}
          </StatusMessage>
        ) : null}

        <TextAction
          align="center"
          label={t('onboarding.createAccount.signIn')}
          onPress={onSignIn}
          variant="bodySmall"
        />

        <Callout
          icon={<Feather color={colors.success} name="lock" size={20} />}
          testID="create-account-privacy-note"
          title={t('onboarding.createAccount.privacy.title')}
        >
          {t('onboarding.createAccount.privacy.body')}
        </Callout>
      </View>
    </Screen>
  );
}
