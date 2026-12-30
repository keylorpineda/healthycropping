import React from 'react';
import { Redirect, useRouter } from 'expo-router';

import { FEATURES } from '@/constants/features';
import { DeleteAccountScreen } from '@/screens';

export default function DeleteAccountRoute(): React.JSX.Element {
  const router = useRouter();

  if (!FEATURES.accounts) {
    return <Redirect href="/" />;
  }

  return <DeleteAccountScreen onBack={() => router.back()} onDone={() => router.replace('/')} />;
}
