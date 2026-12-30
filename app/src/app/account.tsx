import React from 'react';
import { Redirect, useRouter } from 'expo-router';

import { FEATURES } from '@/constants/features';
import { AccountScreen } from '@/screens';

export default function AccountRoute(): React.JSX.Element {
  const router = useRouter();

  if (!FEATURES.accounts) {
    return <Redirect href="/" />;
  }

  return (
    <AccountScreen
      onBack={() => router.back()}
      onSignedOut={() => router.back()}
      onDeleteAccount={() => router.push('/delete-account')}
    />
  );
}
