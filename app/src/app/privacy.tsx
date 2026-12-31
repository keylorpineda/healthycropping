import React from 'react';
import { useRouter } from 'expo-router';

import { LegalScreen } from '@/screens';

export default function PrivacyRoute(): React.JSX.Element {
  const router = useRouter();

  return <LegalScreen document="privacy" onBack={() => router.back()} />;
}
