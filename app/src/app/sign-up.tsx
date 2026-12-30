import React from 'react';
import { Redirect, useRouter } from 'expo-router';

import { FEATURES } from '@/constants/features';
import { SignUpScreen } from '@/screens';

export default function SignUpRoute(): React.JSX.Element {
  const router = useRouter();

  if (!FEATURES.accounts) {
    return <Redirect href="/" />;
  }

  return (
    <SignUpScreen
      onSuccess={() => router.back()}
      onSkip={() => router.back()}
      onSwitchMode={() => router.replace('/sign-in')}
    />
  );
}
