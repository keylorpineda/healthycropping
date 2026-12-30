import React from 'react';
import { useRouter } from 'expo-router';

import { DeleteAccountScreen } from '@/screens';

export default function DeleteAccountRoute(): React.JSX.Element {
  const router = useRouter();

  return <DeleteAccountScreen onBack={() => router.back()} onDone={() => router.replace('/')} />;
}
