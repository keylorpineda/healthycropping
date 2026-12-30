import React from 'react';
import { Redirect, useRouter } from 'expo-router';

import { FEATURES } from '@/constants/features';
import { SignInScreen } from '@/screens';

export default function SignInRoute(): React.JSX.Element {
  const router = useRouter();

  if (!FEATURES.accounts) {
    return <Redirect href="/" />;
  }

  return (
    <SignInScreen
      onSuccess={() => router.back()}
      onSkip={() => router.back()}
      onSwitchMode={() => router.replace('/sign-up')}
    />
  );
}
